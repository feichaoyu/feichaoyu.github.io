---
title: "M12 Google ADK 与 A2A 协议：跨进程、跨语言智能体互联实战"
description: "从进程内编排走向跨团队、跨语言的分布式 Agent 互联：厘清 MCP、A2A 与构建框架的三层边界，掌握 Google ADK for Python 核心抽象与工具确认，深度剖析 A2A 1.0 协议的 AgentCard、Task 生命周期与传输绑定，并手写异步 A2A 1.0 客户端与 RemoteAgentTool 完成跨进程多轮协作。"
pubDate: 2026-12-22T18:40:00+08:00
tags: ["AI Agent", "Python", "A2A", "Google ADK", "分布式协议"]
readingTime: "24 分钟"
featured: true
---

M11 的 LangGraph 解决了**单个进程内部**的组件组织与状态图编排。但在中大型组织中，能力天然跨越团队、语言与集群边界：物流 Agent 由供应链团队用 Go 维护，风控 Agent 由安全团队用 Java 编写，财务合规 Agent 跑在独立隔离集群——进程内 Graph 无法直接把它们焊在一起，需要一套开放、中立的跨进程 Agent 协作协议。

这一讲作为全系列收官，系统拆解 **Google ADK for Python（`google-adk`）** 与由 Linux Foundation 托管的 **A2A（Agent2Agent）1.0 协议**，并手写一套通过离线测试的异步 A2A 1.0 客户端与工具桥接器，把远程自治 Agent 无缝接入你的本地系统。

## 学习目标

完成这一讲后，你将能够：

1. 准确区分 **MCP、A2A 与构建框架（LangGraph / Google ADK）** 各自解决的边界；
2. 掌握 Google ADK for Python 的 `LlmAgent`、`Runner`、工具确认、YAML Config 与原生 A2A 暴露；
3. 讲清 **A2A 1.0 协议**的 `AgentCard`、三大核心原语（`Message` / `Task` / `Artifact`）、完整 Task 状态机与三种传输绑定；
4. 手写遵循 A2A 1.0 规范的异步 Python 客户端（`AgentCard` 发现、`SendMessage` oneof 解析、`TASK_STATE_INPUT_REQUIRED` 续接）与 `RemoteAgentTool` 桥接器；
5. 用清晰的工程决策树判断外部依赖该接 **MCP** 还是 **A2A**。

## 12.1 MCP、A2A 与构建框架的三层正交关系

这三个高频名词并不互相替代，而是处在完全正交的维度，真实企业 Agent 常常同时使用三者：

```mermaid
flowchart LR
    subgraph APP["你的主 Agent（LangGraph 或 Google ADK 构建）"]
        CORE["核心推理循环与编排"]
    end
    CORE -->|"MCP（连接被动工具与数据源）"| MCP_S["数据库 / Git / 文件系统 MCP Server"]
    CORE <-->|"A2A（委托自治远程 Agent）"| REMOTE["物流 Agent（Go） / 风控 Agent（Java）"]
```

- **构建框架（LangGraph / Google ADK）**：负责进程内如何组织模型、工具、会话、状态与人工确认；
- **MCP（Agent → 工具/数据）**：标准化连接被动能力（给输入 → 拿结果）；
- **A2A（Agent ↔ Agent）**：标准化连接**有自主决策、可能多轮澄清、甚至耗时数小时**的对等智能体。

## 12.2 Google ADK for Python 核心能力

Google ADK（Agent Development Kit，Python 包名 `google-adk`）是一个 code-first、模块化的开源 Agent 开发工具包，核心抽象同样收敛为四个构件：**`Agent`（指令/模型/工具/子代理）、`Model`、`Tool`、`Runner`（会话与事件驱动）**，同时内置了四个面向企业部署的亮点：

1. **原生 A2A 双向集成**：既能把本地 `LlmAgent` 一键暴露为带 `/.well-known/agent-card.json` 的 A2A 服务端，也能用 `RemoteA2aAgent` 直接消费远程 Agent；
2. **原生 Human-in-the-Loop 工具确认**：函数工具支持声明执行前人工确认，暂停任务并配合 A2A 的 `TASK_STATE_INPUT_REQUIRED` 打通跨进程审批；
3. **YAML Agent Config**：支持用声明式 YAML 在 Python、Go、Java 跨语言团队之间共享一致的 Agent 定义；
4. **内置 OpenTelemetry 遥测**：天然对接 M10 讲过的 OTel GenAI 语义观测链路。

定义一个带工具的 ADK Python 物流 Agent 非常直观：

