export const SITE = {
  name: 'feichaoyu',
  displayName: 'Selah White (feichaoyu)',
  domain: 'feichaoyu.github.io',
  siteUrl: 'https://feichaoyu.github.io',
  githubUrl: 'https://github.com/feichaoyu',
  title: 'feichaoyu · 写给未来的代码，读给世界的系统',
  taglineLine1: '写给未来的代码',
  taglineLine2: '读给世界的系统',
  description: '后端与 AI 工程实践笔记、开源项目与技术书单。',
  focusAreas: [
    '分布式后端与事务一致性',
    'AI Agent 运行时与工具编排',
    'RAG 混合检索与离线评测',
    '高并发网关与可观测性治理',
  ],
  nav: [
    { key: 'posts', label: '文章', href: '/posts/' },
    { key: 'projects', label: '项目', href: '/projects/' },
    { key: 'books', label: '书架', href: '/books/' },
    { key: 'about', label: '关于', href: '/about/' },
  ] as const,
};
