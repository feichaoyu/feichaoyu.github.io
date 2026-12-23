---
title: "M07 记忆系统与 Agentic RAG：四种记忆、递归切分、pgvector 混合检索与自主召回"
description: "构建 Agent 的长期记忆与企业私有知识底座：从 CoALA 四类记忆模型讲起，深入 Embedding 原理与局限、手写 RecursiveChunker、pgvector HNSW 工程实战、BM25+向量+RRF+Rerank 生产基线、HyDE 改写、Agentic RAG 工具化封装，以及 GraphRAG 与长上下文的经济学取舍。"
pubDate: 2026-12-22T17:50:00+08:00
tags: ["AI Agent", "Python", "RAG", "向量检索", "记忆系统"]
readingTime: "26 分钟"
featured: true
---

大模型本身是无状态的，且受限于训练截止日，对企业内部规范、实时业务数据一无所知。如果直接让模型回答私有业务问题，它要么拒答，要么胡编乱造。这一讲从认知科学启发的**四类记忆架构**出发，把企业私有知识落地成一套生产级 **Hybrid RAG** 检索基线，并把检索包装为 M06 的 `TypedTool`，让 Agent 进化为自主决策检索时机与查询词的 **Agentic RAG**。

## 学习目标

完成这一讲后，你将能够：

1. 用「工作、情节、语义、程序」四种记忆理清 Agent 的存储架构，区分记忆、上下文与知识库；
2. 理解 Embedding 分布假说、三种训练范式与核心工程局限（为什么单靠向量召回率总有天花板）；
3. 手写递归字符切分器 `RecursiveChunker` 与基于 `psycopg` + `pgvector` HNSW 的向量存储；
4. 实现 **BM25 关键词 + 向量语义并发双路召回 + RRF 倒数排名融合 + Rerank 精排** 的生产级基线；
5. 用 `HyDE` 缓解口语问题与书面文档风格错配，并把检索包装为工具实现 **Agentic RAG**；
6. 做出务实的工程选型：何时上向量 RAG、何时混用（Lazy）GraphRAG、何时直接上长上下文 + Prompt Caching。

## 7.1 四种记忆与「写、读、丢」三件事

借鉴认知科学与 CoALA 框架，Agent 记忆可拆为四类，各自对应完全不同的存储介质与生命周期：

| 记忆类型 | 存什么 | 生命周期 | 典型工程载体 | 课程对应 |
| --- | --- | --- | --- | --- |
| **工作记忆（Working）** | 当前会话消息与中间轨迹 | 单次会话 | 内存 `messages` + 检查点 | M04 / M09 |
| **情节记忆（Episodic）** | 过去发生过的交互与经验片段 | 跨会话（带时间衰减） | Postgres + 向量库 | 本讲可复用 |
| **语义记忆（Semantic）** | 企业文档、API 规范、用户稳定画像 | 长期持久化 | 知识库 + RAG | **本讲主线** |
| **程序记忆（Procedural）** | 怎么做某件事的 SOP 与规则 | 长期版本化 | System Prompt / `SKILL.md` | M06 |

```mermaid
flowchart LR
    MEM["长期记忆水池<br/>情节记忆 · 语义知识库 · 程序 Skills"] -->|按需召回 / 注入| CTX["瞬时上下文窗口<br/>一次 LLM 调用的全部输入"]
    CTX -->|会话蒸馏摘要| MEM
```

一句话区分三者：**记忆是水池，上下文是从水池里舀来给本次调用的一勺，知识库则是承载语义记忆的工程产品。** 记忆治理绕不开三件事：**写什么**（摘要 + 实体抽取，不存噪声）、**读什么**（混合检索 + 重排）、**丢什么**（按时间衰减与重要性淘汰）。

## 7.2 RAG 与 Embedding：原理、局限与选型

**RAG = Retriever（检索器） + Generator（生成器） + Augmented Prompt（增强提示词）**。在 95% 的企业私有知识场景（内容高频更新、需要 Citation 溯源、数据合规不出域）里，RAG 远比微调（Fine-tuning）更经济可控。

