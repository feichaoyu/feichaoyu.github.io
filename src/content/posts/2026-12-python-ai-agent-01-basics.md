---
title: "M01 Python AI Agent 开发基础：异步工程骨架与生产级客户端"
description: "以 AI Agent 场景驱动，系统搭建 Python 3.12 异步工程骨架：覆盖最小 LLM 调用、AsyncIterator 流式输出、asyncio 超时取消与 contextvars 透传、Protocol 与泛型抽象、httpx 重试限流传输层、Pydantic 联合类型、SSE 解析与 MockTransport 离线测试。"
pubDate: 2026-12-22
tags: ["AI Agent", "Python", "架构设计", "工程实战"]
readingTime: "22 分钟"
featured: true
---

这一讲是整套 **Python AI Agent 开发实战** 课程的工程地基。

后面的多平台 LLM 接入、工具调用（Function Calling / MCP）、记忆系统、RAG 检索与多智能体协作，虽然分别对应不同模块，但落到 Python 后端代码层面，都反复依赖同一组底层工程能力：

- 项目目录与依赖怎么组织，才不会写成一团脚本；
- 底层 HTTP 请求与 SSE 流式响应怎么收发，避免连接泄漏；
- 超时、用户中断与 `trace_id` 如何在多层异步调用链里可靠传播；
- 如何用最小抽象解耦不同模型厂商；
- 如何封装自带连接池、限流与 429/5xx 退避重试的生产级客户端；
- 如何在不花一分钱、不依赖真实 API Key 的情况下做确定性的离线测试。

本文采用 **AI 开发场景驱动** 的方式，基于现代异步 Python 生产栈（`Python 3.12+`、`uv`、`asyncio`、`httpx`、`Pydantic v2`、`pytest`），带你从一段最小脚本一步步演进出结构清晰、可测试、可扩展的 Agent 工程骨架。

## 学习目标

完成这一讲后，你将能够：

1. 用 `uv` 与 `src/` 布局组织清晰的 Python AI 应用工程结构；
2. 用 `asyncio` + `AsyncIterator` 正确建模大模型**流式输出**，并用 `aclosing` 防止资源泄漏；
3. 用 `asyncio.timeout`、`task.cancel` 与 `contextvars` 实现超时嵌套、协作取消和请求级 `trace_id` 透传；
4. 用 `typing.Protocol` + Python 3.12 原生泛型抽象 `Provider` 与结构化输出解析；
5. 通过继承 `httpx.AsyncBaseTransport` 写出**生产级 HTTP 客户端**（连接池、长连接超时分离、限流、429/5xx 指数退避 + 抖动 + `Retry-After`）；
6. 用 Pydantic v2 处理复杂多模态联合类型、延迟解析与 **SSE 事件流**，并用 `httpx.MockTransport` 完成离线测试。

## 1.1 Python 开发 Agent 与最小调用

### 为什么使用 Python 做工程化 Agent

AI Agent 远不只是调用一次大模型接口。模型负责生成与决策，真正决定系统能不能上线的，是围绕模型构建的那层确定性工程骨架：请求调度、上下文组装、工具执行、超时取消、重试限流、观测日志与自动化评测。

```mermaid
flowchart LR
    U["用户请求 / CLI / API"] --> APP["应用编排层<br/>Agent Loop · 上下文 · 权限护栏"]
    APP --> P["Provider 契约层<br/>Protocol · 统一请求/响应 · Pydantic 校验"]
    P --> T["生产级传输层<br/>httpx 连接池 · 令牌桶限流 · 429/5xx 退避重试"]
    T --> LLM["外部 LLM API<br/>OpenAI / DeepSeek / Claude"]
    APP --> TOOLS["工具沙箱 / 外部存储<br/>DB · 检索 · HTTP 工具"]
```

从后端工程视角看，现代 Python 在 AI Agent 领域具备几个天然优势：

- **AI 生态一等公民**：几乎所有主流模型协议、评测框架、向量库与 MCP 工具链都优先支持 Python；
- **异步 I/O 贴合 Agent 特征**：Agent 95% 的耗时花在等待模型生成与工具网络 I/O，`asyncio` 协程能以极低开销并发处理流式输出与多工具调用；
- **强类型契约与运行期校验并存**：借助 Python 3.12 类型注解与 Pydantic v2，既能在编码期约束接口边界，又能在运行期把不可靠的模型输出挡在系统门外；
- **极速工具链**：配合 `uv` 管理虚拟环境与锁文件，依赖解析和项目初始化可以做到秒级完成。

### 调用大模型：先看清底层协议

在引入抽象和封装之前，我们先**不装任何厂商 SDK**，直接发一次原始 HTTP 请求，把大模型调用的底层契约彻底看透。

以 DeepSeek 的 OpenAI 兼容接口为例，一次最简对话补全只包含四个核心要素：

| 要素 | 示例 | 作用 |
| --- | --- | --- |
| URL | `https://api.deepseek.com/chat/completions` | 指定聊天补全端点 |
| 鉴权 | `Authorization: Bearer <API_KEY>` | 证明调用方身份 |
| 请求体 | `model`、`messages`、`stream` | 指定模型、消息历史与是否流式返回 |
| 响应体 | `choices`、`usage` | 返回模型回答与 Token 消耗 |

先在终端配置环境变量。**API Key 绝对不要写进源码，也不要提交到 Git 仓库**：

```bash
export LLM_BASE_URL="https://api.deepseek.com"
export LLM_API_KEY="替换成你的 API Key"
export LLM_MODEL="deepseek-chat"
```

> 具体模型名称可能随厂商升级调整，把 `BASE_URL` 和 `MODEL` 放进环境变量后，后续切换模型或兼容网关无需改动一行代码。

#### 先用 `curl` 观察原始 HTTP 往返

OpenAI 兼容接口使用标准 HTTP `POST`：

