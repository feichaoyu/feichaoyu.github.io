---
title: "M02 LLM 全平台接入：统一 Provider、协议适配与多模型路由网关"
description: "承接 M01 的异步传输层，深入对比 OpenAI、Anthropic 与 Gemini 协议差异，手写可复用的 OpenAI 兼容层、Claude 协议适配器、Ollama 本地接入、两层 SSE 流解析、Pydantic JSON Schema 生成、Token 成本计量与可降级多模型路由网关。"
pubDate: 2026-12-22T17:00:00+08:00
tags: ["AI Agent", "Python", "架构设计", "工程实战"]
readingTime: "24 分钟"
featured: true
---

在 Agent 系统里，LLM 接入层是所有上层能力的底座。工具调用、记忆系统、RAG 检索、多智能体协作表面上各不相同，落到运行时最终都会收敛到同一个问题：**如何稳定、低耦合、可治理地调用不同厂商的模型。**

上一讲（M01）已经准备好了 `uv` 工程骨架、最小 `Provider` 协议、结构化超时与取消，以及基于 `httpx.AsyncBaseTransport` 的生产级重试与限流传输层。这一讲我们在此基础上搭出一层完整的多模型接入架构：**对外只暴露统一契约，对内分别用「兼容层」复用同源协议、用「适配器」消化异构协议，最后用路由网关把多个模型组织成可降级的系统能力。**

> 本讲聚焦**模型调用层**，不展开提示词编写方法与 Prompt Caching（留待 M03），也不展开完整的工具调用协议（留待 M06）。

## 学习目标

完成这一讲后，你将能够：

1. 看清 OpenAI 兼容、Anthropic Messages 与 Google Gemini 三大协议家族的本质差异；
2. 升级 `Provider` 协议（加入 `Capability` 能力声明）与统一请求/响应模型；
3. 基于 M01 的 `build_llm_http_client()` 实现薄封装的 OpenAI 兼容客户端，并零复制复用接入 DeepSeek、豆包、Qwen、Kimi、GLM 与本地 Ollama；
4. 实现完整的 **Claude 协议适配器**，把异构请求体、鉴权头与内容块响应收口在 Provider 内部；
5. 将流式输出重构为标准的 **SSE 两层解析架构**（通用读流层 + 厂商事件解析器），并严防异常断流被静默吞掉；
6. 用 Pydantic v2 自动生成 **JSON Schema**，建立协程安全的 **Token 与成本计量**，并组装支持故障转移的 **多模型路由网关**。

## 2.1 LLM API 协议家族与 Provider 接口

### 为什么需要统一接口

刚起步的项目往往直接写一段请求去调某一家模型；只要接入第二家、第三家，业务代码就会迅速长满 `if provider == ...` 分支：

- OpenAI、DeepSeek、豆包、Qwen 的 `base_url` 与模型名各不相同；
- Claude 的 `system` 字段、鉴权头与响应块结构完全不是 OpenAI 风格；
- Gemini 的 `contents`、`parts`、`systemInstruction` 又是另一套 Proto 风格表达；
- 上游限流或突发故障时，系统需要自动降级到备用模型或本地模型。

接入层的职责就是把这些协议差异彻底锁死在 Provider 内部，让 Agent 核心循环只关心：**能不能 `chat`、能不能 `chat_stream`、声明了哪些能力。**

### 主流协议对比

当前主流大模型 API 主要归属三大协议家族：**OpenAI 兼容协议**、**Anthropic Messages 协议**、**Google Gemini 协议**。下面按端点、消息、流式、工具四个维度横向对照。

#### 1. 端点与鉴权

| 维度 | OpenAI 兼容 | Anthropic | Google Gemini |
| --- | --- | --- | --- |
| Base URL | `https://api.openai.com/v1` | `https://api.anthropic.com` | `https://generativelanguage.googleapis.com/v1beta` |
| 聊天端点 | `/chat/completions` | `/v1/messages` | `/models/{model}:generateContent` |
| 流式端点 | 同上，设 `stream: true` | 同上，设 `stream: true` | `/models/{model}:streamGenerateContent` |
| 鉴权方式 | `Authorization: Bearer {key}` | `x-api-key` + `anthropic-version` | `x-goog-api-key` 或 OAuth2 |
| Embedding | `/embeddings` | 无独立 Embedding 端点 | `/models/{model}:embedContent` |

#### 2. 消息格式

```json
// OpenAI：messages 数组，system 是其中一种 role
{
  "model": "gpt-5",
  "messages": [
    {"role": "system", "content": "你是助手"},
    {"role": "user", "content": "你好"}
  ]
}
```

```json
// Anthropic：system 为顶层字段，messages 仅含 user/assistant，max_tokens 必填
{
  "model": "claude-sonnet-4-20250514",
  "system": "你是助手",
  "messages": [
    {"role": "user", "content": "你好"}
  ],
  "max_tokens": 1024
}
```

```json
// Gemini：contents 数组，模型角色叫 "model"，系统提示放进 systemInstruction
{
  "contents": [
    {"role": "user", "parts": [{"text": "你好"}]}
  ],
  "systemInstruction": {
    "parts": [{"text": "你是助手"}]
  }
}
```

四个核心差异点需要牢记：