RAG 已经历四代演进：**Naive RAG（纯向量）→ Hybrid RAG（BM25 + 向量 + RRF + Rerank）→ Agentic RAG（Agent 自主调检索工具）→ GraphRAG / LazyGraphRAG（图谱全局归纳）**。衡量好坏看 **RAGAS 四维指标**：召回（Context Recall）、精度（Context Precision）、忠实度（Faithfulness）与答案相关性（Answer Relevancy）。

### Embedding 的本质与六大盲区

Embedding 基于语言学**分布假说**，通过 Word2Vec → BERT/SBERT → **对比学习（InfoNCE）**把语义相近的文本映射到高维空间里的相邻位置，在线检索通常用**余弦相似度**度量方向接近度：

```python
import math
from collections.abc import Sequence


def cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    """计算两个等长向量的余弦相似度，范围 [-1, 1]。"""
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return 0.0 if (na == 0.0 or nb == 0.0) else dot / (na * nb)
```

同时必须清楚 Embedding **绝不擅长**什么——这正是混合检索的由来：

1. **精确标识符失效**：运单号 `SF123456`、订单 ID、错误码、UUID 必须靠 BM25 倒排索引或 SQL 精确匹配；
2. **数值与时间范围过滤失效**：价格区间、最近 7 天必须走元数据 `WHERE` 条件；
3. **否定/反义混淆**：“喜欢猫”和“不喜欢猫”向量很近，合规决策不能只靠相似度；
4. **长文档信号稀释**：整篇 5000 字压成一个向量会淹没局部细节，必须合理切分；
5. **模型空间不可混用**：索引与查询必须用同一个 Embedding 模型，更换模型意味着**全量重算重建表**。

中立的 `Embedder` 协议与复用 M01 传输层的 OpenAI 兼容实现：

```python
from typing import Protocol
import httpx
from minicall.transport.client import build_llm_http_client


class Embedder(Protocol):
    @property
    def dim(self) -> int: ...
    async def embed(self, texts: Sequence[str]) -> list[list[float]]: ...


class OpenAIEmbedder:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        model: str,
        dim: int,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._model = model
        self._dim = dim
        self._client = http_client or build_llm_http_client()

    @property
    def dim(self) -> int:
        return self._dim

    async def embed(self, texts: Sequence[str]) -> list[list[float]]:
        resp = await self._client.post(
            f"{self._base_url}/embeddings",
            headers={"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"},
            json={"model": self._model, "input": list(texts)},
        )
        resp.raise_for_status()
        return [item["embedding"] for item in resp.json().get("data") or []]
```

## 7.3 文档切分：`RecursiveChunker`

切分质量是 RAG 效果的隐形天花板。核心思想是**沿自然边界逐级降级（段落 → 换行 → 句末标点 → 空格 → 兜底硬切）**，贪心合并到目标大小，并在相邻块之间保留重叠（中文推荐 `chunk_size=300~500`、`overlap=50`）：

