import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async () => {
  const posts = (await getCollection('posts')).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );
  const projects = (await getCollection('projects')).sort(
    (a, b) => a.data.order - b.data.order
  );
  const books = (await getCollection('books')).sort(
    (a, b) => a.data.order - b.data.order
  );

  const index = [
    ...posts.map((p) => ({
      type: 'post',
      typeLabel: '文章',
      title: p.data.title,
      subtitle: p.data.description,
      tags: p.data.tags,
      url: `/posts/${p.id}/`,
      date: `${p.data.pubDate.getFullYear()}-${String(p.data.pubDate.getMonth() + 1).padStart(2, '0')}-${String(p.data.pubDate.getDate()).padStart(2, '0')}`,
    })),
    ...projects.map((p) => ({
      type: 'project',
      typeLabel: '项目',
      title: p.data.title,
      subtitle: `${p.data.subtitle} · ${p.data.summary}`,
      tags: p.data.stack,
      url: `/projects/${p.id}/`,
      date: p.data.year,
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