1. **`system` 位置不同**：OpenAI 放在 `messages` 里，Anthropic 提升为顶层字段，Gemini 放在 `systemInstruction`；
2. **`role` 命名不同**：OpenAI / Anthropic 用 `assistant`，Gemini 用 `model`；
3. **`content` 形态不同**：OpenAI 为字符串或多模态数组，Anthropic 为字符串或 content blocks，Gemini 为 `parts` 数组；
4. **`max_tokens` 约束不同**：Anthropic Messages API 强制要求传入 `max_tokens`，OpenAI 兼容协议则可选。

#### 3. 流式 SSE 约定与综合对比

```text
OpenAI:
data: {"choices":[{"delta":{"content":"H"}}]}
data: {"choices":[{"delta":{"content":"i"}}]}
data: [DONE]

Anthropic:
event: message_start
data: {"type":"message_start", ...}
event: content_block_delta
data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"H"}}
event: message_stop
data: {"type":"message_stop"}

Gemini:
data: {"candidates":[{"content":{"parts":[{"text":"H"}]}}]}
data: {"candidates":[{"content":{"parts":[{"text":"i"}]}}]}
```

| 维度 | OpenAI | Anthropic | Gemini |
| --- | --- | --- | --- |
| 设计风格 | 平铺、history-driven | content blocks 统一抽象 | Proto 风格、强类型 |
| `system` 处理 | `role="system"` | 顶层 `system` 字段 | `systemInstruction` |
| 模型角色名 | `assistant` | `assistant` | `model` |
| 流式结束信号 | `data: [DONE]` | `message_stop` 事件 | 随 HTTP 流结束 |
| 工具定义协议 | `tools[].function` | `tools[].input_schema` | `function_declarations` |
| 多模态承载 | `content` 内 `image_url` | block 内 `image` | `parts` 内 `inline_data` |

### OpenAI 兼容协议的工程红利

国内外绝大多数模型服务都提供了 OpenAI Chat Completions 兼容端点，换掉 `base_url`、`api_key` 和模型名即可复用同一套客户端实现（以下地址随平台演进可能调整，生产环境以官方文档为准）：

| 厂商 | OpenAI 兼容 `base_url` |
| --- | --- |
| OpenAI | `https://api.openai.com/v1` |
| DeepSeek | `https://api.deepseek.com` |
| 豆包（火山方舟） | `https://ark.cn-beijing.volces.com/api/v3` |
| Qwen（DashScope 兼容模式） | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| Kimi（月之暗面） | `https://api.moonshot.cn/v1` |
| GLM（智谱） | `https://open.bigmodel.cn/api/paas/v4` |

> 注意：**OpenAI 兼容通常只代表核心 `/chat/completions` 兼容**，各家在推理链字段（如 `reasoning_content`）、流式尾包 `usage`、错误体结构与工具调用边界上仍可能存在细微差异。

### 升级 `Provider` 接口与架构分层

在 M01 最小 `Provider` 协议的基础上，我们新增 `Capability` 能力声明，供后续路由层按能力筛选（例如只路由到支持流式或支持工具的模型）：

```python
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class Capability:
    """声明当前统一接口真正支持的能力；未补齐协议字段前不提前声明为 True。"""

    streaming: bool = False
    thinking: bool = False
    tools: bool = False


class Provider(Protocol):
    """所有大模型供应商的统一抽象。"""

    @property
    def name(self) -> str: ...

    @property
    def capabilities(self) -> Capability: ...

    async def chat(self, req: ChatRequest) -> ChatResponse: ...

    def chat_stream(self, req: ChatRequest) -> AsyncIterator[StreamChunk]: ...
```

```mermaid
flowchart TB
    APP["Agent 运行时 / ModelRouter"] --> PROTO["Provider (Protocol)<br/>name · capabilities · chat · chat_stream"]
    PROTO --> OAI["OpenAICompatProvider<br/>兼容层复用"]
    PROTO --> CLAUDE["ClaudeProvider<br/>协议适配器"]
    OAI --> P1["OpenAI / DeepSeek / 豆包 / Qwen / Ollama"]
    CLAUDE --> P2["Anthropic Messages API"]
    OAI --> HTTP["M01 build_llm_http_client()<br/>连接池 · 限流 · RetryTransport"]
    CLAUDE --> HTTP
```

#### 为什么业务层不直接裸用 `openai` 官方 Python SDK？

1. **异构平台不可避免**：Claude、Gemini 的原生能力（如 Prompt Caching、Thinking Block）用 OpenAI SDK 无法完整覆盖，最终业务层还是会分裂出分支；
2. **防止第三方类型泄漏**：一旦 `ChatCompletion` 等 SDK 内部类型渗透进 Agent 循环和数据库持久化，后续换协议或升级大版本会牵一发而动全身；
3. **统一横切治理**：连接池、429/5xx 退避重试、令牌桶限流、多模型故障转移与成本账本，都应该收口在自己的 `Provider` 与传输层中。

> 在工程实践中，**Provider 内部**完全可以视需要调用官方 SDK 或直连 `httpx`，但**业务层对外只依赖自家 `Provider` 协议**。

## 2.2 统一请求与响应结构

