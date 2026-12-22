---
title: "软件设计哲学"
author: "John Ousterhout"
subtitle: "A Philosophy of Software Design"
year: "2018"
category: "软件工程"
spineColor: "#4a6b5b"
spineAccent: "#f4f1ea"
height: 262
thickness: 42
quote: "好的模块应该是深邃的：拥有极简清晰的接口，却在内部优雅地隐藏了大量复杂性。"
relatedPostSlug: "2026-09-write-for-future-systems"
order: 3
---

薄薄一本，却是我隔一段时间就会翻出来重读的枕边书。它对「小函数崇拜」和「浅模块（透传封装）」提出了非常克制的反思。

## 常提醒自己的几句话

- **战略编程 vs 战术编程**：只求「先跑通再说」的战术补丁每次只多花几分钟，却会迅速堆积出无法重构的泥潭；每次改动顺手多花一点时间理顺设计，长期反而是最快的。
- **把复杂度向下沉**：接口越简单、默认行为越合理，调用方出错的概率就越低。
- **注释应该解释「为什么」**：好的命名已经说明了「做什么」，注释的价值在于记录代码无法直接表达的权衡、约束与非显而易见的不变式。
