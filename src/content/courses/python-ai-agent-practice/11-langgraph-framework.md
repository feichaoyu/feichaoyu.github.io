---
title: "M11 LangGraph 编排框架：四层架构、状态图循环、人工中断与企业智能客服实战"
description: "将 M01~M10 手写的底层原理无缝映射到 Python 工业级编排框架 LangGraph（对标 Go 生态 Eino）：拆解组件层、声明式 StateGraph 编排层、Checkpointer 与 interrupt() 人工审批恢复、Callback 可观测切面，并从 0 到 1 落盘带权限隔离与两阶段工单确认的企业智能客服。"
pubDate: 2026-12-22T18:30:00+08:00
tags: ["AI Agent", "Python", "LangGraph", "架构设计", "工程实战"]
readingTime: "28 分钟"
featured: true
---

在 M01~M10 知识篇里，我们亲手用原生 Python 异步栈写遍了重试传输层、多模型路由、提示词模板、ReAct / Function Calling 状态机、MCP、混合 RAG、多智能体拓扑、上下文治理、OTel 埋点与纵深安全。

这一讲正式进入框架篇：在 Go 生态里，上述能力通常收束进字节跳动开源的 **Eino**（组件层 + Compose 编排层 + ADK + DevOps）；而在 Python 生态中，与这套四层架构精准同构的工业级标杆是 **LangGraph（配合 `langchain-core` 组件层）**。学习框架的目的不是死背 API，而是把我们已经吃透的底层机制交给成熟引擎接管，从而把精力聚焦在真正的业务规则与权限边界上。

## 学习目标

完成这一讲后，你将能够：

1. 将 M01~M10 手写构件一一映射到 Python 框架的**四层架构**（组件层、编排层、Agent 运行时层、DevOps 观测层）；
2. 使用 `langchain-core` 的标准 `ChatModel`、`ChatPromptTemplate`、`@tool`、`ToolNode` 与 `Retriever` 统一底层接口；
3. 用 `LangGraph` `StateGraph` 声明式编排顺序链、条件分支、并发扇出/扇入与 ReAct 工具循环；
4. 掌握 `Checkpointer` + **`interrupt()` / `Command(resume=...)`**，实现可跨进程重启的人工审批暂停与恢复；
5. 从 0 到 1 落盘一个**企业智能客服助手**（多租户知识检索 + 订单归属权校验 + 工单草稿两阶段确认与幂等提交）。

## 11.1 四层架构总览：手写原理 → 框架映射

```mermaid
flowchart TB
    L1["1. 组件层（langchain-core）<br/>ChatModel · ChatPromptTemplate · Tool · Retriever"] --> L2["2. 编排层（LangGraph StateGraph）<br/>有向图 · 条件边 · 并发分支 · 循环 · Checkpoint"]
    L2 --> L3["3. Agent 范式层<br/>ReAct / Tool Loop · Supervisor · Subgraphs · HITL"]
    DEV["4. DevOps 横切层<br/>Callbacks · OpenTelemetry · LangSmith / Langfuse · Studio"] -.-> L1
    DEV -.-> L2
    DEV -.-> L3
```

| 架构层 | 我们 M01~M10 的手写实现 | Go Eino 对应 | Python LangGraph 对应 |
| --- | --- | --- | --- |
| 组件层 | `Provider` / `PromptTemplate` / `TypedTool` / `HybridRetriever` | `ChatModel` / `ChatTemplate` / `Tool` / `Retriever` | `BaseChatModel` / `ChatPromptTemplate` / `@tool` / `BaseRetriever` |
| 编排层 | `run_chain` / `topo_levels` + `TaskGroup` | `Chain` / `Graph` / `Workflow` | `LCEL` / `StateGraph`（节点 + 条件边 + 并行边） |
| 持久与中断 | `FileStateStore` + `Phase` 快照 | `Interrupt` / `Checkpoint` / `Resume` | `Checkpointer` + `interrupt()` / `Command(resume=...)` |
| 横切观测 | `trace_model_call` / `AgentEvent` | `Callback` + Eino Dev | `BaseCallbackHandler` / `astream_events` / OTel |

> **克制使用原则**：单次摘要只调 `ChatModel`；固定流水线用 `LCEL` / 简单图；有分支、循环、长暂停审批或持久化恢复需求时，才亮出 `StateGraph` + `Checkpointer`。

## 11.2 组件层：统一模型、模板与工具

安装依赖（使用 OpenAI 兼容端点对接 DeepSeek、Qwen 或 OpenAI）：

```bash
uv add langgraph langchain-core langchain-openai
```

组件层的核心优势是所有原子单元实现统一异步调用协议（`ainvoke` 完整响应、`astream` 增量流式、`abatch` 并发批处理），且 `bind_tools()` 返回新实例不污染原对象：

