import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async () => {
  const posts = (await getCollection('posts')).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );
  const courses = (await getCollection('courses')).sort(
    (a, b) => a.data.order - b.data.order
  );
  const books = (await getCollection('books')).sort(
    (a, b) => a.data.order - b.data.order
  );

  const index = [
    ...courses.map((c) => ({
      type: 'course',
      typeLabel: '课程',
      title: c.data.title,
      subtitle: `${c.data.subtitle} · ${c.data.summary}`,
      tags: [c.data.category, c.data.level],
      url: `/courses/${c.id}/`,
      date: `共 ${c.data.lessons.length} 讲`,
    })),
    ...posts.map((p) => ({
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
