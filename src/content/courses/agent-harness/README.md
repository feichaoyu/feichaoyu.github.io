---
title: "从 0 开始构建 Agent Harness"
subtitle: "打破黑盒困境，像写操作系统一样构建工业级 Agent 运行时引擎"
category: "AI 工程"
level: "硬核实战"
summary: "抛弃厚重的黑盒框架，使用 Go 语言从零手写一套轻量、可控、可观测的工业级 Agent Harness 引擎（go-tiny-claw）：涵盖 Main Loop、独立 Thinking、多模型 Provider、极简工具与并发执行、上下文压缩与文件记忆、错误自愈、Middleware 安全审批、Subagent 与 Benchmark 评测。"
accent: "#d97757"
order: 0
pubDate: 2026-06-10
---

当大模型原生具备强大的规划与工具调用能力后，传统的静态工作流与厚重框架反而成了束缚。<strong>Harness（驾驭工程）</strong>的本质，是为大模型编写一个轻量级微型操作系统：管理上下文内存、调度极简物理工具、隔离会话与子任务，并在失控或高危操作前及时拦截。

本课程共 **25 讲**（含阶段实战作业），沿六大核心模块层层递进：

- <strong>认知与核心引擎（00～04）</strong>：从 Framework 到 Harness 的架构演进、Main Loop、独立 Thinking 阶段与多模型 Provider 抽象；
- <strong>极简工具与物理交互（05～09）</strong>：Tool Registry、极简工具集法则、模糊匹配 Edit 工具、并发工具调用与飞书事件流接入；
- <strong>上下文工程体系（10～14）</strong>：动态提示词组装（`AGENTS.md` / `Skills`）、Session 隔离、阶梯降级 Context Compaction、文件系统持久化记忆与 Error Recovery 自愈；
- <strong>稳定性控制与多智能体（15～17）</strong>：System Reminders 打破死循环、Middleware 高危命令拦截与人工审批、Subagent 上下文隔离委派；
- <strong>可观测性与科学度量（18～20）</strong>：Token 成本与耗时追踪、Tracing 链路复盘与自动化 Benchmark 评测；
- <strong>端到端实战串讲与跟练（21～23 & 阶段作业）</strong>：CLI 重构实战、飞书 AgentOps 故障修复审批闭环与阶段动手演练。
