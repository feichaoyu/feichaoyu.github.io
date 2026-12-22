---
title: "Agent 上下文与记忆分层：短期状态、摘要压缩与外部存储"
description: "拆解多轮工具调用中的上下文膨胀问题，通过工作窗口、滚动摘要和外部 Artifact 存储三层结构保持推理清醒。"
pubDate: 2026-12-16
tags: ["AI Agent", "架构设计", "Python"]
readingTime: "8 分钟"
featured: true
---

上一讲把 Agent 的核心循环关进了有预算、有超时的护栏里。但在真实的生产任务中，即使单步工具不报错，**上下文窗口也会随着轮次悄悄变浑浊**：系统指令被冲淡、早期关键决策沉入「中间盲区」、每次请求的输入 Token 成本持续攀升。

解决这个问题的关键不是盲目换更大的窗口，而是像设计操作系统内存层级一样，给 Agent 搭建**清晰的分层记忆结构**。

## 三层记忆架构

把所有信息分成「每一轮都必须看见」和「需要时再按需读取」两类：

```mermaid
flowchart LR
    A[原始工具输出 / 长对话] --> B{分层路由器}
    B -->|近 K 轮热数据| C[L1 工作窗口<br/>System + Recent Turns]
    B -->|历史结论提炼| D[L2 滚动摘要<br/>Pinned Facts & Plan]
    B -->|大体积原文/日志| E[L3 外部存储<br/>Artifact / Vector DB]
    C --> F[LLM 推理请求]
    D --> F
    E -->|按 ID / 检索按需加载| C
```

- **L1 工作窗口（Working Window）**：固定保留系统约束、当前任务目标与最近几轮完整交互。
- **L2 滚动摘要（Rolling Summary）**：当历史轮次超过阈值时，将早期步骤压缩为结构化状态（已完成什么、验证了什么、哪些约束不可违反）。
- **L3 外部存储（External Store）**：所有长日志、表格与原文文档先落盘，对话流里只留短指针（`artifact_id`）和摘要。

## 最小化的上下文预算裁剪器

下面的 Python 代码演示如何在每轮请求模型前，对历史消息做确定性的预算裁剪，同时保护 `system` 指令与最近一轮工具观察：

```python
from typing import Any


def estimate_tokens(text: str) -> int:
    # 粗略估算：英文约 4 字符 1 token，中文约 1.5 字符 1 token，取保守上界
    return max(1, len(text) // 2)


def pack_context(
    system_prompt: str,
    summary: str,
    history: list[dict[str, Any]],
    budget_tokens: int = 6000,
    keep_recent: int = 6,
) -> list[dict[str, Any]]:
    packed: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    used = estimate_tokens(system_prompt)

    if summary.strip():
        summary_msg = {
            "role": "system",
            "content": f"[已归档历史摘要]\n{summary.strip()}",
        }
        packed.append(summary_msg)
        used += estimate_tokens(summary_msg["content"])

    recent = history[-keep_recent:] if keep_recent > 0 else []
    selected: list[dict[str, Any]] = []
    for msg in reversed(recent):
        cost = estimate_tokens(str(msg.get("content", "")))
        if used + cost > budget_tokens and selected:
            break
        selected.append(msg)
        used += cost

    packed.extend(reversed(selected))
    return packed
```

## 防止摘要失真的两条经验

1. **禁止覆盖关键硬约束**：把用户的明确限制（比如「不要修改全局配置」「只允许只读查询」）独立放到固定槽位，绝不让摘要模型自由改写。
2. **用引用代替复制**：摘要里保留文件路径、命令 ID 或 `artifact_id`，模型如果后续确实需要核对原文细节，再通过工具按指针回查。

> 上下文工程的本质是注意力管理：留给模型的信息越少而准，它的判断就越稳定。
