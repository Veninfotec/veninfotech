import type { MetadataRoute } from 'next';
import { getPublishedPostSlugs } from '@/lib/posts';

const SITE_URL = 'https://veninfotech.net';

const CATEGORIES = [
  'technology',
  'science',
  'economy',
  'culture',
  'world',
  'politics',
  'travel',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/news`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/live-scores`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/privacy-policy`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/terms`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
  ];

  for (const cat of CATEGORIES) {
    routes.push({
      url: `${SITE_URL}/category/${cat}`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    });
  }

  try {
    const posts = await getPublishedPostSlugs();
    for (const post of posts) {
      routes.push({
        url: `${SITE_URL}/posts/${post.slug}`,
        lastModified: new Date(post.timestamp || Date.now()),
        changeFrequency: 'weekly',
        priority: 0.9,
      });
    }
  } catch (err) {
    console.warn('Sitemap dynamic posts query error:', err);
  }

  return routes;
}
