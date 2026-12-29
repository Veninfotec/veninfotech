import { cache } from 'react';
import { cacheLife, cacheTag, revalidatePath, revalidateTag } from 'next/cache';
import { sql } from '@/lib/db';
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';

export const POSTS_CACHE_TAG = 'posts';
export const POSTS_LIST_CACHE_TAG = 'posts-list';

export function getPostCacheTag(slug: string): string {
  return `post-${slug}`;
}

export function invalidatePostsCache(options?: { slug?: string; category?: string }): void {
  revalidateTag(POSTS_CACHE_TAG, { expire: 0 });
  revalidateTag(POSTS_LIST_CACHE_TAG, { expire: 0 });
  revalidatePath('/');
  revalidatePath('/news');
  revalidatePath('/sitemap.xml');

  if (options?.slug) {
    revalidateTag(getPostCacheTag(options.slug), { expire: 0 });
    revalidatePath(`/posts/${options.slug}`);
  }

  if (options?.category) {
    const slug = options.category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (slug) {
      revalidatePath(`/category/${slug}`);
    }
  }
}

export interface Post {
  id?: number;
  slug: string;
  title: string;
  date: string;
  timestamp: number;
  excerpt: string;
  content?: string;
  contentLength?: number;
  category: string;
  image: string;
  status: 'draft' | 'pending_review' | 'published';
  author: string;
  views: number;
  is_breaking?: boolean;
  post_type?: 'blog' | 'news';
}

export interface PostsQueryResult {
  posts: Post[];
  dbError: string | null;
  dbQuotaExceeded: boolean;
  fromFallback: boolean;
}

/**
 * Determines whether an article is strictly a news item vs a regular blog.
 * An article is classified as NEWS if:
 * 1. Explicitly marked as breaking news (is_breaking = true)
 * 2. Explicitly assigned post_type = 'news'
 * 3. Categorized under 'NEWS', 'WORLD NEWS', or 'BREAKING'
 */
export function isNewsArticle(post: {
  post_type?: string | null;
  category?: string | null;
  is_breaking?: boolean | null;
}): boolean {
  if (post.is_breaking) return true;
  if (post.post_type === 'news') return true;
  const cat = (post.category || '').trim().toUpperCase();
  if (cat === 'NEWS' || cat === 'WORLD NEWS' || cat === 'BREAKING NEWS' || cat === 'BREAKING') {
    return true;
  }
  return false;
}

const CONTENT_DIR = path.join(process.cwd(), 'content');

function formatTimestamp(d: Date | string | number): { label: string; timestamp: number } {
  const dateObj = d instanceof Date ? d : new Date(d);
  const timestamp = Number.isNaN(dateObj.getTime()) ? Date.now() : dateObj.getTime();
  const label = dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  return { label, timestamp };
}

interface DbPostRow {
  id: number;
  slug: string;
  title: string;
  excerpt: string | null;
  content?: string | null;
  content_length?: number | string | null;
  category: string | null;
  image: string | null;
  status: string | null;
  author: string | null;
  is_breaking?: boolean | null;
  post_type?: string | null;
  created_at: string | Date;
  views?: number | string | null;
}

function classifyDbError(err: unknown): { message: string; isQuotaExceeded: boolean } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Database connection failed');
  const lower = raw.toLowerCase();
  const isQuotaExceeded =
    lower.includes('402') ||
    lower.includes('exceeded the quota') ||
    lower.includes('quota');

  if (isQuotaExceeded) {
    return {
      message:
        'Neon PostgreSQL quota exceeded (HTTP 402). Your database posts are safe, but queries are temporarily paused until quota resets or is upgraded.',
      isQuotaExceeded: true,
    };
  }

  return {
    message: raw,
    isQuotaExceeded: false,
  };
}