```python
from google.adk.agents import LlmAgent


def track_shipment(tracking_no: str) -> dict[str, str]:
    """根据运单号查询实时物流状态。"""
    return {"tracking_no": tracking_no, "status": "已签收（上海浦东网点）"}


logistics_agent = LlmAgent(
    name="logistics_agent",
    model="gemini-2.5-flash",
    description="根据运单号或订单信息查询实时物流状态与异常轨迹。",  # 用于对外生成 AgentCard
    instruction="你是物流查询助手。如用户未提供明确运单号或匹配多笔包裹，请先追问确认。",
    tools=[track_shipment],
)
```

### LangGraph vs Google ADK 怎么选？

- **偏内部复杂有向图编排、精细状态控制、丰富开源社区集成** → 优先 **LangGraph**；
- **要把 Agent 作为标准 A2A 服务对外发布、跨语言团队共享配置，或深度使用 Gemini / Vertex AI** → 优先 **Google ADK**；
- 两者完全可以混用：内部复杂核心用 LangGraph 编排，通过 A2A 协议与外部 ADK / Go / Java Agent 协作。

## 12.3 A2A 1.0 协议深度剖析

A2A 由 Google 发起并于 2025 年移交 **Linux Foundation** 中立治理。理解 A2A 1.0 只需抓住四个核心设计：

### 1. 标准发现：`AgentCard`

服务端在标准路径 `GET /.well-known/agent-card.json` 发布自我介绍名片，包含能力声明（`streaming` / `pushNotifications`）、`supportedInterfaces`（支持的多传输端点与协议版本）、对外 `skills` 列表，以及可选的 JWS `signatures` 供调用方防篡改验签。

> 注意：A2A `AgentCard.skills` 是面向外部调用方的能力描述，不是可直接按方法名 RPC 调用的函数，也不同于 M06 的本地 `SKILL.md`。

### 2. 一等公民：`Task` 生命周期状态机

为什么远程 Agent 不能简单封装成一个普通 HTTP 接口或 MCP Tool？因为远程 Agent 可能需要**中途追问澄清、请求额外授权、或后台跑上几小时**。A2A 用有状态的 `Task` 完美表达了这一切：

```mermaid
flowchart LR
    SUB["TASK_STATE_SUBMITTED"] --> WORK["TASK_STATE_WORKING"]
    WORK --> COMP["TASK_STATE_COMPLETED<br/>产出 Artifacts"]
    WORK --> FAIL["TASK_STATE_FAILED"]
    WORK --> REJ["TASK_STATE_REJECTED"]
    WORK --> CAN["TASK_STATE_CANCELED"]
    WORK --> AUTH["TASK_STATE_AUTH_REQUIRED"]
    WORK --> INP["TASK_STATE_INPUT_REQUIRED<br/>等待补充输入/人工确认"]
    INP -->|"携带同一 taskId 再次 SendMessage"| WORK
```

- 短问题：服务端在 `SendMessage` 响应里直接返回一条即时 `message`（`result.message`）；
- 长任务或多轮协作：服务端返回有状态 `task`（`result.task`），通过流式 SSE（`SendStreamingMessage` / `SubscribeToTask`）或异步 Webhook（Push Notification，注意做好 SSRF 防护）推进，完成后产出结构化 `Artifact`。
- 跨进程人工介入：框架内部暂停审批（如 M11 `interrupt()` 或 ADK 工具确认）↔ 协议层返回 `TASK_STATE_INPUT_REQUIRED` ↔ 上游采集用户输入后带原 `taskId` 续接。

### 3. 三种等价传输绑定（Transport Binding）

A2A 1.0 以 Protobuf 为单一语义源，支持三种等价绑定，由 `AgentCard.supportedInterfaces` 协商：

- **JSON-RPC（通用首选）**：HTTP POST + JSON-RPC 2.0，PascalCase 方法名（`SendMessage` / `GetTask` / `CancelTask`），必带请求头 **`A2A-Version: 1.0`**；
- **gRPC**：HTTP/2 + Protobuf，适合内部高并发低延迟；
- **HTTP+JSON**：REST 风格路径（`POST /message:send`、`GET /tasks/{id}`），适合既有 OpenAPI 网关体系。

> **A2A 1.0 避坑**：相比早期 0.3 草案，1.0 统一使用 `SCREAMING_SNAKE_CASE` 枚举（`ROLE_USER`、`TASK_STATE_WORKING`），废弃了 `kind` 字段，改用 `result.task` / `result.message` oneof 成员存在性判别。

## 12.4 手写异步 A2A 1.0 客户端与 `RemoteAgentTool` 桥接

下面复用 M01 的 `build_llm_http_client()`，完整实现「拉取 AgentCard → 选择 JSON-RPC 端点 → 发送 `SendMessage`（处理 oneof `task` / `message`）→ 支持带 `task_id` 续接 `TASK_STATE_INPUT_REQUIRED` → 桥接为 M06 本地 `Tool`」的全链路代码（`src/minicall/frameworks_a2a.py`）：

