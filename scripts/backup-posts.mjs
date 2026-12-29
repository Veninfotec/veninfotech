import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Missing DATABASE_URL. Run via: pnpm backup:posts (loads .env.local).');
  process.exit(1);
}

function isNewsRow(row) {
  if (row.is_breaking) return true;
  if (row.post_type === 'news') return true;
  const cat = String(row.category || '').trim().toUpperCase();
  return cat === 'NEWS' || cat === 'WORLD NEWS' || cat === 'BREAKING NEWS' || cat === 'BREAKING';
}

function formatTimestampForFilename(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

async function main() {
  const sql = neon(databaseUrl);

  try {
    console.log('Exporting posts from Neon PostgreSQL...');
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
        COALESCE(v.view_count, p.views, 0) AS views,
        p.created_at,
        p.updated_at
      FROM posts p
      LEFT JOIN post_views v ON p.slug = v.slug
      ORDER BY p.created_at DESC
    `;

    const posts = Array.isArray(rows) ? rows : [];
    const now = new Date();

    const summary = {
      publishedBlogs: posts.filter((p) => p.status === 'published' && !isNewsRow(p)).length,
      publishedNews: posts.filter((p) => p.status === 'published' && isNewsRow(p)).length,
      drafts: posts.filter((p) => p.status !== 'published').length,
    };

    const payload = {
      exportedAt: now.toISOString(),
      totalPosts: posts.length,
      summary,
      posts,
    };

    const backupsDir = path.join(process.cwd(), 'backups');
    await fs.mkdir(backupsDir, { recursive: true });

    const stampedFile = path.join(backupsDir, `posts-backup-${formatTimestampForFilename(now)}.json`);
    const latestFile = path.join(backupsDir, 'latest-posts.json');
    const serialized = JSON.stringify(payload, null, 2);

    await Promise.all([
      fs.writeFile(stampedFile, serialized, 'utf-8'),
      fs.writeFile(latestFile, serialized, 'utf-8'),
    ]);

    console.log(`Backup saved successfully: ${posts.length} posts total`);
    console.log(
      `  Published blogs: ${summary.publishedBlogs}, Published news: ${summary.publishedNews}, Drafts/Other: ${summary.drafts}`,
    );
    console.log(`  Files:\n    - ${stampedFile}\n    - ${latestFile}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    if (lower.includes('402') || lower.includes('quota')) {
      console.error(
        '\nBackup paused: Neon PostgreSQL returned HTTP 402 (quota exceeded).\n' +
          'Your posts are still safely stored in Neon.\n' +
          'Once your monthly quota resets or you unlock the project at https://console.neon.tech/, re-run:\n' +
          '  pnpm backup:posts\n',
      );
      process.exit(1);
    }

    console.error(`\nBackup failed: ${msg}\n`);
    process.exit(1);
  }
}

main();
