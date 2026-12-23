---
title: "M09 Context Engineering：Token 门控、历史压缩、结果外置与动态工具暴露"
description: "系统治理长周期 Agent 运行中的上下文膨胀：剖析 Lost in the Middle、Context Rot 与注意力稀释三大现象，并落地 Token 预算门控、历史 Compaction、FileMemory 结果外置、动态工具暴露、结构化 WorkNote 与 Prompt Caching 组装流程。"
pubDate: 2026-12-22T18:10:00+08:00
tags: ["AI Agent", "Python", "上下文工程", "架构设计"]
readingTime: "20 分钟"
featured: true
---

尽管现代模型的上下文窗口已经扩大到数十万乃至 1M Token，但在真实的长周期 Agent 任务里，把所有对话、工具日志、RAG 文档和几十个 MCP 工具定义一股脑塞进窗口，依然会导致三大恶果：**准确率断崖下降、首字延迟（TTFT）飙升、账单成倍爆炸**。

这一讲把 M03 建立的「注意力预算」心智落成一个可复用的 Python 治理包 `ctxeng`，用一条总纲统领所有手段：**让常驻上下文只保留此刻必需的、结论性的信息；把过程性、大体积、可按需取回的信息移出上下文。**

## 学习目标

完成这一讲后，你将能够：

1. 讲清长上下文的三大失效现象（Lost in the Middle、Context Rot、Attention Dilution）以及 `KV Cache` 与 `Prompt Cache` 的区别；
2. 识别上下文膨胀的四大源头并建立 `Context Engineering = Selection + Compression + Routing + Caching` 工程框架；
3. 实现分项与总量双重检查的 `ContextBudgetGate` 预算门控器；
4. 实现高保真历史压缩 `compact_messages`（Compaction）与带防死循环保护的 `assemble_messages`；
5. 实现大结果磁盘外置 `FileMemory`、动态工具暴露 `select_tools` 与结构化工作笔记 `WorkNote`。

## 9.1 为什么百万窗口依然需要 Context Engineering

原生 Transformer 的全注意力计算复杂度与序列长度呈平方级增长趋势，KV Cache 显存占用也随之攀升；更重要的是**物理 Token 空间不等于有效注意力空间**：

- **Lost in the Middle（中间遗忘）**：关键事实落在长上下文中段时，模型召回准确率明显低于首尾（因此 RAG 片段排布不要把最关键的埋在中间）；
- **Context Rot（上下文腐烂）**：多轮运行 20 步以后，开头的硬规则逐渐被后续噪声冲淡；
- **Attention Dilution（注意力稀释）**：有效信号被 90% 的冗余日志和无关工具描述淹没，模型即便“看得见”也容易判断走偏。

```mermaid
flowchart TB
    IN["四大膨胀源"] --> S1["1. 对话历史线性增长"]
    IN --> S2["2. 工具返回大段日志/文档"]
    IN --> S3["3. MCP 工具定义超载"]
    IN --> S4["4. 检索片段噪声堆积"]
    S1 --> G1["Compaction 历史摘要压缩"]
    S2 --> G2["FileMemory 落盘外置 + 引用读回"]
    S3 --> G3["SelectTools 按意图动态暴露"]
    S4 --> G4["小 Top-K + Rerank + Citations"]
    G1 & G2 & G3 & G4 --> GATE["ContextBudgetGate 预算门控组装"]
```

### 辨析：`KV Cache` vs `Prompt Cache`

- **KV Cache**：推理引擎内部显存级缓存，避免自回归逐 Token 生成时重复算历史层的 K/V 矩阵，应用层无法直接操控；
- **Prompt Cache（Prefix Cache）**：模型厂商在 API 层开放的前缀计算复用能力，应用层必须通过**把稳定内容（System、工具定义、L1 Skill 列表）置顶、动态时间戳和历史放后**来最大化命中率。

## 9.2 Token 预算门控器：`ContextBudgetGate`

把预算变成每次调用前的可执行守门员（`src/minicall/ctxeng.py`）：分项超标和总量超标同时报警，驱动对应的治理动作（通常把注意力预算设在物理窗口的 60% 以下，并预留输出空间）：

