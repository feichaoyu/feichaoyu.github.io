import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { getAllCourses, getStandalonePosts } from '@/lib/courses';

export const GET: APIRoute = async () => {
  const [standalonePosts, courses, books] = await Promise.all([
    getStandalonePosts(),
    getAllCourses(),
    getCollection('books').then((list) => list.sort((a, b) => a.data.order - b.data.order)),
  ]);

  const index = [
    ...courses.map((c) => ({
      type: 'course',
      typeLabel: '课程',
      title: c.title,
      subtitle: `${c.subtitle} · ${c.summary}`,
      tags: [c.category, c.level],
      url: `/courses/${c.slug}/`,
      date: `共 ${c.lessons.length} 讲`,
    })),
    ...courses.flatMap((c) =>
      c.lessons.map((l, idx) => ({
        type: 'lesson',
        typeLabel: '讲次',
        title: l.title,
        subtitle: `${c.title} · 第 ${String(idx + 1).padStart(2, '0')} 讲`,
        tags: [c.category, ...l.tags],
        url: l.url,
        date: l.readingTime ? `约 ${l.readingTime}` : c.title,
      }))
    ),
    ...standalonePosts.map((p) => ({
      type: 'post',
      typeLabel: '文章',
      title: p.data.title,
      subtitle: p.data.description,
      tags: p.data.tags,
      url: `/posts/${p.id}/`,
      date: `${p.data.pubDate.getFullYear()}-${String(p.data.pubDate.getMonth() + 1).padStart(2, '0')}-${String(p.data.pubDate.getDate()).padStart(2, '0')}`,
    })),
    ...books.map((b) => ({
      type: 'book',
      typeLabel: '书架',
      title: b.data.title,
      subtitle: `${b.data.author} · ${b.data.quote}`,
      tags: [b.data.category, b.data.author],
      url: `/books/${b.id}/`,
      date: b.data.year,
    })),
  ];

  return new Response(JSON.stringify(index), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