```python
class RecursiveChunker:
    """递归字符切分器：自然边界逐级降级 + 贪心合并 + 相邻块重叠。"""

    def __init__(
        self,
        chunk_size: int = 400,
        overlap: int = 50,
        separators: Sequence[str] = ("\n\n", "\n", "。", "！", "？", "; ", " "),
    ) -> None:
        self._chunk_size = chunk_size
        self._overlap = overlap
        self._separators = tuple(separators)

    def split(self, text: str) -> list[str]:
        atoms = self._recurse(text, 0)
        return self._add_overlap(atoms)

    def _recurse(self, text: str, sep_idx: int) -> list[str]:
        if len(text) <= self._chunk_size:
            return [text] if text.strip() else []
        if sep_idx >= len(self._separators):
            return [text[i : i + self._chunk_size] for i in range(0, len(text), self._chunk_size)]

        sep = self._separators[sep_idx]
        atoms: list[str] = []
        for part in text.split(sep):
            if len(part) > self._chunk_size:
                atoms.extend(self._recurse(part, sep_idx + 1))
            elif part.strip():
                atoms.append(part)
        return self._merge_atoms(atoms, sep)

    def _merge_atoms(self, atoms: list[str], sep: str) -> list[str]:
        out: list[str] = []
        buf: list[str] = []
        cur_len = 0
        for atom in atoms:
            add = len(atom) + (len(sep) if buf else 0)
            if buf and cur_len + add > self._chunk_size:
                out.append(sep.join(buf))
                buf, cur_len = [atom], len(atom)
            else:
                buf.append(atom)
                cur_len += add
        if buf:
            out.append(sep.join(buf))
        return out

    def _add_overlap(self, chunks: list[str]) -> list[str]:
        if self._overlap <= 0 or len(chunks) <= 1:
            return chunks
        out = [chunks[0]]
        for i in range(1, len(chunks)):
            out.append(chunks[i - 1][-self._overlap :] + chunks[i])
        return out
```

## 7.4 向量数据库与 pgvector 实战

向量数据库的核心是 **向量存储 + ANN 近似最近邻索引 + 元数据混合查询**。

- **< 10 万条**：直接 Flat 精确暴力扫描最简单稳妥；
- **10 万 ~ 1000 万条且已有 PostgreSQL**：**首选 `pgvector` + HNSW 索引**（零新增组件、可与业务权限表直接 SQL `JOIN`、免费事务一致，还能顺便用 PG 自带 `tsvector` 全文检索做混合检索！）；
- **千万级以上或极高写入吞吐**：再按需迁移至 Qdrant / Milvus。

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE kb_chunks (
    id        BIGSERIAL PRIMARY KEY,
    doc_id    TEXT NOT NULL,
    content   TEXT NOT NULL,
    embedding vector(1536) -- 必须与 Embedder.dim 严格一致
);

-- 默认选用 HNSW（召回 95-99%，查询 O(log N)）
CREATE INDEX ON kb_chunks USING hnsw (embedding vector_cosine_ops);
```

Python 侧使用 `psycopg` 异步连接池即可通过 `<=>` 余弦距离算子完成读写（也可用 `pgvector` Python 包注册原生类型）：

```python
from dataclasses import dataclass
from collections.abc import Sequence


@dataclass(frozen=True, slots=True)
class Document:
    id: str
    doc_id: str
    content: str
    score: float = 0.0


def vec_literal(vec: Sequence[float]) -> str:
    return "[" + ",".join(f"{x:g}" for x in vec) + "]"


