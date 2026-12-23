---
title: "性能之巅"
author: "Brendan Gregg"
subtitle: "Systems Performance"
year: "2020"
category: "性能与排障"
spineColor: "#b8893f"
spineAccent: "#1f1c16"
height: 282
thickness: 46
quote: "永远不要靠直觉猜性能瓶颈。先提出方法论假设，再用火焰图与真实指标去证伪。"
order: 6
---

《性能之巅》教会我最重要的并不是几十条 `perf` 或 `bpftrace` 命令，而是面对陌生线上慢请求时的**排查纪律**：

- **USE 方法**：针对每个系统资源检查 **Utilization（使用率）**、**Saturation（饱和度）** 与 **Errors（错误）**。
- **从延迟分布看问题**：平均值往往掩盖真相，真正伤害用户体验的是 P95 / P99 尾延迟以及多级扇出带来的放大效应。
- **可观测性是设计出来的**：上线前就埋好清晰的指标、结构化日志与 Trace 上下文，比出事后再临时加打印从容一百倍。
