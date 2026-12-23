---
pubDate: 2026-11-17
---

# 第 20 讲｜企业 SaaS 智能体转型的演进路径与关键架构设计

本讲课件围绕以下核心主题展开：

- CHAPTER 0
- CH0 · PARADIGM
- CH0 · POSITIONING
- CH0 · WHY MCP FAILS
- 概念详解 · CONCEPT 10
- CH0 · DESIGN PATTERNS

---

## 01. CHAPTER 0

![第 1 页：CHAPTER 0](./images/s20-p04.webp)

> 范式演进与执行型 Agent / Paradigm Evolution & the Execution-Type Agent / 从 ChatLoop 到 MCP，再到我们真正要落地的「执行型 Agent」——为什么仅靠 MCP 在企业级场景行不通。

## 02. CH0 · PARADIGM

![第 2 页：CH0 · PARADIGM](./images/s20-p05.webp)

> Agent 的发展演进：ChatLoop → 记忆 → RAG → 行动 → MCP / From ChatLoop to MCP / ChatLoop / 无限循环调用 LLM，用消息数组缓存对话，把单次无状态变成连续有记忆的对话。 / 逐步长出能力

## 03. CH0 · POSITIONING

![第 3 页：CH0 · POSITIONING](./images/s20-p06.webp)

> 通用开放 Agent vs 企业级执行型 Agent / Content-Generation vs Execution-Type / 通用开放 Agent / MCP 开放接入、工具间松编排、重内容生成。旅行规划、市场调研、写文案、做 PPT。 / 企业级执行型 Agent

## 04. CH0 · WHY MCP FAILS

![第 4 页：CH0 · WHY MCP FAILS](./images/s20-p07.webp)

> 为什么 MCP 玩不通：报销的状态依赖 / Why MCP breaks: report-reimbursement / 严格顺序 / 先创建申请 → 再上传发票 → 再提交审批 → 再查询结果，顺序与入参不可乱。 / 人操作没难度

## 05. 概念详解 · CONCEPT 10

![第 5 页：概念详解 · CONCEPT 10](./images/s20-p08.webp)

> MCP 的适用边界 / The Boundary of MCP / 定义 / MCP（Model Context Protocol）是 Anthropic 2024.11 发布的开放标准，用 / client–server 架构与 Tools/Resources/Prompts 三原语，在 AI 应用与数据/

## 06. CH0 · DESIGN PATTERNS

![第 6 页：CH0 · DESIGN PATTERNS](./images/s20-p09.webp)

> 执行型 Agent 为何更需要 Agent 设计模式 / Why patterns matter more here / 状态更多更复杂 / 要准确感知、解释、使用的上下文状态更多，还要保障一致性。 / 任务更苛刻

## 07. FRAMEWORK · 双轴矩阵

![第 7 页：FRAMEWORK · 双轴矩阵](./images/s20-p10.webp)

> Agent 设计模式全景：认知功能 × 执行拓扑 / 支撑整套落地的双轴 33 模式矩阵全景。

## 08. CHAPTER 1

![第 8 页：CHAPTER 1](./images/s20-p11.webp)

> 业务场景与转型目标 / Business Scenario & Transformation Goal / 产品架构由业务驱动。先锁定一个有真实价值的核心场景——不是自嗨的伪需求——才能把框架落下去。

## 09. CH1 · BUSINESS

![第 9 页：CH1 · BUSINESS](./images/s20-p12.webp)

> 我们的业务：人事薪酬 SaaS，已服务 2 万+ 企业 / HR & Payroll SaaS, 20,000+ enterprises / 业务矩阵 / 人事、组织、考勤、审批、薪酬，深度打通银行端与税局。 / 一体化价值

## 10. CHAPTER 3

![第 10 页：CHAPTER 3](./images/s20-p13.webp)

> 感知 · 推理 · 行动与能力编排 / Perception · Reasoning · Action & Orchestration / 对话进来了，沿 Agent 设计模式逐层落地：意图识别(感知) → Orchestrator 编排 → 链式推理 → ReAct 行动。

## 11. CH3 · PERCEPTION

![第 11 页：CH3 · PERCEPTION](./images/s20-p14.webp)

> 意图识别：把自然语言编译成控制信号 / Intent Recognition → control signals / 不是理解就完事 / 感知象限能力，但要的是明确控制信号，以选择驱动下游的逻辑分支。 / 收敛到枚举

## 12. CH3 · ORCHESTRATION

