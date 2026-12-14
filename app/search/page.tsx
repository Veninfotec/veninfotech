import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { connection } from 'next/server';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import SearchBar from '@/components/SearchBar';
import { searchPublishedPosts } from '@/lib/posts';

export const instant = false;

interface SearchPageProps {
  searchParams: Promise<{ q?: string | string[] }>;
}

const QUICK_CATEGORIES = [
  { label: 'Technology', href: '/category/technology' },
  { label: 'World', href: '/category/world' },
  { label: 'Economy', href: '/category/economy' },
  { label: 'Science', href: '/category/science' },
  { label: 'Sports', href: '/category/sports' },
  { label: 'Latest News', href: '/news' },
];

function extractQuery(rawQ?: string | string[]): string {
  if (Array.isArray(rawQ)) {
    return (rawQ[0] ?? '').trim();
  }
  return (rawQ ?? '').trim();
}

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = await searchParams;
  const query = extractQuery(q);

  if (query) {
    return {
      title: `Search: "${query}"`,
      description: `Search results for "${query}" across published articles and news stories on Veninfotech.`,
      robots: { index: false, follow: true },
    };
  }

  return {
    title: 'Search Articles',
    description: 'Search published articles, news dispatches, and in-depth reporting on Veninfotech.',
    robots: { index: false, follow: true },
  };
}

async function SearchResultsContent({ searchParams }: SearchPageProps) {
  await connection();
  const { q } = await searchParams;
  const query = extractQuery(q);
  const results = query ? await searchPublishedPosts(query) : [];

  return (
    <>
      {/* Search Hero Header */}
      <header className="bg-[#0a0a0c] text-white border-b border-neutral-800 py-10 sm:py-14">
        <div className="mx-auto w-full max-w-[1170px] px-4 sm:px-6">
          <nav
            aria-label="Breadcrumb"
            className="mb-4 flex items-center gap-2 text-xs text-neutral-400"
          >
            <Link href="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#70baff] font-semibold">Search</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="inline-block bg-[#1365A4] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white mb-2.5">
                Archive Search
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white break-words">
                {query ? (
                  <>
                    Results for <span className="text-[#70baff]">&ldquo;{query}&rdquo;</span>
                  </>
                ) : (
                  'Search Articles'
                )}
              </h1>
              <p className="mt-2 text-sm text-neutral-400 max-w-2xl">
                {query
                  ? 'Showing matching published articles and news reports ordered from newest to oldest.'
                  : 'Enter a keyword, topic, headline, or category to search our published articles and news wire.'}
              </p>

              <Suspense
                fallback={
                  <div className="mt-6 h-10 w-full max-w-2xl rounded-md bg-neutral-900 border border-neutral-800 animate-pulse" />
                }
              >
                <SearchBar key={query} variant="page" initialQuery={query} />
              </Suspense>
            </div>

            {query && (
              <div className="shrink-0">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-700 bg-neutral-900 px-3.5 py-1.5 text-xs font-semibold text-neutral-300">
                  <span className="size-2 rounded-full bg-emerald-400" />
                  <span>
                    {results.length} {results.length === 1 ? 'Article' : 'Articles'} Found
                  </span>
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Search Results Feed */}
      <section aria-label="Search results" className="py-10 sm:py-14">
        <div className="mx-auto w-full max-w-[1170px] px-4 sm:px-6">
          {!query ? (
            <div className="rounded-lg border border-neutral-200 bg-white p-10 sm:p-14 text-center shadow-xs">
              <h2 className="text-xl font-bold text-[#111827]">Start searching Veninfotech</h2>
              <p className="mt-2 text-sm text-neutral-600 max-w-md mx-auto">
                Type a keyword in the search box above and press Enter, or explore one of our popular sections below.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                {QUICK_CATEGORIES.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded border border-neutral-300 bg-neutral-50 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#111827] hover:border-[#1365A4] hover:text-[#1365A4] transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="rounded-lg border border-neutral-200 bg-white p-10 sm:p-14 text-center shadow-xs">
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-[#111827]">No articles found</h2>
              <p className="mt-2 text-sm text-neutral-600 max-w-md mx-auto">
                We couldn&apos;t find any published articles matching{' '}
                <span className="font-semibold text-[#111827]">&ldquo;{query}&rdquo;</span>. Try a shorter keyword, check spelling, or browse our latest coverage.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/"
                  className="rounded bg-[#111827] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#1365A4] transition-colors"
                >
                  Back to Home
                </Link>
                <Link
                  href="/news"
                  className="rounded border border-neutral-300 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#111827] hover:border-[#1365A4] hover:text-[#1365A4] transition-colors"
                >
                  Browse News Desk
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {results.map((post) => (
                <article
                  key={post.slug}
                  className="group flex flex-col overflow-hidden border border-neutral-200 bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  <Link href={`/posts/${post.slug}`} className="flex flex-1 flex-col">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-100">
                      <Image
                        src={post.image || '/images/hero/hero-bg.jpg'}
                        alt={post.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover object-center transition-transform duration-300 ease-out group-hover:scale-105"
                      />
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="bg-[#111827] px-2 py-0.5 font-bold uppercase tracking-wider text-white">
                          {post.category || 'ARTICLE'}
                        </span>
                        <time dateTime={post.date} className="font-medium text-neutral-500">
                          {post.date}
                        </time>
                      </div>

                      <h2 className="text-base sm:text-lg font-bold leading-snug text-[#111827] group-hover:text-[#1365A4] transition-colors line-clamp-2">
                        {post.title}
                      </h2>

                      {post.excerpt && (
                        <p className="mt-2 text-xs sm:text-sm text-neutral-600 line-clamp-3 leading-relaxed">
                          {post.excerpt}
                        </p>
                      )}

                      <div className="mt-auto pt-4 flex items-center justify-between border-t border-neutral-100 text-xs">
                        <span className="font-medium text-neutral-500 truncate">
                          {post.author || 'Editorial Team'}
                        </span>
                        <span className="font-bold uppercase tracking-wider text-[#111827] group-hover:text-[#1365A4] transition-colors shrink-0">
                          Read &rarr;
                        </span>
                      </div>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default function SearchPage({ searchParams }: SearchPageProps) {
  return (
    <div className="min-h-screen bg-[#f4f5f7] flex flex-col">
      <Navbar />

      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto w-full max-w-[1170px] px-4 py-16 sm:px-6">
              <div className="h-8 w-64 rounded bg-neutral-200 animate-pulse mb-6" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-72 border border-neutral-200 bg-white animate-pulse"
                  />
                ))}
              </div>
            </div>
          }
        >
          <SearchResultsContent searchParams={searchParams} />
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}