function mapDbRowToPost(r: DbPostRow): Post {
  const { label, timestamp } = formatTimestamp(r.created_at);
  const rawPostType = r.post_type as 'blog' | 'news' | undefined;
  const inferredType: 'blog' | 'news' =
    rawPostType === 'news' || isNewsArticle({ category: r.category, is_breaking: Boolean(r.is_breaking) })
      ? 'news'
      : 'blog';
  const contentLength =
    r.content_length !== undefined && r.content_length !== null
      ? Number(r.content_length)
      : r.content
      ? r.content.length
      : undefined;

  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    date: label,
    timestamp,
    excerpt: r.excerpt || '',
    content: r.content || '',
    contentLength,
    category: r.category || 'TECH',
    image: r.image || '/images/hero/hero-bg.jpg',
    status: (r.status as 'draft' | 'pending_review' | 'published') || 'published',
    author: r.author || 'Editorial Team',
    is_breaking: Boolean(r.is_breaking),
    post_type: inferredType,
    views: Number(r.views || 0),
  };
}

async function readLocalMarkdownPosts(
  excludeSlugs?: Set<string>,
  options: { includeContent?: boolean } = {},
): Promise<Post[]> {
  const includeContent = options.includeContent ?? true;
  try {
    const files = (await fs.readdir(CONTENT_DIR)).filter((f) => f.endsWith('.md'));
    const targetFiles = excludeSlugs
      ? files.filter((f) => !excludeSlugs.has(f.replace(/\.md$/, '')))
      : files;

    if (targetFiles.length === 0) return [];

    return await Promise.all(
      targetFiles.map(async (file) => {
        const slug = file.replace(/\.md$/, '');
        const raw = await fs.readFile(path.join(CONTENT_DIR, file), 'utf-8');
        const { data, content } = matter(raw);
        const { label, timestamp } = formatTimestamp(data.date || new Date());
        const category = String(data.category || 'TECH');
        const isBreaking = Boolean(data.is_breaking);
        const inferredType: 'blog' | 'news' =
          data.post_type === 'news' || isNewsArticle({ category, is_breaking: isBreaking })
            ? 'news'
            : 'blog';

        return {
          slug,
          title: String(data.title || slug),
          date: label,
          timestamp,
          excerpt: String(data.excerpt || ''),
          content: includeContent ? content : '',
          contentLength: content.length,
          category,
          image: String(data.image || '/images/hero/hero-bg.jpg'),
          status: (data.status as 'draft' | 'pending_review' | 'published') || 'published',
          author: String(data.author || 'Editorial Team'),
          is_breaking: isBreaking,
          post_type: inferredType,
          views: 0,
        };
      }),
    );
  } catch {
    return [];
  }
}

function categoriesMatch(a?: string | null, b?: string | null): boolean {
  const normA = (a || '').trim().toUpperCase();
  const normB = (b || '').trim().toUpperCase();
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if ((normA === 'TECH' || normA === 'TECHNOLOGY') && (normB === 'TECH' || normB === 'TECHNOLOGY')) {
    return true;
  }
  if ((normA === 'WORLD' || normA === 'WORLD NEWS') && (normB === 'WORLD' || normB === 'WORLD NEWS')) {
    return true;
  }
  return false;
}

/**
 * Cached lightweight query for all published post summaries (omits heavy `content` column).
 * Revalidated automatically when Admin creates, updates, publishes, or deletes a post.
 */
async function getCachedPublishedPostSummaries(): Promise<Post[]> {
  'use cache';
  cacheTag(POSTS_CACHE_TAG, POSTS_LIST_CACHE_TAG);

  try {
    const rows = await sql`
      SELECT
        p.id,
        p.slug,
        p.title,
        p.excerpt,
        LENGTH(COALESCE(p.content, '')) AS content_length,
        p.category,
        p.image,
        p.status,
        p.author,
        COALESCE(p.is_breaking, false) AS is_breaking,
        COALESCE(p.post_type, 'blog') AS post_type,
        p.created_at,
        COALESCE(v.view_count, p.views, 0) AS views
      FROM posts p
      LEFT JOIN post_views v ON p.slug = v.slug
      WHERE p.status = 'published'
      ORDER BY p.created_at DESC
    `;

    cacheLife({ stale: 300, revalidate: 600, expire: 3600 });

    const dbPosts = rows && rows.length > 0
      ? (rows as unknown as DbPostRow[]).map(mapDbRowToPost)
      : [];

    const existingSlugs = new Set(dbPosts.map((p) => p.slug));
    const extraPosts = (await readLocalMarkdownPosts(existingSlugs, { includeContent: false })).filter(
      (p) => p.status === 'published',
    );

    if (extraPosts.length > 0) {
      return [...dbPosts, ...extraPosts].toSorted((a, b) => b.timestamp - a.timestamp);
    }

    return dbPosts;
  } catch (err) {
    // Short cache window on fallback so recovery is fast once DB unlocks without hammering Neon
    cacheLife({ stale: 0, revalidate: 15, expire: 30 });
    console.warn('Neon DB posts query failed, falling back to local files if any:', err);

    const parsedPosts = await readLocalMarkdownPosts(undefined, { includeContent: false });
    return parsedPosts
      .filter((p) => p.status === 'published')
      .toSorted((a, b) => b.timestamp - a.timestamp);
  }
}

