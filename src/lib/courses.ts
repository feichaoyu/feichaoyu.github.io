import { getCollection, type CollectionEntry } from 'astro:content';

export interface ResolvedLesson {
  kind: 'post' | 'folder';
  slug: string;
  url: string;
  title: string;
  description: string;
  tags: string[];
  readingTime?: string;
  pubDate?: Date;
  order: number;
  entry: CollectionEntry<'posts'> | CollectionEntry<'courseLessons'>;
}

export interface ResolvedCourse {
  slug: string;
  kind: 'folder' | 'collection';
  title: string;
  subtitle: string;
  category: string;
  level: string;
  summary: string;
  accent: string;
  pubDate?: Date;
  startDate?: Date;
  order: number;
  entry: CollectionEntry<'courses'>;
  lessons: ResolvedLesson[];
}

export function formatFullDate(date?: Date): string {
  if (!date) return '';
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatShortDate(date?: Date): string {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCourseDateRange(startDate?: Date, endDate?: Date): string {
  const s = startDate || endDate;
  const e = endDate || startDate;
  if (!s || !e) return '';
  const sy = s.getFullYear();
  const sm = String(s.getMonth() + 1).padStart(2, '0');
  const ey = e.getFullYear();
  const em = String(e.getMonth() + 1).padStart(2, '0');
  if (formatShortDate(s) === formatShortDate(e)) {
    return formatShortDate(e);
  }
  if (sy === ey && sm === em) {
    return `${ey}-${em}`;
  }
  return `${sy}-${sm} ～ ${ey}-${em}`;
}

function stripMarkdown(input: string): string {
  return input
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractFirstHeading(body?: string): string {
  if (!body) return '';
  const match = body.match(/^#\s+(.+)$/m);
  return match ? stripMarkdown(match[1]) : '';
}

function extractFirstParagraph(body?: string, maxLen = 140): string {
  if (!body) return '';
  const lines = body.split('\n');
  const buf: string[] = [];
  let inCode = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (!line) {
      if (buf.length > 0) break;
      continue;
    }
    if (
      line.startsWith('#') ||
      line.startsWith('>') ||
      line.startsWith('![') ||
      line.startsWith('---') ||
      line.startsWith('- ') ||
      line.startsWith('* ')
    ) {
      if (buf.length > 0) break;
      continue;
    }
    buf.push(line);
  }

  const text = stripMarkdown(buf.join(' '));
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trim()}…`;
}

function extractQuotedField(body: string | undefined, label: string): string {
  if (!body) return '';
  const re = new RegExp(`^>\\s*\\*\\*${label}\\*\\*[：:]\\s*(.+)$`, 'm');
  const match = body.match(re);
  return match ? stripMarkdown(match[1]) : '';
}

function estimateReadingTime(body?: string): string {
  if (!body) return '5 分钟';
  const cleaned = body.replace(/```[\s\S]*?```/g, ' ').replace(/\s+/g, '');
  const minutes = Math.max(3, Math.round(cleaned.length / 450));
  return `${minutes} 分钟`;
}

function lessonSortKey(lessonSlug: string, explicitOrder?: number): number {
  if (typeof explicitOrder === 'number') return explicitOrder;
  const num = parseInt(lessonSlug, 10);
  return Number.isNaN(num) ? 9999 : num;
}

export async function getAllCourses(): Promise<ResolvedCourse[]> {
  const [courseEntries, allPosts, allFolderLessons] = await Promise.all([
    getCollection('courses'),
    getCollection('posts'),
    getCollection('courseLessons'),
  ]);

  const postById = new Map(allPosts.map((p) => [p.id, p]));
  const folderLessonsByCourse = new Map<string, CollectionEntry<'courseLessons'>[]>();

  for (const lesson of allFolderLessons) {
    const [courseSlug] = lesson.id.split('/');
    if (!folderLessonsByCourse.has(courseSlug)) {
      folderLessonsByCourse.set(courseSlug, []);
    }
    folderLessonsByCourse.get(courseSlug)!.push(lesson);
  }

  return courseEntries
    .map((course): ResolvedCourse => {
      const folderLessons = folderLessonsByCourse.get(course.id) || [];
      const isFolderCourse = folderLessons.length > 0;

      const title = course.data.title || extractFirstHeading(course.body) || course.id;
      const subtitle =
        course.data.subtitle || extractQuotedField(course.body, '副标题') || '系统化工程实战课程';
      const summary =
        course.data.summary || extractFirstParagraph(course.body, 150) || subtitle;

      let resolvedLessons: ResolvedLesson[];

      if (isFolderCourse) {
        resolvedLessons = folderLessons
          .map((entry) => {
            const lessonSlug = entry.id.split('/').slice(1).join('/');
            const derivedTitle =
              entry.data.title || extractFirstHeading(entry.body) || `第 ${lessonSlug} 讲`;
            const derivedDesc =
              entry.data.description || extractFirstParagraph(entry.body, 120);
            return {
              kind: 'folder' as const,
              slug: lessonSlug,
              url: `/courses/${course.id}/${lessonSlug}/`,
              title: derivedTitle,
              description: derivedDesc,
              tags: entry.data.tags || [],
              readingTime: entry.data.readingTime || estimateReadingTime(entry.body),
              pubDate: entry.data.pubDate,
              order: lessonSortKey(lessonSlug, entry.data.order),
              entry,
            };
          })
          .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
      } else {
        resolvedLessons = course.data.lessons
          .map((slug, idx) => {
            const post = postById.get(slug);
            if (!post) return null;
            return {
              kind: 'post' as const,
              slug: post.id,
              url: `/posts/${post.id}/`,
              title: post.data.title,
              description: post.data.description,
              tags: post.data.tags,
              readingTime: post.data.readingTime,
              pubDate: post.data.pubDate,
              order: idx + 1,
              entry: post,
            };
          })
          .filter((item): item is NonNullable<typeof item> => Boolean(item));
      }

      const lessonDates = resolvedLessons
        .map((l) => l.pubDate)
        .filter((d): d is Date => Boolean(d))
        .sort((a, b) => a.valueOf() - b.valueOf());
      const earliestLessonDate = lessonDates[0];
      const latestLessonDate = lessonDates[lessonDates.length - 1];
      const pubDate = course.data.pubDate || latestLessonDate;
      const startDate = earliestLessonDate || pubDate;

      return {
        slug: course.id,
        kind: isFolderCourse ? 'folder' : 'collection',
        title,
        subtitle,
        category: course.data.category,
        level: course.data.level,
        summary,
        accent: course.data.accent,
        pubDate,
        startDate,
        order: course.data.order,
        entry: course,
        lessons: resolvedLessons,
      };
    })
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

export async function getCoursePostIds(): Promise<Set<string>> {
  const courses = await getCollection('courses');
  const ids = new Set<string>();
  for (const c of courses) {
    for (const slug of c.data.lessons) {
      ids.add(slug);
    }
  }
  return ids;
}

export async function getStandalonePosts(): Promise<CollectionEntry<'posts'>[]> {
  const [posts, coursePostIds] = await Promise.all([
    getCollection('posts'),
    getCoursePostIds(),
  ]);
  return posts
    .filter((p) => !coursePostIds.has(p.id))
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
