---
pubDate: 2026-04-14
---

# 第 03 讲｜Sub-Agents 架构与协作

本讲课件围绕以下核心主题展开：

- 核心概念
- 为什么需要角色分工？
- 单 Agent vs 多 Agent 分工
- 知识库项目的 3 个角色定义
- 采集 Agent 角色卡：Collector
- 分析 Agent 角色卡：Analyzer

---

## 01. 回顾：SDD 第一层完成

![第 1 页：回顾：SDD 第一层完成](./images/s03-p02.webp)

> • AGENTS.md — SDD 三层规范的第一层：项目规范 / • 6 个维度 — 项目概述、技术栈、编码规范、项目结构、工作流程、特殊约束 / • 声明式配置 — 描述「要什么」，让 Agent 自己决定怎么做 / • 今天：SDD 第二层——角色规范 / AGENTS.md 里定义了多个 Agent 角色，可怎么让 AI 真正“变成”这些角色？

## 02. 核心概念

![第 2 页：核心概念](./images/s03-p03.webp)

> Agent = 角色 + 权限 + 任务 / 一个 Sub-Agent 就是一个被限定了角色、权限和任务范围的 AI 实例

## 03. 为什么需要角色分工？

![第 3 页：为什么需要角色分工？](./images/s03-p04.webp)

> • 问题 1：上下文爆炸 — 一个 Agent 干所有事，Token 飙到 50K+，信息丢失 / •   采集 30 条数据 + 逐条分析 + 去重入库 → 后面的指令被遗忘 / • 问题 2：角色混乱 — AI 分不清现在该采集还是分析 / •   采集时顺手改了文件，分析时编造了数据 / • 问题 3：权限泄漏 — 没有边界，AI 什么都能做

## 04. 单 Agent vs 多 Agent 分工

![第 4 页：单 Agent vs 多 Agent 分工](./images/s03-p05.webp)

> 单 Agent 全干（反模式） / 你：帮我采集 GitHub 热门项目，然后分析每个 / 项目，再整理入库 / 上下文爆炸：Token 50K+，后面的信息容易被 / 遗忘

## 05. 知识库项目的 3 个角色定义

![第 5 页：知识库项目的 3 个角色定义](./images/s03-p06.webp)