我们直接沿用 M01 在 `src/minicall/llm/types.py` 中建立的统一模型（`Role`、`Message`、`ChatRequest`、`ChatResponse`）：

```python
from enum import StrEnum
from pydantic import BaseModel


class Role(StrEnum):
    SYSTEM = "system"
    USER = "user"
    ASSISTANT = "assistant"
    TOOL = "tool"


class Message(BaseModel):
    role: Role
    content: str


class ChatRequest(BaseModel):
    model: str
    messages: list[Message]
    temperature: float | None = None
    max_tokens: int | None = None
    stream: bool = False


class ChatResponse(BaseModel):
    content: str
    input_tokens: int = 0
    output_tokens: int = 0
```

在 Go 中常需要用指针 `*float64` 和函数式选项 `NewChatRequest(..., WithTemperature(0))` 来区分“未设置”和“显式传 `0`”；而在 Python 里，**关键字参数 + `float | None = None` + `model_dump(exclude_none=True)`** 原生就解决了这个问题：

```python
# 显式传入 temperature=0.0 会保留在 JSON 中；未传的 max_tokens 会自动省略
req = ChatRequest(
    model="deepseek-chat",
    messages=[Message(role=Role.USER, content="你好")],
    temperature=0.0,
)
payload = req.model_dump(exclude_none=True)
# {"model": "deepseek-chat", "messages": [...], "temperature": 0.0, "stream": False}
```

另外注意一个防御边界：`Role.TOOL` 先为后续 M06 工具调用预留，但在 M02 的 `Message` 尚未引入 `tool_call_id` 之前，各个 Provider **必须在发送请求前主动校验并拒绝 `Role.TOOL`**，防止把不合法的半成品消息直接发给上游接口。

## 2.3 OpenAI 风格客户端

OpenAI 兼容客户端（`src/minicall/llm/providers/openai.py`）刻意保持非常薄：连接池、超时分离、限流与 429/5xx 退避重试全部交给 M01 的 `build_llm_http_client()`，Provider 自己只做四件事：**参数校验、请求组装、错误体解析、响应映射**。

```python
from __future__ import annotations

from dataclasses import dataclass
import httpx

from minicall.llm.types import Capability, ChatRequest, ChatResponse, Message, Role
from minicall.transport.client import build_llm_http_client


@dataclass(frozen=True, slots=True)
class ProviderConfig:
    """收拢构造参数，避免多个字符串位置参数把 base_url 和 api_key 写反。"""

    name: str
    base_url: str
    api_key: str


def parse_api_error(resp: httpx.Response) -> str:
    """尽量提取上游 JSON 错误体中的可读信息，便于排查 401/400/429/5xx。"""
    try:
        payload = resp.json()
        if isinstance(payload, dict):
            err = payload.get("error")
            if isinstance(err, dict) and err.get("message"):
                return f"HTTP {resp.status_code}: {err['message']}"
            if isinstance(err, str) and err:
                return f"HTTP {resp.status_code}: {err}"
            if payload.get("message"):
                return f"HTTP {resp.status_code}: {payload['message']}"
    except ValueError:
        pass
    snippet = resp.text[:512].strip() or resp.reason_phrase
    return f"HTTP {resp.status_code}: {snippet}"


class OpenAICompatProvider:
    """基于 M01 传输层的 OpenAI 兼容协议客户端。"""

    def __init__(
        self,
        cfg: ProviderConfig,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._name = cfg.name
        self._base_url = cfg.base_url.rstrip("/")
        self._api_key = cfg.api_key
        self._owns_client = http_client is None
        self._client = http_client or build_llm_http_client()

    @property
    def name(self) -> str:
        return self._name

    @property
    def capabilities(self) -> Capability:
        return Capability(streaming=True)

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

    def _validate_messages(self, messages: list[Message]) -> None:
        for msg in messages:
            if msg.role == Role.TOOL:
                raise ValueError(f"{self._name}: M02 尚未实现 tool message 协议")

    async def chat(self, req: ChatRequest) -> ChatResponse:
        self._validate_messages(req.messages)
        # 强制关闭 stream，避免调用方误把 stream=True 的请求传进非流式 chat()
        payload = req.model_copy(update={"stream": False}).model_dump(exclude_none=True)

        resp = await self._client.post(
            f"{self._base_url}/chat/completions",
            headers=self._headers(),
            json=payload,
        )
        if resp.status_code != 200:
            raise RuntimeError(f"{self._name}: {parse_api_error(resp)}")

        data = resp.json()
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError(f"{self._name}: 空响应，缺少 choices")

        message = choices[0].get("message") or {}
        usage = data.get("usage") or {}
        return ChatResponse(
            content=message.get("content") or "",
            input_tokens=int(usage.get("prompt_tokens", 0)),
            output_tokens=int(usage.get("completion_tokens", 0)),
        )

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()
```

这里有三个值得养成的工程习惯：

1. **`http_client` 支持外部注入**：生产中多个 Provider 可以共享同一个 `httpx.AsyncClient` 连接池；单测里直接传入挂了 `httpx.MockTransport` 的 client，零网络即可测完 200/401/空 `choices`/非法 JSON 等所有路径；
2. **`base_url` 统一剥离尾部斜杠**：避免配置写成 `https://api.deepseek.com/` 时拼出双斜杠 `//chat/completions`；
3. **非流式与流式强隔离**：`chat()` 中用 `model_copy(update={"stream": False})` 兜底，不修改调用方传入的原始请求对象。

