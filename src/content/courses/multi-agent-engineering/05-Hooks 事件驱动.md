---
pubDate: 2026-04-19
---

# 第 05 讲｜Hooks 事件驱动

本讲课件围绕以下核心主题展开：

- V1 回顾：第 1 周产出清单
- V1 的三个痛点——为什么需要自动化？
- 工程思想
- 什么是 Hook？事件触发的自动化代码
- OpenCode Plugin Hook 体系 — 5 种 Hook 类型
- OpenCode Plugin Hook 体系 — 真实 API

---

## 01. V1 回顾：第 1 周产出清单

![第 1 页：V1 回顾：第 1 周产出清单](./images/s05-p02.webp)

> AGENTS.md（Memory） — 项目规范、技术栈、内容风格、红线 / 3 个 Agent — collector（采集）、analyzer（分析）、organizer（整理） / 2 个 Skill — github-trending（7 步采集）、tech-summary（4 步分析） / 知识数据 — knowledge/raw/*.json + 分析结果 JSON / V1 的工作方式（编码自动化）：

## 02. V1 的三个痛点——为什么需要自动化？

![第 2 页：V1 的三个痛点——为什么需要自动化？](./images/s05-p03.webp)

> 痛点 1：人驱动 — 代码生成靠 OpenCode，但每步还要你发起对话触发 / •   忘了触发 → 数据断更；依赖人驱动 → 效率低、容易遗漏 / 痛点 2：无质量检查 — 产出直接入库，没有质量门卫 / •   JSON 格式错误 → 下游解析失败 / •   必填字段缺失 → 信息不完整

## 03. 工程思想

![第 3 页：工程思想](./images/s05-p04.webp)

> 反馈驱动循环 / Gather → Act → Verify → Repeat / Agent 不是一次性脚本，它的本质是持续运行的反馈循环 / Hooks 就是循环中的“验证”节点

## 04. 什么是 Hook？事件触发的自动化代码

![第 4 页：什么是 Hook？事件触发的自动化代码](./images/s05-p05.webp)

> Hook = 在特定时机自动执行的代码 / •   不需要你手动调用 — 事件发生时自动触发 / 类比：常见的 Hook： / •   Git Hooks — commit 前自动跑 lint（pre-commit） / •   CI/CD Pipeline — push 后自动跑测试（GitHub Actions）

## 05. OpenCode Plugin Hook 体系 — 5 种 Hook 类型

![第 5 页：OpenCode Plugin Hook 体系 — 5 种 Hook 类型](./images/s05-p06.webp)

> Hook 类型 / 触发时机 / 典型用途 / 返回值控制 / tool.execute.before

## 06. OpenCode Plugin Hook 体系 — 真实 API

![第 6 页：OpenCode Plugin Hook 体系 — 真实 API](./images/s05-p07.webp)

> 插件位置：.opencode/plugins/*.ts（TypeScript 文件，自动加载） / 包名：@opencode-ai/plugin（注意不是 @opencode/plugin） / 核心 Hook 事件（实际支持的）： / • tool.execute.before — 工具执行前触发（可拦截） / • tool.execute.after  — 工具执行后触发（可校验产出）

## 07. Hook 详解 — tool.execute.before：权限门卫

![第 7 页：Hook 详解 — tool.execute.before：权限门卫](./images/s05-p08.webp)

> 触发时机： Agent 准备调用工具时，在实际执行前触发 / • 用途： 拦截危险操作、检查权限、修改参数 / 实战场景： / •   Agent 想删除文件 → before Hook 检查路径 / •   → 如果是 knowledge/ 目录 → 拦截，返回警告

## 08. Hook 详解 — tool.execute.before：权限门卫

![第 8 页：Hook 详解 — tool.execute.before：权限门卫](./images/s05-p09.webp)

> opencode plugin hook | TypeScript / // tool.execute.before Hook：拦截危险命令 / // 文件：.opencode/plugins/validate.ts / export function onToolExecuteBefore(event: ToolUseEvent) / const { tool, input } = event;

## 09. Hook 详解 — tool.execute.after：质量检查员

![第 9 页：Hook 详解 — tool.execute.after：质量检查员](./images/s05-p10.webp)

> opencode plugin hook | TypeScript / import type { Plugin } from "@opencode-ai/plugin" / export const ValidateHook: Plugin = async ({ $ }) => { / return { / "tool.execute.after": async (input) => {

## 10. Hook 详解 — Stop：最终质量门

![第 10 页：Hook 详解 — Stop：最终质量门](./images/s05-p11.webp)

> opencode plugin hook | TypeScript / // Stop Hook：Agent 停止前做最终质检 / // 确保所有知识条目都通过了质量校验 / export function onAgentStop(event: StopEvent) { / const { context } = event;

## 11. 对比：OpenCode Hook vs Claude Code Hook

![第 11 页：对比：OpenCode Hook vs Claude Code Hook](./images/s05-p12.webp)

> OpenCode Plugin Hook / 配置方式：TypeScript 代码 / 文件位置：.opencode/plugins/*.ts / 语言：TypeScript + Bun Shell / 事件名：tool.execute.before/after

## 12. 实战：Python 质量校验脚本

![第 12 页：实战：Python 质量校验脚本](./images/s05-p13.webp)

> 独立于 OpenCode 的校验工具 — 可被 Hook 调用，也可独立运行

## 13. 代码展示 — validate_json.py（格式校验脚本）

![第 13 页：代码展示 — validate_json.py（格式校验脚本）](./images/s05-p14.webp)

> scripts/validate_json.py | Python / import json, sys / from pathlib import Path / REQUIRED_FIELDS = ['source', 'collected_at', 'items'] / ITEM_REQUIRED = ['name', 'url', 'summary', 'relevance_score']

## 14. validate_json.py 运行效果

![第 14 页：validate_json.py 运行效果](./images/s05-p15.webp)

## 15. 代码展示 — check_quality.py（5 维度质量评分）

![第 15 页：代码展示 — check_quality.py（5 维度质量评分）](./images/s05-p16.webp)

> scripts/check_quality.py | Python / # 5 维度质量评分 / WEIGHTS = { / 'summary_quality': 0.30,  # 摘要质量 30% / 'tech_depth':      0.25,  # 技术深度 25%

## 16. check_quality.py 运行效果

![第 16 页：check_quality.py 运行效果](./images/s05-p17.webp)

## 17. 空洞用词黑名单 — AI 最爱用的空话

![第 17 页：空洞用词黑名单 — AI 最爱用的空话](./images/s05-p18.webp)

> 为什么要检测空洞用词？ / •   AI 生成的文本天然倾向于使用模糊的、积极的、无信息量的表达 / •   知识库要的是事实和数据，不是营销文案 / 黑名单词汇（示例）： / •   非常强大  → 改为：支持 50+ 平台的编排调度

## 18. Hook 配置实战 — .opencode/plugins/ + 独立脚本

![第 18 页：Hook 配置实战 — .opencode/plugins/ + 独立脚本](./images/s05-p19.webp)

> .opencode/plugins/knowledge-guard.ts | TypeScript + Shell / // ─ 方式 1：在 .opencode/plugins/ 中编写 TypeScript 插件 ─ / // 文件：.opencode/plugins/knowledge-guard.ts / import { definePlugin } from '@opencode/plugin'; / export defa…

## 19. 反馈驱动循环 — 完整运行图

![第 19 页：反馈驱动循环 — 完整运行图](./images/s05-p20.webp)

> Gather / 采集信息 / Act / 执行操作 / Verify

## 20. 对比：有 Hook vs 无 Hook

![第 20 页：对比：有 Hook vs 无 Hook](./images/s05-p21.webp)

> 无 Hook = 开环系统 / Agent 执行 → 直接输出 → 结束 / 问题发现：靠人工检查（经常忘记） / 修正方式：手动重新跑 / 质量保证：无

## 21. 本节作业

![第 21 页：本节作业](./images/s05-p22.webp)

> 任务 1：编写 JSON 格式校验脚本（validate_json.py） / 参考课上展示的代码，完成完整的 validate_json.py。要求：(1) 检查 JSON 语法合法性 (2) 检查顶层必填字段 (3) / 逐条检查 items 的必填字段 (4) 评分范围 1-10 (5) 摘要长度 ≤100 字。在命令行运行，对 knowledge/raw/ 中的文 / 件做校验。 / 任务 2：编写质量评分脚本（check_qu…

## 22. 工程思想总结卡：反馈驱动循环

![第 22 页：工程思想总结卡：反馈驱动循环](./images/s05-p23.webp)

> 一句话 — Agent 系统的可靠性不来自执行能力，而来自反馈循环 / 为什么重要： / •  没有反馈循环的系统是开环的 — 错误会累积、扩散、不可控 / •  有反馈循环的系统是闭环的 — 错误会被检测、修正、收敛 / 本节验证：

## 23. 本节小结

![第 23 页：本节小结](./images/s05-p24.webp)

> 下一节：第 6 节 · MCP 外部工具接入 + 工程思想：标准化接口 / Є  Hooks = 工具执行前后的自动化钩子 / Є before hook：拦截 / 校验 / 修改（守门员） / Є after hook：通知 / 记录 / 触发下游（传令兵） / Є V1 痛点：人驱动对话 → V2 目标：代码自己跑
