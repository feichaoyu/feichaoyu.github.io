---
title: "M08 多智能体系统：异步消息总线与五种协作拓扑实战"
description: "从单进程编排迈向并发多智能体协作：用 asyncio.Queue 实现解耦的 MessageBus，手写 Supervisor、Orchestrator + 隔离 Subagent、异步流水线 Pipeline、Multi-Agent Debate 与 Swarm 五种主流拓扑，并剖析 Token 成本、背压与选型边界。"
pubDate: 2026-12-22T18:00:00+08:00
tags: ["AI Agent", "Python", "多智能体", "并发架构"]
readingTime: "24 分钟"
featured: true
---

M05 讨论了单个 Agent 或单主流程内的五种编排模式。当业务复杂到出现**上下文容量撞墙、几十个工具相互干扰、角色规则冲突、缺少独立复核或存在天然并行研究路径**时，就需要让多个拥有独立上下文与独立决策循环的 Agent 协同作战——这就是多智能体系统（Multi-Agent System）。

这一讲基于 Python `asyncio` 原生并发与队列机制，先实现解耦的 `MessageBus`，再逐一落地 **Supervisor、Orchestrator + 隔离 Subagent、异步 Pipeline、Multi-Agent Debate、Swarm** 五种主流拓扑，并明确每一种拓扑的工程代价与止损边界。

## 学习目标

完成这一讲后，你将能够：

1. 区分 M05 单主流程编排与多智能体系统的三项特征（独立性、并发性、消息通信）；
2. 用 `asyncio.Queue` 实现支持定向发信、广播与背压超时的 `MessageBus`；
3. 从通信、状态、协调与容错四个维度剖析五种协作拓扑并完成 Python 异步实现；
4. 理解「上下文隔离 + 浓缩结论返回」为何是隔离 Subagent 成为当前主流架构的根本原因；
5. 识别死锁、背压、协调风暴与错误跨体放大等多智能体特有失败模式。

## 8.1 通信基石：`MessageBus`

让 Agent A 直接持有 Agent B 的对象引用会导致强耦合。引入异步消息总线（`src/minicall/mas.py`），每个 Agent 只订阅自己的收件箱 `asyncio.Queue`，按名字定向发信或广播，并借助有界队列 `maxsize` 与超时处理慢消费者背压：

```python
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True, slots=True)
class BusMessage:
    sender: str
    recipient: str  # "" 或 "*" 表示广播给除发送者外的全部成员
    content: str
    meta: dict[str, Any] = field(default_factory=dict)


class MessageBus:
    """基于 asyncio.Queue 的异步多 Agent 消息总线，支持背压与优雅关闭。"""

    def __init__(self, maxsize: int = 32) -> None:
        self._inboxes: dict[str, asyncio.Queue[BusMessage | None]] = {}
        self._maxsize = maxsize

    def subscribe(self, name: str) -> asyncio.Queue[BusMessage | None]:
        q: asyncio.Queue[BusMessage | None] = asyncio.Queue(maxsize=self._maxsize)
        self._inboxes[name] = q
        return q

    async def publish(self, msg: BusMessage, *, timeout: float | None = None) -> None:
        # 先拷贝目标列表，避免发信阻塞期间阻塞动态订阅/关闭
        if msg.recipient and msg.recipient != "*":
            targets = [self._inboxes[msg.recipient]]
        else:
            targets = [q for name, q in list(self._inboxes.items()) if name != msg.sender]

        for q in targets:
            if timeout is not None:
                async with asyncio.timeout(timeout):
                    await q.put(msg)
            else:
                await q.put(msg)

    async def close(self) -> None:
        for q in list(self._inboxes.values()):
            await q.put(None)  # 投递哨兵通知消费者退出
        self._inboxes.clear()
```

## 8.2 五种主流协作拓扑全景

