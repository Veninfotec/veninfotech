export interface FeedSource {
  name: string;
  label: string;
  category: string;
  group: string;
  url: string;
}

export interface FeedGroup {
  label: string;
  feeds: FeedSource[];
}

export const SUPPORTED_FEEDS: FeedSource[] = [
  // World & Global News
  {
    name: 'BBC News (World)',
    label: 'BBC News (World News Wire)',
    category: 'WORLD',
    group: '🌍 World & Global News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  },
  {
    name: 'BBC News (Top Stories)',
    label: 'BBC News (Top Global Headlines)',
    category: 'NEWS',
    group: '🌍 World & Global News',
    url: 'https://feeds.bbci.co.uk/news/rss.xml',
  },
  {
    name: 'Google News (World News)',
    label: 'Google News (International World)',
    category: 'WORLD',
    group: '🌍 World & Global News',
    url: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
  },
  {
    name: 'Google News (Top Stories)',
    label: 'Google News (Top Headlines)',
    category: 'NEWS',
    group: '🌍 World & Global News',
    url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en',
  },
  {
    name: 'NPR News (Top Stories)',
    label: 'NPR News (Top Stories)',
    category: 'NEWS',
    group: '🌍 World & Global News',
    url: 'https://feeds.npr.org/1001/rss.xml',
  },
  {
    name: 'The Guardian (World)',
    label: 'The Guardian (World)',
    category: 'WORLD',
    group: '🌍 World & Global News',
    url: 'https://www.theguardian.com/world/rss',
  },
  {
    name: 'Al Jazeera (Global)',
    label: 'Al Jazeera (Global Wire)',
    category: 'WORLD',
    group: '🌍 World & Global News',
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
  },

  // Sports
  {
    name: 'BBC Sport (Cricket, Football & F1)',
    label: 'BBC Sport (Cricket, Football & F1)',
    category: 'SPORTS',
    group: '🏆 Sports',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
  },
  {
    name: 'Sky Sports (All International Sports)',
    label: 'Sky Sports (All International Sports)',
    category: 'SPORTS',
    group: '🏆 Sports',
    url: 'https://www.skysports.com/rss/12040',
  },

  // Business & Economy
  {
    name: 'CNBC (International Business)',
    label: 'CNBC (International Markets)',
    category: 'ECONOMY',
    group: '📈 Economy & Markets',
    url: 'https://www.cnbc.com/id/100727362/device/rss/rss.html',
  },
  {
    name: 'Google News (Business)',
    label: 'Google News (Business & Economy)',
    category: 'ECONOMY',
    group: '📈 Economy & Markets',
    url: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en',
  },

  // Science & Environment
  {
    name: 'Science Daily (Latest Science)',
    label: 'Science Daily (Top Science)',
    category: 'SCIENCE',
    group: '🔬 Science & Environment',
    url: 'https://www.sciencedaily.com/rss/top/science.xml',
  },
  {
    name: 'Google News (Science)',
    label: 'Google News (Science & Space)',
    category: 'SCIENCE',
    group: '🔬 Science & Environment',
    url: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-US&gl=US&ceid=US:en',
  },

  // Technology
  {
    name: 'TechCrunch (Tech & Startups)',
    label: 'TechCrunch (Tech & Startups)',
    category: 'TECHNOLOGY',
    group: '💻 Technology & Innovation',
    url: 'https://techcrunch.com/feed/',
  },
  {
    name: 'Ars Technica (Tech & Policy)',
    label: 'Ars Technica (Hardware & Policy)',
    category: 'TECHNOLOGY',
    group: '💻 Technology & Innovation',
    url: 'https://feeds.arstechnica.com/arstechnica/index',
  },
];

export const DEFAULT_FEEDS: FeedSource[] = [
  SUPPORTED_FEEDS[0], // BBC World
  SUPPORTED_FEEDS[1], // BBC Top Stories
  SUPPORTED_FEEDS[4], // NPR Top Stories
  SUPPORTED_FEEDS[5], // The Guardian World
];

export const RSS_FEED_GROUPS: FeedGroup[] = Array.from(
  SUPPORTED_FEEDS.reduce((acc, feed) => {
    const existing = acc.get(feed.group);
    if (existing) {
      existing.push(feed);
    } else {
      acc.set(feed.group, [feed]);
    }
    return acc;
  }, new Map<string, FeedSource[]>()),
).map(([label, feeds]) => ({ label, feeds }));

export function findFeedByUrl(feedUrl?: string): FeedSource | undefined {
  if (!feedUrl) return undefined;
  const normalized = feedUrl.trim().replace(/\/+$/, '').toLowerCase();
  return SUPPORTED_FEEDS.find(
    (feed) => feed.url.trim().replace(/\/+$/, '').toLowerCase() === normalized,
  );
}