## 2.4 兼容层复用

接入第二、第三家 OpenAI 兼容平台时，**不要复制一份客户端代码**，只需用工厂函数预置各家 `base_url` 与标识名：

```python
def new_openai(
    api_key: str, http_client: httpx.AsyncClient | None = None
) -> OpenAICompatProvider:
    return OpenAICompatProvider(
        ProviderConfig("openai", "https://api.openai.com/v1", api_key),
        http_client=http_client,
    )


def new_deepseek(
    api_key: str, http_client: httpx.AsyncClient | None = None
) -> OpenAICompatProvider:
    return OpenAICompatProvider(
        ProviderConfig("deepseek", "https://api.deepseek.com", api_key),
        http_client=http_client,
    )


def new_doubao(
    api_key: str, http_client: httpx.AsyncClient | None = None
) -> OpenAICompatProvider:
    return OpenAICompatProvider(
        ProviderConfig("doubao", "https://ark.cn-beijing.volces.com/api/v3", api_key),
        http_client=http_client,
    )


def new_qwen(
    api_key: str, http_client: httpx.AsyncClient | None = None
) -> OpenAICompatProvider:
    return OpenAICompatProvider(
        ProviderConfig("qwen", "https://dashscope.aliyuncs.com/compatible-mode/v1", api_key),
        http_client=http_client,
    )

# Kimi（https://api.moonshot.cn/v1）、GLM（https://open.bigmodel.cn/api/paas/v4）同理，
# 具体模型名按每次调用通过 ChatRequest.model 传入。
```

如果个别兼容平台在 `usage` 或错误体上有小差异，只需在兼容层打最小补丁，主路径依然是一套代码。

## 2.5 Claude 适配器

并非所有平台都能套 OpenAI 兼容层。Claude 使用 Anthropic Messages API，和 OpenAI 协议存在四处硬差异：

- `system` 提示词必须提取到请求体顶层，不能留在 `messages` 中；
- `max_tokens` 为必填字段；
- 鉴权头为 `x-api-key` 与 `anthropic-version`；
- 响应 `content` 是内容块数组（可能混合 `thinking`、`text`、`tool_use` 等不同类型块）。

这时就需要**适配器模式**：保持对外 `ChatRequest` / `ChatResponse` 纹丝不动，在 `ClaudeProvider`（`src/minicall/llm/providers/claude.py`）内部完成双向翻译：

```python
from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import httpx

from minicall.llm.providers.openai import parse_api_error
from minicall.llm.types import Capability, ChatRequest, ChatResponse, Role
from minicall.transport.client import build_llm_http_client


@dataclass(frozen=True, slots=True)
class ClaudeConfig:
    api_key: str
    base_url: str = "https://api.anthropic.com"
    api_version: str = "2023-06-01"
    default_max_tokens: int = 1024
    name: str = "claude"


class ClaudeProvider:
    """Anthropic Messages API 适配器：把异构协议差异收敛在 Provider 内部。"""

    def __init__(
        self,
        cfg: ClaudeConfig,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._cfg = cfg
        self._base_url = cfg.base_url.rstrip("/")
        self._owns_client = http_client is None
        self._client = http_client or build_llm_http_client()

    @property
    def name(self) -> str:
        return self._cfg.name

    @property
    def capabilities(self) -> Capability:
        return Capability(streaming=True)

    def _headers(self) -> dict[str, str]:
        return {
            "x-api-key": self._cfg.api_key,
            "anthropic-version": self._cfg.api_version,
            "Content-Type": "application/json",
        }

    def adapt_request(self, req: ChatRequest, *, stream: bool = False) -> dict[str, Any]:
        """把统一的 ChatRequest 翻译成 Anthropic Messages 请求体。"""
        system_parts: list[str] = []
        messages: list[dict[str, Any]] = []

        for msg in req.messages:
            if not isinstance(msg.content, str):
                raise ValueError("claude: M02 暂仅支持纯文本 content 协议转换")
            if msg.role == Role.SYSTEM:
                system_parts.append(msg.content)
                continue
            if msg.role not in (Role.USER, Role.ASSISTANT):
                raise ValueError(f"claude: M02 尚未实现 role={msg.role!r} 的协议转换")
            messages.append({"role": msg.role.value, "content": msg.content})

        body: dict[str, Any] = {
            "model": req.model,
            "messages": messages,
            # Anthropic 强制要求 max_tokens 必填
            "max_tokens": req.max_tokens or self._cfg.default_max_tokens,
        }
        if system_parts:
            body["system"] = "\n\n".join(system_parts)
        if req.temperature is not None:
            body["temperature"] = req.temperature
        if stream:
            body["stream"] = True
        return body

    async def chat(self, req: ChatRequest) -> ChatResponse:
        body = self.adapt_request(req, stream=False)
        resp = await self._client.post(
            f"{self._base_url}/v1/messages",
            headers=self._headers(),
            json=body,
        )
        if resp.status_code != 200:
            raise RuntimeError(f"{self.name}: {parse_api_error(resp)}")

        data = resp.json()
        blocks = data.get("content") or []
        # 仅拼接 type == "text" 的内容块，安全跳过 thinking 等其他块
        text = "".join(
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        )
        usage = data.get("usage") or {}
        return ChatResponse(
            content=text,
            input_tokens=int(usage.get("input_tokens", 0)),
            output_tokens=int(usage.get("output_tokens", 0)),
        )

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()
```

