---
pubDate: 2026-04-14
---

# 第 02 讲｜Memory 工程

本讲课件围绕以下核心主题展开：

- 什么是 Memory？— AI 的持久记忆系统
- 对比：没有 Memory vs 有 Memory 的 AI
- 各 AI 编程工具的 Memory 文件
- 工程思想：声明式配置优先
- 命令式 vs 声明式：本质区别
- 为什么声明式更适合 AI Agent？

---

## 01. 回顾：上节课核心要点

![第 1 页：回顾：上节课核心要点](./images/s02-p02.webp)

> • 三层架构 — 规范（你写的）→ Harness（运行时）→ 模型（推理） / • 设计反转 — 人写规范，AI 写代码。80% 时间想清楚要什么 / • 实现力高原 — 模型编码能力够用了，瓶颈在规范设计 / • 无状态 + 有状态 — 模型是无状态函数，Harness 是有状态系统

## 02. 什么是 Memory？— AI 的持久记忆系统

![第 2 页：什么是 Memory？— AI 的持久记忆系统](./images/s02-p03.webp)

> • 会话记忆（短期） — 当前对话的上下文，关闭即丢失 / • 项目记忆（长期） — 写在文件里的规则和知识， / 跨会话持久存在 / • Memory 的本质 — 一个纯文本配置文件，每次会话 / 自动加载到 Agent 的提示词中

## 03. 对比：没有 Memory vs 有 Memory 的 AI

![第 3 页：对比：没有 Memory vs 有 Memory 的 AI](./images/s02-p04.webp)

> 没有 Memory 的 Agent / 每次会话都是「新员工」 / 不知道项目用什么框架 / 不清楚编码规范和命名习惯 / 可能生成不符合团队风格的代码

## 04. 各 AI 编程工具的 Memory 文件

![第 4 页：各 AI 编程工具的 Memory 文件](./images/s02-p05.webp)

> 工具 / Memory 文件 / 位置 / 格式 / Claude Code

## 05. 工程思想：声明式配置优先

![第 5 页：工程思想：声明式配置优先](./images/s02-p06.webp)

> Declarative Configuration First — 现代 AI Agent 工程化的基石

## 06. 命令式 vs 声明式：本质区别

![第 6 页：命令式 vs 声明式：本质区别](./images/s02-p07.webp)

> 命令式 (Imperative) / 告诉系统“怎么做”(HOW) / 描述执行步骤和流程 / 执行顺序很重要 / 例:先建表，再插入数据，再加索引

## 07. 为什么声明式更适合 AI Agent？

![第 7 页：为什么声明式更适合 AI Agent？](./images/s02-p08.webp)

> • 可审计 (Auditable) — 打开 AGENTS.md 就能看到所有规则，一目了然 / • 可版本控制 (Versionable) — 用 Git 管理，每次改动有记录、可回滚 / • 可协作 (Collaborative) — 团队成员可以 Review、讨论、共同维护规则 / • 可迁移 (Portable) — 换工具换模型，Memory 文件直接复用 / • 可组合 (Composable) — 子目录可以有自己的 A…

## 08. 命令式配置 Agent 行为

![第 8 页：命令式配置 Agent 行为](./images/s02-p09.webp)

> Python / # 命令式: 用代码/脚本控制 Agent 的每一步行为 / def configure_agent(agent): / agent.set_language("python") / agent.set_style("google")

## 09. 声明式配置 (AGENTS.md)

![第 9 页：声明式配置 (AGENTS.md)](./images/s02-p10.webp)

> AGENTS.md | Markdown / # AGENTS.md — 项目 Memory 文件 / ## 项目概述 / 本项目是一个 Python Web API 服务，使用 FastAPI 框架。 / ## 技术栈

## 10. 声明式配置的核心价值

![第 10 页：声明式配置的核心价值](./images/s02-p11.webp)

> 描述“要什么”而非“怎么做” / 让 Agent 自己决定最优执行路径 / 可审计 · 可版本控制 · 可协作  ——  三位一体的工程化保障

## 11. Memory 实战

![第 11 页：Memory 实战](./images/s02-p12.webp)

> 从零开始为你的项目编写 AGENTS.md

## 12. 从 Memory 到规范驱动开发（SDD）

![第 12 页：从 Memory 到规范驱动开发（SDD）](./images/s02-p13.webp)

> 层级 / 文件 / 作用 / 课节 / 项目规范

## 13. AGENTS.md 的 6 个组成部分

![第 13 页：AGENTS.md 的 6 个组成部分](./images/s02-p14.webp)

> • 项目概述 — 一句话说清项目是什么、做什么（让 Agent 建立全局认知） / • 技术栈 — 语言、框架、数据库、测试工具等（防止 Agent 推荐错误的技术） / • 编码规范 — 命名规则、代码风格、禁止项（统一团队代码风格） / • 项目结构 — 目录布局和职责（让 Agent 知道代码该放哪里） / • 工作流程 — 提交规范、分支策略、CI/CD（与团队流程对齐）

## 14. 实战：编写知识库项目的 AGENTS.md

![第 14 页：实战：编写知识库项目的 AGENTS.md](./images/s02-p15.webp)

> AGENTS.md | Markdown / # AGENTS.md / ## 项目概述 / 个人知识库管理系统，支持 Markdown 文档的存储、检索和 AI 问答。 / ## 技术栈

## 15. 编码规范注入：让 Agent 自动遵守团队规则

![第 15 页：编码规范注入：让 Agent 自动遵守团队规则](./images/s02-p16.webp)

> AGENTS.md — 编码规范部分 | Markdown / ## 编码规范 (详细版) / ### 命名规则 / - 文件名: kebab-case (如 user-service.py) / - 类名: PascalCase (如 UserService)

## 16. 上下文管理策略：让 Memory 更高效

![第 16 页：上下文管理策略：让 Memory 更高效](./images/s02-p17.webp)

> • 分层配置 — 根目录 AGENTS.md 放通用规则，子目录放特定规则 / • 保持精简 — 控制在 500 行以内，太长反而稀释关键信息 / • 优先级明确 — 最重要的规则放最前面，Agent 注意力有衰减 / • 定期维护 — 随项目演进更新 Memory，过期规则及时清理 / • 团队共建 — Memory 文件纳入 Code Review 流程，团队共同维护

## 17. 效果演示：有 Memory vs 无 Memory 的产出对比

![第 17 页：效果演示：有 Memory vs 无 Memory 的产出对比](./images/s02-p18.webp)

> 无 Memory：Agent 自由发挥 / 使用 Flask 而非 FastAPI (猜错框架) / 变量命名 camelCase (不符合 PEP 8) / 使用 print() 打印日志 / 没有 type hints

## 18. 本节作业

![第 18 页：本节作业](./images/s02-p19.webp)

> 任务 1：为你的项目编写 AGENTS.md / 选择一个你正在做的项目（或创建一个新项目），按照 6 个组成部分的框架，编写一份完整的 / AGENTS.md。至少包含：项目概述、技术栈、编码规范、项目结构。 / 任务 2：对比实验：有 Memory vs 无 Memory / 在 OpenCode 中，分别在有 AGENTS.md 和删除 AGENTS.md 的情况下，给出同样的编程指令（如

## 19. 本节小结

![第 19 页：本节小结](./images/s02-p20.webp)

> 下一节：Sub-Agents 角色分工 — 让多个 Agent 协作完成复杂任务 / Є AGENTS.md = 项目的“入职手册” / Є Memory 三层：项目规范 → 角色规范 → 能力规范 / Є 声明式配置优先：写 What，不写 How / Є Memory 在上下文压缩后会被重新注入——持久生效的秘密