```bash
curl "$LLM_BASE_URL/chat/completions" \
  -H "Authorization: Bearer $LLM_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{
    \"model\": \"$LLM_MODEL\",
    \"messages\": [
      {
        \"role\": \"user\",
        \"content\": \"用一句话解释什么是 AI Agent\"
      }
    ],
    \"stream\": false
  }"
```

请求体里的三个核心字段含义非常直接：

- `model`：本次调用的目标模型；
- `messages`：按时间顺序排列的对话历史，每条包含 `role` 和 `content`；
- `stream: false`：等待模型全部生成完毕后，一次性返回完整 JSON。

成功响应通常形如（省略与本章无关的元数据字段）：

```json
{
  "model": "deepseek-chat",
  "choices": [
    {
      "message": {
        "role": "assistant",
        "content": "AI Agent 是能够围绕目标自主规划、调用外部工具并持续迭代执行的程序。"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 15,
    "completion_tokens": 28,
    "total_tokens": 43
  }
}
```

模型文本位于 `choices[0].message.content`，计费用量位于 `usage`。无论多复杂的 Agent 框架，底层发请求做的都是这四件事：构造 JSON、附加鉴权 Header、发送 HTTP POST、解析响应体。

#### 用 Python 完成最小异步调用

将下面的脚本保存为 `quick_call.py`，这里只用 `httpx` 直接发送请求：

```python
import asyncio
import os
import sys
import httpx


async def main() -> None:
    api_key = os.getenv("LLM_API_KEY")
    if not api_key:
        sys.exit("请先设置环境变量 LLM_API_KEY")

    base_url = os.getenv("LLM_BASE_URL", "https://api.deepseek.com").rstrip("/")
    model = os.getenv("LLM_MODEL", "deepseek-chat")
    question = " ".join(sys.argv[1:]) or "用一句话解释什么是 AI Agent"

    payload = {
        "model": model,
        "messages": [{"role": "user", "content": question}],
        "stream": False,
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with asyncio.timeout(120):
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{base_url}/chat/completions",
                headers=headers,
                json=payload,
            )

    if resp.is_error:
        sys.exit(f"模型接口返回 {resp.status_code}: {resp.text[:4096]}")

    data = resp.json()
    choices = data.get("choices") or []
    if not choices:
        sys.exit("模型响应中没有 choices")

    print(choices[0]["message"]["content"])
    usage = data.get("usage", {})
    print(
        f"token: input={usage.get('prompt_tokens', 0)} "
        f"output={usage.get('completion_tokens', 0)} "
        f"total={usage.get('total_tokens', 0)}"
    )


if __name__ == "__main__":
    asyncio.run(main())
```

运行一次真实请求：

```bash
uv run --with httpx python quick_call.py "为什么 Python 适合开发 AI Agent？"
```

到这里程序已经“能跑”，但距离工程落地还有五个明显短板：

1. `main` 把配置读取、HTTP 发送、JSON 解析和终端输出搅在一起；
2. 每次调用都新建临时 `httpx.AsyncClient`，无法复用 TCP/TLS 连接池，也没有 429/5xx 重试与限流；
3. 请求与响应直接绑定 OpenAI 字典结构，换 Claude 或其他厂商就得改业务代码；
4. 只能傻等整段回复生成完毕，不支持流式边生成边输出；
5. 代码强依赖真实外网与 API Key，无法写出稳定、快速的单元测试。

接下来的小节会围绕这五个痛点逐一重构。

### 最小工程结构

本章最终会组装出一个命令行问答工具 `minicall`。现代 Python 工程推荐使用 **`src/` 布局**（避免测试意外导入当前目录的未安装代码），按职责做单向分层：

```text
minicall/
├── src/
│   └── minicall/
│       ├── __init__.py
│       ├── cli.py                 # 命令行入口：读取配置、组装依赖、处理信号
│       ├── llm/
│       │   ├── __init__.py
│       │   ├── types.py           # 统一请求/响应模型、Provider 协议与 JSON 工具
│       │   └── stream.py          # 异步流式消费工具与 SSE 解析器
│       └── transport/
│           ├── __init__.py
│           └── client.py          # 连接池、限流器、RetryTransport 中间件
├── tests/
│   └── test_minicall.py           # 参数化单测与 MockTransport 离线测试
├── pyproject.toml
└── Makefile
```

目录结构应当**随功能演进而生长**：等后续模块真正引入 Agent 循环、工具调用与记忆系统时，再增加 `llm/providers/`、`agent/`、`tools/`、`memory/`；起步阶段绝不要提前铺一堆空目录。

### 用 `uv` 初始化项目

```bash
mkdir minicall && cd minicall
uv init --package --name minicall --python 3.12
uv add httpx pydantic
uv add --dev pytest pytest-asyncio
mkdir -p src/minicall/llm src/minicall/transport tests
```

在 `pyproject.toml` 末尾补充 `pytest-asyncio` 自动模式配置（这样异步测试函数无需反复贴装饰器，且消除事件循环作用域警告）：

```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
asyncio_default_fixture_loop_scope = "function"
```

### Makefile

把高频命令沉淀进 `Makefile`，团队协作和后续接 CI 都会省心很多：

```makefile
.PHONY: run test

QUESTION ?= 你好

run:
	uv run minicall "$(QUESTION)"

test:
	uv run pytest -v
```

## 1.2 `asyncio` + `AsyncIterator`：处理流式输出

### 为什么流式输出必须异步化？

大模型生成一段 300 字回答往往需要 3 到 10 秒。同步等待与流式输出的首字响应时间（TTFT）体验截然不同：

```text
非流式：发请求 → 空白等待 5 秒 → 一次性吐出全部文本
流式  ：发请求 → 300ms 收到首字 → 持续边读边渲染 → 收到 [DONE] 结束
```

在后端服务或 CLI 里，流式消费意味着程序要同时协调两件事：**持续从网络读取 SSE 分块（I/O 密集）**与**把增量 token 交给终端、WebSocket 或下游解析器消费**，同时还要能随时响应取消和超时。