```mermaid
flowchart TB
    subgraph S1["1. Supervisor（中心化动态）"]
        SUP["主管"] --> W1["成员 A"]
        SUP --> W2["成员 B"]
    end
    subgraph S2["2. 隔离 Subagent（混合并发）"]
        ORCH["编排者"] --> SUB1["子代理 1<br/>仅交回浓缩结论"]
        ORCH --> SUB2["子代理 2<br/>仅交回浓缩结论"]
    end
    subgraph S3["3. Pipeline（静态数据流）"]
        P1["分类"] --> P2["检索"] --> P3["起草"] --> P4["质检"]
    end
    subgraph S4["4. Debate / Swarm（去中心化）"]
        D1["专家 A"] <--> D2["专家 B"]
        D2 --> J["评审定稿 / 接力终结"]
    end
```

| 维度 | Supervisor | Orchestrator + 隔离子代理 | Pipeline | Debate | Swarm |
| --- | --- | --- | --- | --- | --- |
| 控制流 | 中心化动态 | 顶层动态 + 子任务并行 | 静态线性 | 去中心化多轮 | 去中心化转交 |
| 状态共享 | 主管见全局 | **子代理隔离，只交结论** | 上游传下游 | 全共享互评 | 转交时打包 |
| 延迟与吞吐 | 串行 + 主管开销 | 并行最快 | 高吞吐批处理 | 多轮最慢 | 串行接力 |
| 典型场景 | 客服经理调度专家 | Deep Research / 复杂排查 | 批量文档审核 | 高风险方案复核 | 角色清晰接力 |

## 8.3 拓扑一：Supervisor（主管中心调度）

主管不干具体活，每轮读取全局进展后以结构化 JSON 决定派给哪位成员或输出 `FINISH`，强制受 `max_turns` 约束：

```python
from collections.abc import Awaitable, Callable
from pydantic import BaseModel
from minicall.agent_core import AgentProvider
from minicall.llm.types import parse_into
from minicall.patterns import complete


class SupervisorDecision(BaseModel):
    next: str  # 成员名或 "FINISH"
    reason: str = ""


class Supervisor:
    def __init__(
        self,
        provider: AgentProvider,
        model: str,
        workers: dict[str, Callable[[str], Awaitable[str]]],
        max_turns: int = 6,
    ) -> None:
        self._provider = provider
        self._model = model
        self._workers = dict(workers)
        self._max_turns = max_turns

    async def run(self, task: str) -> str:
        progress_parts: list[str] = []
        names = ", ".join(sorted(self._workers))

        for _ in range(self._max_turns):
            progress = "\n\n".join(progress_parts)
            sys_prompt = (
                f"你是团队主管。可调度成员：{names}。决定下一步由谁执行，"
                '完成则输出 FINISH。严格只输出 JSON：{"next":"成员名或FINISH","reason":"理由"}'
            )
            raw = await complete(
                self._provider, self._model, sys_prompt, f"任务：{task}\n\n当前进展：\n{progress}"
            )
            decision = parse_into(raw, SupervisorDecision)
            if decision.next == "FINISH":
                return progress
            worker = self._workers.get(decision.next)
            if worker is None:
                raise ValueError(f"主管选择了不存在的成员: {decision.next!r}")
            res = await worker(f"{task}\n\n已有进展：\n{progress}")
            progress_parts.append(f"【{decision.next}】\n{res}")

        raise RuntimeError(f"达到最大调度轮次 {self._max_turns} 仍未 FINISH")
```

## 8.4 拓扑二：Orchestrator + 隔离 Subagent

这是 Anthropic、OpenAI 与 LangChain 实战中最核心的高阶模式：**每个子代理都在全新隔离的上下文里跑完十几步工具探索，但只把几百字的浓缩结论交回主编排者**，彻底避免主上下文被子任务过程日志撑爆：

