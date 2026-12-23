---
title: "M04 Agent 核心架构：状态机、双循环驱动、事件流、DAG 并行与状态持久化"
description: "从零手写一个最小但完整的 Python 异步 Agent 运行时（Harness）：覆盖状态机建模、ReAct 与 Function Calling 双循环、五道停止预算闸门、错误自愈分级、AsyncIterator 实时事件流、TaskGroup 分层 DAG 调度与 JSON 快照持久化。"
pubDate: 2026-12-22T17:20:00+08:00
tags: ["AI Agent", "Python", "架构设计", "工程实战"]
readingTime: "28 分钟"
featured: true
---

前几讲把基础设施逐一铺齐了：M01 打牢了异步工程与重试传输层，M02 搭起了多平台 Provider 与路由网关，M03 理清了消息角色与上下文预算。但到目前为止，一切仍停留在“一问一答”。

从这一讲开始，模型不再只是回答一个问题，而是在循环中持续观察世界、自主决定下一步行动、并在达成目标或触碰边界时停下。**这个包裹在无状态大模型外面的自主循环与护栏集合，就是 Agent 运行时（Agent Harness）。** 亲手写完这一讲的内核，之后无论你看 LangGraph、PydanticAI 还是 Google ADK，都能一眼看透它们底层在做什么。

## 学习目标

完成这一讲后，你将能够：

1. 用形式化定义与状态机讲清 **Agent 与普通工作流**的本质边界；
2. 建模可 JSON 序列化的 `AgentState` 与 `Tool` / `ToolRegistry` 抽象；
3. 手写 **ReAct** 与 **Function Calling** 两种核心循环，并理解两者的取舍；
4. 用五道预算闸门（步数、Token、截止时间、重复动作、自愈上限）防止循环失控；
5. 建立三类错误分级策略，赋予 Agent 有限度的错误自愈能力；
6. 用异步生成器产出 `AgentEvent` 实时事件流，解耦执行内核与终端/WebSocket/SSE 展示层；
7. 用 Kahn 分层拓扑排序 + `asyncio.TaskGroup` 实现 **Plan-and-Execute** 并行调度；
8. 为 Agent 增加 `StateStore` 检查点持久化，支持会话中断恢复与离线审计。

## 4.1 Agent 是什么：边界与形式化定义

大模型本身是一个**无状态的一次性函数**。当你问“帮我整理昨天会议纪要并发邮件给参会人”时，第 $N$ 步做什么取决于第 $N-1$ 步的真实工具返回，路径无法在编码期写死。在模型外面包一层循环、状态和工具接口，就得到了 Agent：

```text
Agent = LLM（决策器） + Tools（感知与行动） + State（记忆状态） + Loop（自主循环） + Stop（停止条件）
```

五个要素缺一不可：少 LLM 退化成确定性工作流，少 Tools 只能闭门造车，少 State 跨步失忆，少 Loop 退回单次问答，少 Stop 则必然出现死循环与账单爆炸。

```mermaid
flowchart LR
    T["Thinking<br/>喂入 State.messages 决策"] -->|返回 tool_calls| A["Acting<br/>校验护栏并执行工具"]
    A -->|追加 Tool Observation| T
    T -->|无工具调用 / Final Answer| D["Done<br/>输出答案并落盘快照"]
    T -->|触发预算或不可恢复错误| E["Error<br/>优雅终止并记录原因"]
    A -->|重复动作超限 / 取消| E
```

### 工作流 vs Agent：工程选型铁律

判断一个系统是工作流还是 Agent，只问一个问题：**下一步做什么，是由代码写死，还是由模型在运行时决定？**

| 维度 | 确定性工作流 | AI Agent |
| --- | --- | --- |
| 路径决策权 | 代码提前编排固定 | 模型根据观察动态决定 |
| 复现性与调试 | 确定性高，看代码和日志 | 非确定性，看完整轨迹 Trace 与回放 |
| 错误代价容忍 | 适合高合规、计费敏感流程 | 适合可撤销、允许自我纠错的探索任务 |
| 典型场景 | 批量出账、固定清洗管道 | 工单分诊、代码审查、多步研究问答 |

> **核心原则**：能用确定性工作流稳定解决的，绝不强行上 Agent；生产中最常见的形态是**外层确定性工作流 + 局部探索环节嵌入 Agent**。

