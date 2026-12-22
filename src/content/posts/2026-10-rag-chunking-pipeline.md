---
title: "RAG 文档切片与索引流水线：从结构解析到混合召回"
description: "梳理生产知识库在切片粒度、元数据继承、标题面包屑与 BM25 + 向量双路索引构建中的关键取舍。"
pubDate: 2026-10-12
tags: ["RAG", "AI", "后端"]
readingTime: "7 分钟"
featured: false
---

很多 RAG 效果不佳的根因，其实早在用户提问之前就已经决定了——**如果文档切得碎、丢掉了标题上下文、表格被腰斩，再聪明的重排模型也无从下手。**

这一讲聚焦离线索引流水线，配合下一讲的《RAG 检索评估》形成完整闭环。

## 常见切片策略对比

| 切片方式 | 优点 | 典型风险 | 适用场景 |
| :--- | :--- | :--- | :--- |
| 固定长度滑动窗口 | 实现简单、可控 | 经常截断代码块和完整句意 | 纯文本粗粒度兜底 |
| 按 Markdown 标题语义切分 | 保留逻辑边界与章节结构 | 单个长章节仍需二次拆分 | 技术文档、手册、博客 |
| 父子块索引（Small-to-Big） | 小块匹配准、大块上下文全 | 存储与关联逻辑略复杂 | 生产问答与条款检索 |

## 给每个切片补上「标题面包屑」

一个常见但极其有效的工程技巧，是在切片入库和计算 Embedding 之前，把所属文档标题与各级小标题拼在开头，让孤立段落重新拥有语义锚点：

```python
from dataclasses import dataclass
import re


@dataclass
class DocChunk:
    chunk_id: str
    title_path: str
    content: str
    source: str


def split_markdown_with_breadcrumb(
    markdown: str,
    doc_title: str,
    source: str,
    max_chars: int = 900,
) -> list[DocChunk]:
    sections = re.split(r"(?=^#{2,3}\s+)", markdown, flags=re.MULTILINE)
    chunks: list[DocChunk] = []
    idx = 0

    for sec in sections:
        sec = sec.strip()
        if not sec:
            continue
        lines = sec.splitlines()
        heading = lines[0].lstrip("#").strip() if lines[0].startswith("#") else "概述"
        title_path = f"{doc_title} > {heading}"
        body = "\n".join(lines[1:]).strip() if lines[0].startswith("#") else sec

        for start in range(0, max(1, len(body)), max_chars):
            part = body[start : start + max_chars].strip()
            if not part:
                continue
            idx += 1
            chunks.append(
                DocChunk(
                    chunk_id=f"{source}#{idx}",
                    title_path=title_path,
                    content=f"[{title_path}]\n{part}",
                    source=source,
                )
            )
    return chunks
```

## 双路索引的同步纪律

在后端服务里，把**关系数据库作为唯一真相源**，向量索引和 BM25 倒排索引一律视作可重建的衍生数据：

1. 文档更新时递增 `version` 并写入事件表；
2. 异步索引 Worker 按 `doc_id` 先删旧块再写新块，保证切片幂等替换；
3. 保留 `source_hash` 字段，避免未改动文档重复触发昂贵的 Embedding 调用。

索引管道搭好之后，下一讲我们就能用 `Recall@K`、`RRF` 和 `NDCG@K` 定量衡量每一次切片与模型调整的真实收益。