在 Python 中，最自然、零样板代码的建模方式不是手搓线程和队列，而是**异步生成器（`async def` + `yield`）返回 `AsyncIterator[StreamChunk]`**：

- 生产者按需 `await` 网络读取并 `yield` 增量块，自带天然背压（消费者没来得及读下一块时，生产者自然暂停）；
- 消费者用 `async for` 顺序读取，不需要手动维护关闭标志位；
- 出错时异常沿调用栈直接抛出，资源清理靠 `try ... finally` 与 `async with` 兜底。

### `StreamChunk` 结构设计

先定义流式输出的最小增量单元：

```python
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class StreamChunk:
    """流式输出的最小增量单元。"""

    content: str = ""
    finish_reason: str | None = None
```

> 对比 Go 用 `StreamChunk{Content, Err}` 把错误塞进同一个 channel 的做法，Python 异步生成器原生支持在流中直接 `raise` 异常，消费者在 `async for` 外层正常 `try ... except` 捕获即可，数据结构更干净。

### 生产者与防泄漏清理

下面是一个模拟逐字吐字的生产者，重点看 `try ... finally`：

```python
import asyncio
from collections.abc import AsyncIterator, Callable


async def fake_stream(
    text: str,
    delay: float = 0.03,
    on_close: Callable[[], None] | None = None,
) -> AsyncIterator[StreamChunk]:
    """模拟逐字吐字的模型流，演示 try/finally 清理保障。"""
    try:
        for ch in text:
            await asyncio.sleep(delay)
            yield StreamChunk(content=ch)
        yield StreamChunk(finish_reason="stop")
    finally:
        # 无论正常结束、消费端提前 break，还是外层取消，都会执行清理
        if on_close is not None:
            on_close()
```

### 消费者与 `aclosing` 护栏

很多 Python 开发者在消费异步生成器时容易踩一个隐蔽的坑：**如果在 `async for` 中途 `break` 或抛异常，异步生成器的 `finally` 不会立即执行，而是延迟到垃圾回收（GC）时才触发**——如果生成器内部持有一个 HTTP SSE 长连接，这个连接就会悬空占满连接池。

标准库 `contextlib.aclosing` 就是专门用来封死这个漏洞的：

```python
from contextlib import aclosing


async def consume() -> None:
    async with aclosing(fake_stream("你好，世界")) as stream:
        async for chunk in stream:
            if chunk.content:
                print(chunk.content, end="", flush=True)
            if chunk.finish_reason == "stop":
                break
    print()
```

记住这两条流式防泄漏铁律：

1. **生产侧**：所有网络流或文件句柄必须放在 `async with` / `try ... finally` 里；
2. **消费侧**：凡是有可能提前 `break` 或中途报错的异步生成器，一律套一层 `async with aclosing(stream):`，确保退出循环的瞬间立刻关闭底层连接。

## 1.3 超时、取消与 `contextvars`

Agent 运行时是一条典型的多层异步调用链：

```text
API Handler / CLI → Agent.run → Provider.chat → RetryTransport → LLM HTTP API
```

一旦用户关闭连接、按下 `Ctrl+C`，或者整次任务超过了总预算，整条调用链必须立即停手——否则后端不仅空耗内存和连接，还会继续白烧 Token 费用。

Go 用一个 `context.Context` 参数同时承载了「超时、取消、请求级元数据透传」三件事；Python 3.12 则把它们清晰拆成了**结构化超时与任务取消（`asyncio`）** + **隐式异步上下文（`contextvars`）** 两套正交机制，既不需要在每个函数签名里拖着 `ctx` 参数，又能严格沿着协程树自动传播。

### 超时控制：外层总超时 + 单步子超时

Python 3.11+ 提供了上下文管理器 `asyncio.timeout`，相比旧式 `asyncio.wait_for` 更直观，且天然支持**嵌套派生**：当外层总超时到期时，会自动向下取消正在进行的内层 LLM 调用。

```python
import asyncio


async def run_agent_loop(call_llm, max_steps: int = 8) -> str:
    # 外层总预算：整个 Agent 任务最多跑 120 秒
    async with asyncio.timeout(120):
        for step in range(max_steps):
            # 内层子预算：单次 LLM 调用最多 30 秒
            # 如果外层只剩 10 秒，10 秒后同样会立刻触发 TimeoutError
            async with asyncio.timeout(30):
                reply = await call_llm(step)
                if reply.is_final:
                    return reply.content
    raise RuntimeError("超出最大推理步数")
```

> 对比反面教材：如果在内层忽略外部超时、把调用扔进孤立的后台任务 `asyncio.create_task` 且不绑定生命周期，外层取消时后台任务仍会继续烧钱。保持所有调用挂在当前协程树或 `asyncio.TaskGroup` 下，取消就会自顶向下自动级联。

### 手动取消与协作式取消原则

当用户点击“停止生成”或上游断开连接时，可以通过 `task.cancel(msg)` 发起带原因的取消（Python 3.9+ 支持携带取消消息，方便排障）：

```python
async def cancellable_chat(task_coro) -> None:
    task = asyncio.create_task(task_coro)

    # 模拟 1 秒后用户主动中止对话
    await asyncio.sleep(1.0)
    task.cancel("用户主动取消了本次对话")

    try:
        await task
    except asyncio.CancelledError as exc:
        print(f"任务已取消，原因: {exc.args}")
```

在异步 Python 里，取消是**协作式**的：只有当协程挂起在 `await` 点（如 `httpx` 网络 I/O、`asyncio.sleep`）时，`CancelledError` 才会被注入。编写 Agent 基础设施时必须遵守一条硬规矩：

```python
try:
    await do_llm_call()
except asyncio.CancelledError:
    # 允许在这里做清理、记录日志、释放锁
    cleanup_resources()
    # 必须重新抛出！绝不能吞掉 CancelledError，否则外层 timeout 与 cancel 会全部失效
    raise
```

