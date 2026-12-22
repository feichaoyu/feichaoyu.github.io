---
title: "M05 Agent 设计模式：从五种编排原语到三 Agent 范式与选型边界"
description: "基于 Anthropic Building Effective Agents 框架，用 Python 3.12 异步原语完整实现 Prompt Chaining、Routing、Parallelization、Evaluator-Optimizer、Orchestrator-Workers 五种核心模式与 Planner/Generator/Evaluator 三 Agent 范式，并厘清何时绝不该上多 Agent。"
pubDate: 2026-12-22T17:30:00+08:00
tags: ["AI Agent", "Python", "架构设计", "设计模式"]
readingTime: "20 分钟"
featured: false
---

M04 手写了单个 Agent 的核心循环。但在真实业务系统里，我们很少靠一个裸循环硬扛所有需求，而是会把多次 LLM 调用或独立 Agent 组织成清晰结构，去换取更高的质量、稳定性或响应速度。

这一讲的重点不是堆砌架构名词，而是建立**工程克制与判断力**：面对具体业务，该用一次调用、确定性工作流、单 Agent，还是升级到多角色协作？

> **全章第一原则**：先用能解决问题的最简结构，只有在评测数据明确证明简单方案不够用时，才升级到更重的模式。

## 学习目标

完成这一讲后，你将能够：

1. 用「确定性工作流 ↔ 自主智能体」光谱界定任务所需的控制权层级；
2. 用 Python 异步原语实现并辨析五种核心模式：`Prompt Chaining`、`Routing`、`Parallelization`、`Evaluator-Optimizer` 与 `Orchestrator-Workers`；
3. 组合出经典的 **Planner / Generator / Evaluator** 三 Agent 范式并落地代码审查工具；
4. 识别多 Agent 的 Token 放大、延迟叠加与调试困境，掌握升级前的五条自检清单。

## 5.1 工作流与智能体的光谱

参考 Anthropic《Building Effective Agents》的经典划分：

- **工作流（Workflow）**：路径写死在代码里，模型只是流水线上的确定节点——可预测、易测试、成本可控；
- **智能体（Agent）**：把控制权交给模型，在循环中动态决定下一步动作——适应开放问题，但更贵、更难复现。

```mermaid
flowchart LR
    S["单次增强调用"] --> C["Prompt Chaining<br/>静态流水线"]
    C --> R["Routing<br/>意图分流"]
    R --> P["Parallelization<br/>分段/投票并行"]
    P --> E["Evaluator-Optimizer<br/>生成-评估闭环"]
    E --> O["Orchestrator-Workers<br/>运行时动态拆解"]
    O --> M["M08 多智能体系统<br/>独立上下文协作"]
```

从左往右，自主性越来越高，但 Token 消耗、延迟方差与排查成本也同步攀升。

## 5.2 最简基元：`complete`

并非每个节点都需要完整的工具循环。需要工具与多步探索时，使用 M04 的 `Agent`；只需要单步推理或分类时，用最轻量的 `complete()` 即可（`src/minicall/patterns.py`）：

```python
from minicall.agent_core import AgentProvider, ChatRequest, Message, Role


async def complete(
    provider: AgentProvider,
    model: str,
    system: str,
    user: str,
) -> str:
    """最轻量的模型调用原语：给定 System 与 User 消息，返回生成文本。"""
    resp = await provider.chat(
        ChatRequest(
            model=model,
            messages=[
                Message(role=Role.SYSTEM, content=system),
                Message(role=Role.USER, content=user),
            ],
        )
    )
    return resp.content
```

## 5.3 Prompt Chaining（提示词链）

当任务能明确拆成固定几步（如“起草文案 → 翻译英文 → 压缩字数”），与其把十条要求塞进一个超长提示词让模型顾此失彼，不如线性串联，并在步骤之间插入**确定性 Gate 校验**——一旦中间步骤跑偏立刻熔断，避免垃圾结果继续污染下游。

