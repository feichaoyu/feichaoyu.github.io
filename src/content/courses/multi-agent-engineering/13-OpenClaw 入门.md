---
pubDate: 2026-05-03
---

# 第 13 讲｜OpenClaw 入门

本讲课件围绕以下核心主题展开：

- 灵魂拷问
- OpenClaw 在传统 CI/CD 之上可以加些什么？
- 一句话区别
- 我的 OpenClaw 现在是这样
- 我的 Telegram Bot 长这样
- OpenClaw 是什么

---

## 01. 灵魂拷问

![第 1 页：灵魂拷问](./images/s13-p02.webp)

> V3 已经生产级了 / 但只有开发者能用 / V4 目标：任何人通过手机聊天就能用你的 AI Agent

## 02. OpenClaw 在传统 CI/CD 之上可以加些什么？

![第 2 页：OpenClaw 在传统 CI/CD 之上可以加些什么？](./images/s13-p03.webp)

> 层次 / V2 (cron 自动化) / V4 (OpenClaw) / 体感区别 / 采集

## 03. 一句话区别

![第 3 页：一句话区别](./images/s13-p04.webp)

> V2 采集自动化 = 数据进来了，死的 / V4 服务自动化 = 数据活了，用户能查、能订、 / 能收推送 / OpenClaw 不是替代 cron ，它在 cron 之上加了交互层、分发层、订阅层

## 04. 我的 OpenClaw 现在是这样

![第 4 页：我的 OpenClaw 现在是这样](./images/s13-p06.webp)

> terminal | bash / # ① daemon 在跑吗? / $ openclaw daemon status / PID 18472 · uptime 4h 21m · port 18789 / # ② Telegram 渠道接通了吗?

## 05. 我的 Telegram Bot 长这样

![第 5 页：我的 Telegram Bot 长这样](./images/s13-p07.webp)

> 一个属于你自己的 Bot,你给它发什 / 么它都听得懂、都答得上来。 / 它背后是 v4 知识库 + DeepSeek / 模型 + OpenClaw 网关——三件套

## 06. OpenClaw 是什么

![第 6 页：OpenClaw 是什么](./images/s13-p08.webp)

> 开源 AI Agent 运行时 · 145K+ GitHub Stars

## 07. OpenClaw 三层架构

![第 7 页：OpenClaw 三层架构](./images/s13-p09.webp)

> Telegram   微信   钉钉   Slack   Discord  …… / 消息标准化 · 用户认证 · 渠道适配 / Gateway（网关层） / Agent 路由 · 上下文管理 · 对话状态 / Binding（绑定层）

## 08. Gateway 内部：消息处理完整链路

![第 8 页：Gateway 内部：消息处理完整链路](./images/s13-p10.webp)

> 关键设计：步骤 ④ Active Memory = 新特性，不需手动管理上下文 / 用户发消息 / Gateway (WebSocket · Port 18789) / ① 渠道适配    Telegram/微信/Slack → 统一消息格式 / ② 身份认证    DM Pairing · 用户白名单校验

## 09. OpenClaw 2026 最新进展

![第 9 页：OpenClaw 2026 最新进展](./images/s13-p11.webp)

> • Active Memory Plugin（记忆子 Agent） / •  专用 Memory 子 Agent 在每次对话前自动拉取历史摘要 / •  无需手动管理上下文——跨会话记忆开箱即用 / • OpenAI 兼容接口 / •  /v1/models · /v1/embeddings · /v1/chat/completions

## 10. 架构哲学之争：Gateway-First vs Agent-First

![第 10 页：架构哲学之争：Gateway-First vs Agent-First](./images/s13-p12.webp)

> OpenClaw（网关优先） / 核心：中央 WebSocket 网关 (Port 18789) / 设计哲学：平台管理所有渠道 + Agent / 强项：50+ 渠道原生支持，会话路由 / 技能系统：SKILL.md（声明式）

## 11. 安装与配置

![第 11 页：安装与配置](./images/s13-p13.webp)

> 从 npm install 到 Agent 上线

## 12. 安装 OpenClaw

![第 12 页：安装 OpenClaw](./images/s13-p14.webp)

> terminal | bash / # 1. 确认 Node.js 版本（需要 22+） / node --version / # 如果低于 22： / nvm install 22 && nvm use 22