```python
import os
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(
    api_key=os.environ["LLM_API_KEY"],
    base_url=os.getenv("LLM_BASE_URL", "https://api.deepseek.com"),
    model=os.getenv("LLM_MODEL", "deepseek-chat"),
    temperature=0.2,
)

# 非流式调用
reply = await llm.ainvoke([
    SystemMessage(content="你是 Python 架构助手，回答简洁准确。"),
    HumanMessage(content="用两句话总结声明式图编排的优势。"),
])

# 流式消费
async for chunk in llm.astream([HumanMessage(content="解释 Checkpointer 的作用")]):
    print(chunk.content, end="", flush=True)
```

## 11.3 编排层：`StateGraph` 状态机与循环

回想 M04 我们手写了上百行 `while True` 循环、工具分发与 `StateStore` 检查点；在 LangGraph 中，**状态结构 + 节点函数 + 条件边** 即可清晰声明同一套 Agent 运行时：

```python
from typing import Annotated, TypedDict
from langchain_core.messages import AnyMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition


class AgentGraphState(TypedDict):
    # Reducer：每个节点只返回增量消息，框架自动安全追加到历史
    messages: Annotated[list[AnyMessage], add_messages]
    customer_id: str


@tool
def search_policy(query: str) -> str:
    """检索公司退换货与售后政策知识库。"""
    return "[来源: refund-policy.md] 耳机类商品拆封后非质量问题不支持七天无理由退货。"


tools = [search_policy]
llm_with_tools = llm.bind_tools(tools)


async def call_model(state: AgentGraphState) -> dict:
    response = await llm_with_tools.ainvoke(state["messages"])
    return {"messages": [response]}


builder = StateGraph(AgentGraphState)
builder.add_node("agent", call_model)
builder.add_node("tools", ToolNode(tools))

builder.add_edge(START, "agent")
# 条件边：有 tool_calls 路由到 tools 节点，否则直达 END
builder.add_conditional_edges("agent", tools_condition)
builder.add_edge("tools", "agent")

# 接入 Checkpointer：每经过一个节点自动落盘快照（生产可换 AsyncPostgresSaver）
app = builder.compile(checkpointer=MemorySaver())
```

对比 M04 的手写循环，框架为我们接管了四件繁琐的事：

1. **Reducer 状态合并**：`add_messages` 自动维护消息列表与去重更新；
2. **统一流式事件**：`app.astream_events(input, version="v2")` 天然暴露每个节点的思考、工具入参、流式 Token 和结束事件；
3. **原生循环上限**：通过 `config={"recursion_limit": 12}` 内置防死循环步数闸门；
4. **原生快照回溯**：配合 `thread_id`，任意步骤都支持断点续跑与时间旅行重放。

## 11.4 Human-in-the-Loop：`interrupt()` 与 `Command(resume=...)`

M04 和 M06 反复强调：**创建工单、退款、删除数据这类有副作用的动作，绝不能由模型擅自提交。** 借助 LangGraph 的 `interrupt()`，节点可以在执行副作用前优雅挂起，把完整 `State` 持久化到数据库，等数分钟甚至数小时后用户在 UI 点击确认，再携带确认信号从断点无缝恢复：

```python
from langgraph.types import Command, interrupt


async def submit_ticket_node(state: AgentGraphState) -> dict:
    # 1. 挂起执行并将待审批草稿返回给调用方，此时状态已自动写入 Checkpointer
    approved: bool = interrupt({
        "action": "confirm_ticket",
        "message": "请确认是否提交人工客服工单？",
    })
    # 2. 只有收到 resume=True 后才会继续执行下方代码
    if not approved:
        return {"messages": [SystemMessage(content="用户已取消工单提交，不得创建工单。")]}
    ticket_id = domain_service.confirm_ticket(customer_id=state["customer_id"], draft_id=...)
    return {"messages": [SystemMessage(content=f"工单已创建，单号：{ticket_id}")]}


# 外部收到用户点击确认后，按原 thread_id 恢复执行：
# config = {"configurable": {"thread_id": "sess-001"}}
# result = await app.ainvoke(Command(resume=True), config=config)
```

## 11.5 项目实战：从 0 到 1 实现企业智能客服

把框架能力与企业级安全约束结合，搭建一个真实的智能客服助手：**外层由 Agent 自主选择工具，内层由确定性领域代码死守租户隔离、订单归属权与工单两阶段幂等提交**。

```mermaid
flowchart LR
    U["客户对话（鉴权层注入 customer_id）"] --> AG["LangGraph 客服 Agent<br/>recursion_limit=12 + Checkpointer"]
    AG --> T1["search_knowledge<br/>强制附带 tenant_id 过滤 + 引用"]
    AG --> T2["query_order / query_logistics<br/>领域层强制校验 customer_id 归属"]
    AG --> T3["create_ticket_draft → interrupt() → confirm_ticket<br/>草稿两阶段确认 + 幂等防重消费"]
```

核心领域防线（`CustomerServiceDomain`）必须**完全独立于大模型与框架**——鉴权层注入 `customer_id`，工具只能读取该客户名下的订单，草稿确认必须校验归属且满足幂等，取消后的草稿绝不可再提交：