## 4.2 状态机、工具注册表与 Agent 骨架

为了让 Agent 后续天然支持暂停恢复、人工审批和轨迹审计，第一步就把 `AgentState` 设计为可无损 JSON 序列化的 Pydantic 模型（`src/minicall/agent_core.py`）。

先为 M02 的统一模型补齐工具调用字段：

```python
from __future__ import annotations

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any, Protocol
from pydantic import BaseModel, Field


class Role(StrEnum):
    SYSTEM = "system"
    USER = "user"
    ASSISTANT = "assistant"
    TOOL = "tool"


class ToolDef(BaseModel):
    name: str
    description: str
    parameters: dict[str, Any]


class ToolCall(BaseModel):
    id: str
    name: str
    args: dict[str, Any] = Field(default_factory=dict)


class Message(BaseModel):
    role: Role
    content: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list)
    tool_call_id: str | None = None


class Usage(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens


class Phase(StrEnum):
    THINKING = "thinking"
    ACTING = "acting"
    DONE = "done"
    ERROR = "error"


class AgentState(BaseModel):
    """一次 Agent 运行的完整可序列化快照。"""

    goal: str
    messages: list[Message] = Field(default_factory=list)
    step: int = 0
    phase: Phase = Phase.THINKING
    answer: str = ""
    usage: Usage = Field(default_factory=Usage)
    action_counts: dict[str, int] = Field(default_factory=dict)
    started_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    metadata: dict[str, str] = Field(default_factory=dict)
```

> **看透本质**：Agent 的“短期记忆”其实就是不断追加的 `state.messages`。模型本身不存状态，它每一轮之所以知道前面做过什么，全靠运行时把包含 `tool_calls` 与 `Role.TOOL` 的完整历史重新送回去。

再定义最小 `Tool` 协议与按名称稳定排序的 `ToolRegistry`（排序稳定不仅利于单测，还能保证每轮发给模型的 `tools` 顺序不变，从而保护 M03 讲过的 **Prompt Caching 前缀命中率**！）：

```python
class Tool(Protocol):
    @property
    def name(self) -> str: ...
    @property
    def description(self) -> str: ...
    @property
    def parameters(self) -> dict[str, Any]: ...
    async def call(self, args: dict[str, Any]) -> str: ...


class ToolRegistry:
    def __init__(self, *tools: Tool) -> None:
        self._tools: dict[str, Tool] = {t.name: t for t in tools}

    def get(self, name: str) -> Tool | None:
        return self._tools.get(name)

    def all(self) -> list[Tool]:
        return [self._tools[k] for k in sorted(self._tools)]

    def tool_defs(self) -> list[ToolDef]:
        return [
            ToolDef(name=t.name, description=t.description, parameters=t.parameters)
            for t in self.all()
        ]
```

## 4.3 工具调用双范式：ReAct vs Function Calling

模型自己永远不会真的执行本地函数——它只产出「调用意图」，由运行时真正执行工具并回填观察文本。

```mermaid
flowchart TB
    subgraph R["ReAct（纯文本协议兜底）"]
        R1["Prompt 约定 Thought / Action / Action Input"] --> R2["传 stop=['Observation:'] 防止模型自编结果"]
        R2 --> R3["parse_react() 解析文本并执行工具"]
    end
    subgraph F["Function Calling（生产首选）"]
        F1["API 原生传入 tools JSON Schema"] --> F2["模型返回结构化 tool_calls（含 call_id）"]
        F2 --> F3["直接按结构执行并回填 Role.TOOL"]
    end
```

- **优先用 Function Calling**：结构化字段解析稳健、天然支持一轮并发调用多个工具；
- **保留 ReAct 作为兜底**：面对部分本地开源小模型或未开放 Tool Use 的推理接口时，通过 `provider.capabilities.tools` 自动回退到 ReAct。

## 4.4 停止条件与五道预算闸门

没有任何停止条件的 `while True` 循环，一旦遇到工具报错或模型钻牛角尖，几分钟就能把账号额度烧穿。生产级 Agent 必须默认挂载五道硬闸门：