![第 12 页：CH3 · ORCHESTRATION](./images/s20-p15.webp)

> Orchestrator：运行态执行流的核心骨架 / The Orchestrator — runtime backbone / 自然浮现的组件 / 拿到控制信号后需要一个作用域空间编写下游逻辑，这就是 Orchestrator。 / 一切能力的家

## 13. CH3 · REASONING

![第 13 页：CH3 · REASONING](./images/s20-p16.webp)

> 链式推理（CoT）：每步既产叙事，又产控制信号 / CoT feeds narrative & emits control / 推理原料是完整语义 / ReasonContext 既接上游控制信号，也接叙事平面内容，是复杂结构体。 / 输出收敛回结构化

## 14. 概念详解 · CONCEPT 04

![第 14 页：概念详解 · CONCEPT 04](./images/s20-p17.webp)

> Chain-of-Thought · 链式推理 / Chain-of-Thought (CoT) / 定义 / 让模型在给出答案前先生成一连串中间推理步骤。原始论文里是一种 / prompting：用「问题+推理过程+答案」few-shot 范例诱导模型把推理显式写

## 15. CH3 · ACTION

![第 15 页：CH3 · ACTION](./images/s20-p18.webp)

> ReAct 行动模式：把工具调用封装进「边想边做」的循环 / ReAct wraps tools in a reason-act loop / 不是裸调工具 / 推理只推出下一步，行动能力要兼具推理与行动，干一步看一步、不断趋近目标。 / 三件套 + 草稿纸

## 16. 概念详解 · CONCEPT 05

![第 16 页：概念详解 · CONCEPT 05](./images/s20-p19.webp)

> ReAct · 推理与行动交错 / ReAct (Reason + Act) / 定义 / 让模型交错生成推理痕迹与任务动作，形成 Thought→Action→Observation / 循环：每步先想、再调工具、拿到环境返回后写入 scratchpad，据此产出下一

## 17. CHAPTER 5

![第 17 页：CHAPTER 5](./images/s20-p20.webp)

> 规划执行模式的落地 / Plan-and-Execute / ReAct 走一步看一步，但严格顺序的任务会跨步、漏步。于是识别出规划执行模式——先钉死宏观顺序，按 DAG 调度。

## 18. CH5 · WHY PLAN

![第 18 页：CH5 · WHY PLAN](./images/s20-p21.webp)

> 为什么还需要规划执行：ReAct 会跨步、漏步 / ReAct drifts on strict sequences / 严格依赖的场景 / 薪资组搭建：先建快照 → 匹配模板 → 导入 → 失败则回滚，顺序不可乱。 / ReAct 的不确定

## 19. CH5 · PLAN-EXEC

![第 19 页：CH5 · PLAN-EXEC](./images/s20-p22.webp)

> 规划执行：任务 DAG + 规划器/执行器/验收器 + 任务状态机 / DAG + Planner/Executor/Verifier / 比 ReAct 复杂 / ReAct 是带退出边界的链式循环；规划执行要维护更复杂的任务规划与调度状态。 / 任务 DAG 图

## 20. 概念详解 · CONCEPT 06

![第 20 页：概念详解 · CONCEPT 06](./images/s20-p23.webp)

> Plan-and-Execute · 规划执行 / Plan-and-Execute / 定义 / 把任务拆两层：战略层规划由 LLM 一次性产出完整步骤计划（乃至 DAG 依 / 赖），战术层执行由调度器按计划逐步落地，执行阶段尽量不再让 LLM 逐步重

## 21. CH5 · HITL

![第 21 页：CH5 · HITL](./images/s20-p24.webp)

> 水到渠成的 HITL：关键操作阻塞 + 人工审核 / Human-in-the-Loop comes for free / 企业必备 / 敏感/危险操作执行前要人工审核确认，执行流阻塞等待人工介入。 / 两种情形

## 22. 概念详解 · CONCEPT 07

![第 22 页：概念详解 · CONCEPT 07](./images/s20-p25.webp)

> Human-in-the-Loop · 阻塞恢复 / Human-in-the-Loop (HITL) / 定义 / 在 Agent 执行轨迹中嵌入人类判断节点：运行到敏感或不确定处主动暂停 / （interrupt），等人类审批/编辑/输入后从断点恢复（resume）。工程底座是

## 23. CHAPTER 7

![第 23 页：CHAPTER 7](./images/s20-p26.webp)

> 立体化配套：Harness 与记忆体系 / Harness & Memory System / 执行型 Agent 还要有完善的配套体系。重点看分层记忆 L1/L2/L3，以及 L3 经验教训如何在关键边界处召回。

