---
title: "AI Engineering"
author: "Chip Huyen"
subtitle: "Building Applications with Foundation Models"
year: "2025"
category: "AI 工程"
spineColor: "#8f4734"
spineAccent: "#faf3ea"
height: 278
thickness: 48
quote: "模型能力决定了应用的上限，而评估体系、上下文工程与系统护栏决定了它在生产环境里的下限。"
relatedPostSlug: "2026-12-agent-tool-loop"
order: 2
---

这本书系统地回答了一个后端开发者最关心的问题：**当基础模型已经足够强大时，围绕它构建可靠产品究竟还需要哪些工程工作？**

## 核心读书笔记

- **评估先于调优**：在改写第一版复杂 Prompt 之前，先定义清楚离线验证集和自动评分基准，才能避免陷入盲目的试错循环。
- **RAG 与微调的边界**：需要频繁更新、可溯源的事实知识交给检索；需要固定格式、语气或特定领域推理模式的任务才考虑微调。
- **延迟与成本是一等公民**：TTFT（首字延迟）、缓存命中率和路由分级（小模型做分类、大模型做复杂推理）直接决定应用是否具备经济可行性。