```python
from dataclasses import dataclass
from datetime import UTC, datetime
import json


@dataclass(frozen=True, slots=True)
class AgentBudget:
    max_steps: int = 10            # 防止无限推理轮次
    max_tokens: int = 12_000       # 防止单次任务账单失控
    deadline: datetime | None = None  # 截止时刻，防止慢工具长挂
    max_same_action: int = 3       # 防止同一工具+同一参数原地打转
    max_heal_attempts: int = 3     # 防止格式解析失败后无限自愈

    def exceeded(self, state: AgentState) -> tuple[bool, str]:
        if self.max_steps > 0 and state.step >= self.max_steps:
            return True, f"达到最大步数 {self.max_steps}"
        if self.max_tokens > 0 and state.usage.total_tokens >= self.max_tokens:
            return True, f"达到 Token 预算 {self.max_tokens}"
        if self.deadline is not None and datetime.now(UTC) > self.deadline:
            return True, "达到运行截止时间"
        return False, ""


def action_signature(name: str, args: dict[str, Any]) -> str:
    """用 key 排序后的规范 JSON 生成动作指纹，识别重复调用。"""
    return f"{name}:{json.dumps(args, ensure_ascii=False, sort_keys=True)}"
```

## 4.5 错误自愈分级策略

出错在 Agent 运行中是常态，运行时必须把错误清清楚楚分成三类：

| 错误类型 | 典型场景 | 正确处理方式 |
| --- | --- | --- |
| **可喂回模型的业务/格式错误** | 工具不存在、参数校验失败、ReAct 格式走偏、查无此订单 | 转为 Observation 文本喂回模型，允许在 `max_heal_attempts` 次数内自主修正 |
| **瞬态基础设施错误** | 网络抖动、上游 429 / 502 / 503 | 在 M01 `RetryTransport` 层静默退避重试，不污染对话历史 |
| **不可恢复错误** | `CancelledError`、`TimeoutError`、401 鉴权失败、预算耗尽 | 立即记录快照并终止循环，绝不继续烧 Token |

## 4.6 `AgentEvent` 实时事件流与双循环实现

一次多步 Agent 任务可能耗时十几秒甚至更久，不能让调用方傻等最终结果。把循环里的关键节点抽象成 `AgentEvent`，通过 **Python 异步生成器 `run_stream(goal) -> AsyncIterator[AgentEvent]`** 实时推给终端、WebSocket 或 SSE 接口：

```python
class EventType(StrEnum):
    THOUGHT = "thought"
    TOOL_CALL = "tool_call"
    TOOL_RESULT = "tool_result"
    ANSWER_DELTA = "answer_delta"
    ERROR = "error"
    DONE = "done"


class AgentEvent(BaseModel):
    type: EventType
    text: str = ""
    tool: str = ""
    args: str = ""
    step: int = 0
```

下面给出同时支持 **Function Calling 主循环** 与 **ReAct 兜底循环** 的完整 `Agent` 内核（已内置五道预算检查、三类错误分级与每步 Checkpoint）：

