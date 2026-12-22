---
title: "面向生产环境的 RAG 检索评估：从召回率到重排公式"
description: "梳理混合检索与 Rerank 管道的核心离线评测指标（Recall@K、MRR、NDCG@K 与 RRF 融合），用可量化数据替代凭感觉调参。"
pubDate: 2026-10-24
tags: ["RAG", "AI", "评估指标"]
readingTime: "9 分钟"
featured: true
---

搭建一个能回答问题的 RAG Demo 只需要半小时，但让它在真实业务知识库里长期保持准确、不胡说、不漏掉关键条款，往往要靠**枯燥但诚实的离线评估**。

如果每次改切片大小、换 Embedding 模型、或者调整 BM25 权重都只是「手动问三个问题看看效果」，那系统质量很快就会陷入玄学。这篇笔记整理一套在生产中好用的检索评估指标与融合公式。

## 为什么单一向量检索不够

纯稠密向量（Dense Vector）擅长语义近似，但在处理**错误码、接口路径、专有缩写、订单字段名**时，经常不如老派的 BM25 关键词检索。

因此工程上最稳妥的基线是 **Hybrid Retrieval（稠密向量 + BM25 稀疏检索）+ Reciprocal Rank Fusion（RRF）融合 + Cross-Encoder Rerank**。

### 1. 余弦相似度

向量检索打分通常基于归一化后的余弦相似度：

$$
\text{sim}(q, d) = \frac{\mathbf{q} \cdot \mathbf{d}}{\|\mathbf{q}\|_2 \, \|\mathbf{d}\|_2}
$$

### 2. RRF（倒数排名融合）

BM25 的得分无上界，余弦相似度位于 $[-1, 1]$，直接线性相加需要繁琐的归一化校准。**RRF** 只依赖各自通道的排名 $r_i(d)$，非常稳健：

$$
\text{RRF}(d) = \sum_{i \in \{\text{bm25}, \text{dense}\}} \frac{1}{k + r_i(d)}
$$

经验上平滑常数取 $k = 60$ 即可获得非常稳定的融合排序，既防止单个通道的第一名过度垄断，也奖励同时出现在两个通道中的候选文档。

## 必须盯住的三个离线指标

在没有接入 LLM 生成答案之前，先单独度量**检索层（Retriever）**——如果正确证据根本没进 Top-K，后面再贵的推理模型也只能编造。

- **Recall@K**：正确答案所在文档是否出现在前 $K$ 条结果中（重点决定「能不能答出来」）。
- **MRR（Mean Reciprocal Rank）**：首个命中文档排名的倒数均值，衡量最相关证据是否够靠前。
- **NDCG@K**：考虑多级相关性等级 $\text{rel}_i$ 和位置衰减的综合排序质量：

$$
\text{DCG@}K = \sum_{i=1}^{K} \frac{2^{\text{rel}_i} - 1}{\log_2(i + 1)}, \qquad \text{NDCG@}K = \frac{\text{DCG@}K}{\text{IDCG@}K}
$$

## 轻量评估脚本示例

```python
import math
from typing import Sequence


def rrf_fuse(
    rankings: Sequence[Sequence[str]],
    k: int = 60,
    top_n: int = 10,
) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for rank_list in rankings:
        for rank, doc_id in enumerate(rank_list, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_n]


def ndcg_at_k(relevances: Sequence[int], k: int) -> float:
    def dcg(vals: Sequence[int]) -> float:
        return sum((2**rel - 1) / math.log2(idx + 2) for idx, rel in enumerate(vals[:k]))

    ideal = sorted(relevances, reverse=True)
    idcg = dcg(ideal)
    return 0.0 if idcg == 0 else dcg(relevances) / idcg


if __name__ == "__main__":
    bm25 = ["doc_a", "doc_b", "doc_c"]
    dense = ["doc_c", "doc_a", "doc_d"]
    print("RRF:", rrf_fuse([bm25, dense], k=60, top_n=4))
    print("NDCG@3:", round(ndcg_at_k([2, 0, 1], k=3), 4))
```

## 实战建议

1. **先攒 100 条真实问题**：从线上日志或客服工单里挑出真实提问，标注对应的目标文档 ID，作为回归基准集。
2. **检索与生成分开评测**：检索掉点就修切分/索引/重排；检索命中但回答错位，再优化 Prompt 和上下文结构。
3. **每次改动只动一个变量**：记录 Recall@5 与 NDCG@5 的变化曲线，比任何「感觉回答更流畅了」的判断都可靠。
