---
title: "LightLoop Runtime"
subtitle: "面向状态隔离的轻量 AI Agent 引擎"
year: "2026"
role: "架构设计与核心开发"
status: "原型演进"
stack: ["Python", "FastAPI", "AsyncIO", "PostgreSQL"]
summary: "为多工具调用设计的轻量化后端运行时，内置步数预算、参数 Schema 校验、大输出外置化与可重放 Checkpointer。"
accent: "#d97757"
order: 2
---

## 为什么做这件事

在接入多种模型供应商和业务工具时，我发现大多数重型框架的抽象层过于厚重，排查一次工具调用失败往往要穿过十几层回调。因此我按最小原则设计了一套 **LightLoop Runtime**，只保留生产环境最刚需的四个原语：

1. **Tool Registry & Schema Gate**：基于强类型定义自动校验模型输出参数，失败时返回结构化纠偏提示。
2. **Budget & Timeout Guard**：按任务维度限制最大迭代步数、Token 预算与单工具超时。
3. **Artifact Offloading**：超长检索结果或堆栈自动落盘并返回摘要指针，避免污染主上下文。
4. **Step Checkpointer**：每次工具观察值持久化落库，支持按 `run_id + step` 精确回放调试。

## 设计取舍

它刻意不做复杂的拖拽式画布，而是把重心放在**可观测性、幂等边界和失败恢复**上——这是后端服务真正决定 AI 功能能否稳定上线的关键。