/**
 * Cached ultra-lightweight query for sitemap generation (slug + created_at only).
 */
export async function getPublishedPostSlugs(): Promise<Array<{ slug: string; timestamp: number }>> {
  'use cache';
  cacheTag(POSTS_CACHE_TAG, POSTS_LIST_CACHE_TAG);

  try {
    const rows = await sql`
      SELECT p.slug, p.created_at
      FROM posts p
      WHERE p.status = 'published'
      ORDER BY p.created_at DESC
    `;

    cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

    const dbItems = (rows || []).map((r) => ({
      slug: String(r.slug),
      timestamp: formatTimestamp(r.created_at as string | Date).timestamp,
    }));

    const existingSlugs = new Set(dbItems.map((i) => i.slug));
    const localPosts = (await readLocalMarkdownPosts(existingSlugs, { includeContent: false }))
      .filter((p) => p.status === 'published')
      .map((p) => ({ slug: p.slug, timestamp: p.timestamp }));

    return [...dbItems, ...localPosts].toSorted((a, b) => b.timestamp - a.timestamp);
  } catch (err) {
    cacheLife({ stale: 0, revalidate: 15, expire: 30 });
    console.warn('Neon DB sitemap slug query failed, falling back to local files:', err);

    const localPosts = await readLocalMarkdownPosts(undefined, { includeContent: false });
    return localPosts
      .filter((p) => p.status === 'published')
      .map((p) => ({ slug: p.slug, timestamp: p.timestamp }))
      .toSorted((a, b) => b.timestamp - a.timestamp);
  }
}

/**
 * Uncached query with database health metadata (used by Admin studio & API endpoints).
 */
