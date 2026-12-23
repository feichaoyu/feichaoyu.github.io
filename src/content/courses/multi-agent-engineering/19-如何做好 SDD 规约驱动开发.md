---
pubDate: 2026-11-17
---

# 第 19 讲｜如何做好 SDD 规约驱动开发

本讲课件围绕以下核心主题展开：

- 今天 AI 写的能跑
- 三类朋友 · 先定位自己
- 未来要做什么
- SDD（系统设计文档）是系统设计的核心文档。
- 沉淀了什么
- 持久规则                     每次变更

---

## 01. 今天 AI 写的能跑

![第 1 页：今天 AI 写的能跑](./images/s19-p02.webp)

> 明天一样的 prompt 跑出的跑不了 / 你说不清哪里不对 / 这就是 vibe coding / 凭感觉 · 靠运气 · 每次都是第一次 / SDD 要解决的不是让 AI 更强 · 是让你别再靠运气

## 02. PART 1

![第 2 页：PART 1](./images/s19-p03.webp)

> 整体学习目标

## 03. 三类朋友 · 先定位自己

![第 3 页：三类朋友 · 先定位自己](./images/s19-p04.webp)

> 类型 / 当前状态 / 痛点 / 未来你会是什么 / A · vibe 小白

## 04. 未来要做什么

![第 4 页：未来要做什么](./images/s19-p05.webp)

> 把 AI 编程从 vibe 变成可管理的工程 / v0 / vibe / 混乱起点 / v1

## 05. SDD（系统设计文档）是系统设计的核心文档。

![第 5 页：SDD（系统设计文档）是系统设计的核心文档。](./images/s19-p06.webp)

> 明确系统架构、模块设计、数据流程等详细方案。 / 为开发团队提供清晰的指导和规范、确保开发一致性。 / 减少沟速误解、提高开发效效率、降低项目风险。

## 06. 沉淀了什么

![第 6 页：沉淀了什么](./images/s19-p07.webp)

> 四个 project（v1-skeleton → v4-production）每个都有这套： / projects/v1-skeleton/ / ├── AGENTS.md                     ← 项目级规范（常量） / └── .opencode/ / ├── agents/                   ← 角色级规范（职责）

## 07. 持久规则                     每次变更

![第 7 页：持久规则                     每次变更](./images/s19-p08.webp)