一句话区分 2.4 与 2.5 的设计边界：**兼容层负责复用同源实现，适配器负责转换异构协议。**

此外，Claude 有两个工程特性值得提前记下，后续章节会深入展开：

- **Prompt Caching**：按稳定前缀缓存上下文，可大幅降低长系统提示词的延迟与成本（见 M03）；
- **Extended Thinking**：让模型先输出 `thinking` 块再给最终回答，推理更强但耗时与 Token 更高。

## 2.6 Ollama 本地模型

Ollama 可以在本机直接运行开源模型，非常适合离线开发、隐私数据联调、自动化集成测试以及云端故障时的本地兜底。它原生暴露 OpenAI 兼容端点，直接复用 `OpenAICompatProvider` 即可：

```python
def new_ollama(
    base_url: str = "http://localhost:11434/v1",
    http_client: httpx.AsyncClient | None = None,
) -> OpenAICompatProvider:
    return OpenAICompatProvider(
        ProviderConfig("ollama", base_url, "ollama"),  # 本地不校验 key，填占位串即可
        http_client=http_client,
    )

# 先在终端拉取模型：ollama pull qwen3
# 调用时 ChatRequest.model 填 "qwen3" 即可
```

## 2.7 流式输出：SSE 两层解析架构

在 M01 里我们写过一个直接解析 OpenAI SSE 的简单函数；一旦同时接入 OpenAI 兼容平台和 Claude，就会发现**底层的 SSE 行协议是一样的，只有每个 `data` 里的 JSON 结构和结束标记不同**。

因此必须把流式解析清晰拆成两层：

```mermaid
flowchart LR
    RAW["HTTP 响应字节流<br/>text/event-stream"] --> L1["第一层：transport/sse.py<br/>iter_sse_events()<br/>按空行聚合多行 data · 忽略注释 · 丢弃未完整尾包"]
    L1 --> L2A["第二层：parse_openai_delta()<br/>提取 choices[0].delta.content · 识别 [DONE]"]
    L1 --> L2B["第二层：parse_claude_delta()<br/>提取 text_delta.text · 识别 message_stop"]
    L2A --> OUT["统一 AsyncIterator[StreamChunk]<br/>未见结束标记则显式报错"]
    L2B --> OUT
```

### 第一层：通用 SSE 线协议解析器（`src/minicall/transport/sse.py`）

严格遵循 WHATWG SSE 规范，处理三个容易被忽略的边界坑：

1. 同一事件可以包含多行 `data:`，必须等遇到**空行**后再用 `\n` 拼接派发，绝不能逐行回调；
2. 冒号 `:` 后按规范只剥离**最多一个**前导空格（用 `removeprefix(" ")` 而非 `lstrip()`），防止误删有效缩进；
3. 如果底层连接在空行到达前突然 EOF，说明末尾是一个半包事件，**按规范不得派发**；同时通用层不擅自吞掉 `[DONE]` 或 `message_stop`，交给第二层判断流是否完整结束。

```python
from __future__ import annotations

from collections.abc import AsyncIterator
import httpx


async def iter_sse_events(response: httpx.Response) -> AsyncIterator[str]:
    """通用 SSE 线协议解析器（第一层）：按空行聚合完整事件的 data 负载。"""
    data_lines: list[str] = []

    async for raw_line in response.aiter_lines():
        line = raw_line.rstrip("\r")
        if line == "":
            if data_lines:
                yield "\n".join(data_lines)
                data_lines.clear()
            continue

        if line.startswith(":"):
            continue  # SSE 注释或心跳帧

        field, sep, value = line.partition(":")
        if sep:
            value = value.removeprefix(" ")
        else:
            value = ""

        if field == "data":
            data_lines.append(value)
```

### 第二层：OpenAI 与 Claude 事件解析器

在各自 Provider 中分别实现极简的纯函数解析器（天然适合表驱动测试）：

```python
import json


def parse_openai_delta(data: str) -> tuple[str, bool]:
    """返回 (增量文本, 是否收到 [DONE])。"""
    if data == "[DONE]":
        return "", True
    try:
        chunk = json.loads(data)
    except json.JSONDecodeError as exc:
        raise ValueError(f"解析 OpenAI 流事件失败: {exc}") from exc

    choices = chunk.get("choices") or []
    if not choices:
        return "", False  # 可能是只携带 usage 的尾帧
    delta = choices[0].get("delta") or {}
    return delta.get("content") or "", False


def parse_claude_delta(data: str) -> tuple[str, bool]:
    """返回 (增量文本, 是否收到 message_stop)。"""
    try:
        ev = json.loads(data)
    except json.JSONDecodeError as exc:
        raise ValueError(f"解析 Claude 流事件失败: {exc}") from exc

    ev_type = ev.get("type")
    if ev_type == "message_stop":
        return "", True
    if ev_type == "content_block_delta":
        delta = ev.get("delta") or {}
        if delta.get("type") == "text_delta":
            return delta.get("text") or "", False
    return "", False
```