export async function getPostsWithStatus(
  statusFilter: 'published' | 'draft' | 'pending_review' | 'all' = 'all',
  options: { includeContent?: boolean } = {},
): Promise<PostsQueryResult> {
  const includeContent = options.includeContent ?? true;

  try {
    let rows;
    if (statusFilter === 'all') {
      rows = includeContent
        ? await sql`
            SELECT
              p.id,
              p.slug,
              p.title,
              p.excerpt,
              p.content,
              p.category,
              p.image,
              p.status,
              p.author,
              COALESCE(p.is_breaking, false) AS is_breaking,
              COALESCE(p.post_type, 'blog') AS post_type,
              p.created_at,
              COALESCE(v.view_count, p.views, 0) AS views
            FROM posts p
            LEFT JOIN post_views v ON p.slug = v.slug
            ORDER BY p.created_at DESC
          `
        : await sql`
            SELECT
              p.id,
              p.slug,
              p.title,
              p.excerpt,
              LENGTH(COALESCE(p.content, '')) AS content_length,
              p.category,
              p.image,
              p.status,
              p.author,
              COALESCE(p.is_breaking, false) AS is_breaking,
              COALESCE(p.post_type, 'blog') AS post_type,
              p.created_at,
              COALESCE(v.view_count, p.views, 0) AS views
            FROM posts p
            LEFT JOIN post_views v ON p.slug = v.slug
            ORDER BY p.created_at DESC
          `;
    } else {
      rows = includeContent
        ? await sql`
            SELECT
              p.id,
              p.slug,
              p.title,
              p.excerpt,
              p.content,
              p.category,
              p.image,
              p.status,
              p.author,
              COALESCE(p.is_breaking, false) AS is_breaking,
              COALESCE(p.post_type, 'blog') AS post_type,
              p.created_at,
              COALESCE(v.view_count, p.views, 0) AS views
            FROM posts p
            LEFT JOIN post_views v ON p.slug = v.slug
            WHERE p.status = ${statusFilter}
            ORDER BY p.created_at DESC
          `
        : await sql`
            SELECT
              p.id,
              p.slug,
              p.title,
              p.excerpt,
              LENGTH(COALESCE(p.content, '')) AS content_length,
              p.category,
              p.image,
              p.status,
              p.author,
              COALESCE(p.is_breaking, false) AS is_breaking,
              COALESCE(p.post_type, 'blog') AS post_type,
              p.created_at,
              COALESCE(v.view_count, p.views, 0) AS views
            FROM posts p
            LEFT JOIN post_views v ON p.slug = v.slug
            WHERE p.status = ${statusFilter}
            ORDER BY p.created_at DESC
          `;
    }

    const dbPosts = rows && rows.length > 0
      ? (rows as unknown as DbPostRow[]).map(mapDbRowToPost)
      : [];

    const existingSlugs = new Set(dbPosts.map((p) => p.slug));
    const extraPosts = await readLocalMarkdownPosts(existingSlugs, { includeContent });
    const filteredExtra =
      statusFilter === 'all'
        ? extraPosts
        : extraPosts.filter((p) => p.status === statusFilter);

    const combined =
      filteredExtra.length > 0
        ? [...dbPosts, ...filteredExtra].toSorted((a, b) => b.timestamp - a.timestamp)
        : dbPosts;

    return {
      posts: combined,
      dbError: null,
      dbQuotaExceeded: false,
      fromFallback: false,
    };
  } catch (err) {
    const classified = classifyDbError(err);
    console.warn('Neon DB posts query failed, falling back to local files if any:', err);

    const parsedPosts = await readLocalMarkdownPosts(undefined, { includeContent });
    const filtered =
      statusFilter === 'all'
        ? parsedPosts
        : parsedPosts.filter((p) => p.status === statusFilter);

    return {
      posts: filtered.toSorted((a, b) => b.timestamp - a.timestamp),
      dbError: classified.message,
      dbQuotaExceeded: classified.isQuotaExceeded,
      fromFallback: true,
    };
  }
}

/**
 * Fetch all posts with option to filter by status.
 * Public views ('published') use cached lightweight summaries without heavy `content`.
 * Admin views ('all' / 'draft' / 'pending_review') fetch live uncached rows including `content`.
 */
export const getAllPosts = cache(
  async (statusFilter: 'published' | 'draft' | 'pending_review' | 'all' = 'published'): Promise<Post[]> => {
    if (statusFilter === 'published') {
      return getCachedPublishedPostSummaries();
    }

    const result = await getPostsWithStatus(statusFilter, { includeContent: true });
    return result.posts;
  },
);

/**
 * Fetch latest published blog articles for the Hero banner and blog sections.
 * STRICT: Only returns regular BLOG posts, never news articles.
 */
export const getLatestPosts = cache(async (count: number = 5): Promise<Post[]> => {
  const posts = await getAllPosts('published');
  const blogsOnly = posts.filter((p) => !isNewsArticle(p));
  return blogsOnly.slice(0, count);
});

export const getLatestBlogs = getLatestPosts;

/**
 * Fetch published posts matching a specific category slug (e.g. 'technology', 'science', 'economy').
 */
export const getPostsByCategory = cache(async (categorySlug: string): Promise<Post[]> => {
  const posts = await getAllPosts('published');
  const target = categorySlug.toLowerCase().trim();
  return posts.filter((p) => {
    const cat = (p.category || '').toLowerCase().trim();
    const slugified = cat.replace(/[^a-z0-9]+/g, '-');
    return (
      cat === target ||
      slugified === target ||
      (target === 'technology' && (cat === 'tech' || cat === 'technology')) ||
      (target === 'tech' && (cat === 'tech' || cat === 'technology')) ||
      (target === 'world' && (cat === 'world news' || cat === 'world'))
    );
  });
});