> **踩坑提示**：在 Python 3.8+ 中，`asyncio.CancelledError` 继承自 `BaseException` 而非 `Exception`，因此普通的 `except Exception:` 不会误吞取消信号；但千万不要写裸的 `except:` 或 `except BaseException:` 把它吞掉。

### 透传请求级元数据：`contextvars.ContextVar`

在多 Agent 或多工具并发调用时，我们经常需要把 `request_id`、`trace_id` 串到每一行日志与出站请求头里。用标准库 `contextvars.ContextVar` 可以在**不污染业务函数签名**的前提下，实现协程间严格隔离的元数据透传：

```python
import asyncio
from contextvars import ContextVar

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")
trace_id_var: ContextVar[str] = ContextVar("trace_id", default="-")


async def call_downstream() -> str:
    # 任意深度的底层函数或日志过滤器都可以直接读取
    return f"req={request_id_var.get()} trace={trace_id_var.get()}"


async def handle_request(req_id: str, trace_id: str) -> str:
    t1 = request_id_var.set(req_id)
    t2 = trace_id_var.set(trace_id)
    try:
        # create_task / gather 派生的子协程会自动继承当前上下文副本，互不串扰
        await asyncio.sleep(0.01)
        return await call_downstream()
    finally:
        request_id_var.reset(t1)
        trace_id_var.reset(t2)
```

`ContextVar` 的使用边界和 Go 的 `context.WithValue` 完全一致：**只放请求级横切元数据（`trace_id`、`request_id`、租户标识），绝不要用来偷渡业务参数。**

## 1.4 `Protocol` 与泛型：抽象 Provider

### 为什么需要统一抽象？

真实业务里，一个 Agent 系统常常要同时接入多个模型：主任务用 DeepSeek / Claude，轻量路由用便宜小模型，兜底做跨厂商故障转移。如果把厂商分支直接写进 Agent 层，代码很快会腐烂：

```python
# 反面案例：每增加一个厂商，Agent 核心循环都要修改
async def call_llm(provider_type: str, messages: list[Message]) -> str:
    if provider_type == "openai":
        return await openai_client.complete(messages)
    elif provider_type == "claude":
        return await claude_client.complete(messages)
    elif provider_type == "deepseek":
        return await deepseek_client.complete(messages)
    raise ValueError(f"unknown provider: {provider_type}")
```

用 Python 的 `typing.Protocol` 定义一个**结构化子类型接口**（类似 Go 的隐式 interface：实现类只需具备同名方法与签名，无需显式继承），让 Agent 层只依赖这份最小契约：

```python
from collections.abc import AsyncIterator
from typing import Protocol


class Provider(Protocol):
    """所有大模型供应商的最小统一契约。"""

    @property
    def name(self) -> str: ...

    async def chat(self, req: ChatRequest) -> ChatResponse: ...

    def chat_stream(self, req: ChatRequest) -> AsyncIterator[StreamChunk]: ...
```

> **接口设计原则：保持最小。** 起步只定义 `name`、`chat`、`chat_stream` 三个成员；工具调用、Embedding、多模态等能力等后续对应模块再通过扩展字段或独立 Protocol 组合，避免早期过度设计。

### 统一请求与响应结构

用 `StrEnum` 和 `Pydantic v2` 定义 `src/minicall/llm/types.py` 的统一数据契约：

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
    content: str  # 1.6 节会升级为支持多模态的联合类型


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

注意一个小细节：Go 里为了区分“没传 `temperature`”和“传了 `0.0`”，往往需要 `*float64` 指针和泛型 `Ptr[T]` 辅助函数；**Python 原生支持 `float | None = None`**，发请求时用 `req.model_dump(exclude_none=True)` 就能精准省略未设置字段，同时完整保留显式传入的 `temperature=0.0`。

### 使用 Python 3.12 原生泛型（PEP 695）

#### 1. 结构化输出解析

当需要让大模型输出 JSON 并反序列化成强类型业务对象时，写一个泛型函数把校验和错误信息收口在一处：

```python
from pydantic import BaseModel, ValidationError


def parse_into[T: BaseModel](raw: str, model_type: type[T]) -> T:
    """把模型输出的 JSON 文本解析并校验为目标 Pydantic 模型 T。"""
    try:
        return model_type.model_validate_json(raw)
    except ValidationError as exc:
        raise ValueError(f"解析为 {model_type.__name__} 失败: {exc}") from exc


# 用法示例：
# class Weather(BaseModel):
#     city: str
#     temp: float
#
# weather = parse_into(model_output, Weather)
```

#### 2. 通用异步流处理器

针对任意类型的 `AsyncIterator[T]`（无论是 `StreamChunk`、工具事件还是日志流），封装带自动 `aclosing` 保护的通用流工具（`src/minicall/llm/stream.py`）：

```python
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import aclosing


async def process_stream[T](
    stream: AsyncIterator[T],
    handler: Callable[[T], Awaitable[None]],
) -> None:
    """通用异步流处理器：确保退出或取消时立即关闭底层流。"""
    async with aclosing(stream):  # type: ignore[arg-type]
        async for item in stream:
            await handler(item)


async def collect_stream[T](stream: AsyncIterator[T]) -> list[T]:
    """将异步流中的全部元素收集为列表（测试与非流式聚合高频使用）。"""
    result: list[T] = []

    async def _append(item: T) -> None:
        result.append(item)

    await process_stream(stream, _append)
    return result
```

## 1.5 生产级 HTTP 客户端

调用大模型 API 时，切忌每次请求都写一句裸的 `httpx.AsyncClient()` 或直接用默认超时。对 LLM 这种延迟高、长连接多、峰值容易限流的外部依赖来说，必须单独治理四个底层细节：**连接池、超时分离、退避重试、并发限流**。

### HTTP 连接池与分阶段超时配置

把底层连接池和分阶段超时收拢进 `HTTPConfig`（`src/minicall/transport/client.py`）：