### 组装 Provider 的 `chat_stream`（含断流检测）

把第一层和第二层拼起来，就能写出既干净又安全的 `chat_stream`（以 `OpenAICompatProvider` 为例，`ClaudeProvider` 只需换成 `adapt_request(..., stream=True)`、`/v1/messages` 和 `parse_claude_delta`）：

```python
async def chat_stream(self, req: ChatRequest) -> AsyncIterator[StreamChunk]:
    self._validate_messages(req.messages)
    payload = req.model_copy(update={"stream": True}).model_dump(exclude_none=True)

    async with self._client.stream(
        "POST",
        f"{self._base_url}/chat/completions",
        headers=self._headers(),
        json=payload,
    ) as resp:
        if resp.status_code != 200:
            await resp.aread()
            raise RuntimeError(f"{self._name}: {parse_api_error(resp)}")

        saw_done = False
        async for event_data in iter_sse_events(resp):
            delta, done = parse_openai_delta(event_data)
            if done:
                saw_done = True
                break
            if delta:
                yield StreamChunk(content=delta)

        # 关键防线：未收到协议结束标记就 EOF，绝不能伪装成正常完成
        if not saw_done:
            raise RuntimeError(f"{self._name}: OpenAI 流在 [DONE] 前异常中断")
```

> 消费侧请继续坚持 M01 的铁律：用 `async with aclosing(provider.chat_stream(req)) as stream:` 包裹 `async for`，确保提前 `break` 时底层 HTTP 连接立刻归还连接池。

## 2.8 JSON Schema 自动生成

在意图分类、任务规划、工具调用等场景中，我们需要模型输出稳定符合契约的 JSON。手写 JSON Schema 既繁琐又容易和业务代码脱节。

在 Go 中通常需要手写 `reflect` 递归遍历结构体；而在 Python 生态中，**Pydantic v2 原生内置了标准 JSON Schema 编译器** `model_json_schema()`，只需正常声明类型与 `Field(description=...)` 就能直接生成（`src/minicall/llm/schema.py`）：

```python
from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


def to_json_schema(model_type: type[BaseModel]) -> dict[str, Any]:
    """从 Pydantic 模型自动生成标准 JSON Schema，保证代码与契约单一真相源。"""
    return model_type.model_json_schema()


def openai_response_format(
    model_type: type[BaseModel],
    *,
    name: str | None = None,
    strict: bool = True,
) -> dict[str, Any]:
    """包装为 OpenAI 兼容接口原生 Structured Outputs 所需的 response_format。"""
    schema = model_type.model_json_schema()
    if strict:
        schema.setdefault("additionalProperties", False)
    return {
        "type": "json_schema",
        "json_schema": {
            "name": name or model_type.__name__,
            "strict": strict,
            "schema": schema,
        },
    }


class GetWeatherArgs(BaseModel):
    city: str = Field(description="城市名")
    days: int = Field(default=1, ge=1, le=7, description="预报天数，默认 1")


# 自动生成包含 properties、required、description 与数值边界约束的完整 Schema
weather_schema = to_json_schema(GetWeatherArgs)
```

落地结构化输出时遵循两条优先级策略：

1. **目标平台支持原生 Structured Outputs**：优先传入 `response_format` 在采样层直接约束；
2. **平台不支持原生约束**：把 `to_json_schema(...)` 嵌入系统提示词，再配合 M01 的 `parse_into(raw, Model)` 校验与有限次纠错重试兜底。

## 2.9 Token 与成本计量

模型调用直接关联账单、延迟与上下文窗口占用，用量和成本统计必须收口在接入层统一管理（`src/minicall/llm/cost.py`）：

```python
from __future__ import annotations

import asyncio
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Pricing:
    """模型单价（每百万 Token 价格，由调用方统一币种口径）。"""

    input_per_1m: float
    output_per_1m: float


@dataclass(frozen=True, slots=True)
class Usage:
    input_tokens: int = 0
    output_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens

    def cost(self, pricing: Pricing) -> float:
        return (
            self.input_tokens / 1_000_000 * pricing.input_per_1m
            + self.output_tokens / 1_000_000 * pricing.output_per_1m
        )


@dataclass(frozen=True, slots=True)
class CostSnapshot:
    usage: Usage
    cost: float


class CostAccumulator:
    """协程安全地累计一轮会话或整个 Agent 任务的总用量与估算成本。"""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._input_tokens = 0
        self._output_tokens = 0
        self._cost = 0.0

    async def add(self, usage: Usage, pricing: Pricing) -> float:
        call_cost = usage.cost(pricing)
        async with self._lock:
            self._input_tokens += usage.input_tokens
            self._output_tokens += usage.output_tokens
            self._cost += call_cost
        return call_cost

    async def snapshot(self) -> CostSnapshot:
        async with self._lock:
            return CostSnapshot(
                usage=Usage(self._input_tokens, self._output_tokens),
                cost=self._cost,
            )
```