```python
from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any
import httpx
from pydantic import BaseModel, Field

from minicall.agent_core import Tool
from minicall.tools_mcp import TypedTool
from minicall.transport.client import build_llm_http_client


class A2ASkill(BaseModel):
    id: str
    name: str
    description: str = ""
    tags: list[str] = Field(default_factory=list)


class AgentInterface(BaseModel):
    url: str
    protocol_binding: str = Field(alias="protocolBinding")
    protocol_version: str = Field(default="1.0", alias="protocolVersion")
    model_config = {"populate_by_name": True}


class AgentCard(BaseModel):
    name: str
    description: str = ""
    version: str = "1.0.0"
    supported_interfaces: list[AgentInterface] = Field(
        default_factory=list, alias="supportedInterfaces"
    )
    url: str = ""  # 兼容早期顶层 url
    skills: list[A2ASkill] = Field(default_factory=list)
    model_config = {"populate_by_name": True}

    def jsonrpc_endpoint(self) -> str:
        for iface in self.supported_interfaces:
            if iface.protocol_binding == "JSONRPC":
                return iface.url
        if self.url:
            return self.url
        raise ValueError(f"AgentCard {self.name!r} 未声明可用的 JSONRPC 端点")


class A2APart(BaseModel):
    text: str | None = None
    url: str | None = None
    data: dict[str, Any] | None = None


class A2AMessage(BaseModel):
    message_id: str = Field(alias="messageId")
    role: str
    parts: list[A2APart] = Field(default_factory=list)
    task_id: str | None = Field(default=None, alias="taskId")
    model_config = {"populate_by_name": True}

    def text(self) -> str:
        return "".join(p.text for p in self.parts if p.text)


class A2ATaskStatus(BaseModel):
    state: str
    message: A2AMessage | None = None


class A2AArtifact(BaseModel):
    name: str = ""
    parts: list[A2APart] = Field(default_factory=list)


class A2ATask(BaseModel):
    id: str
    status: A2ATaskStatus
    artifacts: list[A2AArtifact] = Field(default_factory=list)


@dataclass(frozen=True, slots=True)
class A2ASendResult:
    task: A2ATask | None = None
    message: A2AMessage | None = None


class A2AClient:
    """遵循 A2A 1.0 JSON-RPC 绑定的异步客户端。"""

    def __init__(self, http_client: httpx.AsyncClient | None = None) -> None:
        self._owns_client = http_client is None
        self._client = http_client or build_llm_http_client()
        self._rpc_id = 0

    async def fetch_agent_card(self, base_url: str) -> AgentCard:
        resp = await self._client.get(f"{base_url.rstrip('/')}/.well-known/agent-card.json")
        resp.raise_for_status()
        return AgentCard.model_validate(resp.json())

    async def _rpc(self, endpoint: str, method: str, params: dict[str, Any]) -> dict[str, Any]:
        self._rpc_id += 1
        resp = await self._client.post(
            endpoint,
            headers={"Content-Type": "application/json", "A2A-Version": "1.0"},
            json={"jsonrpc": "2.0", "id": str(self._rpc_id), "method": method, "params": params},
        )
        resp.raise_for_status()
        body = resp.json()
        if body.get("error") is not None:
            err = body["error"]
            raise RuntimeError(f"A2A 错误 {err.get('code')}: {err.get('message')}")
        return body.get("result") or {}

    async def send_message(
        self, endpoint: str, text: str, *, task_id: str | None = None
    ) -> A2ASendResult:
        msg: dict[str, Any] = {
            "messageId": f"msg-{uuid.uuid4().hex}",
            "role": "ROLE_USER",
            "parts": [{"text": text}],
        }
        if task_id:
            msg["taskId"] = task_id

        result = await self._rpc(endpoint, "SendMessage", {"message": msg})
        if result.get("task") is not None:
            return A2ASendResult(task=A2ATask.model_validate(result["task"]))
        if result.get("message") is not None:
            return A2ASendResult(message=A2AMessage.model_validate(result["message"]))
        raise ValueError("A2A SendMessage 响应既无 task 也无 message")

    async def get_task(self, endpoint: str, task_id: str) -> A2ATask:
        return A2ATask.model_validate(await self._rpc(endpoint, "GetTask", {"id": task_id}))

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()


class _RemoteAgentArgs(BaseModel):
    request: str = Field(description="要委托给远程 A2A Agent 处理的请求")
    task_id: str | None = Field(default=None, description="续接已有 TASK_STATE_INPUT_REQUIRED 任务时传入")


def build_remote_a2a_tool(
    name: str, description: str, endpoint: str, client: A2AClient
) -> Tool:
    """把远程 A2A Agent 适配成 M06 本地 Tool，供本地主 Agent 直接委托。"""

    async def _call(args: _RemoteAgentArgs) -> str:
        res = await client.send_message(endpoint, args.request, task_id=args.task_id)
        if res.message is not None:
            return res.message.text()
        assert res.task is not None
        task = res.task
        if task.status.state == "TASK_STATE_INPUT_REQUIRED":
            ask = task.status.message.text() if task.status.message else "需要补充信息"
            return f"[INPUT_REQUIRED | task_id={task.id}] {ask}"
        if task.status.state == "TASK_STATE_COMPLETED" and task.artifacts:
            texts = [p.text for art in task.artifacts for p in art.parts if p.text]
            if texts:
                return "\n".join(texts)
        return f"远程任务 {task.id} 当前状态: {task.status.state}"

    return TypedTool(name=name, description=description, args_model=_RemoteAgentArgs, fn=_call)
```