```python
from dataclasses import dataclass
import httpx


@dataclass(frozen=True, slots=True)
class HTTPConfig:
    """收拢底层 HTTP 连接池与分阶段超时参数。"""

    connect_timeout: float = 5.0
    write_timeout: float = 10.0
    pool_timeout: float = 5.0
    # 关键：流式 SSE 是长连接，推理模型首字耗时可能较长；
    # 默认不设全局 read_timeout，整体生命周期交由调用方 asyncio.timeout 控制。
    read_timeout: float | None = None
    max_connections: int = 100
    max_keepalive_connections: int = 20
    keepalive_expiry: float = 90.0


def build_base_transport(cfg: HTTPConfig) -> httpx.AsyncHTTPTransport:
    limits = httpx.Limits(
        max_connections=cfg.max_connections,
        max_keepalive_connections=cfg.max_keepalive_connections,
        keepalive_expiry=cfg.keepalive_expiry,
    )
    return httpx.AsyncHTTPTransport(limits=limits)
```

> **复用原则**：同一个 `httpx.AsyncClient` 实例应当在应用生命周期内复用（例如挂载在 FastAPI `lifespan` 或全局容器里），不要每次模型调用都新建关闭，否则 TCP / TLS 握手开销会白白拖慢首字延迟。

### 重试策略与 `Retry-After` 解析

业务高峰期大模型网关经常返回 `429 Too Many Requests` 或 `500/502/503/504`，这些都属于瞬态故障，应该在传输层自动退避重试；而 `400/401/403` 属于调用方参数或鉴权错误，重试只会白白放大流量，必须立即返回。

```python
import random
from dataclasses import dataclass, field
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime


@dataclass(frozen=True, slots=True)
class RetryConfig:
    """重试策略配置。"""

    max_retries: int = 3
    base_delay: float = 0.5
    max_delay: float = 10.0
    retryable_statuses: frozenset[int] = field(
        default_factory=lambda: frozenset({429, 500, 502, 503, 504})
    )


def compute_backoff(attempt: int, cfg: RetryConfig) -> float:
    """指数退避 + ±10% 随机抖动，避免限流恢复时出现惊群效应。"""
    delay = min(cfg.base_delay * (2**attempt), cfg.max_delay)
    return delay * random.uniform(0.9, 1.1)


def parse_retry_after(
    headers: httpx.Headers,
    *,
    now: datetime | None = None,
) -> float:
    """解析 Retry-After 头：支持秒数与 HTTP-date 两种标准格式。"""
    value = headers.get("Retry-After")
    if not value:
        return 0.0

    # 形式一：延迟秒数，例如 "3" 或 "1.5"
    try:
        return max(0.0, float(value.strip()))
    except ValueError:
        pass

    # 形式二：RFC 7231 HTTP-date，例如 "Tue, 22 Dec 2026 08:00:12 GMT"
    try:
        target = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return 0.0

    if target.tzinfo is None:
        target = target.replace(tzinfo=UTC)
    current = now or datetime.now(UTC)
    return max(0.0, (target - current).total_seconds())
```

### 限流器协议与轻量令牌桶

面向协议抽象限流器，传输层不绑定具体库。单机开发可以直接用下面 20 行零依赖异步令牌桶，上线多副本部署时可无缝切换为 `aiolimiter` 或 Redis 分布式限流：

```python
import asyncio
import time
from typing import Protocol


class AsyncLimiter(Protocol):
    """限流器最小协议：可无缝替换为 aiolimiter 或 Redis 分布式限流。"""

    async def acquire(self) -> None: ...


class TokenBucketLimiter:
    """轻量的协程安全令牌桶限流器。"""

    def __init__(self, rate: float, capacity: float = 1.0) -> None:
        self._rate = rate
        self._capacity = capacity
        self._tokens = capacity
        self._updated_at = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        async with self._lock:
            now = time.monotonic()
            elapsed = now - self._updated_at
            self._tokens = min(self._capacity, self._tokens + elapsed * self._rate)
            self._updated_at = now

            if self._tokens < 1.0:
                wait = (1.0 - self._tokens) / self._rate
                await asyncio.sleep(wait)
                self._tokens = 0.0
                self._updated_at = time.monotonic()
            else:
                self._tokens -= 1.0
```

### 进阶封装：用 `AsyncBaseTransport` 打造透明重试中间件

直接写一个自定义 `LLMHttpClient.send()` 虽然直观，但调用方会被迫绑定到你的私有类上。在 `httpx` 中，更地道的做法是对标 Go 的 `http.RoundTripper`——**继承 `httpx.AsyncBaseTransport` 写一层横切中间件**，包在底层 transport 外面，对外返回的依然是标准的 `httpx.AsyncClient`。

这种设计的威力在于：**不仅我们手写的 Provider 能无感获得限流与重试，未来哪怕接入官方 `openai.AsyncOpenAI(http_client=client)` 或 `anthropic.AsyncAnthropic(http_client=client)`，直接把这个 client 传进去就能复用同一套生产级治理策略。**