> **计费准绳**：真实成本核算必须以 Provider 响应返回的 `usage` 字段为准；本地分词器（如 `tiktoken`）估算只适合用于发送前的上下文裁剪与预算预警，因为不同厂商的 tokenizer 词表并不一致。

## 2.10 多模型路由网关

把前面所有构件收束到统一入口，就是一个轻量级**多模型路由网关**（`src/minicall/llm/router.py`）：对上层只暴露一个 `chat`，内部按环境变量装配 Provider，并基于策略执行自动故障转移。

```mermaid
flowchart LR
    REQ["ChatRequest"] --> ROUTER["ModelRouter.chat()"]
    ROUTER --> STRAT["RoutingStrategy<br/>Priority / Cheapest / LowestLatency"]
    STRAT --> P1["1. DeepSeek (主用)"]
    P1 -->|成功| DONE["返回 (ChatResponse, provider_name)<br/>并记入 CostAccumulator"]
    P1 -->|5xx / 网络失败| P2["2. Claude (备选)"]
    P1 -->|Timeout / Cancel| ABORT["立即中止向上抛出<br/>绝不继续降级"]
    P2 -->|成功| DONE
    P2 -->|失败| P3["3. Ollama (本地兜底)"]
    P3 -->|成功| DONE
    P3 -->|失败| FAIL["抛出聚合错误"]
```

### Provider 装配工厂

未配置 Key 的云端平台自动跳过，本地 Ollama 作为免费兜底；支持注入共享 `http_client` 统一管理连接池生命周期：

```python
from __future__ import annotations

import asyncio
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol
import httpx

from minicall.llm.providers.claude import ClaudeConfig, ClaudeProvider
from minicall.llm.providers.openai import new_deepseek, new_doubao, new_ollama
from minicall.llm.types import ChatRequest, ChatResponse, Provider


@dataclass(frozen=True, slots=True)
class RouterEnvConfig:
    deepseek_key: str = ""
    ark_key: str = ""
    claude_key: str = ""
    ollama_url: str = "http://localhost:11434/v1"


def build_providers(
    cfg: RouterEnvConfig,
    http_client: httpx.AsyncClient | None = None,
) -> dict[str, Provider]:
    """按配置按需装配可用 Provider，未配置 Key 的云端平台自动跳过。"""
    providers: dict[str, Provider] = {}
    if cfg.deepseek_key:
        providers["deepseek"] = new_deepseek(cfg.deepseek_key, http_client=http_client)
    if cfg.ark_key:
        providers["doubao"] = new_doubao(cfg.ark_key, http_client=http_client)
    if cfg.claude_key:
        providers["claude"] = ClaudeProvider(
            ClaudeConfig(api_key=cfg.claude_key), http_client=http_client
        )
    providers["ollama"] = new_ollama(cfg.ollama_url, http_client=http_client)
    return providers
```

### 路由策略与故障转移网关

```python
class RoutingStrategy(Protocol):
    """决定多 Provider 尝试顺序的策略协议。"""

    def order(self, providers: Sequence[Provider]) -> list[Provider]: ...


class PriorityStrategy:
    """最简故障转移策略：按注册顺序依次尝试，主用失败则自动降级。"""

    def order(self, providers: Sequence[Provider]) -> list[Provider]:
        return list(providers)


class ModelRouter:
    """多模型路由网关：自动故障转移，并返回实际应答的 Provider 名称。"""

    def __init__(
        self,
        providers: Sequence[Provider],
        strategy: RoutingStrategy | None = None,
    ) -> None:
        if not providers:
            raise ValueError("至少需要注册一个 Provider")
        self._providers = tuple(providers)
        self._strategy = strategy or PriorityStrategy()

    async def chat(self, req: ChatRequest) -> tuple[ChatResponse, str]:
        last_exc: Exception | None = None
        for provider in self._strategy.order(self._providers):
            try:
                resp = await provider.chat(req)
                return resp, provider.name
            except (asyncio.CancelledError, TimeoutError):
                # 关键：用户主动取消或外层 asyncio.timeout 到期，必须立即退出，
                # 绝不能吞掉取消信号继续尝试下一个备用厂商
                raise
            except Exception as exc:
                last_exc = exc

        raise RuntimeError(f"所有 Provider 均调用失败: {last_exc}") from last_exc
```

### 离线单测验证路由与断流保护

结合 M01 的 `httpx.MockTransport` 与轻量的内存 Stub，无需任何真实 API Key 即可验证 Claude 协议转换、SSE 断流检测以及外层超时不降级短路行为：