```python
from dataclasses import dataclass
from minicall.prompt import estimate_tokens


@dataclass(frozen=True, slots=True)
class ContextBudgetGate:
    """入口预算门控器：同时检查分项与总量预算，返回超标维度作为治理触发信号。"""

    total: int = 0
    system_prompt: int = 0
    tools: int = 0
    history: int = 0
    retrieved: int = 0

    def check_over(
        self,
        *,
        system_prompt: str = "",
        tools: str = "",
        history: str = "",
        retrieved: str = "",
    ) -> dict[str, int]:
        over: dict[str, int] = {}
        parts = {
            "system": (system_prompt, self.system_prompt),
            "tools": (tools, self.tools),
            "history": (history, self.history),
            "retrieved": (retrieved, self.retrieved),
        }
        total_used = 0
        for name, (text, limit) in parts.items():
            tokens = estimate_tokens(text) if text else 0
            total_used += tokens
            if limit > 0 and tokens > limit:
                over[name] = tokens - limit
        if self.total > 0 and total_used > self.total:
            over["total"] = total_used - self.total
        return over
```

## 9.3 历史压缩（Compaction）与防死循环组装

对话历史是最持续的膨胀源。Compaction 保留首条 `system` 硬规则与最近 `keep_recent` 条原文细节，把夹在中间的早期历史高保真折叠为结构化摘要（保留关键 ID、已确认约束、已完成动作与待办）：

```python
from collections.abc import Awaitable, Callable
from minicall.agent_core import Message, Role


async def compact_messages(
    messages: list[Message],
    keep_recent: int,
    summarize: Callable[[list[Message]], Awaitable[str]],
) -> list[Message]:
    """保留 system 与最近 keep_recent 条原文，将较早消息压缩为摘要。"""
    if len(messages) <= keep_recent + 1:
        return messages
    system_msg = messages[0]
    older = messages[1 : len(messages) - keep_recent]
    recent = messages[len(messages) - keep_recent :]
    summary = await summarize(older)
    return [
        system_msg,
        Message(role=Role.USER, content=f"【早前对话摘要，据此延续】\n{summary}"),
        *recent,
    ]


async def assemble_messages(
    messages: list[Message],
    *,
    budget: ContextBudgetGate,
    keep_recent: int,
    summarize: Callable[[list[Message]], Awaitable[str]],
) -> list[Message]:
    """组装总闸：历史超预算则触发压缩；若已压到最小骨架仍超标则跳出防死循环。"""
    cur = list(messages)
    while budget.history > 0 and estimate_tokens("\n".join(m.content for m in cur)) > budget.history:
        compacted = await compact_messages(cur, keep_recent, summarize)
        if len(compacted) >= len(cur):
            break
        cur = compacted
    return cur
```

## 9.4 工具结果外置：`FileMemory`

某次读文件或查数据库工具一次性返回 30KB 文本，如果直接塞进对话流，后面每一轮请求都要反复为这 30KB 买单。借鉴操作系统虚拟内存，把超过阈值的输出落盘外置，主上下文里只留**短摘要 + `artifact_id` 指针**，再配一个 `read_memory` 工具供模型按需回查：

```python
import time
from pathlib import Path


class FileMemory:
    """工具结果外置存储：超大结果落盘，主上下文只保留引用 ID 与预览摘要。"""

    def __init__(self, directory: str | Path) -> None:
        self._dir = Path(directory)

    def offload(self, content: str, threshold_tokens: int = 600) -> str:
        if estimate_tokens(content) <= threshold_tokens:
            return content
        self._dir.mkdir(parents=True, exist_ok=True)
        artifact_id = f"mem-{time.time_ns()}"
        (self._dir / f"{artifact_id}.txt").write_text(content, encoding="utf-8")
        preview = content[:200].replace("\n", " ")
        return (
            f"[内容已外置 id={artifact_id}，摘要：{preview}…"
            "（如需查看全文请调用 read_memory 工具）]"
        )

    def read(self, artifact_id: str) -> str:
        safe = Path(artifact_id).name  # 防路径穿越
        return (self._dir / f"{safe}.txt").read_text(encoding="utf-8")
```

