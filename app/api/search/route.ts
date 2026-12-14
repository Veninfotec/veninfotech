import { NextRequest, NextResponse } from 'next/server';
import { connection } from 'next/server';
import { searchPublishedPosts } from '@/lib/posts';

export async function GET(request: NextRequest) {
  await connection();
  const rawQuery = request.nextUrl.searchParams.get('q') ?? '';
  const query = rawQuery.trim();

  if (!query) {
    return NextResponse.json(
      { success: true, query: '', count: 0, results: [] },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  try {
    const results = await searchPublishedPosts(query);

    return NextResponse.json(
      {
        success: true,
        query,
        count: results.length,
        results,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    console.error('Error in /api/search:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to search articles.' },
      { status: 500 },
    );
  }
}