```python
from collections.abc import Callable, Sequence
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class ChainStep:
    name: str
    system: str
    build: Callable[[str], str] = lambda prev: prev
    gate: Callable[[str], None] | None = None  # 抛异常即中止整条链


async def run_chain(
    provider: AgentProvider,
    model: str,
    initial_input: str,
    steps: Sequence[ChainStep],
) -> str:
    cur = initial_input
    for step in steps:
        out = await complete(provider, model, step.system, step.build(cur))
        if step.gate is not None:
            try:
                step.gate(out)
            except Exception as exc:
                raise ValueError(f"步骤 {step.name!r} 校验未通过: {exc}") from exc
        cur = out
    return cur
```

## 5.4 Routing（任务路由）

当同一个入口承接差异巨大的输入（写代码、查工单、算账、闲聊），硬塞一套提示词和几十个工具只会互相干扰。**Routing** 先用一次低成本、低延迟的小模型做意图分类，再分发给专属处理器，并强制配备 **Fallback 兜底**：

> 注意区分：M02 的 `ModelRouter` 是**基础设施路由**（选哪家供应商、故障转移）；这里的 `IntentRouter` 是**任务路由**（走哪套业务流程），两者可以自然叠加。

```python
import asyncio
from collections.abc import Awaitable
from pydantic import BaseModel
from minicall.llm.types import parse_into


@dataclass(frozen=True, slots=True)
class Route:
    name: str
    description: str
    handle: Callable[[str], Awaitable[str]]


class _RouteChoice(BaseModel):
    route: str


class IntentRouter:
    """任务级意图路由器：先分类再分发，分类失败或无匹配时优雅降级。"""

    def __init__(
        self,
        provider: AgentProvider,
        model: str,
        routes: Sequence[Route],
        fallback: Callable[[str], Awaitable[str]] | None = None,
    ) -> None:
        self._provider = provider
        self._model = model
        self._routes = {r.name: r for r in routes}
        self._route_list = tuple(routes)
        self._fallback = fallback

    async def _classify(self, user_input: str) -> str:
        catalog = "\n".join(f"- {r.name}: {r.description}" for r in self._route_list)
        system = (
            "你是意图分类器。从下列类别中选出最匹配用户输入的一个，"
            '严格只输出 JSON：{"route": "类别名"}。\n类别：\n' + catalog
        )
        raw = await complete(self._provider, self._model, system, user_input)
        return parse_into(raw, _RouteChoice).route

    async def dispatch(self, user_input: str) -> str:
        name = ""
        err: Exception | None = None
        try:
            name = await self._classify(user_input)
        except (asyncio.CancelledError, TimeoutError):
            raise
        except Exception as exc:
            err = exc
        else:
            if name in self._routes:
                return await self._routes[name].handle(user_input)

        if self._fallback is not None:
            return await self._fallback(user_input)
        raise ValueError(f"无法路由且未配置兜底（意图={name!r}, err={err}）")
```

## 5.5 Parallelization：Sectioning 与 Voting

并行化有两种常见形态：

- **Sectioning（分段并行）**：把独立子任务拆开同时跑（例如按并发安全、错误处理、性能三个维度同时审查代码），将端到端延迟压缩为最慢单个子任务的耗时；
- **Voting（投票共识）**：对同一高风险判断（如内容合规、风控审核）独立跑 $N$ 次取多数表决，用成本换取稳定性。

借助 Python 3.11+ 的 `asyncio.TaskGroup`，我们可以简洁实现**保序、任一失败自动取消其余协程**的并发执行器：

```python
from collections import Counter


async def sectioning(tasks: Sequence[Callable[[], Awaitable[str]]]) -> list[str]:
    """并发执行互不依赖的任务并按原顺序返回；任一失败立即取消其余协程。"""
    results: list[str] = [""] * len(tasks)

    async def _run(idx: int, fn: Callable[[], Awaitable[str]]) -> None:
        results[idx] = await fn()

    async with asyncio.TaskGroup() as tg:
        for i, task in enumerate(tasks):
            tg.create_task(_run(i, task))
    return results


async def voting(
    provider: AgentProvider,
    model: str,
    system: str,
    user: str,
    n: int,
) -> list[str]:
    return await sectioning(
        [lambda: complete(provider, model, system, user) for _ in range(n)]
    )


def majority(votes: Sequence[str]) -> str:
    return Counter(votes).most_common(1)[0][0] if votes else ""
```

## 5.6 Evaluator-Optimizer（评估-优化闭环）