## 9.5 动态工具暴露与结构化工作笔记

### 1. 动态工具暴露（`select_tools`）

接入几个大型 MCP Server 后，工具总数轻易超过 50 个，光 Schema 就能吃掉上万 Token 并显著拉低工具选择准确率。运行期按当前任务动态筛选最相关的 `max_n` 个工具（下方为关键词基线，生产可替换为 M07 的工具描述 Embedding 语义召回）：

```python
from collections.abc import Sequence
from minicall.agent_core import Tool


def select_tools(query: str, all_tools: Sequence[Tool], max_n: int = 8) -> list[Tool]:
    q = query.lower()

    def _score(tool: Tool) -> int:
        tokens = set(tool.name.lower().replace("_", " ").split()) | set(
            tool.description.lower().split()
        )
        return sum(1 for tok in tokens if tok and tok in q)

    return sorted(all_tools, key=_score, reverse=True)[:max_n]
```

### 2. 结构化外部工作笔记（`WorkNote`）与子 Agent 隔离

长任务与其在几十轮混乱日志里苦苦寻觅目标和已验证结论，不如让 Agent 维护一份轻量外部结构化笔记；压缩历史或重启会话后直接读取笔记即可瞬间恢复状态：

```python
from datetime import UTC, datetime
from pydantic import BaseModel, Field


class WorkNote(BaseModel):
    goal: str
    facts: dict[str, str] = Field(default_factory=dict)
    todo: list[str] = Field(default_factory=list)
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
```

配合 M08 的**隔离 Subagent**（子代理内部探索不回灌主上下文，仅交回浓缩结论）以及供应商原生的 **Prompt Caching** 与 **Citations**，整条长周期上下文治理闭环就完整了。

## 配套练习：给 Agent 装上上下文治理并绘制 Token 曲线

1. 给 M04 的 `Agent` 挂载一个会返回 5000 字长文档的 `read_doc` 工具；
2. 连续执行 12 轮多步对话，记录「未治理」与「接入 `ContextBudgetGate` + `assemble_messages` + `FileMemory.offload` + `read_memory`」两种模式下每轮的输入 Token 数；
3. 对比两组曲线的增长斜率与最终回答关键事实留存率；
4. 为 `ContextBudgetGate.check_over`、`assemble_messages`、`FileMemory` 和 `select_tools` 编写离线 `pytest` 单测。

## 本章小结

| 治理构件 | 针对的膨胀源 | 核心策略 |
| --- | --- | --- |
| `ContextBudgetGate` | 全量总闸 | 在触及注意力拐点前主动报警 |
| `compact_messages` / `assemble_messages` | 对话历史 | 留 `system` + 近期原文，早期高保真折叠 |
| `FileMemory` | 大工具输出 / 检索片段 | 超过阈值落盘，主上下文只留引用指针与摘要 |
| `select_tools` | 大规模工具 Schema | 按任务意图动态筛选暴露子集 |
| `WorkNote` + 隔离 Subagent | 跨轮状态漂移 | 常驻上下文只留结论，过程细节全部外置 |

## 思考题

1. 上下文治理后 Token 省下来了，但怎么证明回答质量和工具召回率没有悄悄退化？（见 M10 评估体系）
2. `estimate_tokens` 与真实模型 tokenizer 存在误差，在逼近硬上限的关键路径上应该如何引入精确计数或安全缓冲系数？
3. Compaction 摘要由模型生成，如果模型在摘要里漏掉了一个关键订单号或用户硬禁令，如何用结构化固定槽位（如 `pinned_constraints`）彻底避免丢失？

## 参考资料

- [Liu et al.: Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172)
- [Anthropic: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [OpenAI Prompt Caching Guide](https://platform.openai.com/docs/guides/prompt-caching)
- 课程结构参考自李文周教程：[M09 Context Engineering（上下文工程）](https://liwenzhou.com/courses/ai-agent/09-context-engineering/)，本文基于 Python 3.12+ 异步栈重构并补齐单元测试。
