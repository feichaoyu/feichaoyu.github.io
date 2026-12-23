---
pubDate: 2026-05-03
---

# 第 15 讲｜读者互动 Bot

本讲课件围绕以下核心主题展开：

- 从推送到互动
- 工程思想：风险分层
- 三层风险分类
- 风险分层 — 代码实现
- 风险分层 — 通用场景
- OpenClaw 中的风险分层：allowed-tools

---

## 01. 从推送到互动

![第 1 页：从推送到互动](./images/s15-p02.webp)

> 第 14 节：单向推送 / Pipeline → Telegram → 用户 / 用户被动接收 / 想找文章？翻聊天记录 / 想看统计？不支持

## 02. 工程思想：风险分层

![第 2 页：工程思想：风险分层](./images/s15-p03.webp)

> Not all operations are equal / — classify by risk level / 不是所有操作都一样危险。按风险等级分类，对不同等级采取不同策略。

## 03. 三层风险分类

![第 3 页：三层风险分类](./images/s15-p04.webp)

> 等级 / 颜色 / 操作类型 / 策略 / 示例

## 04. 风险分层 — 代码实现

![第 4 页：风险分层 — 代码实现](./images/s15-p05.webp)

> knowledge_bot.py | python / RISK_LEVELS = { / "green": { / "operations": ["search", "query", "stats", "list"], / "strategy": "auto_execute",

## 05. 风险分层 — 通用场景

![第 5 页：风险分层 — 通用场景](./images/s15-p06.webp)

> 场景 / 绿色（自动） / 黄色（确认） / 红色（审批） / 数据库

## 06. OpenClaw 中的风险分层：allowed-tools

![第 6 页：OpenClaw 中的风险分层：allowed-tools](./images/s15-p07.webp)

> SKILL.md | yaml / name: knowledge-query / description: 搜索和查询知识库文章 / allowed-tools:         # 只开放绿色工具 / - Read               # 读文件

## 07. Bot 架构设计

![第 7 页：Bot 架构设计](./images/s15-p08.webp)

> 意图识别 → 搜索 / 指令 → 回复

## 08. Bot 架构图

![第 8 页：Bot 架构图](./images/s15-p09.webp)

> 用户消息 / 意图识别 / detect_intent / ← 规则匹配，不用 LLM / Command

## 09. 意图识别 — 规则匹配流程

![第 9 页：意图识别 — 规则匹配流程](./images/s15-p10.webp)

> 输入文本 / 以 / 开头？ ──Yes──→ return 'command' / No / 包含搜索关键词？ ──Yes──→ return 'search' / (查/搜/找/关于)

## 10. 意图识别 — 代码实现

![第 10 页：意图识别 — 代码实现](./images/s15-p11.webp)

> knowledge_bot.py | python / def detect_intent(text: str) -> str: / """识别用户意图（规则匹配，不用 LLM）""" / text = text.strip() / # 规则 1：斜杠指令

## 11. 知识检索 — 加权匹配算法

![第 11 页：知识检索 — 加权匹配算法](./images/s15-p12.webp)

> knowledge_bot.py | python / def search_articles(query, articles, top_k=5): / """搜索文章 — 加权匹配""" / results = [] / keywords = query.lower().split()

## 12. 搜索权重设计

![第 12 页：搜索权重设计](./images/s15-p13.webp)

> 匹配位置 / 权重 / 理由 / 示例 / 标题

## 13. 指令系统 — 四个斜杠指令

![第 13 页：指令系统 — 四个斜杠指令](./images/s15-p14.webp)

> 指令 / 功能 / 风险等级 / 示例 / /search <关键词>

## 14. 指令处理 — handle_command()

![第 14 页：指令处理 — handle_command()](./images/s15-p15.webp)

> knowledge_bot.py | python / def handle_command(text, articles): / """处理斜杠指令""" / parts = text.strip().split(maxsplit=1) / cmd = parts[0].lower()

## 15. OpenClaw Skill 集成 — knowledge-query

![第 15 页：OpenClaw Skill 集成 — knowledge-query](./images/s15-p16.webp)

> skills/knowledge-query/SKILL.md | yaml / name: knowledge-query / description: 当用户需要搜索、查询或统计知识库文章时使用 / allowed-tools: / - Read

## 16. 两条路径，同一个知识库

![第 16 页：两条路径，同一个知识库](./images/s15-p17.webp)

> Telegram Bot / 用户 / Python / 函数调用 / OpenClaw Skill

## 17. 风险分层三原则

![第 17 页：风险分层三原则](./images/s15-p18.webp)

> 1. 默认最小权限 / 2. 读写分离 / 3. 不可逆加权 / 未分类操作 → 默认高风险 / 读操作和写操作 → 永远不在同一权限等级

## 18. 本节作业

![第 18 页：本节作业](./images/s15-p19.webp)

> 任务 1：实操 1：实现 knowledge_bot.py（20 分钟） / Python 模块:search_articles 加权匹配(标题+10/标签+5/摘要+3) + detect_intent 意图识别 + handle_command / 处理 /search /latest /stats /help。用测试数据验证。 / 任务 2：实操 2：包装成 OpenClaw Skill（15 分钟） / 创建 ~/ai-know…

## 19. 本节小结

![第 19 页：本节小结](./images/s15-p20.webp)

> Є工程思想：风险分层 / 读（绿色自动）/ 写（黄色确认）/ 删（红色审批），不可逆操作必须严格 / Є知识检索 / 加权匹配（标题 ×10 / 标签 ×5 / 摘要 ×3），规则引擎比 LLM 更稳定更快 / Є意图识别
