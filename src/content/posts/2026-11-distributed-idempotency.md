---
title: "高并发交易链路中的幂等性防线"
description: "从唯一索引、状态机乐观锁到异步回调对账，梳理分布式后端服务中不重复扣款、不丢状态的工程实践。"
pubDate: 2026-11-18
tags: ["后端", "分布式", "Java"]
readingTime: "7 分钟"
featured: true
---

在分布式系统里，**「至少一次（At-least-once）」是常态，而「恰好一次（Exactly-once）」是设计出来的假象**。网络抖动、网关重试、消息队列重投、甚至用户连续点击两次提交，都会让同一个业务请求抵达后端多次。

如果缺乏体系化的幂等设计，轻则生成重复工单，重则出现资损或账务不一致。这篇文章总结我在 Java 后端交易链路中常用的三层防线。

## 状态机与幂等键流转

幂等性不是单一的「加个 Redis 锁」，而是**业务唯一标识 + 状态转移约束 + 兜底唯一索引**的组合。

```mermaid
stateDiagram-v2
    [*] --> INIT: 接收请求 (携带 idempotency_key)
    INIT --> PROCESSING: 唯一约束占位成功
    INIT --> REJECTED: 锁冲突 / 重复提交拦截
    PROCESSING --> SUCCESS: 下游确认成功 & 落库
    PROCESSING --> FAILED: 明确业务失败
    PROCESSING --> UNKNOWN: 超时 / 抖动 (进入定时对账)
    UNKNOWN --> SUCCESS: 对账确认成功
    UNKNOWN --> FAILED: 对账确认失败
```

## 第一层：前置防重与幂等令牌

对于前端提交和网关入口，优先采用 **Idempotency-Key**（或业务单号）配合 Redis `SET NX EX` 做快速拦截，挡掉大部分瞬时并发连点。

但要记住：**Redis 只能算性能挡板，不能充当资金安全的最终真相源**。主从切换或 key 过期后，请求依然可能穿透到数据库。

## 第二层：数据库唯一约束与条件更新

真正的安全底线在数据库事务层。建立独立的幂等记录表，利用唯一索引兜底：

```sql
CREATE TABLE tx_idempotency_record (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  idempotency_key VARCHAR(128) NOT NULL,
  biz_type        VARCHAR(32)  NOT NULL,
  status          VARCHAR(16)  NOT NULL, -- PROCESSING / SUCCESS / FAILED / UNKNOWN
  response_body   JSON         NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_biz_idem (biz_type, idempotency_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

在 Java 服务中，利用 **状态条件更新（CAS 思路）** 保证状态只允许单向推进：

```java
@Transactional(rollbackFor = Exception.class)
public TxResult executeOnce(String bizType, String idemKey, Supplier<TxResult> action) {
    try {
        idempotencyMapper.insertProcessing(bizType, idemKey);
    } catch (DuplicateKeyException ex) {
        IdempotencyRecord existing = idempotencyMapper.findByKey(bizType, idemKey);
        if (existing != null && "SUCCESS".equals(existing.status())) {
            return TxResult.fromJson(existing.responseBody());
        }
        return TxResult.inProgress("请求正在处理中，请勿重复提交");
    }

    TxResult result = action.get();
    int updated = idempotencyMapper.markFinalStatus(
        bizType,
        idemKey,
        "PROCESSING",
        result.status(),
        result.toJson()
    );
    if (updated != 1) {
        throw new IllegalStateException("幂等状态流转异常: " + idemKey);
    }
    return result;
}
```

## 第三层：跨系统调用的异步对账

当事务内需要调用外部银行或第三方 HTTP 接口时，**绝对不要把外部网络 IO 包在大事务里**。正确姿势是：

1. 本地事务落库订单与幂等记录为 `PROCESSING`；
2. 事务外携带同样的外部 `out_request_no` 调用第三方接口；
3. 超时或返回未知状态时，一律标记为 `UNKNOWN`，交给补偿任务主动查询上游终态，禁止盲目当作失败回滚。

| 场景 | 推荐防线 | 关键风险点 |
| :--- | :--- | :--- |
| 前端按钮连点 | 令牌 + Redis `NX` | 锁过期时间过短导致穿透 |
| 订单创建/支付 | DB 唯一索引 + 状态机 | 大事务长锁拖垮连接池 |
| MQ 消费重投 | 业务单号去重表 | 消费失败先确认后抛异常 |
| 外部接口超时 | `UNKNOWN` 状态 + 主动对账 | 误将网络超时当作业务失败 |

## 写在最后

设计幂等性最核心的心法是：**假设每一个请求都会到达两次，假设每一个上游调用都可能在最糟糕的时刻超时。** 当代码在这个前提下依然保持安静且一致，系统就真正有了韧性。
