---
pubDate: 2026-04-25
---

# 第 09 讲｜多 Agent 设计模式

本讲课件围绕以下核心主题展开：

- V2 回顾 — 线性流水线
- V2 → V3 升级目标
- 本周工程思想
- 量化对比 — 单 Agent vs 多 Agent 的上下文
- 工程思想卡 — 上下文窗口隔离
- 五种多 Agent 设计模式 — 总览

---

## 01. V2 回顾 — 线性流水线

![第 1 页：V2 回顾 — 线性流水线](./images/s09-p02.webp)

> Step 1 / GitHub 采集 / (¥0) / Step 2 / HN 采集

## 02. V2 → V3 升级目标

![第 2 页：V2 → V3 升级目标](./images/s09-p03.webp)

> V2（单兵作战） / 单一分析 prompt / 所有内容同一套处理逻辑 / 串行流水线 / 一步卡住全线停

## 03. 本周工程思想

![第 3 页：本周工程思想](./images/s09-p04.webp)

> 上下文窗口隔离 / Sub-agent 的核心价值 / 不是“更强的能力” 而是 “更干净的环境” / Context isolation, not capability multiplication

## 04. 量化对比 — 单 Agent vs 多 Agent 的上下文

![第 4 页：量化对比 — 单 Agent vs 多 Agent 的上下文](./images/s09-p05.webp)

> 单 Agent（开放办公室） / 处理 10 个任务 / 每个任务的上下文带着前面所有任务 / 第 1 个任务：5K tokens / 第 5 个任务：25K tokens

## 05. 工程思想卡 — 上下文窗口隔离

![第 5 页：工程思想卡 — 上下文窗口隔离](./images/s09-p06.webp)

> 一句话： 上下文越干净，输出越准确 / 为什么重要： / •  噪声成本是隐形的——你看不到它 / •  但它在悄悄降低每一次输出的质量 / •  而且你为那些噪声 token 付了真金白银

## 06. 五种多 Agent 设计模式 — 总览

![第 6 页：五种多 Agent 设计模式 — 总览](./images/s09-p07.webp)

> 模式 / 核心动作 / 类比 / Agent 数量 / 适用场景

## 07. Pattern Selection Card: ASSESS → ROUTE → SELECT

![第 7 页：Pattern Selection Card: ASSESS → ROUTE → SELECT](./images/s09-p08.webp)

> 步骤 / 做什么 / 关键问题 / ASSESS / 评估任务特征

## 08. 模式 1 Router（路由模式）： 医院分诊台

![第 8 页：模式 1 Router（路由模式）： 医院分诊台](./images/s09-p09.webp)

> 核心：根据输入内容，分发到不同的处理 Agent / 类比：医院分诊台 — 护士根据症状分到不同科室 / 关键决策： / · 路由判断要快（低温度 + 短输出） / · 分类错误的代价 > 分类调用的成本

## 09. Router 代码示例

![第 9 页：Router 代码示例](./images/s09-p10.webp)

> project/ai-knowledge-base/agents/router.py | python / from model_client import chat / def router(content: str) -> str: / """根据内容类型路由到不同分析 Agent""" / classify_prompt = (

## 10. 模式 2 Orchestrator（编排模式）： 乐队指挥

![第 10 页：模式 2 Orchestrator（编排模式）： 乐队指挥](./images/s09-p11.webp)

> 核心：一个中心 Agent 拆解任务、分配子任务、汇总结果 / 类比：乐队指挥 — 不自己演奏，协调各声部合成交响乐 / 关键决策： / · Orchestrator 不做具体分析（只规划 + 汇总） / · 子任务之间尽量无依赖（可并行）

## 11. 模式 3 Divide-and-Conquer（分治模式）：大扫除

![第 11 页：模式 3 Divide-and-Conquer（分治模式）：大扫除](./images/s09-p12.webp)

> 核心：把大任务切成同构小块，各自独立处理，最后合并 / 类比：大扫除 — 客厅/卧室/厨房各一人，最后汇合 / 关键决策： / · chunk 大小的权衡（太小=调用多，太大=上下文脏） / · 建议：5-10 条/chunk

## 12. 模式 4：Competition（竞争模式）：广告比稿

![第 12 页：模式 4：Competition（竞争模式）：广告比稿](./images/s09-p13.webp)

> 核心：多个 Agent 对同一任务给出各自方案，最终择优 / 类比：广告比稿 — 三家公司各出方案，甲方选最好的 / 关键决策： / · 竞争方案的差异要够大（不同 system prompt + 高温度） / · 评审 Agent 需要明确的评分标准

## 13. 模式 5：Supervisor（监督模式）：编辑审稿

![第 13 页：模式 5：Supervisor（监督模式）：编辑审稿](./images/s09-p14.webp)

> 核心：一个 Agent 执行，另一个 Agent 审核 / 类比：编辑审稿 — 作者写稿，编辑审稿，不合格打回修改 / 审核循环的三要素： / ① Worker 产出初稿 / ② Supervisor 审核 + 给出具体反馈

## 14. Supervisor 代码示例

![第 14 页：Supervisor 代码示例](./images/s09-p15.webp)

> project/ai-knowledge-base/agents/supervisor.py | python / from model_client import chat / import json / def supervisor(task: str, max_retries: int = 3) -> dict: / worker_sys = '你是 AI 分析师。输出 JSON 格式。'

## 15. V3 选型分析 — 为什么选 Router + Supervisor？

![第 15 页：V3 选型分析 — 为什么选 Router + Supervisor？](./images/s09-p16.webp)

> V2 局限 / 具体表现 / V3 解法 / 对应模式 / 职责混杂

## 16. V3 架构图 — 多 Agent 协作

![第 16 页：V3 架构图 — 多 Agent 协作](./images/s09-p17.webp)

> 采集 (GH+HN) / Router / （分类） / 论文 / 产品

## 17. V2 vs V3 成本对比

![第 17 页：V2 vs V3 成本对比](./images/s09-p19.webp)

> 步骤 / V2 成本 / V3 成本 / 差异原因 / 采集

## 18. 本节作业

![第 18 页：本节作业](./images/s09-p20.webp)

> 任务 1：实操 1：实现 Router 路由模式 / 创建 agents/router.py，实现内容分类功能。输入一段技术内容，输出分类结果 / （paper/product/blog），根据分类调用不同的分析 prompt。用 3 段不同类型的内容测试分类准确率。 / 任务 2：实操 2：实现 Supervisor 监督模式 / 创建 agents/supervisor.py，实现审核循环。Worker 产出分析报告，Supervi…

## 19. 下一节 第 10 节 LangGraph 状态机 — 用代码实现 V3 架构

![第 19 页：下一节 第 10 节 LangGraph 状态机 — 用代码实现 V3 架构](./images/s09-p21.webp)

> 本节小结 / Є 多 Agent 本质是上下文隔离——不是更强是更干净 / Є 用ASSESS-ROUTE-SELECT 选模式 / Є V3 = Router + Supervisor