class PgVectorStore:
    def __init__(self, pool) -> None:  # psycopg_pool.AsyncConnectionPool
        self._pool = pool

    async def add(self, doc_id: str, chunks: Sequence[str], embs: Sequence[Sequence[float]]) -> None:
        async with self._pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.executemany(
                    "INSERT INTO kb_chunks (doc_id, content, embedding) VALUES (%s, %s, %s)",
                    [(doc_id, c, vec_literal(e)) for c, e in zip(chunks, embs, strict=True)],
                )

    async def search(self, query_emb: Sequence[float], k: int = 50) -> list[Document]:
        lit = vec_literal(query_emb)
        async with self._pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    SELECT id::text, doc_id, content, 1 - (embedding <=> %s::vector) AS score
                    FROM kb_chunks
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s
                    """,
                    (lit, lit, k),
                )
                rows = await cur.fetchall()
        return [Document(id=r[0], doc_id=r[1], content=r[2], score=float(r[3])) for r in rows]
```

## 7.5 生产检索基线：混合检索 + RRF + Rerank + HyDE

从“纯向量检索”升级到 **混合检索 + RRF 融合 + Cross-Encoder 重排** 通常是 RAG 项目里投入产出比最高的一步。

```mermaid
flowchart LR
    Q["用户查询（或 HyDE 假设文档）"] --> V["向量语义检索 Top-50"]
    Q --> K["BM25 / PG 全文检索 Top-50"]
    V --> RRF["RRF 倒数排名融合 (k=60)"]
    K --> RRF
    RRF --> RR["Cross-Encoder Rerank 精排"]
    RR --> TOP["Top-5 高密度片段入上下文"]
```

用 `asyncio.gather` 并发跑向量与关键词两路召回，再用 RRF 融合和可选 Rerank（`src/minicall/rag.py`）：

```python
import asyncio
from collections.abc import Awaitable, Callable


def rrf_fuse(rankings: Sequence[Sequence[str]], k: int = 60) -> list[str]:
    """Reciprocal Rank Fusion：只依赖排名位置融合多路检索，无需统一分数量级。"""
    scores: dict[str, float] = {}
    for ranking in rankings:
        for rank, doc_id in enumerate(ranking):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores, key=lambda did: scores[did], reverse=True)


class Reranker(Protocol):
    async def rerank(self, query: str, docs: Sequence[Document], top_n: int) -> list[Document]: ...


class HybridRetriever:
    def __init__(
        self,
        store: VectorStore,
        embedder: Embedder,
        keyword_search: Callable[[str, int], Awaitable[list[Document]]],
        reranker: Reranker | None = None,
    ) -> None:
        self._store = store
        self._embedder = embedder
        self._keyword_search = keyword_search
        self._reranker = reranker

    async def retrieve(self, query: str, top_n: int = 5, candidate_k: int = 50) -> list[Document]:
        async def _vec_path() -> list[Document]:
            q_emb = (await self._embedder.embed([query]))[0]
            return await self._store.search(q_emb, candidate_k)

        vec_hits, kw_hits = await asyncio.gather(
            _vec_path(),
            self._keyword_search(query, candidate_k),
        )

        by_id: dict[str, Document] = {}
        for doc in (*vec_hits, *kw_hits):
            by_id.setdefault(doc.id, doc)

        fused_ids = rrf_fuse([[d.id for d in vec_hits], [d.id for d in kw_hits]], k=60)
        candidates = [by_id[did] for did in fused_ids[:candidate_k]]
        if self._reranker is None:
            return candidates[:top_n]
        return await self._reranker.rerank(query, candidates, top_n)

    async def retrieve_hyde(
        self, provider: AgentProvider, model: str, query: str, top_n: int = 5
    ) -> list[Document]:
        """HyDE：先生成一段贴近书面文档风格的假设回答，再用它检索，失败则无缝回退。"""
        system = "针对用户问题写两三句风格贴近正式企业文档的假设性回答，只需用词风格贴近文档。"
        try:
            resp = await provider.chat(ChatRequest(
                model=model,
                messages=[Message(role=Role.SYSTEM, content=system), Message(role=Role.USER, content=query)],
            ))
            hypothetical = resp.content.strip()
        except (asyncio.CancelledError, TimeoutError):
            raise
        except Exception:
            hypothetical = ""
        return await self.retrieve(hypothetical or query, top_n=top_n)
```

## 7.6 Agentic RAG：把检索管线变成 Agent 工具

固定管线 RAG 有三大死板：问“谢谢”也硬查一次、遇到多跳问题只查一次不够、查回不相关内容不会换词重查。

**Agentic RAG** 无需任何新原语——只需用 M06 的 `TypedTool` 把 `HybridRetriever` 包装为 `search_knowledge_base` 工具并带上清晰来源标注，交给 M04 的 `Agent` 循环自主调度：

```python
from pydantic import BaseModel, Field
from minicall.tools_mcp import TypedTool


class _KBSearchArgs(BaseModel):
    query: str = Field(description="要在知识库中检索的精准关键词或问题")


def build_search_tool(retriever: HybridRetriever, top_n: int = 5) -> Tool:
    async def _search(args: _KBSearchArgs) -> str:
        docs = await retriever.retrieve(args.query, top_n=top_n)
        if not docs:
            return "知识库中未找到相关资料。"
        return "\n\n".join(
            f"[来源 {idx} | doc={doc.doc_id} | 相关度={doc.score:.2f}]\n{doc.content}"
            for idx, doc in enumerate(docs, start=1)
        )

    return TypedTool(
        name="search_knowledge_base",
        description="在企业知识库中检索资料；如首次召回不足，可提炼新关键词多次调用。",
        args_model=_KBSearchArgs,
        fn=_search,
    )
```

## 7.7 GraphRAG 与「长上下文 vs RAG」的经济学选型

- **向量 RAG vs GraphRAG / LazyGraphRAG**：具体事实查询（“默认超时是几秒”）首选向量混合 RAG；跨全库归纳主题（“总结全年客户投诉三大共性”）或多跳实体关系查询再按需引入（Lazy）GraphRAG。
- **长上下文 vs RAG**：

| 场景特征 | 推荐方案 |
| --- | --- |
| 一次性分析单份 50 页合同，能塞进窗口 | 直接长上下文（更简单无切分损耗） |
| 语料中等、长期稳定且高频重复提问 | 长上下文 + Prompt Caching 算清账后可选 |
| 企业级海量知识、频繁更新、要求精确 Citation 溯源 | **混合检索 RAG / Agentic RAG** |

## 配套练习：`mini-kb` 企业知识库问答工具

1. 使用 `docker-compose` 启动 PostgreSQL + `pgvector` 并建表建 HNSW 索引；
2. 编写目录索引器：递归扫描 `.md` / `.txt` → `RecursiveChunker` 切分 → 批量 `OpenAIEmbedder` 向量化 → `PgVectorStore.add` 入库；
3. 组装 `HybridRetriever`（向量 + Postgres `tsvector` 全文检索 + `rrf_fuse` + Rerank）并包装为 `search_knowledge_base` 工具注册进 M04 `Agent`；
4. 设计一个两跳问题测试 Agent 是否自主发起两次不同查询词的检索，并对比“纯向量”与“混合 + 重排”的召回差异；
5. 为 `RecursiveChunker`（含无分隔符硬切）、`cosine_similarity` 与 `rrf_fuse` 编写完整 `pytest` 单测。

## 本章小结

- **四类记忆各司其职**：工作记忆走上下文，语义记忆走 RAG，情节记忆按时间衰减，程序记忆沉淀为 Skills；
- **混合检索 + RRF + Rerank** 是最稳健的生产基线，弥补 Embedding 在精确 ID 与关键词上的盲区；
- **Agentic RAG = 检索工具化**：让模型自主决定何时查、查什么、要不要换词补查；
- **用数据算经济账**：pgvector 覆盖千万以内向量足够省心，长上下文与 GraphRAG 只在特定边界上按需切入。

## 思考题

1. 当单 Agent 同时背着知识库检索、数据库查询和代码分析工具时，上下文迅速混乱。把它们拆成多个专业 Agent 协作会带来哪些收益与新代价？
2. Agentic RAG 连续检索 4 轮后，消息历史里塞满大段旧文档片段。该如何压缩已消费的检索结果而不丢来源引用？
3. 如何离线量化评估 RAG 的召回率、忠实度和相关性，避免每次改切分参数只能靠肉眼体感判断？

## 参考资料

- [Lewis et al.: Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401)
- [pgvector 官方仓库与 HNSW 指南](https://github.com/pgvector/pgvector)
- [RAGAS 评估框架指标文档](https://docs.ragas.io/)
- [Microsoft GraphRAG / LazyGraphRAG](https://www.microsoft.com/en-us/research/project/graphrag/)
- 课程结构参考自李文周教程：[M07 记忆系统与 Agentic RAG](https://liwenzhou.com/courses/ai-agent/07-memory-agentic-rag/)，本文基于 Python 3.12+ 异步栈重构并补齐离线单元测试。
