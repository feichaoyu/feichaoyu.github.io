---
title: "生产级 RAG 检索与评测指南"
subtitle: "从语义切片、混合召回到量化评估公式"
category: "搜索与 RAG"
level: "体系指南"
summary: "不靠感觉调参：系统梳理文档切片、标题面包屑、BM25 + 向量双路索引，以及 RRF 与 NDCG@K 离线评测体系。"
lessons:
  - "2026-10-rag-chunking-pipeline"
  - "2026-10-rag-retrieval-metrics"
accent: "#56789e"
order: 2
---

搭建 RAG Demo 只需要半小时，但让它在真实业务知识库里长期稳定输出准确证据，需要一套扎实的数据流水线与诚实的评估指标。这个合集覆盖从**离线切片构建**到**检索质量度量**的完整基线。