> • Collector（采集 Agent） — 知识管理流水线第一环 / •   从 GitHub Trending、Hacker News 等数据源采集技术动态 / •   产出：knowledge/raw/*.json（原始采集数据） / • Analyzer（分析 Agent） — 把链接变成洞见 / •   对原始数据做摘要、提取技术亮点、打相关性评分

## 06. 采集 Agent 角色卡：Collector

![第 6 页：采集 Agent 角色卡：Collector](./images/s03-p07.webp)

> 维度 / 详情 / 角色身份 / 知识库项目的采集 Agent，负责从外部数据源搜集技术动态 / 核心职责

## 07. 分析 Agent 角色卡：Analyzer

![第 7 页：分析 Agent 角色卡：Analyzer](./images/s03-p08.webp)

> 维度 / 详情 / 角色身份 / 知识库项目的分析 Agent，负责对原始数据做深度分析 / 核心职责

## 08. 整理 Agent 角色卡：Organizer

![第 8 页：整理 Agent 角色卡：Organizer](./images/s03-p09.webp)

> 维度 / 详情 / 角色身份 / 知识库项目的整理 Agent，负责去重分类并存入知识库 / 核心职责

## 09. 权限矩阵：哪个 Agent 能做什么

![第 9 页：权限矩阵：哪个 Agent 能做什么](./images/s03-p10.webp)

> 权限/工具 / Collector 采集 Agent / Analyzer 分析 Agent / Organizer 整理 Agent / Read（读取文件）

## 10. 上下文隔离：每个 Agent 独立上下文，互不干扰

![第 10 页：上下文隔离：每个 Agent 独立上下文，互不干扰](./images/s03-p11.webp)

> ❌ 上下文共享（反模式） / 一个巨大的上下文 / 采集指令 + 30 条数据+ / 分析提示 + 分析结果+ / 整理规则 + 去重逻辑

## 11. 架构图：3 个 Agent 的协作流程

![第 11 页：架构图：3 个 Agent 的协作流程](./images/s03-p12.webp)

> 权限: 只读+网络 / Read/Grep/Glob+ / WebFetch / Collector / 采集 Agent

## 12. 实战：collector.md Agent 定义文件

![第 12 页：实战：collector.md Agent 定义文件](./images/s03-p13.webp)

> .opencode/agents/collector.md | markdown / # 知识采集 Agent（Collector Agent） / ## 角色定义 / 你是 AI 知识库助手的知识采集 Agent， / 负责从多个技术信息源采集用户关注领域的最新动态。

## 13. 实战：analyzer.md Agent 定义文件

![第 13 页：实战：analyzer.md Agent 定义文件](./images/s03-p14.webp)

> .opencode/agents/analyzer.md | markdown / # 知识分析 Agent（Analyzer Agent） / ## 角色定义 / 你是 AI 知识库助手的分析 Agent， / 负责对采集的原始数据进行深度分析和价值评估。

## 14. 实战：organizer.md Agent 定义文件

![第 14 页：实战：organizer.md Agent 定义文件](./images/s03-p15.webp)

> .opencode/agents/organizer.md | markdown / # 知识整理 Agent（Organizer Agent） / ## 角色定义 / 你是 AI 知识库助手的整理 Agent， / 负责将分析结果去重、格式化并存入知识库。

## 15. 演示：用 OpenCode 触发 Sub-Agent

![第 15 页：演示：用 OpenCode 触发 Sub-Agent](./images/s03-p16.webp)

> OpenCode 终端交互 | prompt / # 在 OpenCode 中触发 Sub-Agent 的方式 / # 方式 1：@mention 委派（推荐） / 你: "@collector 搜集本周 AI 领域的热门项目" / # OpenCode 执行过程：

## 16. 前沿洞察 ① Harness 才是 Agent，LLM 只是推理引擎

![第 16 页：前沿洞察 ① Harness 才是 Agent，LLM 只是推理引擎](./images/s03-p17.webp)

> 反直觉真相：同一个 Claude 模型，换不同 Harness，能力天壤之别 / Harness 五大机制： / ① Agentic Loop — while(tool_call) { execute → feed_back → repeat } / ② 工具权限图 — allowed-tools 白名单，系统级硬约束 / ③ 上下文压缩器 — 92% 窗口占用时自动压缩，CLAUDE.md 重新注入

## 17. 前沿洞察 ② 上下文隔离 = 对注意力的分治算法

![第 17 页：前沿洞察 ② 上下文隔离 = 对注意力的分治算法](./images/s03-p18.webp)

> 经典分治：大问题 → 分成小问题 → 分别求解 → 合并结果 / Sub-Agent 隔离：大上下文 → 分成小上下文 → 分别推理 → 合并摘要 / 注意力压缩比实测： / 子 Agent 内部消耗 50,000 tokens 探索 → 返回 1,500 tokens 摘要 / 压缩比 = 33:1，主 Agent 注意力零损耗

## 18. 前沿洞察 ③ 文件即协调——Agent Teams 的极简哲学

![第 18 页：前沿洞察 ③ 文件即协调——Agent Teams 的极简哲学](./images/s03-p19.webp)

> Agent Teams（2026.02 实验性发布） — 超越 Sub-Agent 的对等协作 / 架构惊喜：零基础设施，纯文件协调 / ~/.claude/teams/{name}/config.json        ← 成员注册表 / ~/.claude/teams/{name}/inboxes/{agent}.json  ← 消息邮箱 / ~/.claude/tasks/{name}/{id}.json          ← 任…

## 19. 本节作业

![第 19 页：本节作业](./images/s03-p20.webp)

> 任务 1：定义 3 个 Agent 角色文件 / 在你的知识库项目中创建 .opencode/agents/ 目录，编写 collector.md、analyzer.md、 / organizer.md 三个角色定义文件。每个文件必须包含：角色定义、权限声明（含原因）、工作职责、 / 输出格式、质量自查清单。 / 任务 2：用 OpenCode 测试触发 Sub-Agent

## 20. 本节小结

![第 20 页：本节小结](./images/s03-p21.webp)

> 下一节：Skills 能力封装 — 把常见任务打包成可复用的技能包 / Є Sub-Agent = 隔离上下文的任务委派 / Є 角色分工：采集员 / 分析员 / 编辑员 / Є  每个 Agent 有独立的 system prompt 和工具权限 / Є 分工的本质是上下文隔离，不是代码隔离