## 24. CH7 · MEMORY

![第 24 页：CH7 · MEMORY](./images/s20-p27.webp)

> 分层记忆 L1 / L2 / L3 与关键边界召回 / Layered memory & boundary recall / L1 当前意识流 / 这一刻模型该看到的最小必要集，当前推理/回复的直接输入。 / L2 里程碑日志

## 25. CH7 · 放大图

![第 25 页：CH7 · 放大图](./images/s20-p28.webp)

> 分层记忆 L1 / L2 / L3 与关键边界召回 / 原片放大 · 分层记忆 L1 / L2 / L3 与关键边界召回（图 1/6）

## 26. CH7 · 放大图

![第 26 页：CH7 · 放大图](./images/s20-p29.webp)

> 分层记忆 L1 / L2 / L3 与关键边界召回 / 原片放大 · 分层记忆 L1 / L2 / L3 与关键边界召回（图 3/6）

## 27. CH7 · 放大图

![第 27 页：CH7 · 放大图](./images/s20-p30.webp)

> 分层记忆 L1 / L2 / L3 与关键边界召回 / 原片放大 · 分层记忆 L1 / L2 / L3 与关键边界召回（图 5/6）

## 28. CH7 · 放大图

![第 28 页：CH7 · 放大图](./images/s20-p31.webp)

> 分层记忆 L1 / L2 / L3 与关键边界召回 / 原片放大 · 分层记忆 L1 / L2 / L3 与关键边界召回（图 6/6）

## 29. 概念详解 · CONCEPT 12

![第 29 页：概念详解 · CONCEPT 12](./images/s20-p32.webp)

> 分层记忆 L1/L2/L3 · CoALA / Layered Memory · CoALA / 定义 / 把 Agent 记忆按「在线工作区 / 经历事件 / 抽象知识」分成不同生命周期与介 / 质的层级。理论母版是 CoALA：working（当前决策周期活跃变量）/ episodic

## 30. 概念详解 · CONCEPT 13

![第 30 页：概念详解 · CONCEPT 13](./images/s20-p33.webp)

> 记忆的内存分页类比 · MemGPT / Memory Paging · MemGPT / 定义 / 把有限的 context window 当 OS 物理内存（RAM）、外部存储当磁盘，通过 / 换入/换出在快慢两层搬运信息，对外呈现远超 context 上限的「虚拟记忆」。

## 31. https://www.manning.com/books/designing-ai-

![第 31 页：https://www.manning.com/books/designing-ai-](./images/s20-p34.webp)

> agents

## 32. 第 35 页

![第 32 页：第 35 页](./images/s20-p35.webp)

## 33. 第 36 页

![第 33 页：第 36 页](./images/s20-p36.webp)

## 34. CHAPTER 8

![第 34 页：CHAPTER 8](./images/s20-p37.webp)

> 架构全貌与设计模式落点 / The Full Architecture & Pattern Mapping / 持续演进后，Agent 已能稳定交付各种完整业务场景。一张图看全貌，并把每个能力映射回 Agent 设计模式。

## 35. CH8 · PATTERN MAPPING

![第 35 页：CH8 · PATTERN MAPPING](./images/s20-p38.webp)

> Agent 设计模式架构落点 / Mapping capabilities to implementation layers / 设计模式 / 认知功能 / 架构落点（层） / 感知 Perception

## 36. CLOSING

![第 36 页：CLOSING](./images/s20-p39.webp)

> 结语：先有理论体系，再落到工程实践 / From theory to engineering practice / 把企业级 Agent 落地的真实经验和设计理念分享出来，希望给同样在做落地的朋友带来思维碰撞与启迪。 / 尽早把理论体系的学习与认知，落到具体工程实践中去——这样才会在细节处产生深入的理解与体会。 / 这次落地本身，就是 Agent 设计模式的一次具象实现：从概念识别清楚，到写出数据结构，再到稳定交付。

## 37. Agent 设计模式共同体 · ADPS

![第 37 页：Agent 设计模式共同体 · ADPS](./images/s20-p40.webp)

> Agent Design Patterns Society / 把真正能落地的最佳实践沉淀下来，以概念完备的体系化理论结合实际落地案例描述出来， / 形成每个 Agent 工程师案头召之即来、来则能战、战则必胜的模式经验。

## 38. 第 41 页

![第 38 页：第 41 页](./images/s20-p41.webp)
