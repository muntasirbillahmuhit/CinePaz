export type ProviderName = 'youtube_v3' | 'public_free';
export type ProviderPreference = 'auto' | ProviderName;

export interface YouTubeVideoResult {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  duration?: string;
  viewCount?: number;
  likeCount?: number;
  commentCount?: number;
  categoryId?: string;
  tags?: string[];
  embedUrl: string;
  watchUrl: string;
  provider: ProviderName;
}

export interface YouTubeChannelResult {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  customUrl?: string;
  subscriberCount?: number;
  videoCount?: number;
  viewCount?: number;
  publishedAt?: string;
  uploadsPlaylistId?: string;
  url: string;
  provider: ProviderName;
}

export interface YouTubeComment {
  id: string;
  author: string;
  authorAvatar?: string;
  text: string;
  likeCount: number;
  publishedAt: string;
}

export interface YouTubePlaylistResult {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  channelId: string;
  channelTitle: string;
  itemCount: number;
  embedUrl: string;
  videos: YouTubeVideoResult[];
  provider: ProviderName;
}

export interface YouTubeCategory {
  id: string;
  title: string;
}

export interface YouTubeStatusResponse {
  ok: boolean;
  providers: Record<
    ProviderName,
    {
      configured: boolean;
      label: string;
      freeTier: string;
    }
  >;
  settings: {
    preferredProvider: ProviderPreference;
    regionCode: string;
  };
  usage: {
    date: string;
    youtubeQuotaUsed: number;
    youtubeQuotaLimit: number;
    youtubeQuotaRemaining: number;
    youtubeQuotaExceeded: boolean;
    publicFreeCallsToday: number;
    cacheHits: number;
    totalRequests: number;
    cacheEntries: number;
    recentErrors: { timestamp: string; provider: string; message: string }[];
  };
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  providerUsed?: ProviderName;
  cached?: boolean;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  error?: string;
  code?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => ({
    ok: false,
    error: `Unexpected server response (HTTP ${res.status})`
  }));
  return json as T;
}

export const youtubeClient = {
  getStatus: () => requestJson<YouTubeStatusResponse>('/api/youtube/status'),

  updateSettings: (payload: { preferredProvider?: ProviderPreference; regionCode?: string }) =>
    requestJson<YouTubeStatusResponse>('/api/youtube/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),

  testProvider: (provider: ProviderName) =>
    requestJson<{ ok: boolean; provider: ProviderName; latencyMs: number; message: string }>(
      '/api/youtube/test',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider })
      }
    ),

  getCategories: (regionCode?: string) => {
    const qs = new URLSearchParams();
    if (regionCode) qs.set('regionCode', regionCode);
    return requestJson<ApiResult<YouTubeCategory[]>>(`/api/youtube/categories?${qs.toString()}`);
  },

  search: (params: {
    q: string;
    type?: 'video' | 'channel';
    categoryId?: string;
    maxResults?: number;
  }) => {
    const qs = new URLSearchParams();
    qs.set('q', params.q);
    if (params.type) qs.set('type', params.type);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.maxResults) qs.set('maxResults', String(params.maxResults));
    return requestJson<
      ApiResult<{ videos: YouTubeVideoResult[]; channels: YouTubeChannelResult[] }>
    >(`/api/youtube/search?${qs.toString()}`);
  },

  getVideo: (id: string) =>
    requestJson<ApiResult<YouTubeVideoResult>>(
      `/api/youtube/video/${encodeURIComponent(id)}`
    ),

  getComments: (id: string, maxResults = 20) =>
    requestJson<ApiResult<YouTubeComment[]>>(
      `/api/youtube/video/${encodeURIComponent(id)}/comments?maxResults=${maxResults}`
    ),

  getChannel: (id: string) =>
    requestJson<ApiResult<{ channel: YouTubeChannelResult; videos: YouTubeVideoResult[] }>>(
      `/api/youtube/channel/${encodeURIComponent(id)}`
    ),

  getPlaylist: (id: string) =>
    requestJson<ApiResult<YouTubePlaylistResult>>(
      `/api/youtube/playlist/${encodeURIComponent(id)}`
    )
};

export type ParsedYouTubeInput =
  | { kind: 'video'; id: string }
  | { kind: 'playlist'; id: string }
  | { kind: 'channel'; id: string }
  | { kind: 'query'; query: string };

export function parseYouTubeInput(raw: string): ParsedYouTubeInput {
  const input = raw.trim();
  if (!input) return { kind: 'query', query: '' };

  // Direct ID patterns
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return { kind: 'video', id: input };
  }
  if (/^UC[A-Za-z0-9_-]{20,30}$/.test(input)) {
    return { kind: 'channel', id: input };
  }
  if (/^(PL|UU|LL|FL|OL)[A-Za-z0-9_-]{10,48}$/.test(input)) {
    return { kind: 'playlist', id: input };
  }

  // URL patterns
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase();
    if (host.includes('youtube.com') || host === 'youtu.be') {
      const listId = url.searchParams.get('list');
      const vId = url.searchParams.get('v');
      if (listId && !vId) {
        return { kind: 'playlist', id: listId };
      }
      if (vId) {
        return { kind: 'video', id: vId };
      }
      if (host === 'youtu.be') {
        const shortId = url.pathname.replace('/', '').split('/')[0];
        if (shortId) return { kind: 'video', id: shortId };
      }
      const shortsMatch = url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{6,20})/);
      if (shortsMatch) {
        return { kind: 'video', id: shortsMatch[1] };
      }
      const chMatch = url.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]+)/);
      if (chMatch) {
        return { kind: 'channel', id: chMatch[1] };
      }
    }
  } catch {
    // Not a URL — treat as keyword query
  }

  return { kind: 'query', query: input };
}

export function formatCompactCount(num?: number): string {
  if (num === undefined || Number.isNaN(num)) return '—';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

export function formatISODuration(iso?: string): string {
  if (!iso) return '';
  if (!iso.startsWith('PT')) return iso;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return iso;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function providerDisplayName(provider?: ProviderName): string {
  switch (provider) {
    case 'youtube_v3':
      return 'YouTube Data API v3';
    case 'public_free':
      return 'Free Public Feeds';
    default:
      return 'YouTube';
  }
}