> ────────────────         ──────────────── / AGENTS.md                specs/2026-04-15-xxx/proposal.md / agents/*.md              specs/2026-04-15-xxx/spec.md / skills/*.md              specs/2026-04-15-xxx/archive.md / │…

## 08. AI 编程生态全景图

![第 8 页：AI 编程生态全景图](./images/s19-p09.webp)

> 你大概见过的工具 · 它们在哪一层 / 应用层 · 用户拿来即用 / Coze / Dify / FastGPT

## 09. PART 2

![第 9 页：PART 2](./images/s19-p10.webp)

> 课程结构

## 10. 4 周 · 16 节 · 一张图

![第 10 页：4 周 · 16 节 · 一张图](./images/s19-p11.webp)

> Week 1 / VibeCoding 入门 / N1 · 范式转换 / N2 · Memory 工程 / N3 · Sub-Agents

## 11. 项目代码演进图

![第 11 页：项目代码演进图](./images/s19-p12.webp)

> v0 vibe → v4 production · 一条主线贯穿 / v0 / vibe / Week 0 / Week 0

## 12. 工具引入时间线

![第 12 页：工具引入时间线](./images/s19-p13.webp)

> 每周加什么工具 · 工具之间什么依赖 / Week 1 / Claude Code / IDE / AGENTS.md

## 13. 学习目标演进

![第 13 页：学习目标演进](./images/s19-p14.webp)

> 越往后越像产品负责人 / Week 1 / 使用者 → 规范者 / 学会写 spec · 不只是写代码 / Week 2

## 14. 三层规范层级

![第 14 页：三层规范层级](./images/s19-p15.webp)

> 项目 → 角色 → 能力 · 由粗到细 / 项目级 · AGENTS.md / Claude.md / project.md / 整个项目的常量 · 技术栈 · 命名约定 · 团队规则 / 角色级 · .claude/agents/<role>.md / 每个 Agent 的身份 · 职责 · 工具权限

## 15. 思考：你可以尝试去实现

![第 15 页：思考：你可以尝试去实现](./images/s19-p16.webp)

> 16 节课 · 一条主线穿到底 / N1 / N2 / N3 / N4

## 16. PART 3

![第 16 页：PART 3](./images/s19-p17.webp)

> SDD 四层方法论 / L1 grill-me · L2 OpenSpec · L3 BMAD · L4 Superpowers

## 17. SDD 是什么 · 一张图

![第 17 页：SDD 是什么 · 一张图](./images/s19-p18.webp)

> 人脑里的 / 业务知识 / 讨论 / 文件 / (spec / skill)

## 18. SDD 四层金字塔

![第 18 页：SDD 四层金字塔](./images/s19-p19.webp)

> 从底向上 · 每层加一种纪律 / L4 / Superpowers / 强制 TDD · 时间维度 / L3

## 19. L1 · grill-me + AGENTS.md

![第 19 页：L1 · grill-me + AGENTS.md](./images/s19-p20.webp)

> 最简单的一层 · 5 分钟见效 / grill-me / 一个 skill · 反复追问你 / 你 · 帮我写 pre-commit hook / grill-me · 先答 5 个问题

## 20. L2 · OpenSpec

![第 20 页：L2 · OpenSpec](./images/s19-p21.webp)

> 课程主体 · change 生命周期管理 / proposal.md / 为什么 / design.md / 怎么做

## 21. L3 · BMAD

![第 21 页：L3 · BMAD](./images/s19-p22.webp)

> 多角色拷问 · 让冲突提前暴露 / 一个 / 方案 / PM / 业务

## 22. L4 · Superpowers

![第 22 页：L4 · Superpowers](./images/s19-p23.webp)

> 7 阶段强制 TDD · 工程纪律 / brainstorm / 想清楚 / worktree / 隔离

## 23. 四层叠加规则

![第 23 页：四层叠加规则](./images/s19-p24.webp)

> 按需引入 · 不是必装 / 你的状态 / 推荐组合 / 为什么 / 单人 · 周末项目

## 24. 四层 · 各层一句话

![第 24 页：四层 · 各层一句话](./images/s19-p25.webp)

> L1 / 先想清楚再让 AI 做 / L2 / 可追溯比当下效率更值钱 / L3

## 25. PART 4

![第 25 页：PART 4](./images/s19-p26.webp)

> 五象限 · Spec 开发周期 / 一象限一页

## 26. Spec 开发周期 · 五象限总图

![第 26 页：Spec 开发周期 · 五象限总图](./images/s19-p27.webp)

> 一个 spec 从想法到归档的完整生命 / Spec / 开发 / ① 规划 · Plan / 先和 AI 讲清楚需求

## 27. ① 规划 · 想清楚需求

![第 27 页：① 规划 · 想清楚需求](./images/s19-p28.webp)

> 规划 / Plan / 核心动作 / 把模糊的想法 · 变成结构化 spec / 可用工具

## 28. ② 对齐 · 模糊 → 明确

![第 28 页：② 对齐 · 模糊 → 明确](./images/s19-p29.webp)

> 对齐 / Align / 核心动作 / 检查 spec · 把模糊需求落实为明确条款 / 可用工具

## 29. ③ 执行 · AI 按 spec 写代码

![第 29 页：③ 执行 · AI 按 spec 写代码](./images/s19-p30.webp)

> 执行 / Execute / 核心动作 / AI 按 spec 写代码 · 一个功能一个会话 / 可用工具

## 30. ④ 测试 · 行为契约不是事后补丁

![第 30 页：④ 测试 · 行为契约不是事后补丁](./images/s19-p31.webp)

> 测试 / Test / 三类测试都要 / · 单元 · 函数级行为  ·  集成 · 跨服务联调 / · 回归 · bug 修复后保证不复现

## 31. ⑤ 归档 · 防止灾难性遗忘

![第 31 页：⑤ 归档 · 防止灾难性遗忘](./images/s19-p32.webp)

> 归档 / Archive / 为什么叫 防灾难性遗忘 / AI 会话退出 · 所有讨论消失 · 下次新会话从零 / 不归档 · 半年后 AI 再踩同样的坑

## 32. 五象限 · 工具映射全图

![第 32 页：五象限 · 工具映射全图](./images/s19-p33.webp)

> 象限 / 动作 / L1 / L2 OpenSpec / L3 BMAD

## 33. 漏一个象限的代价

![第 33 页：漏一个象限的代价](./images/s19-p34.webp)

> 漏掉哪个 / 症状 / 代价 / 漏 ① 规划 / 需求模糊就开干

## 34. 五象限只是一次循环 · SDD 的威力在 N 次循环

![第 34 页：五象限只是一次循环 · SDD 的威力在 N 次循环](./images/s19-p35.webp)

> 第 1 次 spec（空白开始）         第 2 次 spec（有积累）        第 N 次 spec（复利） / 规划→对齐→执行→测试→归档       规划→对齐→执行→测试→归档      规划→对齐→执行→测试→归档 / │                              ▲   │                            ▲ / │…

## 35. PART 4.5

![第 35 页：PART 4.5](./images/s19-p36.webp)

> 和尚访谈精华 / 来自大厂一线 · 真实工程视角 / 工具只是解决问题的手段 · 业务知识才是真正的资产

## 36. 先认识和尚

![第 36 页：先认识和尚](./images/s19-p37.webp)

> 和尚 / 业务研发工程师 / Java 后端 · 几百人团队中的一员 / 做业务 · 不做基础架构 / 核心命题

## 37. 企业真实开发流程

![第 37 页：企业真实开发流程](./images/s19-p38.webp)

> 几百人团队 · AI 只进入 1 环 · 其他依然是人 / 产品 PRD / 产品 / 各服务 RD / 研发听需求

## 38. 新服务 vs 存量服务

![第 38 页：新服务 vs 存量服务](./images/s19-p39.webp)

> 两个世界 · 主战场是存量 / 新服务 · Greenfield / 开一个全新功能 / 服务 / 特点 /  没有历史包袱

## 39. 灰度工具 case

![第 39 页：灰度工具 case](./images/s19-p40.webp)

> 真实故事 · 3 分钟看懂为什么需要知识工程 / 1. 背景 / 项目已有灰度工具 / GrayReleaseUtil / 线上用了 3 年

## 40. 从 我的知识 到 AI 指导的知识

![第 40 页：从 我的知识 到 AI 指导的知识](./images/s19-p41.webp)

> 这是知识工程的本质 · 也是 SDD 的长期价值 / 我的知识 / 藏在脑子里 · 传统模式 / 每次都得告诉 AI / 『请复用 GrayReleaseUtil』

## 41. 迭代闭环 · 越用越发现问题

![第 41 页：迭代闭环 · 越用越发现问题](./images/s19-p42.webp)

> 核心洞察 · skill 不是写一次 · 是活的工作流 / skill / 迭代 / 人写 / 第一版 skill

## 42. 正确的废话 vs 企业特有规范

![第 42 页：正确的废话 vs 企业特有规范](./images/s19-p43.webp)

> 第一版 skill 永远是通用正确废话 · 企业护城河在那 40% / 第一版 · AI 生成的 skill (100% · 看起来很全) / 拆开看里面 / 60% · 正确的废话 / 40% · 企业真金

## 43. 两条路径 · 构建项目 skill 库

![第 43 页：两条路径 · 构建项目 skill 库](./images/s19-p44.webp)

> 企业典型做法 · 两路并行 · 不是二选一 / 路径 A · 从零搭 / Top-Down · 适合新服务 / PRD, spec, skill, AI 写代码 / 特点

## 44. PART 5

![第 44 页：PART 5](./images/s19-p45.webp)

> 知识工程闭环 / 核心观点 · 业务知识沉淀

## 45. 人知道 vs AI 不知道

![第 45 页：人知道 vs AI 不知道](./images/s19-p46.webp)

> 这就是知识工程要解决的鸿沟 / 类别 / 人知道的 / AI 默认不知道 · 除非你写进 skill / 工具复用

## 46. 知识工程的三层

![第 46 页：知识工程的三层](./images/s19-p47.webp)

> 代码级 · 业务级 · 流程级 / L3 · 流程级 / 提测 · 发布 · review 要求 / L2 · 业务级 / 业务规则 · 降级 · 成本

## 47. 灰度工具 case

![第 47 页：灰度工具 case](./images/s19-p48.webp)

> 真实企业故事 · 5 分钟看懂为什么需要知识工程 / 【背景】 / 某业务项目已有一个 灰度工具类 GrayReleaseUtil · 用了 3 年 / 【发生】 / 同事让 AI 加一个新功能的灰度能力

## 48. skill 长什么样 · 灰度 case 实例

![第 48 页：skill 长什么样 · 灰度 case 实例](./images/s19-p49.webp)

> # .claude/skills/gray-release/SKILL.md / name: gray-release / description: 需要做灰度发布 / 流量分桶 / AB 测试时触发 / # 灰度发布规范 / ## 必用工具类

## 49. 知识工程闭环 · 5 步循环

![第 49 页：知识工程闭环 · 5 步循环](./images/s19-p50.webp)

> AI 按 / 现有 skill / 写代码 / 人 review / 找问题

## 50. 两层 spec · 灰度 case

![第 50 页：两层 spec · 灰度 case](./images/s19-p51.webp)

> skill 是'项目怎么做灰度的 knowhow'（长期） · change 是'这次给 X 做灰度的决策和执行'（一次性） / 规则层 · SKILL  ｜  长期 · 写一次用一百次 / skills/gray-release/SKILL.md / 项目事实 / 用 GrayReleaseUtil

## 51. 复利环 · archive 的教训回写回 skill

![第 51 页：复利环 · archive 的教训回写回 skill](./images/s19-p52.webp)

> 一次 change 做完 · 把坑写回 skill · 下一次 change 起点更高 · 这才是 SDD 的复利 / 第 1 次 change / (2026-04-15) / 从零接入灰度 / 踩坑：热路径没缓存

## 52. 两层 spec 怎么链接 · 4 种方式 + 文件名全图

![第 52 页：两层 spec 怎么链接 · 4 种方式 + 文件名全图](./images/s19-p53.webp)

> ① 门户 · ② 自动触发 · ③ 显式引用 · ④ 回写闭环 / 仓库里的真实文件布局 / project/ / ├── AGENTS.md / │       ← 门户 · 列出两层的入口 ①

## 53. Capability · 两层的绑定核心

![第 53 页：Capability · 两层的绑定核心](./images/s19-p54.webp)

> OpenSpec 用 capability 名把 proposal · 当前 change · 归档后的主 spec 串起来 / capability name 是一条绑定脊椎 · 贯穿 proposal → change spec → 主 spec / Step 1 · proposal 声明 capability / proposal.md · Capabilities 节 / ## Capabilities

## 54. 运行时 + 学习时 · ② 自动触发 × ④ 回写闭环

![第 54 页：运行时 + 学习时 · ② 自动触发 × ④ 回写闭环](./images/s19-p55.webp)

> 写 change 时 skill 自动来 · change 完了教训自动回 · 中间是一次完整 walkthrough / ② 运行时自动触发 · skill 找 change / /opsx:new add-X-gray-release / AI 扫 skills/ 所有 description / 匹配关键词 '灰度 / AB'

## 55. 核心命题

![第 55 页：核心命题](./images/s19-p56.webp)

> 工具是手段 · 业务知识才是真资产 / OpenSpec / Superpowers / BMAD · 都只是容器 / 真正的护城河 · 你项目 .claude/skills/ 里的几十个 md 文件 / · 已有什么工具类 · 命名约定 · 性能约束 · 降级策略 / · 这些 AI 不知道 · 你不沉淀 · 团队换一个人就重来

## 56. 三类朋友 · 如何学习课程

![第 56 页：三类朋友 · 如何学习课程](./images/s19-p57.webp)

> 类型 / 当前状态 / 痛点 / 如何学习课程 / A · vibe 小白