```python
import asyncio
import pytest
from minicall.llm.router import ModelRouter, PriorityStrategy
from minicall.llm.types import Capability, ChatRequest, ChatResponse, Message, Role


class FakeProvider:
    def __init__(self, name: str, reply: str = "", exc: Exception | None = None, delay: float = 0.0):
        self._name, self._reply, self._exc, self._delay = name, reply, exc, delay
        self.calls = 0

    @property
    def name(self) -> str:
        return self._name

    @property
    def capabilities(self) -> Capability:
        return Capability(streaming=True)

    async def chat(self, req: ChatRequest) -> ChatResponse:
        self.calls += 1
        if self._delay:
            await asyncio.sleep(self._delay)
        if self._exc:
            raise self._exc
        return ChatResponse(content=self._reply, input_tokens=10, output_tokens=5)

    async def chat_stream(self, req: ChatRequest):
        yield  # 占位满足协议


async def test_router_failover_and_timeout_short_circuit() -> None:
    req = ChatRequest(model="demo", messages=[Message(role=Role.USER, content="hi")])

    # 场景 1：主用返回 503，自动降级到本地 Ollama
    primary = FakeProvider("deepseek", exc=RuntimeError("503 upstream down"))
    backup = FakeProvider("ollama", reply="本地兜底回答")
    resp, who = await ModelRouter([primary, backup], PriorityStrategy()).chat(req)
    assert (who, resp.content) == ("ollama", "本地兜底回答")

    # 场景 2：外层总超时触发，绝不继续调用 backup
    slow = FakeProvider("deepseek", reply="slow", delay=5.0)
    untouched = FakeProvider("ollama", reply="should not run")
    with pytest.raises(TimeoutError):
        async with asyncio.timeout(0.03):
            await ModelRouter([slow, untouched]).chat(req)
    assert untouched.calls == 0
```

## 配套练习：`llmrouter` 命令行多模型路由器

在 M01 `minicall` 项目骨架基础上，按以下顺序升级为多模型命令行工具 `llmrouter`：

1. 补全 `OpenAICompatProvider` 的 `chat` 与 `chat_stream`（含 `parse_api_error` 与断流报错）；
2. 实现 `ClaudeProvider` 适配器，使之与 OpenAI 兼容层满足同一 `Provider` 协议；
3. 用兼容层工厂配置至少两个云端平台（如 DeepSeek、豆包或 Qwen）及本地 Ollama；
4. 实现 `build_providers` 工厂与环境变量读取，共享同一个 `build_llm_http_client()` 并在退出时 `aclose()`；
5. 组装 `ModelRouter` 与 `CostAccumulator`，在回答结束后打印：**由哪个 Provider 回答、消耗的 input/output Token、本次估算成本**。

### 选做进阶

- 实现 `CheapestFirstStrategy`（按单价升序）与 `LowestLatencyStrategy`（按滑动平均延迟升序）；
- 为 `parse_openai_delta`、`parse_claude_delta` 与 `iter_sse_events`（多行 `data:` 与半包 EOF）补全 `@pytest.mark.parametrize` 测试；
- 解决“路由 + 模型名耦合”问题：为每个 Provider 维护独立默认模型映射（或引入逻辑模型别名如 `"fast"` / `"reasoning"`）。

## 本章小结

| 主题 | 核心工程价值 |
| --- | --- |
| `Provider` 协议 + `Capability` | 上层业务只依赖统一能力契约，与具体厂商协议彻底解耦 |
| OpenAI 兼容层 | 一套客户端零复制接入 DeepSeek、豆包、Qwen、Kimi、GLM 与 Ollama |
| Claude 适配器 | 把 `system` 顶层字段、必填 `max_tokens` 与内容块响应锁死在适配器内部 |
| SSE 两层解析 | 传输层按规范聚合事件复用，协议层按厂商解析增量并严防异常断流 |
| Pydantic JSON Schema | 代码模型即契约单一真相源，消除手写 Schema 漂移 |
| Token 与成本计量 | 接入层统一按服务端 `usage` 核账，协程安全累计会话成本 |
| 多模型路由网关 | 把多个模型组织成可降级、可治理且尊重取消信号的系统能力 |

## 思考题

1. 当前 `ModelRouter` 只实现了非流式 `chat` 的故障转移。如果流式 `chat_stream` 在已经向前端输出了半句话后突然断流，你会选择「清空重来」、「带着已生成前缀续写」，还是「直接向用户报错结束」？三种方案各自有什么副作用？
2. Anthropic 等平台的 Prompt Caching 基于严格前缀匹配。如果你在每轮请求的 `system` 提示词最开头拼接了一个实时时间戳 `当前时间：2026-12-22 17:00:01`，会对缓存命中率造成什么影响？应该如何调整提示词拼装顺序？
3. 在 `ModelRouter.chat(req)` 中，如果主用是 DeepSeek（`model="deepseek-chat"`），降级到 Claude 时显然不能继续传 `"deepseek-chat"`。你会如何设计**逻辑模型路由表（如 `tier="balanced"` → 各家真实模型名）**来解耦“路由策略”与“厂商模型名”？

## 参考资料

- [OpenAI Chat Completions API 文档](https://platform.openai.com/docs/api-reference/chat)
- [Anthropic Messages API 与 Streaming 文档](https://docs.anthropic.com/en/api/messages)
- [Google Gemini GenerateContent API 文档](https://ai.google.dev/api/generate-content)
- [DeepSeek API 文档](https://api-docs.deepseek.com/)
- [WHATWG Server-Sent Events 规范](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [Pydantic v2 JSON Schema 文档](https://docs.pydantic.dev/latest/concepts/json_schema/)
- 课程结构与章节编排致谢并参考自李文周教程：[M02 LLM 全平台接入](https://liwenzhou.com/courses/ai-agent/02-llm-provider-adapter/)，本文基于 Python 3.12+ 现代异步生产栈进行了全面重构与代码补全。
