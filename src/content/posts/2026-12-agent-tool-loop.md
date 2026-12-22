---
title: "Agent 运行时设计：从 Tool Loop 到状态隔离"
description: "拆解生产级 AI Agent 的执行循环、工具契约校验、上下文压缩与状态快照机制，避免失控的幻觉调用。"
pubDate: 2026-12-10
tags: ["AI Agent", "架构设计", "Python"]
readingTime: "8 分钟"
featured: true
---

把大模型接入业务后端时，最容易让人掉以轻心的，就是写一个看似优雅的 `while True` 工具调用循环。演示环境里它总能顺利跑通，一旦进入真实流量，超时重试、工具参数幻觉、上下文雪崩和跨会话状态污染会同时涌出来。

这篇笔记记录一套我在后端服务里落地 **Agent Runtime** 的最小可行架构：**让模型负责推理与决策，让确定性的运行时代码负责边界、权限与状态。**

## 为什么朴素的 Tool Loop 会失控

一个没有护栏的循环通常长这样：模型吐出工具调用 → 服务端直接执行 → 把整段 JSON 塞回消息历史 → 继续请求模型。它会很快遇到三个工程问题：

1. **预算失控**：单次任务陷入重复探测，Token 消耗和延迟呈线性甚至指数增长。
2. **上下文中毒**：某个工具返回了 40KB 的堆栈或原始日志，瞬间挤占注意力窗口，导致后续指令漂移。
3. **副作用不可重入**：写入数据库或调用外部支付接口后超时，重试循环再次触发同一写操作。

## 运行时核心调度链路

把工具调用看作**带状态机约束的异步作业**，每一次迭代都必须经过契约校验、权限检查、预算扣减和观测落盘四个闸门：

```mermaid
sequenceDiagram
    participant U as User / API
    participant R as Agent Runtime
    participant L as LLM Router
    participant T as Tool Sandbox

    U->>R: 提交任务 + 会话ID + 预算上限
    loop step <= max_steps
        R->>L: 发送压缩后的上下文 + Tool Schema
        L-->>R: 返回思考与 tool_call
        alt 无需调用工具
            R-->>U: 产出最终回答 & 持久化快照
        else 需要调用工具
            R->>R: 校验参数 Schema / 幂等键 / 预算
            R->>T: 隔离上下文执行工具
            T-->>R: 返回结构化摘要 (截断大输出)
            R->>R: 追加 Observation 并写入 Checkpointer
        end
    end
```

## 最小化的带护栏执行器实现

下面是一个精简的 Python 骨架，重点演示**步数预算、单次工具超时、以及输出截断与状态隔离**：

```python
from dataclasses import dataclass, field
from typing import Any, Callable
import asyncio
import json


@dataclass
class RunBudget:
    max_steps: int = 8
    max_tool_chars: int = 4000
    tool_timeout_sec: float = 12.0


@dataclass
class AgentState:
    run_id: str
    messages: list[dict[str, Any]] = field(default_factory=list)
    seen_calls: set[str] = field(default_factory=set)
    steps: int = 0


async def execute_tool_guarded(
    name: str,
    args: dict[str, Any],
    registry: dict[str, Callable[..., Any]],
    budget: RunBudget,
) -> str:
    if name not in registry:
        return json.dumps({"error": f"unknown_tool:{name}"}, ensure_ascii=False)

    try:
        raw = await asyncio.wait_for(
            registry[name](**args),
            timeout=budget.tool_timeout_sec,
        )
    except asyncio.TimeoutError:
        return json.dumps({"error": "tool_timeout", "tool": name})
    except Exception as exc:
        return json.dumps({"error": type(exc).__name__, "detail": str(exc)[:300]})

    text = json.dumps(raw, ensure_ascii=False) if not isinstance(raw, str) else raw
    if len(text) > budget.max_tool_chars:
        return (
            text[: budget.max_tool_chars]
            + f"\n...[truncated {len(text) - budget.max_tool_chars} chars]"
        )
    return text
```

## 状态隔离的三条实用边界

在实际部署时，我会坚持三个极其简单但收益最高的隔离原则：

### 1. 只读工具与写工具分离

所有读取数据库、查询日志、检索知识库的工具可以自动重试和并行执行；凡是涉及状态变更的写工具，必须强制附带 `idempotency_key`，并在高风险操作前挂起等待人工确认。

### 2. 工具原始结果不直接进主上下文

长日志、大表格和检索文档一律先落到临时存储（返回短 `artifact_id` + 摘要），主对话上下文只保留模型做下一步决策真正需要的信息。这既能控成本，也能显著减少「Lost in the Middle」。

### 3. 每次迭代可重放

把 `state.messages`、`seen_calls` 与 `tool_results` 按 `step` 写入 Checkpointer。出现线上 Bad Case 时，直接拉出那一步的快照就能在本地复现，而不需要靠猜 Prompt。

> 好的 Agent 运行时，不是让模型变得更「自由」，而是为不确定性的推理装上确定的工程轨道。

## 下一步思考

当单 Agent 的工具集合超过 20 个时，Prompt 描述本身的信噪比会骤降。下一阶段值得深入的方向是**按意图动态挂载工具子集**以及**基于评估集的自动化回归测试**。
