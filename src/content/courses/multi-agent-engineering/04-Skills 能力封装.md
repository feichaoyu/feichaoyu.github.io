---
pubDate: 2026-04-14
---

# 第 04 讲｜Skills 能力封装

本讲课件围绕以下核心主题展开：

- 核心概念
- Skill vs Agent 的区别
- SKILL.md 格式详解
- SKILL.md 各字段含义
- 深入理解 Skills
- 关键认知

---

## 01. 回顾：Sub-Agents 要点

![第 1 页：回顾：Sub-Agents 要点](./images/s04-p02.webp)

> Sub-Agent = 独立角色 — 每个 Agent 有独立的 .md 文件定义身份 / 上下文隔离 — 采集 Agent 不知道分析 Agent 在做什么 / 最小权限 — 每个 Agent 只拥有完成任务所需的工具权限 / 我们的三个 Agent： / •   collector.md — 采集 Agent，负责从外部源搜集原始数据

## 02. 核心概念

![第 2 页：核心概念](./images/s04-p03.webp)

> Skill = 可复用的知识包 / Agent 是角色（谁来干），Skill 是能力（怎么干）

## 03. Skill vs Agent 的区别

![第 3 页：Skill vs Agent 的区别](./images/s04-p04.webp)

> Agent（角色） / 定义：agents/*.md 文件 / 回答：「我是谁？」 / 内容：身份、职责、行为准则 / 示例：collector.md

## 04. SKILL.md 格式详解

![第 4 页：SKILL.md 格式详解](./images/s04-p05.webp)

> name: github-trending                # 技能名称（简短唯一） / description: 当需要采集 GitHub 热门    # 语义触发条件 / 开源项目时使用此技能 / allowed-tools:                       # 权限白名单 / - read

## 05. SKILL.md 各字段含义

![第 5 页：SKILL.md 各字段含义](./images/s04-p06.webp)

> 字段 / 位置 / 作用 / 示例 / name

## 06. 深入理解 Skills

![第 6 页：深入理解 Skills](./images/s04-p07.webp)

> 从本质到生态——Skills 不只是一个功能，而是一种范式

## 07. 关键认知

![第 7 页：关键认知](./images/s04-p08.webp)

> 传统Tool/API / 执行这段函数 / 按这个框架思考

## 08. Skill ≠ Tool — 本质区别

![第 8 页：Skill ≠ Tool — 本质区别](./images/s04-p09.webp)

> Tool（工具调用） / 本质：代码执行（函数调用） / 执行者：客户端执行代码 / 接口：结构化 I/O（JSON Schema） / 确定性：高（输入→输出固定）

## 09. Skills vs Sub-Agents vs context:fork — 三者关系

![第 9 页：Skills vs Sub-Agents vs context:fork — 三者关系](./images/s04-p10.webp)

> Sub-Agent — 独立执行上下文，需要手动调度，知识在对话中（临时的） / Skill — 持久化知识包，AI 自动触发，知识在文件中（永久的） / Skill + context:fork — 两者合体：持久知识 + 自动创建临时子代理 / 怎么选？ / •   → 需要 AI 自己判断何时用 → Skill

## 10. 从 SOP 到组织智能 — Skill 的三级演进

![第 10 页：从 SOP 到组织智能 — Skill 的三级演进](./images/s04-p11.webp)

> Level 1：SOP（可执行） / •   单个 SKILL.md + 固定步骤 → 完成一类标准任务 / •   例：代码审查按 5 条固定规则检查 / Level 2：专家系统（可扩展） / •   SKILL.md + references/ + templates/ + scripts/

## 11. 声明式的生命力 — 为什么 Skills 会长期存在？

![第 11 页：声明式的生命力 — 为什么 Skills 会长期存在？](./images/s04-p12.webp)

> • 1956 正则表达式 — 声明匹配模式 → 存活 70 年 / • 1974 SQL — 声明要什么数据 → 存活 50 年 / • 2025 SKILL.md — 声明要做什么 → 会存活多久？ / 长寿声明式技术的三个共性： / 1. 与执行引擎解耦 — SQL 在 MySQL/PG/SQLite 都能跑

## 12. Superpowers — 官方标准技能包

![第 12 页：Superpowers — 官方标准技能包](./images/s04-p13.webp)

> Superpowers 官方标准技能包（适用于 Claude Code 等工具）： / •   superpowers:brainstorm — 头脑风暴，生成 brainstorm.md / •   superpowers:plan — 执行规划，生成 plan.md / •   superpowers:specs — 技术规格，生成 specs.md / •   superpowers:code — 按规格编码实现

## 13. Skills 生态 — 27+ 平台支持的行业标准

![第 13 页：Skills 生态 — 27+ 平台支持的行业标准](./images/s04-p14.webp)

> SKILL.md 已是事实上的行业标准格式： / •   Claude Code · OpenAI Codex CLI · Google Gemini CLI / •   Cursor · GitHub Copilot · VS Code · Windsurf / •   Manus · Goose · Letta · Trae · 通义灵码 ... / 生态工具：

## 14. 企业视角：Skills = 可执行的组织知识资产

![第 14 页：企业视角：Skills = 可执行的组织知识资产](./images/s04-p15.webp)

> 传统企业知识管理的困境： / •   Confluence 上的 Wiki → 没人看 → 知识腐烂 / •   老员工离职 → 隐性经验流失 → 新人重复踩坑 / Skills 解决了什么？ / •   把隐性经验（老员工脑子里的东西）→ 变成显性 SKILL.md

## 15. 高频问答 — 学员最常问的 3 个问题

![第 15 页：高频问答 — 学员最常问的 3 个问题](./images/s04-p16.webp)

> Q: Skill 太多会不会超出上下文？ / •   一般不会。渐进式加载只扫 description（~5 tokens/Skill）， / •   总预算 15,000 字符。超过的 Skill description 会被截断。 / •   实战建议：控制在 30 个以内，超过就该用脚本替代了。 / Q: 自动触发不靠谱，总是触发错的 Skill？

## 16. 实战：封装 2 个 Skill

![第 16 页：实战：封装 2 个 Skill](./images/s04-p17.webp)

> github-trending（采集） + tech-summary（分析）

## 17. Skill 1：github-trending（采集 GitHub Trending 数据）

![第 17 页：Skill 1：github-trending（采集 GitHub Trending 数据）](./images/s04-p18.webp)

> 目的 — 从 GitHub 搜索并采集 AI 领域热门开源项目 / 调用者 — 采集 Agent（collector.md） / 权限 — read、browser、write / 7 步流程： / •   第 1 步：搜索热门仓库（GitHub Search API + 筛选参数）

## 18. github-trending/SKILL.md 核心内容

![第 18 页：github-trending/SKILL.md 核心内容](./images/s04-p19.webp)

> skills/github-trending/SKILL.md | SKILL.md / name: github-trending / description: 当需要采集 GitHub 热门开源项目时使用此技能 / allowed-tools: [read, browser, write] / # GitHub 热门项目采集技能

## 19. Skill 2：tech-summary（技术摘要生成）

![第 19 页：Skill 2：tech-summary（技术摘要生成）](./images/s04-p20.webp)

> • 目的 — 对采集到的原始数据做深度分析，产出结构化知识条目 / • 调用者 — 分析 Agent（analyzer.md） / • 权限 — read、browser、grep、glob / • 4 步流程： / •   第 1 步：读取原始数据（knowledge/raw/ 最新采集文件）

## 20. tech-summary/SKILL.md 核心内容

![第 20 页：tech-summary/SKILL.md 核心内容](./images/s04-p21.webp)

> skills/tech-summary/SKILL.md | SKILL.md / name: tech-summary / description: 当需要对技术文章或项目进行深度分析时使用 / allowed-tools: [read, browser, grep, glob] / # 技术内容分析总结技能

## 21. 语义触发机制 — description 字段如何决定 Skill 激活

![第 21 页：语义触发机制 — description 字段如何决定 Skill 激活](./images/s04-p22.webp)

> 原理：AI 扫描所有 SKILL.md 的 description，做语义匹配 / 触发示例： / • 你说："帮我看看 GitHub 最近有什么热门 AI 项目" / • AI 匹配到 → github-trending（描述含'采集 GitHub 热门开源项目'） / • 你说："对采集数据做深度分析"

## 22. V1 知识库跑通

![第 22 页：V1 知识库跑通](./images/s04-p23.webp)

> 编码自动化 采集 → 分析 → 整理，产出第一批结构化知识

## 23. V1 完整流程：编码自动化 采集 → 分析 → 整理

![第 23 页：V1 完整流程：编码自动化 采集 → 分析 → 整理](./images/s04-p24.webp)

> github-trending / SKILL.md / collector│ hn-digest / knowledge/raw/ / （原始JSON）

## 24. 演示：用 OpenCode 触发 Skill，产出第一批知识

![第 24 页：演示：用 OpenCode 触发 Skill，产出第一批知识](./images/s04-p25.webp)

> project/ai-knowledge-base/ | OpenCode 对话示例 / # ── Step 1：采集 ───────────────────────────────── / 你: "用采集 Agent 的角色（agents/collector.md）， / 调用 github-trending 技能， / 采集本周 AI 领域的热门项目"

## 25. V1 产出展示：JSON 知识条目示例

![第 25 页：V1 产出展示：JSON 知识条目示例](./images/s04-p26.webp)

> knowledge/raw/github-trending-2026-03-09.json | json / "source": "github", / "collected_at": "2026-03-09T10:30:00Z", / "total_fetched": 30, / "total_after_filter": 15,

## 26. V1 项目全景回顾（Memory + Sub-Agents + Skills）

![第 26 页：V1 项目全景回顾（Memory + Sub-Agents + Skills）](./images/s04-p28.webp)

> CLAUDE.md (Memory) / 项目规范 · 技术栈 · 内容风格 · 红线（所有 Agent 共享） / collector / (采集 Agent) / analyze

## 27. 第 1 周总结：你刚刚建了什么？

![第 27 页：第 1 周总结：你刚刚建了什么？](./images/s04-p29.webp)

> SDD 层级 / 你写的文件 / 回答的问题 / 课节 / 项目规范

## 28. 本节小结

![第 28 页：本节小结](./images/s04-p31.webp)

> 下一节：第 2 周 · 自动化工程 — Hooks + Pipeline + CI/CD / Є Skill = 声明式能力封装（SKILL.md） / Є 一个 Skill 解决一类问题，可跨项目复用 / Є三步走：采集 → 分析 → 整理，Skill 定义好一切 / ЄV1 编码自动化：用 AI 搭建骨架，人驱动对话执行