async function readLocalPostBySlug(slug: string): Promise<Post | null> {
  try {
    const filePath = path.join(CONTENT_DIR, `${slug}.md`);
    const raw = await fs.readFile(filePath, 'utf-8');
    const { data, content } = matter(raw);
    const { label, timestamp } = formatTimestamp(data.date || new Date());
    return {
      slug,
      title: String(data.title || slug),
      date: label,
      timestamp,
      excerpt: String(data.excerpt || ''),
      content,
      contentLength: content.length,
      category: String(data.category || 'BLOG'),
      image: String(data.image || '/images/hero/hero-bg.jpg'),
      status: (data.status as 'draft' | 'pending_review' | 'published') || 'published',
      author: String(data.author || 'Editorial Team'),
      is_breaking: false,
      post_type: 'blog',
      views: 0,
    };
  } catch {
    return null;
  }
}

/**
 * Cached single-article lookup for published posts (includes full `content`).
 */
async function getCachedPublishedPostBySlug(slug: string): Promise<Post | null> {
  'use cache';
  cacheTag(POSTS_CACHE_TAG, getPostCacheTag(slug));

  try {
    const rows = await sql`
      SELECT
        p.id,
        p.slug,
        p.title,
        p.excerpt,
        p.content,
        p.category,
        p.image,
        p.status,
        p.author,
        COALESCE(p.is_breaking, false) AS is_breaking,
        COALESCE(p.post_type, 'blog') AS post_type,
        p.created_at,
        COALESCE(v.view_count, p.views, 0) AS views
      FROM posts p
      LEFT JOIN post_views v ON p.slug = v.slug
      WHERE p.slug = ${slug}
        AND p.status = 'published'
      LIMIT 1
    `;

    cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

    if (rows && rows.length > 0) {
      return mapDbRowToPost(rows[0] as unknown as DbPostRow);
    }

    const localPost = await readLocalPostBySlug(slug);
    return localPost && localPost.status === 'published' ? localPost : null;
  } catch (err) {
    cacheLife({ stale: 0, revalidate: 15, expire: 30 });
    console.warn('Neon DB getPostBySlug query failed, checking filesystem:', err);
    const localPost = await readLocalPostBySlug(slug);
    return localPost && localPost.status === 'published' ? localPost : null;
  }
}

/**
 * Fetch a single post by slug.
 * Public calls use the Next.js cache for published posts; pass `includeUnpublished: true`
 * for authenticated admin draft previews (uncached).
 */
export const getPostBySlug = cache(
  async (slug: string, options?: { includeUnpublished?: boolean }): Promise<Post | null> => {
    if (!options?.includeUnpublished) {
      return getCachedPublishedPostBySlug(slug);
    }

    try {
      const rows = await sql`
        SELECT
          p.id,
          p.slug,
          p.title,
          p.excerpt,
          p.content,
          p.category,
          p.image,
          p.status,
          p.author,
          COALESCE(p.is_breaking, false) AS is_breaking,
          COALESCE(p.post_type, 'blog') AS post_type,
          p.created_at,
          COALESCE(v.view_count, p.views, 0) AS views
        FROM posts p
        LEFT JOIN post_views v ON p.slug = v.slug
        WHERE p.slug = ${slug}
        LIMIT 1
      `;

      if (rows && rows.length > 0) {
        return mapDbRowToPost(rows[0] as unknown as DbPostRow);
      }
    } catch (err) {
      console.warn('Neon DB uncached getPostBySlug query failed, checking filesystem:', err);
    }

    return readLocalPostBySlug(slug);
  },
);

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Search published articles across Neon PostgreSQL (and local markdown fallback)
 * matching title, excerpt, content, or category case-insensitively, ordered newest first.
 */
