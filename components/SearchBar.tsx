'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

interface SearchBarProps {
  variant?: 'navbar' | 'page';
  initialQuery?: string;
  placeholder?: string;
  onNavigate?: () => void;
}

export default function SearchBar({
  variant = 'navbar',
  initialQuery = '',
  placeholder,
  onNavigate,
}: SearchBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlQuery = pathname === '/search' ? (searchParams.get('q') ?? '').trim() : '';
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery || urlQuery);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (variant !== 'navbar') return;
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen, variant]);

  useEffect(() => {
    if (variant !== 'navbar' || !isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, variant]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    if (variant === 'navbar') {
      setIsOpen(false);
    }
    onNavigate?.();
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  if (variant === 'page') {
    return (
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Search articles"
        className="mt-6 flex w-full max-w-2xl flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <label htmlFor="site-search-input" className="sr-only">
            Search articles
          </label>
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-neutral-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            id="site-search-input"
            ref={inputRef}
            type="search"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder || 'Search headlines, topics, categories...'}
            className="w-full rounded-md border border-neutral-700 bg-neutral-900 py-2.5 pl-10 pr-9 text-sm text-white placeholder-neutral-500 focus:border-[#1365A4] focus:outline-none focus:ring-1 focus:ring-[#1365A4]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex shrink-0 items-center justify-center rounded-md bg-[#1365A4] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#0e4f82] focus:outline-none focus:ring-2 focus:ring-[#1365A4] focus:ring-offset-2 focus:ring-offset-[#0a0a0c]"
        >
          Search
        </button>
      </form>
    );
  }

  return (
    <div className="relative flex items-center" ref={containerRef}>
      {isOpen ? (
        <form
          onSubmit={handleSubmit}
          role="search"
          aria-label="Search site articles"
          className="relative flex items-center"
        >
          <label htmlFor="navbar-search-input" className="sr-only">
            Search articles
          </label>
          <input
            id="navbar-search-input"
            ref={inputRef}
            type="search"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder || 'Search articles...'}
            className="w-40 sm:w-56 rounded-full border border-neutral-700 bg-neutral-900 py-1 pl-8 pr-7 text-xs text-white placeholder-neutral-500 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
          />
          <button
            type="submit"
            aria-label="Submit search"
            className="absolute left-2.5 text-neutral-400 hover:text-white transition-colors"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              setQuery('');
            }}
            aria-label="Close search"
            className="absolute right-2 text-neutral-400 hover:text-white text-xs"
          >
            ✕
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (urlQuery) {
              setQuery(urlQuery);
            }
            setIsOpen(true);
          }}
          aria-label="Open search"
          className="p-1.5 text-neutral-300 hover:text-white transition-colors"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </button>
      )}
    </div>
  );
}
