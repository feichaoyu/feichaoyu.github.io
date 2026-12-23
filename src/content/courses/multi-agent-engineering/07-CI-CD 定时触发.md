---
pubDate: 2026-04-17
---

# 第 07 讲｜CI/CD 定时触发

本讲课件围绕以下核心主题展开：

- 本节目标
- CI/CD 基本概念
- GitHub Actions 核心概念
- Cron 表达式速查
- 代码展示 — daily-collect.yml
- Workflow 执行流程详解

---

## 01. 本节目标

![第 1 页：本节目标](./images/s07-p02.webp)

> 把 pipeline.py 从"手动跑" / 变成"每天自动跑" / 24/7 无人值守 · 零成本采集 · 按需分析

## 02. CI/CD 基本概念

![第 2 页：CI/CD 基本概念](./images/s07-p03.webp)

> • CI — Continuous Integration（持续集成） / •   代码一提交，自动构建、自动测试——有问题立刻发现 / • CD — Continuous Delivery（持续交付） / •   测试通过后，自动部署到生产环境——人工审批一下就上线 / • 对我们的知识库项目来说：

## 03. GitHub Actions 核心概念

![第 3 页：GitHub Actions 核心概念](./images/s07-p04.webp)

> Workflow（工作流） / .github/workflows/*.yml / 触发器（Triggers） / schedule→ 定时触发（cron 表达式） / workflow_dispatch → 手动触发（页面按钮）

## 04. Cron 表达式速查

![第 4 页：Cron 表达式速查](./images/s07-p05.webp)

> 表达式 / 含义 / 北京时间 / 0 0 * * * / 每天 UTC 00:00

## 05. 代码展示 — daily-collect.yml

![第 5 页：代码展示 — daily-collect.yml](./images/s07-p06.webp)

> .github/workflows/daily-collect.yml | yaml / name: Daily Knowledge Collection / on: / schedule: / - cron: "0 0 * * *"    # 每天 UTC 0:00（北京

## 06. Workflow 执行流程详解

![第 6 页：Workflow 执行流程详解](./images/s07-p07.webp)

> GitHub Actions Runner (ubuntu-latest) / Step 1：checkout / 拉取仓库最新代码 / Step 2: setup-python / 安装 Python 3.12

## 07. 免费采集策略 — 自动化的成本智慧

![第 7 页：免费采集策略 — 自动化的成本智慧](./images/s07-p08.webp)

> Steps 1-2：自动采集（免费） / GitHub Search API — 免费 / Hacker News API — 免费 / RSS Feed 解析 — 免费 / 纯 HTTP 请求，无 LLM 调用

## 08. 手动触发分析 — workflow_dispatch + 本地运行

![第 8 页：手动触发分析 — workflow_dispatch + 本地运行](./images/s07-p09.webp)

> .github/workflows/daily-collect.yml + 本地终端 | yaml / bash / # ── 方式 1：GitHub 页面手动触发 ────────────────────── / # Actions → Daily Knowledge Collection → Run workflow / # 点击按钮即可触发完整流程（含 AI 分析） / # 在 yml 中添加输入参数：

## 09. GitHub Secrets 配置 — 安全管理 API Key

![第 9 页：GitHub Secrets 配置 — 安全管理 API Key](./images/s07-p10.webp)

> • 为什么需要 Secrets？ / •   API Key 不能写在代码里——推送到 GitHub 就泄露了 / •   Secrets 加密存储，只有 Actions 运行时才能读取 / • 配置步骤： / •   1. 打开 GitHub 仓库 → Settings → Secrets and variables → Actions

## 10. opencode run 无人值守 — Headless 模式

![第 10 页：opencode run 无人值守 — Headless 模式](./images/s07-p11.webp)

> .github/workflows/ai-analysis.yml | yaml / bash / # ── OpenCode 的 headless 模式 ─────────────────────── / # 不启动交互式终端，直接执行指令并返回结果 / # 本地使用： / opencode run "读取 knowledge/raw/ 最新数据，执行分析"

## 11. 本地定时任务（备选方案）

![第 11 页：本地定时任务（备选方案）](./images/s07-p12.webp)

> Linux / macOS: crontab / # 编辑 crontab / crontab -e / # 每天 8:00 执行采集 / 0 8 * * * cd /path/to/project

## 12. 每周知识摘要 — weekly-digest.yml

![第 12 页：每周知识摘要 — weekly-digest.yml](./images/s07-p13.webp)

> .github/workflows/weekly-digest.yml | yaml / name: Weekly Knowledge Digest / on: / schedule: / - cron: "0 2 * * 0"   # 每周日 UTC 02:00（北京 10:00）

## 13. 监控与告警 — 如何知道自动化是否正常运行？

![第 13 页：监控与告警 — 如何知道自动化是否正常运行？](./images/s07-p14.webp)

> • 1. GitHub Actions 运行状态 / •   仓库 → Actions 标签页 → 查看每次运行的状态（绿色/红色） / •   点击具体运行 → 查看每个 Step 的日志输出 / • 2. 邮件通知（默认开启） / •   Workflow 失败时，GitHub 自动发邮件通知仓库 Owner

## 14. V1 → V2 对比 — 从编码自动化到采集自动化的跨越

![第 14 页：V1 → V2 对比 — 从编码自动化到采集自动化的跨越](./images/s07-p15.webp)

> V1：编码自动化（OpenCode/AI Code） / 用 AI 编码搭建 Agent + Skill 骨架 / 人驱动：每天打开终端运行 pipeline / 人检查：手动查看输出结果 / 人提交：手动 git commit + push

## 15. CI/CD 是贯穿 V2→V3→V4 的自动化底座

![第 15 页：CI/CD 是贯穿 V2→V3→V4 的自动化底座](./images/s07-p16.webp)

> 版本 / 自动化层次 / cron 触发之后发生了什么 / V1 / [编码自动化]

## 16. 本节作业

![第 16 页：本节作业](./images/s07-p17.webp)

> 任务 1：配置 GitHub Actions 定时采集 / 创建 .github/workflows/daily-collect.yml，配置 schedule 定时触发。推送到 GitHub 后检查 Actions 页面是否正 / 常识别。手动触发一次（workflow_dispatch）验证流程是否跑通。关键检查：knowledge/raw/ 是否有新数据、 / commit 记录是否正常。 / 任务 2：本地 crontab 定时…

## 17. 工程思想总结卡：手动到自动

![第 17 页：工程思想总结卡：手动到自动](./images/s07-p18.webp)

> • 核心策略：免费采集 + 按需分析 = 成本最优的自动化方案 / • 自动化 = 把人的工作交给机器 / •   定时采集：schedule cron 触发 → 每天自动跑 / •   按需分析：workflow_dispatch 手动触发 → 控制成本 / •   无人值守：opencode run headless 模式 → AI 自主执行

## 18. 本节小结

![第 18 页：本节小结](./images/s07-p19.webp)

> 下一节：第 8 节 · 质量校验与数据清洗 / Є CI/CD = 定时触发 + 自动执行流水线 / Є GitHub Actions cron 表达式控制频率 / Є CI/CD 是底座，贯穿 V2→V3→V4 / Є V2 cron→落盘 / V3 cron→审核→落盘 / V4 cron→审核→推送