## 12.5 A2A vs MCP 工程决策表

快速记忆：**对方像一个被动 API（给参数拿结果），用 MCP；对方像一位自主同事（会追问、会异步干活、会交报告），用 A2A。**

| 维度 | 优先选 MCP | 优先选 A2A |
| --- | --- | --- |
| 交互形态 | 单次请求-响应，基本无多轮状态 | 有状态多轮协作，支持 `input-required` |
| 对方本质 | 数据库、文件系统、搜索/CRM 工具 | 具备独立推理循环的自治 Agent |
| 执行时长 | 毫秒到数秒 | 秒级到数小时（支持 SSE / Push Webhook） |
| 协议边界 | 暴露具体工具 Schema | 隐藏内部工具与记忆，仅公开 `AgentCard` |

## 配套练习：暴露并互调 `logistics_agent`

1. 用 `google-adk` 定义并暴露本地 `logistics_agent` 服务（提供 `/.well-known/agent-card.json` 与 JSON-RPC 端点）；
2. 用本章 `A2AClient` 完成名片发现、端点选择与 `send_message` 调用；
3. 构造一个模糊运单查询触发 `TASK_STATE_INPUT_REQUIRED`，再带着同一个 `task_id` 补充选择，验证收到 `TASK_STATE_COMPLETED` 与 `Artifact`；
4. 用 `build_remote_a2a_tool` 把 `logistics_agent` 注册进 M04 手写 Agent 或 M11 LangGraph 客服，完成全自动跨进程委托，并用 `httpx.MockTransport` 编写离线单测覆盖完整两轮状态流转。

## 全课程收官总结

走到 M12，你已经完成了从**第一行异步 HTTP 请求**到**分布式多智能体生态**的完整工程闭环：

- **地基与接入（M01~M03）**：异步流式、结构化超时取消、重试限流中间件、多厂商 Provider 与路由、严格提示词模板与注意力预算；
- **内核与能力（M04~M07）**：状态机双循环、五种设计模式、类型安全工具与 MCP / Skills、四类记忆与 Agentic Hybrid RAG；
- **协作与治理（M08~M10）**：五种多智能体拓扑、Context Engineering 全家桶、OTel GenAI 可观测、三层评估与五层纵深安全；
- **框架与互联（M11~M12）**：用 LangGraph 接管进程内复杂编排与人工中断恢复，用 Google ADK 与 A2A 1.0 打通跨团队跨语言的智能体协作边界。

## 思考题

1. 当一个主 Agent 同时接入 30 个本地工具、3 个 MCP Server 与 5 个外部 A2A Agent 时，如何把 M09 的动态暴露策略同时应用于 Tool Schema 与 `AgentCard.skills`？
2. 跨进程 A2A 调用穿过多个服务与模型，如何在 HTTP Header 中传播 W3C `traceparent`，让 M10 的 OpenTelemetry 后端把主 Agent 与远程 Agent 的 Span 拼成同一棵完整追踪树？
3. 面对来自外部团队的 `AgentCard`（其中 `description` 和 `skills` 都是自由文本），怎样防止恶意或被攻破的外部 Agent 借助 AgentCard 对你的主 Agent 实施间接 Prompt Injection？

## 参考资料

- [Google ADK for Python 官方文档](https://google.github.io/adk-docs/)
- [A2A (Agent2Agent) 1.0 官方规范与仓库](https://github.com/a2aproject/A2A)
- [Linux Foundation A2A 项目主页](https://a2a-protocol.org/)
- 课程结构参考自李文周教程：[M12 Google ADK for Go 与 A2A 协议](https://liwenzhou.com/courses/ai-agent/12-adk-go-a2a-protocol/)，本文结合 Google ADK for Python 与 A2A 1.0 规范重写并补齐异步客户端离线测试。