解决“一次能产出，但质量离上线还差一口气”的问题（也称 Reflection）。核心要点是**生成者与评估者角色隔离**（不同提示词，甚至评估者用更强的模型），评估输出必须结构化，且循环必须强制带上 `max_rounds` 硬上限：

```python
class Evaluation(BaseModel):
    pass_: bool = False
    score: int = 0
    feedback: str = ""


async def evaluator_optimizer(
    generator: Callable[[str], Awaitable[str]],
    evaluator: Callable[[str], Awaitable[Evaluation]],
    *,
    max_rounds: int = 3,
) -> tuple[str, Evaluation]:
    """生成 → 评估 → 带反馈重生成，达标提前返回，用尽轮次返回最后一版及评估状态。"""
    output = ""
    ev = Evaluation()
    feedback = ""
    for _ in range(max_rounds):
        output = await generator(feedback)
        ev = await evaluator(output)
        if ev.pass_:
            return output, ev
        feedback = ev.feedback
    return output, ev
```

> 只有存在**明确、可操作的质量判据**（如单元测试、代码规范检查清单、报告完整性条目）时，Evaluator-Optimizer 才有效；纯主观审美任务很容易陷入无效空转。

## 5.7 Orchestrator-Workers（编排者-工作者）

当任务只有看到真实输入后才知道要拆成哪些子任务（如“重构这个跨文件模块”），就需要 **Orchestrator** 在运行时动态规划子任务，并为每个子任务通过**工厂函数**创建**上下文完全隔离的 Worker** 并行执行，最后统一综合：

```mermaid
flowchart TB
    G["复杂目标"] --> O1["Orchestrator 分解<br/>结构化输出 subtasks"]
    O1 --> W1["Worker 1（独立上下文）"]
    O1 --> W2["Worker 2（独立上下文）"]
    O1 --> W3["Worker 3（独立上下文）"]
    W1 --> O2["Orchestrator 综合最终答案"]
    W2 --> O2
    W3 --> O2
```

```python
class Subtask(BaseModel):
    id: str
    description: str


class Decomposition(BaseModel):
    subtasks: list[Subtask]


class Orchestrator:
    def __init__(
        self,
        provider: AgentProvider,
        model: str,
        worker_factory: Callable[[], Callable[[str], Awaitable[str]]],
    ) -> None:
        self._provider = provider
        self._model = model
        self._worker_factory = worker_factory

    async def run(self, goal: str) -> str:
        plan_system = (
            "你是任务编排者。把用户任务拆解为若干可独立完成的子任务，"
            '严格只输出 JSON：{"subtasks":[{"id":"t1","description":"..."}]}'
        )
        dec = parse_into(
            await complete(self._provider, self._model, plan_system, goal),
            Decomposition,
        )
        if not dec.subtasks:
            raise ValueError("编排者未产出任何子任务")

        async def _exec(st: Subtask) -> str:
            worker = self._worker_factory()  # 每个子任务独立实例，上下文零污染
            res = await worker(st.description)
            return f"[{st.id}] {st.description}\n{res}"

        results = await sectioning([lambda st=st: _exec(st) for st in dec.subtasks])

        synth_system = "下面是各子任务的执行结果，请综合成对原始任务的完整、连贯回答。"
        return await complete(
            self._provider,
            self._model,
            synth_system,
            f"原始任务：\n{goal}\n\n子任务结果：\n" + "\n\n".join(results),
        )
```

## 5.8 三 Agent 范式：Planner / Generator / Evaluator

把前面模式组合起来，就得到工程中极高胜率的三角色骨架：

```mermaid
flowchart LR
    IN["待审查代码 / 任务"] --> PL["Planner<br/>拆解审查维度清单"]
    PL --> GEN["Generator（Sectioning 并行）<br/>按维度独立产出发现"]
    GEN --> EV["Evaluator<br/>对照清单审核充分性与可操作性"]
    EV -->|不达标 + 反馈（≤ max_rounds）| GEN
    EV -->|达标| OUT["最终结构化报告"]
```

- **Planner** 防止遗漏维度；
- **Generator** 分维度并发深挖，避免单次上下文注意力分散；
- **Evaluator** 独立挑刺把关，避免既当选手又当裁判的自我宽容。