```python
class RetryTransport(httpx.AsyncBaseTransport):
    """中间件式异步 Transport：统一承担限流、Body 重放与 429/5xx 退避重试。"""

    def __init__(
        self,
        base: httpx.AsyncBaseTransport,
        retry: RetryConfig | None = None,
        limiter: AsyncLimiter | None = None,
    ) -> None:
        self._base = base
        self._retry = retry or RetryConfig()
        self._limiter = limiter

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        if self._limiter is not None:
            await self._limiter.acquire()

        # 关键细节：预读请求体到内存缓冲区，避免 POST 重试时请求流被耗空
        body = await request.aread()

        last_exc: Exception | None = None
        last_status: int | None = None

        for attempt in range(self._retry.max_retries + 1):
            attempt_req = httpx.Request(
                method=request.method,
                url=request.url,
                headers=request.headers,
                content=body,
                extensions=request.extensions,
            )
            try:
                resp = await self._base.handle_async_request(attempt_req)
            except httpx.TransportError as exc:
                last_exc = exc
                last_status = None
                wait = compute_backoff(attempt, self._retry)
            else:
                if resp.status_code not in self._retry.retryable_statuses:
                    return resp

                last_exc = None
                last_status = resp.status_code
                wait = parse_retry_after(resp.headers)
                if wait <= 0:
                    wait = compute_backoff(attempt, self._retry)
                # 重试前必须关闭失败响应，把底层连接及时还回连接池
                await resp.aclose()

            if attempt == self._retry.max_retries:
                break
            # asyncio.sleep 天然响应外层 asyncio.timeout / task.cancel，绝不傻等
            await asyncio.sleep(wait)

        if last_exc is not None:
            raise RuntimeError(
                f"重试 {self._retry.max_retries} 次后仍失败: {last_exc}"
            ) from last_exc
        raise RuntimeError(
            f"重试 {self._retry.max_retries} 次后服务端仍返回 {last_status}"
        )

    async def aclose(self) -> None:
        await self._base.aclose()


def build_llm_http_client(
    http_cfg: HTTPConfig | None = None,
    retry_cfg: RetryConfig | None = None,
    limiter: AsyncLimiter | None = None,
    base_transport: httpx.AsyncBaseTransport | None = None,
) -> httpx.AsyncClient:
    """返回一个自带连接池、重试与可选限流的标准 httpx.AsyncClient。"""
    cfg = http_cfg or HTTPConfig()
    timeout = httpx.Timeout(
        connect=cfg.connect_timeout,
        read=cfg.read_timeout,
        write=cfg.write_timeout,
        pool=cfg.pool_timeout,
    )
    base = base_transport or build_base_transport(cfg)
    transport = RetryTransport(base=base, retry=retry_cfg, limiter=limiter)
    return httpx.AsyncClient(transport=transport, timeout=timeout)
```

这段实现里藏着五个生产级细节：

1. **预读并重建 POST 请求体**：`await request.aread()` 把一次性字节流缓存下来，每次重试构造干净的 `attempt_req`，杜绝「第一次发完整 JSON、第二次发出空体」的新手坑；
2. **失败响应立即 `await resp.aclose()`**：不关闭 429/503 响应体会导致连接池被迅速耗尽；
3. **退避加 ±10% 抖动**：防止限流窗口恢复瞬间所有协程齐刷刷冲上去引发惊群；
4. **优先尊重 `Retry-After`**：服务端明确给出冷却时长时直接照做，既礼貌又减少无效重试；
5. **等待可瞬间打断**：`await asyncio.sleep(wait)` 遇到外层超时或 `Ctrl+C` 立即抛出 `CancelledError` / `TimeoutError` 退出。

## 1.6 JSON 进阶与 SSE 流解析

大模型接口返回的 JSON 往往比常规业务 API 更“花哨”：字段可能缺失或为 `null`、同一个字段在不同模态下类型完全不同、流式响应还是按行切片的事件流。

### 延迟解析与严格/宽松模式

在工具调用场景中，协议层还不知道模型具体要调用哪个工具，此时应当像 Go 的 `json.RawMessage` 一样**先保留原始 JSON 文本**，等路由到目标工具后再交给 `parse_into` 精确校验：

```python
from pydantic import BaseModel, ConfigDict


class ToolCall(BaseModel):
    """延迟解析：协议层只保存原始参数字符串，按工具名分发后再强类型解析。"""

    name: str
    arguments: str


# 测试 / 严控工具入参时开启 extra="forbid"，防止静默吞掉拼写错误的字段
class WeatherArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    city: str
    unit: str = "celsius"


# 消费模型完整响应时保持默认 extra="ignore"，兼容各家模型厂商随时新增的扩展字段
```

### 处理联合类型字段（多模态 `content`）

OpenAI 兼容协议中最典型的“联合类型”就是 `message.content`：纯文本对话时它是**字符串**，带图片或音频时它变成**对象数组**。

用 Pydantic v2 的**判别联合类型（Discriminated Union）**，只需几行声明就能实现类型安全校验与双向无损序列化，省去手写自定义反序列化分支：

```python
from typing import Annotated, Literal
from pydantic import BaseModel, Field


class TextPart(BaseModel):
    type: Literal["text"] = "text"
    text: str


class ImageURL(BaseModel):
    url: str


class ImageURLPart(BaseModel):
    type: Literal["image_url"] = "image_url"
    image_url: ImageURL


ContentPart = Annotated[TextPart | ImageURLPart, Field(discriminator="type")]
MessageContent = str | list[ContentPart]


class Message(BaseModel):
    role: Role
    content: MessageContent
```

无论上游传来 `{"role": "user", "content": "你好"}`，还是多模态数组 `[{"type": "text", "text": "..."}, {"type": "image_url", ...}]`，`Message.model_validate(...)` 都能精准路由到对应类型，且 `model_dump()` 往返完全一致。

### 安全序列化

记录观测日志、落盘排障快照时，经常会遇到包含 `datetime`、`BaseModel` 甚至循环引用的对象。封装一个永不抛异常的 `safe_json`，避免一条日志把主流程打崩：

```python
import json
from typing import Any
from pydantic import BaseModel


def safe_json(obj: Any) -> str:
    """安全序列化任意对象，用于日志与排障，永不因序列化失败抛出异常。"""
    try:
        if isinstance(obj, BaseModel):
            return obj.model_dump_json()
        return json.dumps(obj, ensure_ascii=False, default=str)
    except Exception as exc:
        return json.dumps({"error": f"marshal failed: {exc}"}, ensure_ascii=False)
```

### 解析 LLM 的 SSE 事件流

当请求体设置 `"stream": true` 时，服务端返回的 `Content-Type` 为 `text/event-stream`，内容是逐行推送的 SSE 文本帧：

```text
: keep-alive comment

data: {"choices":[{"delta":{"content":"你"},"finish_reason":null}]}

data: {"choices":[{"delta":{"content":"好"},"finish_reason":null}]}

data: {"choices":[{"delta":{},"finish_reason":"stop"}]}

data: [DONE]
```