```python
from minicall.patterns import sectioning


class _RoleSubtask(BaseModel):
    role: str
    task: str


class _RolePlan(BaseModel):
    subtasks: list[_RoleSubtask]


class IsolatedOrchestrator:
    def __init__(
        self,
        provider: AgentProvider,
        model: str,
        subagent_factory: Callable[[str], Callable[[str], Awaitable[str]]],
    ) -> None:
        self._provider = provider
        self._model = model
        self._factory = subagent_factory

    async def run(self, goal: str) -> str:
        sys_prompt = (
            "你是编排者。把任务拆成可独立并行的子任务并指派角色，"
            '严格只输出 JSON：{"subtasks":[{"role":"...","task":"..."}]}'
        )
        plan = parse_into(await complete(self._provider, self._model, sys_prompt, goal), _RolePlan)

        async def _exec(st: _RoleSubtask) -> str:
            sub = self._factory(st.role)  # 每次创建全新、上下文完全隔离的子代理
            conclusion = await sub(st.task)
            return f"【{st.role} 结论】{conclusion}"

        summaries = await sectioning([lambda st=st: _exec(st) for st in plan.subtasks])
        return await complete(
            self._provider,
            self._model,
            "下面是各子代理的浓缩结论，请综合为对原始目标的完整回答。",
            f"目标：{goal}\n\n各子代理结论：\n" + "\n\n".join(summaries),
        )
```

## 8.5 拓扑三：异步队列流水线（Pipeline）

面对批量工单或文档处理（`分类 → 检索 → 起草 → 质检`），用 `asyncio.Queue` + `TaskGroup` 构建可独立调节并发度且自带背压的扇出/扇入流水线阶段：

```python
async def run_pipeline_stage[I, O](
    in_q: asyncio.Queue[I | None],
    out_q: asyncio.Queue[O | None],
    workers: int,
    fn: Callable[[I], Awaitable[O]],
) -> None:
    """扇出/扇入流水线阶段：多协程并发消费 in_q，全部完成后向下游投递哨兵 None。"""

    async def _worker() -> None:
        while True:
            item = await in_q.get()
            if item is None:
                await in_q.put(None)  # 传递哨兵唤醒同阶段其余 worker 退出
                return
            await out_q.put(await fn(item))

    async with asyncio.TaskGroup() as tg:
        for _ in range(workers):
            tg.create_task(_worker())
    await out_q.put(None)
```

## 8.6 拓扑四：Multi-Agent Debate（多方辩论）

高风险架构或合规决策可以引入多视角辩论：每轮先拍下上一轮观点的不可变快照，所有辩手并发看到对手论点并修订自己的立场，最后由独立 `judge_debate` 定稿：

```python
from collections.abc import Sequence


@dataclass(frozen=True, slots=True)
class Debater:
    name: str
    provider: AgentProvider
    model: str
    persona: str


async def run_debate(
    debaters: Sequence[Debater], question: str, rounds: int = 2
) -> dict[str, str]:
    answers: dict[str, str] = {}
    for _ in range(rounds):
        prev = dict(answers)  # 拍下本轮开始快照，同轮并发辩手视角一致

        async def _turn(d: Debater) -> tuple[str, str]:
            if not prev:
                prompt = f"问题：{question}\n请给出你的立场和理由。"
            else:
                others = "\n".join(f"- {k}：{v}" for k, v in prev.items() if k != d.name)
                prompt = f"问题：{question}\n\n其他成员上一轮观点：\n{others}\n\n请批判性参考并修订回答。"
            return d.name, await complete(d.provider, d.model, d.persona, prompt)

        for name, ans in await asyncio.gather(*(_turn(d) for d in debaters)):
            answers[name] = ans
    return answers


async def judge_debate(
    provider: AgentProvider, model: str, question: str, answers: dict[str, str]
) -> str:
    body = "\n\n".join(f"【{k}】{v}" for k, v in answers.items())
    return await complete(
        provider,
        model,
        "你是独立评审。请综合各位专家的最终观点，给出平衡、准确的定稿。",
        f"问题：{question}\n\n各方回答：\n{body}",
    )
```

