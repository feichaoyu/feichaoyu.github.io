---
pubDate: 2026-04-20
---

# 第 06 讲｜MCP 外部数据连接

本讲课件围绕以下核心主题展开：

- 核心概念
- MCP 架构：Client ↔ Server
- MCP 三种传输方式
- 在 opencode.json 中配置 MCP Server
- Claude Code 的 MCP 全景
- 实战选择：MCP vs Python 直接调 API

---

## 01. 回顾上节：Hooks = 质量关卡

![第 1 页：回顾上节：Hooks = 质量关卡](./images/s06-p02.webp)

> • Hooks 解决了什么？ — 在关键节点自动执行检查（保存时 lint、提交前测试） / • 三种 Hook 类型： pre-tool / post-tool / notification / • 核心价值： 从“人记住规范”变成“系统执行规范” / • 但还有一个问题没解决： / •   知识库需要外部数据 — GitHub 热门项目、RSS 订阅（HN/Lobsters/HF Papers）

## 02. 核心概念

![第 2 页：核心概念](./images/s06-p03.webp)

> MCP = AI 世界的 USB 接口 / Model Context Protocol — 让 AI 工具连接外部世界的标准协议

## 03. MCP 架构：Client ↔ Server

![第 3 页：MCP 架构：Client ↔ Server](./images/s06-p06.webp)

> OpenCode (MCP Client) / 用户对话  →  AI 决策  →  选择工具  →  调用 MCP Server / MCP Server / GitHub API / MCP Server

## 04. MCP 三种传输方式

![第 4 页：MCP 三种传输方式](./images/s06-p07.webp)

> 传输方式 / 协议 / 适用场景 / 示例 / stdio

## 05. 在 opencode.json 中配置 MCP Server

![第 5 页：在 opencode.json 中配置 MCP Server](./images/s06-p09.webp)

> opencode.json | json / // opencode.json — 项目根目录 / "mcpServers": { / "github": { / "command": "npx",

## 06. Claude Code 的 MCP 全景

![第 6 页：Claude Code 的 MCP 全景](./images/s06-p10.webp)

> stdio = 本地进程通信 | HTTP = 可远程部署

## 07. 实战选择：MCP vs Python 直接调 API

![第 7 页：实战选择：MCP vs Python 直接调 API](./images/s06-p11.webp)

> MCP 方案 / AI 动态决策用哪个工具 / 适合交互式探索场景 / 你说"搜一下"，AI 自己选 Server / 优势：灵活、标准化、可扩展

## 08. Python 自动化架构：pipeline.py 编排全流程

![第 8 页：Python 自动化架构：pipeline.py 编排全流程](./images/s06-p12.webp)

> GitHub API 采集 / 纯 API 零成本 / RSS  执行操作 / 纯 API 零成本 / AI 深度分析

## 09. 讨论和思考：Skill + CLI 脚本 = MCP 的 80% 价值？

![第 9 页：讨论和思考：Skill + CLI 脚本 = MCP 的 80% 价值？](./images/s06-p13.webp)

> Skill + Bash 方案（20 分钟） / SKILL.md + scripts/check_deploy.sh / 10 行 curl + jq 搞定 / Skill 提供：知识（什么时候用、怎么分析） / Bash 提供：执行（curl 调 API、jq 解析）

## 10. model_client.py — 统一模型客户端

![第 10 页：model_client.py — 统一模型客户端](./images/s06-p14.webp)

