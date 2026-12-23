---
pubDate: 2026-05-07
---

# 第 10 讲｜LangGraph 工作流

本讲课件围绕以下核心主题展开：

- 从模式到实现
- 三种编排方式对比
- 本节工程思想
- 报告式通信 — 量化对比
- 报告式通信 — 代码体现
- LangGraph ≠ LangChain

---

## 01. 从模式到实现

![第 1 页：从模式到实现](./images/s10-p02.webp)

> 模式选好了 / 用什么把它跑起来？ / 第 9 节选了 Orchestrator + Supervisor → 第 10 节用 LangGraph 实现

## 02. 第 9 节 vs 第 10 节：代码关系图

![第 2 页：第 9 节 vs 第 10 节：代码关系图](./images/s10-p03.webp)

> patterns/ 是理解模式的 demo，workflows/ 是 LangGraph 生产版 —— 设计思想一脉相承，代码独立实现 / 第 9 节产出：patterns/ / patterns/ / router.py / classify_intent(query) -> str

## 03. 三种编排方式对比

![第 3 页：三种编排方式对比](./images/s10-p04.webp)

> 维度 / 纯 Python / Agent SDK / LangGraph / 状态管理

## 04. 本节工程思想

![第 4 页：本节工程思想](./images/s10-p05.webp)

> 报告式通信 / Agent 间返回结构化摘要 / 而非完整执行日志 / Agent 世界的 API Contract

## 05. 报告式通信 — 量化对比

![第 5 页：报告式通信 — 量化对比](./images/s10-p06.webp)

> 传原始日志 / Collector 返回原始 HTML/JSON / 每次 Handoff ≈ 10,000 tokens / 4 次 Handoff = 40,000 tokens / 问题 1：成本高（¥0.04/次）

## 06. 报告式通信 — 代码体现

![第 6 页：报告式通信 — 代码体现](./images/s10-p07.webp)

> projects/v3-multi-agent/workflows/state.py | python / from typing import TypedDict / class KBState(TypedDict): / """知识库工作流的全局状态 — 每个字段都是一份报告""" / sources: list[dict]          # 原始采集数据（GitHub API / RSS）

## 07. LangGraph ≠ LangChain

![第 7 页：LangGraph ≠ LangChain](./images/s10-p08.webp)

> • 常见误解： LangGraph 是 LangChain 的一部分 / • 事实： LangGraph 是独立的包 / •   pip install langgraph   # 只需要这一个依赖 / •   不需要 langchain / langchain-core / langchain-community / • 我们的组合：

## 08. LangGraph 核心概念 — 四大组件

![第 8 页：LangGraph 核心概念 — 四大组件](./images/s10-p09.webp)

> StateGraph / （有状态的有向图） / TypedDict / 所有节点 / 共享读写

## 09. Node — 采集节点 + 分析节点

![第 9 页：Node — 采集节点 + 分析节点](./images/s10-p10.webp)

> projects/v3-multi-agent/workflows/nodes.py | python / from model_client import quick_chat / def collect_node(state: KBState) -> dict: / """采集节点 — 返回结构化报告""" / # 调用 GitHub API + RSS，返回结构化数据

## 10. Edge — 条件边与审核路由

![第 10 页：Edge — 条件边与审核路由](./images/s10-p11.webp)

> projects/v3-multi-agent/workflows/graph.py | python / from langgraph.graph import StateGraph, END / def should_continue(state: KBState) -> str: / """条件路由 — 审核后决定下一步""" / if state.get("review_passed", False):

## 11. 知识库 V3 完整工作流

![第 11 页：知识库 V3 完整工作流](./images/s10-p12.webp)

> collect / （采集数据） / analyze / （深度分析） / organize

## 12. 审核节点 — review_node

![第 12 页：审核节点 — review_node](./images/s10-p13.webp)

> projects/v3-multi-agent/workflows/nodes.py | python / import json / def review_node(state: KBState) -> dict: / """审核节点 — 评估文章质量，返回通过/不通过+反馈""" / articles = state["articles"]

## 13. 整理节点 + 保存节点

![第 13 页：整理节点 + 保存节点](./images/s10-p14.webp)

> projects/v3-multi-agent/workflows/nodes.py | python / def organize_node(state: KBState) -> dict: / """整理节点 — 格式化、去重，生成知识条目""" / feedback = state.get("review_feedback", "") / analyses = state["analyses"]

## 14. Graph 组装 — 30 行搞定

![第 14 页：Graph 组装 — 30 行搞定](./images/s10-p15.webp)

> projects/v3-multi-agent/workflows/graph.py | python / from langgraph.graph import StateGraph, END / def build_graph(): / graph = StateGraph(KBState) / # 添加 5 个节点

## 15. 运行工作流 — invoke

![第 15 页：运行工作流 — invoke](./images/s10-p16.webp)

> projects/v3-multi-agent/workflows/graph.py | python / app = build_graph().compile() / # 初始状态 / initial_state: KBState = { / "sources": [],

## 16. 工程思想总结卡 Checkpoint 三大能力

![第 16 页：工程思想总结卡 Checkpoint 三大能力](./images/s10-p17.webp)

> • 1. 断点恢复 / • 跑到 Step 3 出错？修复后从 Step 3 继续 / • 不用重跑 Step 1-2（省时间、省 Token） / • 2. 状态审计 / • 每一步的 state 都有记录

## 17. Human-in-the-Loop — 渐进信任

![第 17 页：Human-in-the-Loop — 渐进信任](./images/s10-p18.webp)

> • interrupt_before — 在关键节点暂停等待人工确认 / •  app = graph.compile(interrupt_before=["save"]) / •  工作流跑到 save 前自动暂停 / •  人工检查无误后 → app.invoke(None, config) 继续 / • 渐进信任策略：

## 18. 本节知识图谱

![第 18 页：本节知识图谱](./images/s10-p19.webp)

> 概念 / 作用 / 知识库应用 / StateGraph / 有状态的图

## 19. 本节作业

![第 19 页：本节作业](./images/s10-p20.webp)

> 任务 1：定义 KBState 状态 / 安装 LangGraph，创建 workflow/state.py。定义 KBState TypedDict，包含 7 个字段。 / 验证：Python 能正常 import KBState 且类型检查通过。 / 任务 2：搭建 5 节点工作流 / 实现 collect/analyze/organize/review/save 五个节点。组装 StateGraph，添加边，compile 后 i…

## 20. 下一节 第 11 节：多 Agent 数据流 — 从单工作流到多源协作

![第 20 页：下一节 第 11 节：多 Agent 数据流 — 从单工作流到多源协作](./images/s10-p21.webp)

> 本节小结 / Є  LangGraph = 有状态的图引擎，天生处理循环 / Є  报告式通信 = 传结构化摘要，节省 20 倍 token / Є  5 节点 + 条件边 + 审核循环 = V3 核心架构