```python
@dataclass(frozen=True, slots=True)
class ReActStep:
    thought: str = ""
    action: str = ""
    action_input: str = ""
    final_answer: str = ""


def parse_react(text: str) -> ReActStep:
    thought = action = action_input = final_answer = ""
    for raw_line in text.replace("\r\n", "\n").splitlines():
        line = raw_line.strip()
        if line.startswith("Final Answer:"):
            final_answer = line.removeprefix("Final Answer:").strip()
        elif line.startswith("Thought:"):
            thought = line.removeprefix("Thought:").strip()
        elif line.startswith("Action:"):
            action = line.removeprefix("Action:").strip()
        elif line.startswith("Action Input:"):
            action_input = line.removeprefix("Action Input:").strip()

    if final_answer:
        return ReActStep(thought=thought, final_answer=final_answer)
    if not action or not action_input:
        raise ValueError("ReAct 解析失败：未找到 Action / Action Input")
    return ReActStep(thought=thought, action=action, action_input=action_input)


class Agent:
    def __init__(
        self,
        provider: AgentProvider,
        model: str,
        registry: ToolRegistry | None = None,
        *,
        system_prompt: str = "你是一个命令行 AI 助手。需要真实计算或查询当前时间时，请调用工具。",
        budget: AgentBudget | None = None,
        store: StateStore | None = None,
        session_id: str = "",
    ) -> None:
        self._provider = provider
        self._model = model
        self._tools = registry or ToolRegistry()
        self._system_prompt = system_prompt
        self._budget = budget or AgentBudget()
        self._store = store
        self._session_id = session_id.strip()

    async def _call_tool(self, name: str, args: dict[str, Any]) -> str:
        tool = self._tools.get(name)
        if tool is None:
            return f"错误：工具 {name!r} 不存在"
        try:
            return await tool.call(args)
        except (asyncio.CancelledError, TimeoutError):
            raise
        except Exception as exc:
            return f"错误：工具 {name} 执行失败: {exc}"

    async def run_stream(self, goal: str) -> AsyncIterator[AgentEvent]:
        """根据 Provider 能力自动选择 Function Calling 或 ReAct 驱动循环。"""
        state = await self._initial_state(goal)
        if self._provider.capabilities.tools:
            async for ev in self._run_function_calling(state):
                yield ev
        else:
            async for ev in self._run_react(state):
                yield ev

    async def _run_function_calling(self, state: AgentState) -> AsyncIterator[AgentEvent]:
        while True:
            exceeded, reason = self._budget.exceeded(state)
            if exceeded:
                state.phase = Phase.ERROR
                await self._checkpoint(state)
                yield AgentEvent(type=EventType.ERROR, text=f"提前终止：{reason}", step=state.step)
                return

            try:
                resp = await self._provider.chat(
                    ChatRequest(
                        model=self._model,
                        messages=state.messages,
                        tools=self._tools.tool_defs(),
                    )
                )
            except (asyncio.CancelledError, TimeoutError):
                state.phase = Phase.ERROR
                await self._checkpoint(state)
                raise
            except Exception as exc:
                state.phase = Phase.ERROR
                await self._checkpoint(state)
                yield AgentEvent(type=EventType.ERROR, text=str(exc), step=state.step)
                return

            state.step += 1
            state.usage.input_tokens += resp.input_tokens
            state.usage.output_tokens += resp.output_tokens

            # 无工具调用 → 产出最终答案并进入 Done
            if not resp.tool_calls:
                answer = resp.content.strip()
                if not answer:
                    state.phase = Phase.ERROR
                    await self._checkpoint(state)
                    yield AgentEvent(type=EventType.ERROR, text="模型返回空响应", step=state.step)
                    return
                state.phase = Phase.DONE
                state.answer = answer
                state.messages.append(Message(role=Role.ASSISTANT, content=answer))
                await self._checkpoint(state)
                yield AgentEvent(type=EventType.ANSWER_DELTA, text=answer, step=state.step)
                yield AgentEvent(type=EventType.DONE, step=state.step)
                return

            state.phase = Phase.ACTING
            if resp.content.strip():
                yield AgentEvent(type=EventType.THOUGHT, text=resp.content.strip(), step=state.step)
            state.messages.append(
                Message(role=Role.ASSISTANT, content=resp.content, tool_calls=resp.tool_calls)
            )

            for call in resp.tool_calls:
                sig = action_signature(call.name, call.args)
                state.action_counts[sig] = state.action_counts.get(sig, 0) + 1
                if self._budget.max_same_action > 0 and state.action_counts[sig] > self._budget.max_same_action:
                    state.phase = Phase.ERROR
                    await self._checkpoint(state)
                    yield AgentEvent(type=EventType.ERROR, text=f"重复动作过多：{sig}", step=state.step)
                    return

                yield AgentEvent(
                    type=EventType.TOOL_CALL,
                    tool=call.name,
                    args=json.dumps(call.args, ensure_ascii=False),
                    step=state.step,
                )
                obs = await self._call_tool(call.name, call.args)
                yield AgentEvent(type=EventType.TOOL_RESULT, tool=call.name, text=obs, step=state.step)
                state.messages.append(
                    Message(role=Role.TOOL, tool_call_id=call.id, content=obs)
                )

            state.phase = Phase.THINKING
            await self._checkpoint(state)
```

在 ReAct 循环中只需两处差异：请求传入 `stop=["Observation:"]` 防止模型自己编造观察结果；当 `parse_react` 抛 `ValueError` 时递增 `heal_attempts`，未超 `max_heal_attempts` 则把报错作为 `Observation: 错误：...` 喂回模型尝试自愈。

消费侧只需一个干净的 `async for`：