```python
import uuid
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class OrderRecord:
    order_id: str
    customer_id: str
    status: str
    tracking_no: str


@dataclass
class TicketDraft:
    draft_id: str
    customer_id: str
    order_id: str
    reason: str
    consumed: bool = False
    canceled: bool = False


class CustomerServiceDomain:
    """把高风险权限与幂等校验锁死在领域层，绝不依赖模型自觉遵守 Prompt。"""

    def __init__(self, orders: dict[str, OrderRecord]) -> None:
        self._orders = dict(orders)
        self._drafts: dict[str, TicketDraft] = {}
        self._tickets: dict[str, str] = {}  # draft_id -> ticket_id 幂等映射

    def get_order(self, *, customer_id: str, order_id: str) -> OrderRecord:
        rec = self._orders.get(order_id)
        if rec is None or rec.customer_id != customer_id:
            raise PermissionError(f"订单 {order_id!r} 不存在或无权访问")
        return rec

    def create_ticket_draft(self, *, customer_id: str, order_id: str, reason: str) -> TicketDraft:
        self.get_order(customer_id=customer_id, order_id=order_id)
        draft = TicketDraft(
            draft_id=f"DRAFT-{uuid.uuid4().hex[:8]}",
            customer_id=customer_id,
            order_id=order_id,
            reason=reason,
        )
        self._drafts[draft.draft_id] = draft
        return draft

    def confirm_ticket(self, *, customer_id: str, draft_id: str) -> str:
        draft = self._drafts.get(draft_id)
        if draft is None or draft.customer_id != customer_id:
            raise PermissionError("工单草稿不存在或无权确认")
        if draft.canceled:
            raise ValueError("该工单草稿已取消，无法提交")
        if draft.consumed:
            return self._tickets[draft_id]  # 幂等保护：重复确认返回同一单号
        draft.consumed = True
        ticket_id = f"TKT-{uuid.uuid4().hex[:8]}"
        self._tickets[draft_id] = ticket_id
        return ticket_id

    def cancel_draft(self, *, customer_id: str, draft_id: str) -> None:
        draft = self._drafts.get(draft_id)
        if draft is None or draft.customer_id != customer_id:
            raise PermissionError("工单草稿不存在或无权取消")
        if draft.consumed:
            raise ValueError("已提交的工单草稿无法取消")
        draft.canceled = True
```

### 生产化升级清单

- **内嵌确定性 RAG 子图**：把“查询改写 → 并发向量 + BM25 检索 → RRF 融合 → Rerank → 引用格式化”编排为独立的确定性 Subgraph，对外只作为一个 `search_knowledge` 工具暴露给客服 Agent；
- **状态与权限持久化**：将 `MemorySaver` 替换为 `AsyncPostgresSaver`，在数据库层对文档与订单强制附加 `tenant_id` / `customer_id` 过滤；
- **成对裁剪历史**：调用 M09 历史压缩时，务必保持 `AIMessage(tool_calls)` 与后续 `ToolMessage` 成对保留或成对折叠，避免产生孤立 `tool` 消息被上游 API 拒收。

## 配套练习：完整智能客服验收对话

基于 `CustomerServiceDomain` + `LangGraph` + `HybridRetriever` 跑通以下五轮连续对话与自动化断言：

1. “Aurora Pro 耳机拆封使用后还能七天无理由退货吗？”（验证多租户 RAG 召回与真实来源引用）；
2. “订单 `ORD-1001` 现在是什么状态？”（验证归属校验；同时用另一个客户查询此单验证返回拒绝）；
3. “这个订单的包裹到哪里了？”（验证多轮上下文指代消解）；
4. “物流两天没更新，帮我转人工处理。”（验证先生成草稿并触发 `interrupt()` 暂停，尚未产生 `ticket_id`）；
5. “确认创建。”（验证 `Command(resume=True)` 幂等生成 `TKT-xxx`；另跑一组取消用例确认绝不产生工单）。

## 本章小结

- **四层解耦**：组件层标准化原子能力，编排层承接图/分支/循环/检查点，Agent 层聚焦动态推理，DevOps 层无侵入埋点；
- **外柔内刚**：外层用 Agent 动态调度工具提升交互体验，内层把 RAG 管线、租户过滤、归属权校验与两阶段幂等提交全部交给确定性代码。

## 思考题

1. 在一张多节点状态图中，如果某个中间节点必须拿到上游全部输出后才能做 JSON 校验或重排，它会对全链路的首字延迟（TTFT）产生什么影响？
2. 只读工具 `get_order` 与写入工具 `confirm_ticket` 在网络超时后的重试策略应该有何不同？
3. 当审批暂停跨越服务重启甚至长达 12 小时时，Checkpointer 快照、`draft_id` 过期时间与幂等键应该如何协同设计？

## 参考资料

- [LangGraph 官方文档：Graph API、Persistence 与 Interrupts](https://langchain-ai.github.io/langgraph/)
- [LangChain Core 组件与 Callbacks 文档](https://python.langchain.com/docs/concepts/)
- 课程结构与企业客服实战设计致谢并参考自李文周教程：[M11 Eino 框架](https://liwenzhou.com/courses/ai-agent/11-eino-framework/)，本文对标 Python 工业级生态 LangGraph 进行了全面重构与领域测试验证。
