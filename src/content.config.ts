import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

function toSafeLessonSlug(fileName: string): string {
  const base = fileName.replace(/\.md$/i, '').trim();
  const numPrefix = base.match(/^(\d{1,3})(?:[-_｜|\s.]|$)/);
  if (numPrefix) {
    return numPrefix[1].padStart(2, '0');
  }
  const ascii = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii) return ascii;
  return base.replace(/[\\/?#%:*"<>|\s]+/g, '-');
}

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    readingTime: z.string().optional(),
    featured: z.boolean().default(false),
  }),
});

const courses = defineCollection({
  loader: glob({
    pattern: ['*.md', '*/README.md', '*/index.md'],
    base: './src/content/courses',
    generateId: ({ entry }) => {
      const normalized = entry.replace(/\\/g, '/');
      if (normalized.includes('/')) {
        return normalized.split('/')[0];
      }
      return normalized.replace(/\.md$/i, '');
    },
  }),
  schema: z.object({
    title: z.string().optional(),
    subtitle: z.string().optional(),
    category: z.string().default('体系课程'),
    level: z.string().default('系统实战'),
    summary: z.string().optional(),
    lessons: z.array(z.string()).default([]),
    accent: z.string().default('#56789e'),
    pubDate: z.coerce.date().optional(),
    order: z.number().default(99),
  }),
});

const courseLessons = defineCollection({
  loader: glob({
    pattern: ['*/*.md', '!*/README.md', '!*/index.md'],
    base: './src/content/courses',
    generateId: ({ entry }) => {
      const normalized = entry.replace(/\\/g, '/');
      const [courseSlug, ...rest] = normalized.split('/');
      const fileName = rest.join('/');
      return `${courseSlug}/${toSafeLessonSlug(fileName)}`;
    },
  }),
  schema: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    pubDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    readingTime: z.string().optional(),
    order: z.number().optional(),
  }),
});

const books = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/books' }),
  schema: z.object({
    title: z.string(),
    author: z.string(),
    subtitle: z.string(),
    year: z.string(),
    category: z.string(),
    spineColor: z.string(),
    spineAccent: z.string().default('#faf9f5'),
    height: z.number().default(270),
    thickness: z.number().default(46),
    quote: z.string(),
    relatedPostSlug: z.string().optional(),
    pdfUrl: z.string().optional(),
    totalPages: z.number().optional(),
    version: z.string().optional(),
    repoUrl: z.string().optional(),
    chapters: z
      .array(
        z.object({
          title: z.string(),
          page: z.number(),
        })
      )
      .optional(),
    order: z.number().default(99),
  }),
});

export const collections = { posts, courses, courseLessons, books };