在 `src/minicall/llm/stream.py` 中实现最小且健壮的 SSE 解析器：

```python
import json
from collections.abc import AsyncIterator
import httpx
from minicall.llm.types import StreamChunk


async def iter_sse_chunks(response: httpx.Response) -> AsyncIterator[StreamChunk]:
    """解析 OpenAI 兼容接口的 SSE 响应流。"""
    async for line in response.aiter_lines():
        line = line.strip()
        if not line or line.startswith(":"):
            continue
        if not line.startswith("data:"):
            continue

        payload = line.removeprefix("data:").strip()
        if payload == "[DONE]":
            break

        event = json.loads(payload)
        choices = event.get("choices") or []
        if not choices:
            continue

        choice = choices[0]
        delta = choice.get("delta") or {}
        content = delta.get("content") or ""
        finish_reason = choice.get("finish_reason")
        if content or finish_reason:
            yield StreamChunk(content=content, finish_reason=finish_reason)
```

配合 `httpx` 的流式上下文使用，连接生命周期由 `async with` 严格托管：

```python
async with client.stream("POST", url, headers=headers, json=payload) as resp:
    resp.raise_for_status()
    async with aclosing(iter_sse_chunks(resp)) as chunks:
        async for chunk in chunks:
            print(chunk.content, end="", flush=True)
```

## 1.7 离线测试：参数化与 `MockTransport`

AI 工程代码如果不解耦测试，很快就会陷入困境：真实模型调用慢、花钱、输出带随机性，而且 CI 环境里没有生产 API Key。

正确的做法是在两个层次上用抽象切开外部依赖：业务编排层依赖 `Provider` 协议（注入 `MockProvider`），传输与协议层则借助 `httpx.MockTransport` 在内存里直接模拟 HTTP 服务端（无需起本地端口，比真实 Socket 更快、更确定）。

```mermaid
flowchart TB
    AGENT["Agent 运行时 / CLI"] --> PROTO["Provider (Protocol)"]
    PROTO -->|生产环境| REALP["OpenAICompatProvider"]
    PROTO -->|编排层单测| MOCKP["MockProvider<br/>固定返回 / 模拟多轮与错误"]
    REALP --> RT["RetryTransport"]
    RT -->|生产环境| NET["AsyncHTTPTransport<br/>真实外部 LLM API"]
    RT -->|传输与协议单测| MOCKT["httpx.MockTransport<br/>内存模拟 429 / 5xx / SSE 流"]
```

### 纯逻辑参数化测试

用 `@pytest.mark.parametrize` 对标 Go 的表驱动测试，集中验证 `parse_retry_after` 的各类输入边界：

```python
from datetime import UTC, datetime, timedelta
import httpx
import pytest
from minicall.transport.client import parse_retry_after


@pytest.mark.parametrize(
    ("header_val", "expected"),
    [
        (None, 0.0),
        ("3", 3.0),
        ("1.5", 1.5),
        ("-2", 0.0),
        ("soon", 0.0),
    ],
)
def test_parse_retry_after_seconds(header_val: str | None, expected: float) -> None:
    headers = httpx.Headers({"Retry-After": header_val} if header_val is not None else {})
    assert parse_retry_after(headers) == expected


def test_parse_retry_after_http_date() -> None:
    now = datetime(2026, 12, 22, 8, 0, 0, tzinfo=UTC)
    http_date = (now + timedelta(seconds=12)).strftime("%a, %d %b %Y %H:%M:%S GMT")
    headers = httpx.Headers({"Retry-After": http_date})
    assert parse_retry_after(headers, now=now) == pytest.approx(12.0, abs=0.5)
```

### `MockTransport` 离线网络与 SSE 测试

利用 `build_llm_http_client(..., base_transport=httpx.MockTransport(handler))`，把真实网络层替换成内存回调，同时验证三件关键行为：**429 重试且 POST Body 不丢失**、**外层超时立即打断退避等待**、**SSE 事件流逐块解析**：

```python
import asyncio
import time
import httpx
import pytest
from minicall.llm.stream import collect_stream, iter_sse_chunks
from minicall.transport.client import RetryConfig, build_llm_http_client


async def test_retry_transport_retries_429_and_replays_post_body() -> None:
    hits = 0
    seen_bodies: list[bytes] = []

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal hits
        hits += 1
        seen_bodies.append(request.content)
        if hits == 1:
            return httpx.Response(429, headers={"Retry-After": "0"})
        return httpx.Response(200, json={"ok": True})

    retry = RetryConfig(max_retries=3, base_delay=0.001, max_delay=0.01)
    async with build_llm_http_client(
        retry_cfg=retry, base_transport=httpx.MockTransport(handler)
    ) as client:
        resp = await client.post("https://api.example.com/chat", json={"msg": "hi"})

    assert resp.status_code == 200
    assert resp.json() == {"ok": True}
    assert hits == 2
    assert seen_bodies[0] == seen_bodies[1] == b'{"msg":"hi"}'


async def test_retry_transport_respects_outer_timeout_cancellation() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(429, headers={"Retry-After": "10"})

    retry = RetryConfig(max_retries=3, base_delay=5.0)
    start = time.monotonic()
    async with build_llm_http_client(
        retry_cfg=retry, base_transport=httpx.MockTransport(handler)
    ) as client:
        with pytest.raises(TimeoutError):
            async with asyncio.timeout(0.05):
                await client.post("https://api.example.com/chat", json={})

    assert time.monotonic() - start < 0.5


async def test_iter_sse_chunks() -> None:
    sse_payload = (
        ": keep-alive comment\n\n"
        'data: {"choices":[{"delta":{"content":"你"},"finish_reason":null}]}\n\n'
        'data: {"choices":[{"delta":{"content":"好"},"finish_reason":null}]}\n\n'
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'
        "data: [DONE]\n\n"
    )

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={"Content-Type": "text/event-stream"},
            content=sse_payload.encode("utf-8"),
        )

    async with build_llm_http_client(
        base_transport=httpx.MockTransport(handler)
    ) as client:
        async with client.stream("POST", "https://api.example.com/chat") as resp:
            chunks = await collect_stream(iter_sse_chunks(resp))

    assert "".join(c.content for c in chunks) == "你好"
    assert chunks[-1].finish_reason == "stop"
```