> scripts/model_client.py | python / import urllib.request, urllib.parse, json, os / PROVIDERS = { / "deepseek": { / "base_url": "https://api.deepseek.com/v1",

## 11. pipeline.py Step 1 — GitHub API 采集

![第 11 页：pipeline.py Step 1 — GitHub API 采集](./images/s06-p15.webp)

> scripts/model_client.py | python / import urllib.request, json, datetime / GITHUB_API = "https://api.github.com/search/repositories" / def collect_github(limit: int = 30, min_stars: int = 100): / """Step 1: 采集 GitHub 热门项…

## 12. pipeline.py Step 2 — RSS 订阅采集

![第 12 页：pipeline.py Step 2 — RSS 订阅采集](./images/s06-p16.webp)

> scripts/pipeline.py | python / import xml.etree.ElementTree as ET / RSS_FEEDS = [ / "https://hnrss.org/best?count=20", / "https://lobste.rs/rss",

## 13. pipeline.py Step 3 — AI 深度分析（调用 LLM）

![第 13 页：pipeline.py Step 3 — AI 深度分析（调用 LLM）](./images/s06-p17.webp)

> scripts/model_client.py | python / from model_client import quick_chat / ANALYZE_PROMPT = """你是技术分析师。对以下技 / 术内容做深度分析： / ## 内容

## 14. pipeline.py Step 4 — 整理入库（去重 + 格式化 + 写文件））

![第 14 页：pipeline.py Step 4 — 整理入库（去重 + 格式化 + 写文件））](./images/s06-p18.webp)

> scripts/model_client.py | python / import os, hashlib / def step_organize(analyzed: list, output_dir: str = / "articles"): / """Step 4: 整理入库（纯 Python，零 LLM 成本）

## 15. rss_reader.py — 支持任意 RSS 数据源

![第 15 页：rss_reader.py — 支持任意 RSS 数据源](./images/s06-p19.webp)

> scripts/rss_reader.py | python / import xml.etree.ElementTree as ET / import urllib.request / RSS_FEEDS = { / "hn_best":   "https://hnrss.org/best?count=20",

## 16. 多源采集策略：GitHub + RSS = 双路采集

![第 16 页：多源采集策略：GitHub + RSS = 双路采集](./images/s06-p20.webp)

> • 三路数据源，全部免费： / •   GitHub Search API — AI/LLM/Agent 热门项目（认证后 30 次/分钟） / •   RSS Feeds — 任意订阅源（HN Best、Lobsters、HF Papers...） / • 免费 vs 付费分离（核心设计原则）： / •   Step 1-2：纯 API 采集 → 零成本（Python urllib）

## 17. Pipeline CLI — 灵活控制流水线

![第 17 页：Pipeline CLI — 灵活控制流水线](./images/s06-p21.webp)

> scripts/pipeline.py --help | bash / # 只采集 GitHub（免费） / python pipeline.py --sources github --limit 20 / # 采集 GitHub + RSS（免费） / python pipeline.py --sources github,rss --limit 20

## 18. 本节作业

![第 18 页：本节作业](./images/s06-p22.webp)

> 任务 1：编写 model_client.py 统一模型客户端 / 参考课上代码，实现 PROVIDERS 字典和 quick_chat() 函数。至少配置 2 个国产模型（DeepSeek + / Qwen），用真实 API Key 测试。验证方式：调用 quick_chat('你好', provider='deepseek') 和 / quick_chat('你好', provider='qwen') 都能正常返回。 / 任务 2：…

## 19. 实操 4：MCP 知识库 Server 实战

![第 19 页：实操 4：MCP 知识库 Server 实战](./images/s06-p23.webp)

> 给知识库写一个 MCP Server，让 OpenCode 通过自然语言搜索你的文章 / mcp_knowledge_server.py / search_articles(keyword) / 按关键词搜索标题、摘要、标签 / get_article(article_id)

## 20. 工程思想总结卡

![第 20 页：工程思想总结卡](./images/s06-p24.webp)

> • MCP = 标准化连接协议 / •   Client ↔ Server 架构，OpenCode 内置支持 / •   三种传输：stdio（本地） / SSE（远程流式） / HTTP（标准请求） / •   适合需要 AI 动态决策的交互式场景 / • Python Pipeline = 实战利器

## 21. 本节小结

![第 21 页：本节小结](./images/s06-p25.webp)

> 下一节：第 7 节 · CI/CD 持续集成 — 让流水线全自动运行 / Є  MCP = 标准化外部工具接入协议 / Є  MCP Server 提供能力，MCP Client 消费能力 / Є  一次接入，所有支持 MCP 的工具都能用 / Є  GitHub / 数据库 / API → 统一通过 MCP 连接
