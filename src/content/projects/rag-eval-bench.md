---
title: "HybridRAG Eval"
subtitle: "混合检索与重排离线评测基准"
year: "2026"
role: "独立设计"
status: "持续迭代"
stack: ["Python", "BM25", "pgvector", "RRF"]
summary: "把检索层从黑盒问答中拆离出来，针对 BM25 + 向量召回与 Rerank 管道计算 Recall@K、MRR 与 NDCG@K。"
accent: "#8c759e"
order: 4
---

## 解决什么问题

每次调整切片策略（Chunk Size / Overlap）或更换 Embedding 模型时，人工抽检往往主观且不可复现。**HybridRAG Eval** 把评估固化成一条可重复执行的离线流水线：

1. 导入带目标文档标注的 YAML 测试集；
2. 并行跑通 `BM25`、`Dense Vector`、`RRF 融合` 与 `Rerank` 四个对照组；
3. 输出 `Recall@5`、`MRR`、`NDCG@5` 与单条 Bad Case 差异对比报告；
4. 集成到 CI 阶段，防止索引参数误改导致的检索退化。