执行 `uv run pytest -v`，整套测试在 200 毫秒内离线跑完，完全不需要配置任何真实 API Key。

## 配套练习：`minicall` 命令行问答工具

把本讲的所有构件拼起来，实现一个可运行的命令行工具 `minicall`：发一次问题，拿回模型回答与 Token 用量（进阶可支持 `--stream` 流式打印）。

### 功能要求

- 从环境变量读取 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`；
- 从命令行参数接收问题，调用 `/chat/completions`；
- 打印模型回答与本次 `input/output` Token 用量；
- 按下 `Ctrl+C`（`SIGINT`）时立即取消在途请求并体面退出。

### 验收清单

- 用 1.4 的 `ChatRequest` / `ChatResponse` / `Message` 组织入参与结果；
- 用 1.5 的 `build_llm_http_client()` 发起请求，自动具备连接池与 429/5xx 重试；
- 用 `asyncio.timeout` 约束单次调用超时，并在取消时确保关闭客户端连接；
- 用 1.6 的 Pydantic 校验与 `iter_sse_chunks` 解析响应；
- 为 `parse_retry_after`、429 重试与 SSE 解析补全离线 `pytest` 测试。

### 入口骨架（`src/minicall/cli.py`）

```python
from __future__ import annotations

import argparse
import asyncio
import os
import sys
from dataclasses import dataclass

from minicall.llm.types import ChatRequest, ChatResponse, Message, Role
from minicall.transport.client import build_llm_http_client


@dataclass(frozen=True, slots=True)
class Config:
    base_url: str
    api_key: str
    model: str


def load_config_from_env() -> Config:
    """TODO: 读取 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL，缺关键配置时给出明确提示。"""
    api_key = os.getenv("LLM_API_KEY", "").strip()
    if not api_key:
        raise ValueError("请先设置环境变量 LLM_API_KEY")
    return Config(
        base_url=os.getenv("LLM_BASE_URL", "https://api.deepseek.com").rstrip("/"),
        api_key=api_key,
        model=os.getenv("LLM_MODEL", "deepseek-chat"),
    )


async def run_once(cfg: Config, question: str, *, stream: bool = False) -> None:
    """
    TODO: 补全本模块综合验收逻辑：
    1. 构造 ChatRequest(model=cfg.model, messages=[Message(role=Role.USER, content=question)], stream=stream)
    2. 在 async with build_llm_http_client() as client 与 async with asyncio.timeout(120) 内发请求
    3. 非流式：解析 choices[0].message.content 与 usage，封装为 ChatResponse 并打印
    4. 流式（进阶）：使用 client.stream(...) + aclosing(iter_sse_chunks(resp)) 逐字输出
    """
    raise NotImplementedError("TODO: 实现 run_once")


def main() -> None:
    parser = argparse.ArgumentParser(prog="minicall", description="最小 AI 命令行问答工具")
    parser.add_argument("--stream", action="store_true", help="启用 SSE 流式输出")
    parser.add_argument("question", nargs="+", help="要向模型提出的问题")
    args = parser.parse_args()

    try:
        cfg = load_config_from_env()
        question = " ".join(args.question)
        # asyncio.run 在收到 Ctrl+C 时会自动向主 Task 注入 CancelledError 并完成清理
        asyncio.run(run_once(cfg, question, stream=args.stream))
    except KeyboardInterrupt:
        print("\n已取消本次请求。", file=sys.stderr)
        sys.exit(130)
    except Exception as exc:
        print(f"\n出错: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
```

在 `pyproject.toml` 中将 `[project.scripts]` 的入口指向 `minicall = "minicall.cli:main"`，完成后即可直接运行：

```bash
make run QUESTION="用一句话总结 AsyncBaseTransport 的优势"
```

## 小结

回顾这一讲搭建起来的五块工程基石：

1. **清晰的 `src/` 分层与 `uv` 工具链**：入口（`cli.py`）、领域契约（`llm/`）与基础设施（`transport/`）单向依赖；
2. **`AsyncIterator` + `aclosing`**：既拥有流式低延迟与自然背压，又杜绝消费侧提前退出造成的连接泄漏；
3. **正交的取消与上下文机制**：`asyncio.timeout` + 协作式 `CancelledError` 负责生命周期，`contextvars` 负责跨协程透传 `trace_id`；
4. **`Protocol` + PEP 695 泛型 + Pydantic v2**：用最小接口隔离模型厂商差异，用判别联合类型与延迟解析驯服复杂 JSON；
5. **`RetryTransport` + `MockTransport`**：把重试、抖动、限流做成可复用中间件，让整套客户端与 SSE 解析器在百毫秒内完成离线测试。

有了这套稳固的 Python 异步工程骨架，下一讲我们就可以在此基础上正式接入多家主流 LLM 平台，封装完整的 Provider 适配层。

## 参考资料

- [Python 官方文档：`asyncio` — 异步 I/O 与结构化超时](https://docs.python.org/3/library/asyncio.html)
- [Python 官方文档：`contextvars` — 异步上下文变量](https://docs.python.org/3/library/contextvars.html)
- [HTTPX 官方文档：Async Support & Custom Transports](https://www.python-httpx.org/advanced/transports/)
- [Pydantic v2 官方文档：Discriminated Unions & Validation](https://docs.pydantic.dev/latest/concepts/unions/)
- [uv 官方文档：Python 项目与包管理](https://docs.astral.sh/uv/)
- 课程结构与章节编排致谢并参考自李文周教程：[M01 Go 语言 AI 开发基础](https://liwenzhou.com/courses/ai-agent/01-go-ai-agent-basics/)，本文基于 Python 3.12+ 现代异步生产栈进行了全面重构与重写。
