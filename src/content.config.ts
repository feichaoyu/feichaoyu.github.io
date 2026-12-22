import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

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
  loader: glob({ pattern: '**/*.md', base: './src/content/courses' }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string(),
    category: z.string(),
    level: z.string(),
    summary: z.string(),
    lessons: z.array(z.string()).default([]),
    accent: z.string().default('#56789e'),
    order: z.number().default(99),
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
    order: z.number().default(99),
  }),
});

export const collections = { posts, courses, books };
