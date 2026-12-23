---
title: "深入理解 AI Agent"
author: "李博杰"
subtitle: "设计原理与工程实践"
year: "2026"
category: "AI Agent"
spineColor: "#1f3a60"
spineAccent: "#f4f1ea"
height: 300
thickness: 58
quote: "Agent = LLM + 上下文 + 工具。好的设计原则能穿越模型的迭代周期，因为它们描述的是智能系统与世界交互的基本模式。"
pdfUrl: "/books/ai-agents-in-depth-zh-cn.pdf"
totalPages: 312
version: "v2.0 · 2026-09-19"
repoUrl: "https://github.com/bojieli/ai-agent-book"
chapters:
  - title: "引言"
    page: 9
  - title: "第 1 章 AI Agent 入门"
    page: 15
  - title: "第 2 章 上下文工程"
    page: 38
  - title: "第 3 章 用户记忆和知识库"
    page: 80
  - title: "第 4 章 工具"
    page: 110
  - title: "第 5 章 Coding Agent 与通用 Agent"
    page: 129
  - title: "第 6 章 交互：观察与动作空间的扩展"
    page: 161
  - title: "第 7 章 Agent 的评估"
    page: 191
  - title: "第 8 章 模型后训练"
    page: 223
  - title: "第 9 章 Agent 的持续进化"
    page: 263
  - title: "第 10 章 多 Agent 协作"
    page: 279
  - title: "后记：回到 Agent = LLM + 上下文 + 工具"
    page: 310
order: 1
---

本书由李博杰基于图灵《AI Agent 实战营》课程讲义及 Pine AI 长流程工程实践系统整理并**开源发布**。全书围绕核心公式 `Agent = LLM + 上下文 + 工具`，分为两大部分共十章：

- **第一部分（第 1–6 章）：如何构建 Agent** — 从 ReAct 循环与 Harness 工程出发，深入上下文工程、记忆与 RAG、工具生态、Coding Agent 以及异步/语音/GUI/机器人交互扩展。
- **第二部分（第 7–10 章）：如何提升 Agent 能力** — 系统拆解评估体系、模型后训练（SFT / RL）、基于运行经验的持续进化与多 Agent 协作架构。

## 阅读建议

- **快速建立全局观**：优先阅读第 1 章与第 2 章（初次阅读可先跳过 KV Cache 底层原理细节）。
- **关注训练与优化**：结合第 7 章评估方法直接切入第 8 章模型后训练。
- **配套开源代码**：全部实验与章节代码位于 [bojieli/ai-agent-book](https://github.com/bojieli/ai-agent-book)。
