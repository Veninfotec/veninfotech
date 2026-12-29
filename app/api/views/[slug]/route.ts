import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { validateApiOrigin, getCorsHeaders, handleCorsPreflight } from '@/lib/security';

const BOT_USER_AGENT_PATTERN =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|twitterbot|linkedinbot|discordbot|telegrambot|slackbot|preview|curl|wget|python-requests|axios|node-fetch|undici|headless|lighthouse|pingdom|uptime|monitor|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|anthropic|bingpreview|applebot|yandex|baidu/i;

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function OPTIONS(request: NextRequest) {
  return handleCorsPreflight(request);
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const originError = validateApiOrigin(request);
  if (originError) return originError;

  const userAgent = request.headers.get('user-agent') || '';
  if (!userAgent || userAgent.length < 15 || BOT_USER_AGENT_PATTERN.test(userAgent)) {
    return NextResponse.json(
      { success: true, counted: false },
      { headers: getCorsHeaders(request) },
    );
  }

  const { slug } = await params;
  const cleanSlug = decodeURIComponent(slug || '').trim().toLowerCase();
  if (!cleanSlug || cleanSlug.length > 255 || !/^[a-z0-9-]+$/.test(cleanSlug)) {
    return NextResponse.json(
      { success: false, counted: false, error: 'Invalid article slug' },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  try {
    const updated = await sql`
      INSERT INTO post_views (slug, view_count)
      VALUES (${cleanSlug}, 1)
      ON CONFLICT (slug)
      DO UPDATE SET
        view_count = post_views.view_count + 1,
        updated_at = CURRENT_TIMESTAMP
      RETURNING view_count;
    `;

    const views = updated && updated.length > 0 ? Number(updated[0].view_count) : undefined;

    return NextResponse.json(
      { success: true, counted: true, views },
      { headers: getCorsHeaders(request) },
    );
  } catch (err) {
    // Gracefully fail without noisy 500s when Neon is asleep or quota-limited
    console.warn('Skipped view increment due to DB error:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { success: false, counted: false },
      { headers: getCorsHeaders(request) },
    );
  }
}