```python
async with aclosing(agent.run_stream(goal)) as stream:
    async for ev in stream:
        match ev.type:
            case EventType.THOUGHT:
                print(f"\n[思考] {ev.text}")
            case EventType.TOOL_CALL:
                print(f"[调用工具] {ev.tool}({ev.args})")
            case EventType.TOOL_RESULT:
                print(f"[工具结果] {ev.text}")
            case EventType.ANSWER_DELTA:
                print(ev.text)
            case EventType.ERROR:
                print(f"[错误] {ev.text}", file=sys.stderr)
            case EventType.DONE:
                print("[完成]")
```

## 4.7 Plan-and-Execute：Kahn 拓扑分层与 `TaskGroup` 并行

ReAct 和 Function Calling 都是“走一步看一步”，步骤多时延迟线性叠加，且原本可以同时查的多个独立动作会被迫串行。**Plan-and-Execute** 把「一次性规划」和「并发执行」拆开：先让模型输出带依赖声明的任务 DAG，再由代码按拓扑层并发执行。

```mermaid
flowchart LR
    subgraph L1["第 1 层（并发执行）"]
        T1["t1: 查天气"]
        T2["t2: 查航班"]
    end
    subgraph L2["第 2 层（等待前置就绪）"]
        T3["t3: 生成行程建议"]
    end
    T1 --> T3
    T2 --> T3
```

借助 Python 3.11+ 原生结构化并发原语 **`asyncio.TaskGroup`**，我们不再需要手动拼接锁、`WaitGroup` 和取消信号——同层任意任务抛异常时，`TaskGroup` 会自动取消本层其余在途任务并安全回收：

```python
class PlanTask(BaseModel):
    id: str
    tool: str
    args: dict[str, Any] = Field(default_factory=dict)
    depends_on: list[str] = Field(default_factory=list)


class ExecutionPlan(BaseModel):
    tasks: list[PlanTask]


def topo_levels(plan: ExecutionPlan) -> list[list[str]]:
    """Kahn 分层拓扑排序：自动校验空 ID、重复 ID、缺失依赖与循环依赖。"""
    exists: set[str] = set()
    for task in plan.tasks:
        tid = task.id.strip()
        if not tid:
            raise ValueError("任务 ID 不能为空")
        if tid in exists:
            raise ValueError(f"任务 ID {tid!r} 重复")
        exists.add(tid)

    indeg = {t.id.strip(): 0 for t in plan.tasks}
    dependents: dict[str, list[str]] = {t.id.strip(): [] for t in plan.tasks}

    for task in plan.tasks:
        tid = task.id.strip()
        for raw_dep in task.depends_on:
            dep = raw_dep.strip()
            if dep not in exists:
                raise ValueError(f"任务 {tid!r} 依赖了不存在的任务 {dep!r}")
            indeg[tid] += 1
            dependents[dep].append(tid)

    current = sorted(tid for tid, deg in indeg.items() if deg == 0)
    levels: list[list[str]] = []
    done = 0

    while current:
        levels.append(current)
        done += len(current)
        next_level: list[str] = []
        for tid in current:
            for dep_tid in dependents[tid]:
                indeg[dep_tid] -= 1
                if indeg[dep_tid] == 0:
                    next_level.append(dep_tid)
        current = sorted(next_level)

    if done != len(indeg):
        raise ValueError("计划存在循环依赖，无法执行")
    return levels


async def execute_plan(plan: ExecutionPlan, registry: ToolRegistry) -> dict[str, str]:
    """按拓扑层推进，层内并发；任一失败自动取消本层其余协程。"""
    levels = topo_levels(plan)
    by_id = {t.id.strip(): t for t in plan.tasks}
    results: dict[str, str] = {}

    async def _run_one(task: PlanTask) -> None:
        tool = registry.get(task.tool)
        if tool is None:
            raise ValueError(f"工具 {task.tool!r} 不存在")
        results[task.id.strip()] = await tool.call(task.args)

    for level in levels:
        async with asyncio.TaskGroup() as tg:
            for tid in level:
                tg.create_task(_run_one(by_id[tid]))

    return results
```

## 4.8 状态持久化与检查点恢复

为了支持**进程重启续跑、人工审批长暂停、线上 Bad Case 离线重放**，定义一个极简 `StateStore` 协议并提供本地 JSON 文件实现（生产中可无缝替换为 Postgres / Redis）：