export const searchPublishedPosts = cache(async (rawQuery: string): Promise<Post[]> => {
  const query = rawQuery.trim();
  if (!query) return [];

  const lowerQuery = query.toLowerCase();
  const likePattern = `%${escapeLikePattern(query)}%`;
  let dbPosts: Post[] = [];

  try {
    const rows = await sql`
      SELECT
        p.id,
        p.slug,
        p.title,
        p.excerpt,
        p.category,
        p.image,
        p.status,
        p.author,
        COALESCE(p.is_breaking, false) AS is_breaking,
        COALESCE(p.post_type, 'blog') AS post_type,
        p.created_at,
        COALESCE(v.view_count, p.views, 0) AS views
      FROM posts p
      LEFT JOIN post_views v ON p.slug = v.slug
      WHERE p.status = 'published'
        AND (
          p.title ILIKE ${likePattern} ESCAPE '\'
          OR COALESCE(p.excerpt, '') ILIKE ${likePattern} ESCAPE '\'
          OR COALESCE(p.content, '') ILIKE ${likePattern} ESCAPE '\'
          OR COALESCE(p.category, '') ILIKE ${likePattern} ESCAPE '\'
        )
      ORDER BY p.created_at DESC
      LIMIT 60
    `;

    if (rows && rows.length > 0) {
      dbPosts = (rows as unknown as DbPostRow[]).map(mapDbRowToPost);
    }
  } catch (err) {
    console.warn('Neon DB searchPublishedPosts query failed, checking local markdown files:', err);
  }

  const existingSlugs = new Set(dbPosts.map((p) => p.slug));
  const localPosts = await readLocalMarkdownPosts(existingSlugs);
  const matchingLocal = localPosts.filter((p) => {
    if (p.status !== 'published') return false;
    return (
      p.title.toLowerCase().includes(lowerQuery) ||
      p.excerpt.toLowerCase().includes(lowerQuery) ||
      (p.content || '').toLowerCase().includes(lowerQuery) ||
      p.category.toLowerCase().includes(lowerQuery)
    );
  });

  if (matchingLocal.length === 0) {
    return dbPosts;
  }

  return [...dbPosts, ...matchingLocal].toSorted((a, b) => b.timestamp - a.timestamp);
});

async function getCachedRelatedPosts(
  currentSlug: string,
  currentId: number | null,
  targetCategory: string,
  limit: number,
): Promise<Post[]> {
  'use cache';
  cacheTag(POSTS_CACHE_TAG, POSTS_LIST_CACHE_TAG);

  let dbPosts: Post[] = [];

  try {
    const rows = await sql`
      SELECT
        p.id,
        p.slug,
        p.title,
        p.excerpt,
        p.category,
        p.image,
        p.status,
        p.author,
        COALESCE(p.is_breaking, false) AS is_breaking,
        COALESCE(p.post_type, 'blog') AS post_type,
        p.created_at
      FROM posts p
      WHERE p.status = 'published'
        AND p.slug <> ${currentSlug}
        AND p.id <> ${currentId ?? -1}
      ORDER BY
        CASE
          WHEN UPPER(TRIM(p.category)) = ${targetCategory} THEN 0
          WHEN ${targetCategory} IN ('TECH', 'TECHNOLOGY') AND UPPER(TRIM(p.category)) IN ('TECH', 'TECHNOLOGY') THEN 0
          WHEN ${targetCategory} IN ('WORLD', 'WORLD NEWS') AND UPPER(TRIM(p.category)) IN ('WORLD', 'WORLD NEWS') THEN 0
          ELSE 1
        END ASC,
        p.created_at DESC
      LIMIT ${limit}
    `;

    cacheLife({ stale: 300, revalidate: 600, expire: 3600 });

    if (rows && rows.length > 0) {
      dbPosts = (rows as unknown as DbPostRow[]).map(mapDbRowToPost);
    }
  } catch (err) {
    cacheLife({ stale: 0, revalidate: 15, expire: 30 });
    console.warn('Neon DB getRelatedPosts query failed, falling back to local files:', err);
  }

  const dbSlugs = new Set(dbPosts.map((p) => p.slug));
  dbSlugs.add(currentSlug);

  const localPosts = (await readLocalMarkdownPosts(dbSlugs, { includeContent: false })).filter(
    (p) => p.status === 'published' && p.slug !== currentSlug && (currentId === null || p.id !== currentId),
  );

  const combined = [...dbPosts, ...localPosts];

  const sameCategory = combined
    .filter((p) => categoriesMatch(p.category, targetCategory))
    .toSorted((a, b) => b.timestamp - a.timestamp);

  const otherCategories = combined
    .filter((p) => !categoriesMatch(p.category, targetCategory))
    .toSorted((a, b) => b.timestamp - a.timestamp);

  return [...sameCategory, ...otherCategories].slice(0, limit);
}

