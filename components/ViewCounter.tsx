'use client';

import { useEffect, useState } from 'react';

interface ViewCounterProps {
  slug: string;
  initialViews: number;
  enabled?: boolean;
}

export default function ViewCounter({
  slug,
  initialViews,
  enabled = true,
}: ViewCounterProps) {
  const [views, setViews] = useState(initialViews);

  useEffect(() => {
    if (!enabled || !slug) return;
    if (typeof window === 'undefined' || navigator.webdriver) return;

    const storageKey = `vit_viewed_${slug}`;
    try {
      if (window.sessionStorage.getItem(storageKey)) {
        return;
      }
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // sessionStorage may be unavailable in restricted contexts
    }

    let cancelled = false;
    fetch(`/api/views/${encodeURIComponent(slug)}`, {
      method: 'POST',
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.views === 'number') {
          setViews(data.views);
        }
      })
      .catch(() => {
        // Non-blocking telemetry: ignore transient network or DB quota errors
      });

    return () => {
      cancelled = true;
    };
  }, [slug, enabled]);

  return (
    <span className="font-mono text-zinc-500">
      {views.toLocaleString('en-US')} views
    </span>
  );
}