## 13. onboard 到上线 · 4 阶段真实生成 flow

![第 13 页：onboard 到上线 · 4 阶段真实生成 flow](./images/s13-p15.webp)

> 阶段 1                         阶段 2                        阶段 3                      阶段 4 / onboard 默认            向导填模型/key           切 workspace           daemon 跑+对话 / ─────────────  ──────────────  ──────────────  ─────…

## 14. workspace 6 件套 + 全局配置 1 件

![第 14 页：workspace 6 件套 + 全局配置 1 件](./images/s13-p16.webp)

> workspace 6 件套(都在 ~/.openclaw/workspace/) / •   IDENTITY.md   agent 名字 / emoji / 自我介绍 / •   SOUL.md       人格 / 语气 / 边界(怎么说话) / •   USER.md       用户偏好(知道你是谁) / •   TOOLS.md      本地工具说明(Claude/Cursor/...)

## 15. OpenClaw 三层隔离 · 选哪层?

![第 15 页：OpenClaw 三层隔离 · 选哪层?](./images/s13-p17.webp)

> OpenClaw 三层隔离(从简到强) / ┌────────────────────────────────────────────────────────────────┐ / │  ① Workspace(脚手架)        agents.defaults.workspace          │ / │     IDENTITY/SOUL/USER/TOOLS  一个 bot 一个人格,本节实操目标   │ / └─────…

## 16. 连接 Telegram

![第 16 页：连接 Telegram](./images/s13-p18.webp)

> 1 分钟创建 Bot · 零门槛接入

## 17. 创建 Telegram Bot

![第 17 页：创建 Telegram Bot](./images/s13-p19.webp)

> • Step 1： 在 Telegram 搜索 @BotFather / • Step 2： 发送 /newbot / • Step 3： 输入 Bot 显示名：AI 知识库助手 / • Step 4： 输入 Bot 用户名（必须 bot 结尾）：my_kb_assistant_bot / • Step 5： 获得 Bot Token

## 18. 添加 Telegram 渠道 + DM Pairing

![第 18 页：添加 Telegram 渠道 + DM Pairing](./images/s13-p20.webp)

> terminal | bash / # 添加 Telegram 渠道 / openclaw channels add --channel telegram \ / --token "$TELEGRAM_BOT_TOKEN" / # 验证渠道状态

## 19. 迁移知识库

![第 19 页：迁移知识库](./images/s13-p21.webp)

> V3 配置 → OpenClaw 配置（几乎零改动）

## 20. 配置文件对比：V3 vs OpenClaw

![第 20 页：配置文件对比：V3 vs OpenClaw](./images/s13-p22.webp)

> V3 项目结构 / AGENTS.md（人格+工作指令 混合） / skills/knowledge-query.md / cost_guard.py / security.py

## 21. 迁移映射清单

![第 21 页：迁移映射清单](./images/s13-p23.webp)

> V3 文件 / OpenClaw 文件 / 改动量 / 说明 / AGENTS.md（人格部分）

## 22. knowledge-query Skill 迁移

![第 22 页：knowledge-query Skill 迁移](./images/s13-p24.webp)

> skills/knowledge-query.md | yaml / name: knowledge-query / description: 当用户询问知识库中的内容时触发 / allowed-tools: / - Read

## 23. 本节作业

![第 23 页：本节作业](./images/s13-p25.webp)

> 任务 1：实操 1：安装 OpenClaw 并连接 Telegram（20 分钟） / 步骤：安装 Node.js 22+ → npm install openclaw → onboard → 创建 Telegram Bot → channel add → 发送第 / 一条消息 / 任务 2：实操 2：迁移知识库 Agent 配置（20 分钟） / 拆分 AGENTS.md → AGENTS.md + SOUL.md → 复制 know…

## 24. Є OpenClaw 三层架构：

![第 24 页：Є OpenClaw 三层架构：](./images/s13-p26.webp)

> Gateway（渠道接入）→ Binding（Agent 路由）→ Skills（能力执行） / Є 2026 新特性： / Active Memory 子 Agent 自动维护跨会话记忆，无需手动管理上下文 / Є 架构哲学对比： / OpenClaw 网关优先（多渠道服务）vs Hermes 代理优先（自学习本地 Agent）