```python
from pathlib import Path
from typing import Protocol


class StateStore(Protocol):
    async def save(self, session_id: str, state: AgentState) -> None: ...
    async def load(self, session_id: str) -> AgentState | None: ...


class FileStateStore:
    def __init__(self, directory: str | Path) -> None:
        self._dir = Path(directory)

    def _path(self, session_id: str) -> Path:
        # 仅取文件名防路径穿越（如 "../secret"）
        safe_name = Path(session_id).name
        if not safe_name or safe_name in (".", ".."):
            safe_name = "default"
        return self._dir / f"{safe_name}.json"

    async def save(self, session_id: str, state: AgentState) -> None:
        self._dir.mkdir(parents=True, exist_ok=True)
        self._path(session_id).write_text(
            state.model_dump_json(indent=2), encoding="utf-8"
        )

    async def load(self, session_id: str) -> AgentState | None:
        path = self._path(session_id)
        if not path.exists():
            return None
        return AgentState.model_validate_json(path.read_text(encoding="utf-8"))


def drop_empty_assistant_messages(messages: list[Message]) -> list[Message]:
    """清理空的 assistant 幽灵消息，避免后续恢复会话时被上游 API 拒收。"""
    return [
        m
        for m in messages
        if not (m.role == Role.ASSISTANT and not m.content.strip() and not m.tool_calls)
    ]
```

每轮循环结束调用 `await self._checkpoint(state)` 落盘；下次带同一 `session_id` 启动时加载历史 `State`，先执行 `drop_empty_assistant_messages` 清洗，再追加新的用户消息，即可无缝续接上下文。

## 配套练习：命令行 AI 助手 `assistant`

把本章零件拼成一个支持工具调用、实时事件流与会话存档的交互式 CLI：

1. 实现两个 `Tool`：`calculator`（安全求值算术表达式，禁止直接裸用 `eval`，用 `ast.parse` 白名单求值）和 `now`（返回当前 ISO 时间）；
2. 使用 `Agent.run_stream()` 实时打印思考、工具调用、工具结果与最终回答；
3. 支持 `--session <id>` 接入 `FileStateStore`，退出后重新打开可接着聊；
4. 用一个薄封装 `RouterProvider` 把 M02 的 `ModelRouter` 适配成 `AgentProvider` 协议（忽略 `chat` 返回的第二项 `provider_name` 即可）；
5. 编写离线 `pytest` 测试：覆盖 Function Calling 完整闭环、ReAct 格式错误自愈、重复动作超限中断、Kahn 拓扑排序循环/缺失依赖检测与 `FileStateStore` 存档恢复。

## 本章小结

| 核心组件 | 工程职责 |
| --- | --- |
| `AgentState` + 状态机 | 把多步推理建模为 `Thinking → Acting → Done / Error` 的可序列化快照 |
| Function Calling / ReAct | 结构化工具调用优先，纯文本 ReAct 兜底 |
| `AgentBudget` 五道闸门 | 步数、Token、截止时间、重复动作与自愈上限，默认防失控 |
| `AgentEvent` 异步事件流 | 用 `AsyncIterator` 解耦运行时内核与前端展示方式 |
| `topo_levels` + `TaskGroup` | Kahn 拓扑分层 + 结构化并发实现 Plan-and-Execute |
| `StateStore` 检查点 | 支撑中断续跑、人工介入暂停与离线回放审计 |

## 思考题

1. 当前 `AgentState.messages` 会随轮次线性膨胀。如果一个排查任务跑了 30 步，哪些工具观察结果应该被压缩或外置，哪些关键决策必须永久保留？
2. 如何将 Plan-and-Execute 与 ReAct 混合：外层先规划大阶段 DAG，每个复杂节点内部再用受预算约束的小 ReAct 循环完成局部探索？
3. 当模型即将调用高风险工具（如 `refund_order`）需要人工审批时，结合 `StateStore`，你会新增哪一个 `Phase` 状态（如 `Phase.AWAITING_APPROVAL`）来挂起并在数小时后恢复？

## 参考资料

- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al.)](https://arxiv.org/abs/2210.03629)
- [Anthropic: Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents)
- [Python 官方文档：`asyncio.TaskGroup` 结构化并发](https://docs.python.org/3/library/asyncio-task.html#task-groups)
- 课程结构参考自李文周教程：[M04 Agent 核心架构](https://liwenzhou.com/courses/ai-agent/04-agent-core/)，本文基于 Python 3.12+ 异步生产栈重构并补齐离线单元测试。