/**
 * Fetch up to `limit` published related posts for a given article, excluding the current article.
 * Priority:
 * 1. Same category (newest first)
 * 2. Remaining slots filled with latest published posts from other categories (newest first)
 */
export const getRelatedPosts = cache(
  async (
    currentPost: { id?: number; slug: string; category?: string | null },
    limit: number = 5,
  ): Promise<Post[]> => {
    const targetCategory = (currentPost.category || '').trim().toUpperCase();
    const currentSlug = currentPost.slug;
    const currentId = typeof currentPost.id === 'number' ? currentPost.id : null;
    return getCachedRelatedPosts(currentSlug, currentId, targetCategory, limit);
  },
);

/**
 * Fetch dedicated news articles for the Breaking & Recent News homepage section.
 * STRICT: Only returns articles that are genuine news (never blogs).
 * If no news articles exist yet, returns null/empty so the section is completely hidden.
 */
export const getNewsPosts = cache(
  async (): Promise<{ breaking: Post | null; recent: Post[] }> => {
    try {
      const allPublished = await getAllPosts('published');
      if (!allPublished || allPublished.length === 0) {
        return { breaking: null, recent: [] };
      }

      // Filter strictly to published NEWS articles (never regular blogs, never drafts)
      const newsArticles = allPublished.filter((p) => isNewsArticle(p) && p.status === 'published');

      // Until news is created/published, do not return any articles (keeps Breaking & Popular section hidden)
      if (newsArticles.length === 0) {
        return { breaking: null, recent: [] };
      }

      // Priority 1: An article explicitly marked as breaking news
      // Priority 2: The newest published news article
      const breakingItem =
        newsArticles.find((p) => p.is_breaking) || newsArticles[0];

      // Recent news items: other news articles excluding the breaking one (never blogs)
      const recentItems = newsArticles
        .filter((p) => (breakingItem ? p.id !== breakingItem.id && p.slug !== breakingItem.slug : true))
        .slice(0, 4);

      return {
        breaking: breakingItem || null,
        recent: recentItems,
      };
    } catch (err) {
      console.warn('Failed to fetch news posts:', err);
      return { breaking: null, recent: [] };
    }
  },
);

/**
 * News grouped by calendar day for the dedicated News tab
 */
export interface DayGroupedNews {
  dateKey: string;
  formattedDate: string;
  relativeLabel: string;
  isRecentDay: boolean;
  posts: Post[];
}

/**
 * Fetch all published news articles.
 */
export const getAllNewsPosts = cache(async (): Promise<Post[]> => {
  try {
    const allPublished = await getAllPosts('published');
    if (!allPublished || allPublished.length === 0) return [];
    return allPublished.filter((p) => isNewsArticle(p) && p.status === 'published');
  } catch (err) {
    console.warn('Failed to fetch all news posts:', err);
    return [];
  }
});

/**
 * Fetch news articles grouped by calendar day.
 * - The first group is always the most recent day (rendered as Cards View).
 * - All subsequent groups are previous days with day separation (rendered as List View).
 */
export const getDayGroupedNews = cache(async (): Promise<DayGroupedNews[]> => {
  try {
    const news = await getAllNewsPosts();
    if (!news || news.length === 0) return [];

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const groupsMap = new Map<
      string,
      { formattedDate: string; relativeLabel: string; posts: Post[] }
    >();

    for (const post of news) {
      const d = new Date(post.timestamp);
      const isDateValid = !Number.isNaN(d.getTime());
      const dateKey = isDateValid
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : 'recent-day';

      if (!groupsMap.has(dateKey)) {
        let formattedDate = post.date;
        let relativeLabel = post.date;

        if (isDateValid) {
          formattedDate = d.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });

          if (dateKey === todayKey) {
            relativeLabel = 'Today';
          } else if (dateKey === yesterdayKey) {
            relativeLabel = 'Yesterday';
          } else {
            relativeLabel = d.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
          }
        }

        groupsMap.set(dateKey, {
          formattedDate,
          relativeLabel,
          posts: [],
        });
      }

      groupsMap.get(dateKey)!.posts.push(post);
    }

    const result: DayGroupedNews[] = [];
    let isFirst = true;

    for (const [dateKey, group] of groupsMap.entries()) {
      result.push({
        dateKey,
        formattedDate: group.formattedDate,
        relativeLabel: group.relativeLabel,
        isRecentDay: isFirst,
        posts: group.posts,
      });
      isFirst = false;
    }

    return result;
  } catch (err) {
    console.warn('Failed to group news posts by day:', err);
    return [];
  }
});

