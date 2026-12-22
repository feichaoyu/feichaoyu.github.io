import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getStandalonePosts } from '@/lib/courses';
import { SITE } from '@/data/site';

export async function GET(context: APIContext) {
  const posts = await getStandalonePosts();

  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site || SITE.siteUrl,
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/posts/${post.id}/`,
      categories: post.data.tags,
    })),
    customData: `<language>zh-cn</language>`,
  });
}