## 8.7 拓扑五：Swarm（去中心化控制权转交）

没有中心主管，当前 Agent 处理完后直接决定是输出答案，还是把上下文接力 `handoff_to` 给下一个专家；必须设置 `max_hops` 防止 `A → B → A` 乒乓死循环：

```python
@dataclass(frozen=True, slots=True)
class SwarmResult:
    answer: str = ""
    handoff_to: str = ""


class Swarm:
    def __init__(
        self,
        agents: dict[str, Callable[[str], Awaitable[SwarmResult]]],
        max_hops: int = 6,
    ) -> None:
        self._agents = dict(agents)
        self._max_hops = max_hops

    async def run(self, start: str, user_input: str) -> str:
        cur, payload = start, user_input
        for _ in range(self._max_hops):
            handler = self._agents.get(cur)
            if handler is None:
                raise ValueError(f"不存在的 Agent: {cur!r}")
            res = await handler(payload)
            if not res.handoff_to:
                return res.answer
            if res.answer:
                payload = f"{payload}\n\n[{cur} 处理记录]：{res.answer}"
            cur = res.handoff_to
        raise RuntimeError(f"Swarm 转交超过最大跳数 {self._max_hops}")
```

## 8.8 选型顺序与工程代价

按由轻到重筛选拓扑：

1. **固定多阶段批处理** → `Pipeline`（最省、吞吐最高）；
2. **可拆独立研究子任务且怕上下文污染** → `Orchestrator + 隔离子代理`；
3. **路径高度动态需灵活调度** → `Supervisor`；
4. **高风险决策需多方互相挑刺** → `Debate`（注意调用次数 = 辩手数 × 轮数 + 评审）；
5. **职责边界清晰的分诊接力** → `Swarm`。

始终警惕五大失败面：**死锁与背压、广播协调风暴、跨轨迹调试困难、错误跨体放大、缺少硬跳数上限**。

## 配套练习：`debate` 多智能体架构辩论器

1. 围绕一个真实权衡题（如“初创团队是否应该一开始就上微服务”），配置“务实派”“谨慎派”“数据派”三位 `Debater`；
2. 跑 2~3 轮 `run_debate` 并打印每轮立场演变，再交由 `judge_debate` 定稿；
3. 接入 M02 `CostAccumulator` 统计总 Token 与成本，并与“单次调用直接回答”做盲评对比，记录何时值得为辩论买单。

## 本章小结

- `MessageBus` 用异步队列解耦 Agent 间通信并通过有界队列控制背压；
- **隔离 Subagent + 浓缩结论**是平衡信息共享与上下文膨胀的最佳实践；
- 多智能体绝不是默认更优解：先验证单 Agent 确实触及上下文/工具/角色天花板，再升级拓扑。

## 思考题

1. 本章手写了主管循环、流水线和辩论调度。如果改用声明式图编排框架（如 M11 的 LangGraph），哪些样板调度代码可以被框架接管？
2. 本章所有 Agent 运行在同一进程内。如果多个 Agent 分属不同团队、用不同语言编写、部署在不同服务上，该如何跨网络互联？（见 M12 A2A 协议）
3. 多智能体一旦出错，日志分散在多条并发轨迹里。必须记录哪些关联字段，才能把整棵调用树串起来复盘？（见 M10 OpenTelemetry 埋点）

## 参考资料

- [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)
- [OpenAI: Orchestration and Handoffs](https://openai.github.io/openai-agents-python/handoffs/)
- [LangGraph Multi-Agent Concepts](https://langchain-ai.github.io/langgraph/concepts/multi_agent/)
- 课程结构参考自李文周教程：[M08 多智能体系统](https://liwenzhou.com/courses/ai-agent/08-multi-agent/)，本文基于 Python `asyncio` 原生并发与队列体系重写并完成离线单元测试。