/**
 * Create a new post in Neon database.
 */
export async function createPost(post: {
  title: string;
  slug?: string;
  excerpt?: string;
  content: string;
  category?: string;
  image?: string;
  status?: 'draft' | 'pending_review' | 'published';
  author?: string;
  is_breaking?: boolean;
  post_type?: 'blog' | 'news';
}): Promise<Post> {
  const slug =
    post.slug?.trim() ||
    post.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') ||
    `post-${Date.now()}`;

  const category = (post.category || 'TECH').toUpperCase();
  const status = post.status || 'published';
  const author = post.author?.trim() || 'Editorial Team';
  const image = post.image?.trim() || '/images/hero/hero-bg.jpg';
  const excerpt = post.excerpt?.trim() || '';
  const content = post.content || '';
  const isBreaking = Boolean(post.is_breaking);
  const postType = post.post_type || (isBreaking || category === 'NEWS' || category === 'WORLD NEWS' ? 'news' : 'blog');

  const rows = await sql`
    INSERT INTO posts (slug, title, excerpt, content, category, image, status, author, is_breaking, post_type)
    VALUES (${slug}, ${post.title}, ${excerpt}, ${content}, ${category}, ${image}, ${status}, ${author}, ${isBreaking}, ${postType})
    RETURNING id, slug, title, excerpt, content, category, image, status, author, is_breaking, post_type, created_at
  `;

  const r = rows[0];
  const { label, timestamp } = formatTimestamp(r.created_at);

  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    date: label,
    timestamp,
    excerpt: r.excerpt,
    content: r.content,
    category: r.category,
    image: r.image,
    status: r.status,
    author: r.author,
    is_breaking: Boolean(r.is_breaking),
    post_type: (r.post_type as 'blog' | 'news') || 'blog',
    views: 0,
  };
}

/**
 * Update an existing post.
 */
export async function updatePost(
  id: number,
  post: {
    title?: string;
    slug?: string;
    excerpt?: string;
    content?: string;
    category?: string;
    image?: string;
    status?: 'draft' | 'pending_review' | 'published';
    author?: string;
    is_breaking?: boolean;
    post_type?: 'blog' | 'news';
  },
): Promise<Post> {
  const isBreakingVal = post.is_breaking !== undefined ? post.is_breaking : null;
  const postTypeVal = post.post_type !== undefined ? post.post_type : null;

  const rows = await sql`
    UPDATE posts
    SET 
      title = COALESCE(${post.title}, title),
      slug = COALESCE(${post.slug}, slug),
      excerpt = COALESCE(${post.excerpt}, excerpt),
      content = COALESCE(${post.content}, content),
      category = COALESCE(${post.category ? post.category.toUpperCase() : null}, category),
      image = COALESCE(${post.image}, image),
      status = COALESCE(${post.status}, status),
      author = COALESCE(${post.author}, author),
      is_breaking = COALESCE(${isBreakingVal}, is_breaking),
      post_type = COALESCE(${postTypeVal}, post_type),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ${id}
    RETURNING id, slug, title, excerpt, content, category, image, status, author, is_breaking, post_type, created_at
  `;

  if (!rows || rows.length === 0) {
    throw new Error(`Post with id ${id} not found.`);
  }

  const r = rows[0];
  const { label, timestamp } = formatTimestamp(r.created_at);

  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    date: label,
    timestamp,
    excerpt: r.excerpt,
    content: r.content,
    category: r.category,
    image: r.image,
    status: r.status,
    author: r.author,
    is_breaking: Boolean(r.is_breaking),
    post_type: (r.post_type as 'blog' | 'news') || 'blog',
    views: 0,
  };
}

/**
 * Delete a post by id.
 */
export async function deletePost(id: number): Promise<void> {
  await sql`DELETE FROM posts WHERE id = ${id}`;
}