## 5.9 什么时候绝不该上多 Agent？

成熟工程师的价值不在于会套多少模式，而在于知道何时克制。根据业界真实多 Agent 系统经验，单 Agent 消耗的 Token 往往已是普通对话的数倍，多 Agent 协作则可能放大到 **10~15 倍**，同时引入四类典型失败模式：

1. **协调开销反超收益**：上下文序列化、互相等待与综合的时间比单次调用更慢；
2. **错误级联放大**：Planner 拆偏，所有 Worker 都在错误方向上白干；
3. **排障复杂度暴涨**：从排查一条消息轨迹变成排查多条并发交织轨迹；
4. **非确定性乘数效应**：多个随机节点串联，整体回归稳定性下降。

升级复杂度前，请先过这五道自检：

1. 一次精心打磨的 Prompt + 少量检索真的不够吗？
2. 子任务是否真正独立且能从并行/隔离上下文获益？
3. 质量提升是否配得上多出来的 Token 费用与端到端延迟？
4. 是否已经具备基本的 Trace 观测与评估集（M10）来调试它？
5. 如果流程稳定且由业务方高频微调口径，是不是更适合下沉成 **Skill**（M06）而非继续堆 Agent？

## 5.10 五种模式选型速查表

| 维度 | Prompt Chaining | Routing | Parallelization | Evaluator-Optimizer | Orchestrator-Workers |
| --- | --- | --- | --- | --- | --- |
| 解决痛点 | 固定多步骤串行 | 输入种类差异大 | 子任务独立/需共识 | 一次生成质量不够 | 任务结构运行时决定 |
| 控制流 | 静态线性 + Gate | 动态分支 + Fallback | 静态并行 | 有限循环 | 动态分解 + 综合 |
| Token 成本 | 中 | 低~中 | 中（Voting 放大 $N$ 倍） | 高 | 中~高 |
| 升级到 M08 | Pipeline | Swarm / Handoff | 并行 Subagent | Critic / Debate | Orchestrator 多代理 |

## 配套练习：三 Agent Python 代码审查工具

综合运用本章模式，实现一个审查 Python 代码片段的命令行工具：

1. 用 `IntentRouter` 做前置分流：若输入并非代码，走普通问答兜底；
2. **Planner**：用 `complete` + `parse_into` 输出 3~5 个最值得审查的维度（如异步取消安全、资源泄漏、异常处理、类型边界）；
3. **Generator**：用 `sectioning` 对每个维度并行审查并汇总；
4. **Evaluator**：用 `evaluator_optimizer(max_rounds=2)` 检查报告是否遗漏明显缺陷、建议是否具体可落地；
5. **对比实验**：再写一个单次调用版代码审查，用同一段 150 行异步代码对比两者的缺陷检出率、耗时与 Token 消耗，把结论写进 README。

## 本章小结

- **工作流与智能体是连续光谱**：从 `complete` → `Chaining` → `Routing` → `Parallelization` → `Evaluator-Optimizer` → `Orchestrator-Workers` 逐级让渡控制权；
- **结构化并发与隔离工厂是关键工程抓手**：`asyncio.TaskGroup` 保序并行且快速失败，Worker 工厂保证子任务上下文互不污染；
- **默认最简**：永远用评测结果驱动复杂度升级，而不是凭感觉堆砌多 Agent。

## 思考题

1. `IntentRouter` 的分类器自身也会误判。你会如何离线度量分类准确率？除了 `Fallback`，怎样设计低置信度二次确认或纠偏机制？
2. `Orchestrator-Workers` 中各 Worker 上下文完全隔离。如果某两个子任务确实需要共享一个中间结论，直接点对点通信与通过共享结构化黑板（Blackboard）中转各有什么风险？
3. 本章都把工具当黑盒。当 Agent 要接入几十个外部系统、读文件、查数据库时，如何做到低样板定义、协议标准化与纵深安全防护？

## 参考资料

- [Anthropic: Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents)
- [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)
- 课程结构参考自李文周教程：[M05 Agent 设计模式](https://liwenzhou.com/courses/ai-agent/05-agent-design-patterns/)，本文基于 Python 3.12+ 异步原语重写并补充离线单元测试。
