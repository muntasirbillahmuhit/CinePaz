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

export interface ProviderResponse<T> {
  ok: boolean;
  data?: T;
  providerUsed?: ProviderName;
  cached: boolean;
  fallbackUsed: boolean;
  fallbackReason?: string;
  error?: string;
  code?: string;
}

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
  providerUsed: ProviderName;
}

const YOUTUBE_DAILY_QUOTA_LIMIT = 10000;
const MAX_CACHE_ENTRIES = 300;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;
const MIN_UPSTREAM_INTERVAL_MS = 120;

const YT_ID_REGEX = /^[A-Za-z0-9_-]{6,64}$/;
const REGION_REGEX = /^[A-Z]{2}$/;

const YOUTUBE_DEFAULT_CATEGORIES: YouTubeCategory[] = [
  { id: '1', title: 'Film & Animation' },
  { id: '2', title: 'Autos & Vehicles' },
  { id: '10', title: 'Music' },
  { id: '15', title: 'Pets & Animals' },
  { id: '17', title: 'Sports' },
  { id: '20', title: 'Gaming' },
  { id: '22', title: 'People & Blogs' },
  { id: '23', title: 'Comedy' },
  { id: '24', title: 'Entertainment' },
  { id: '25', title: 'News & Politics' },
  { id: '26', title: 'Howto & Style' },
  { id: '27', title: 'Education' },
  { id: '28', title: 'Science & Technology' }
];

class YouTubeServiceError extends Error {
  status: number;
  code: string;
  isQuotaError: boolean;

  constructor(message: string, status = 500, code = 'PROVIDER_ERROR', isQuotaError = false) {
    super(message);
    this.status = status;
    this.code = code;
    this.isQuotaError = isQuotaError;
  }
}

// Runtime non-secret preferences & telemetry
let preferredProvider: ProviderPreference = 'auto';
let preferredRegionCode = 'US';

let quotaDateKey = new Date().toISOString().slice(0, 10);
let youtubeQuotaUsedToday = 0;
let youtubeQuotaExceeded = false;
let publicFreeCallsToday = 0;
let cacheHits = 0;
let totalRequests = 0;
const recentErrors: { timestamp: string; provider: string; message: string }[] = [];

const cache = new Map<string, CacheEntry<unknown>>();
const ipRateMap = new Map<string, number[]>();
const lastProviderCallAt: Record<ProviderName, number> = {
  youtube_v3: 0,
  public_free: 0
};

function rollDayIfNeeded(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== quotaDateKey) {
    quotaDateKey = today;
    youtubeQuotaUsedToday = 0;
    youtubeQuotaExceeded = false;
    publicFreeCallsToday = 0;
  }
}

function recordError(provider: string, message: string): void {
  const safeMsg = message
    .replace(/(key|token|authorization)=[^&\s]+/gi, '$1=[REDACTED]')
    .slice(0, 200);
  recentErrors.unshift({
    timestamp: new Date().toISOString(),
    provider,
    message: safeMsg
  });
  if (recentErrors.length > 15) {
    recentErrors.length = 15;
  }
}

function getEnvYoutubeKey(): string {
  return (process.env.YOUTUBE_API_KEY || '').trim();
}

export function checkClientRateLimit(clientIp: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const timestamps = (ipRateMap.get(clientIp) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    ipRateMap.set(clientIp, timestamps);
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(now);
  ipRateMap.set(clientIp, timestamps);
  return { allowed: true };
}

async function throttleProvider(provider: ProviderName): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastProviderCallAt[provider];
  if (elapsed < MIN_UPSTREAM_INTERVAL_MS) {
    await new Promise((r) => setTimeout(r, MIN_UPSTREAM_INTERVAL_MS - elapsed));
  }
  lastProviderCallAt[provider] = Date.now();
}

function getFromCache<T>(key: string): CacheEntry<T> | null {
  const entry = cache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  cacheHits += 1;
  return entry;
}

function setInCache<T>(key: string, data: T, providerUsed: ProviderName, ttlMs: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, {
    expiresAt: Date.now() + ttlMs,
    data,
    providerUsed
  });
}

export function validateYoutubeId(id: string): string {
  const clean = id.trim();
  if (!YT_ID_REGEX.test(clean)) {
    throw new YouTubeServiceError('Invalid YouTube identifier format.', 400, 'INVALID_ID');
  }
  return clean;
}

export function validateRegionCode(region?: string): string {
  if (!region) return preferredRegionCode;
  const upper = region.trim().toUpperCase();
  return REGION_REGEX.test(upper) ? upper : preferredRegionCode;
}

export function getSettingsAndStatus() {
  rollDayIfNeeded();
  const ytConfigured = Boolean(getEnvYoutubeKey());

  return {
    providers: {
      youtube_v3: {
        configured: ytConfigured,
        label: 'YouTube Data API v3',
        freeTier: 'Free (10,000 units/day via Google Cloud)'
      },
      public_free: {
        configured: true,
        label: 'Official YouTube Public Feeds (oEmbed & RSS)',
        freeTier: '100% Free, No API Key Required (Video/Channel/Playlist lookup)'
      }
    },
    settings: {
      preferredProvider,
      regionCode: preferredRegionCode
    },
    usage: {
      date: quotaDateKey,
      youtubeQuotaUsed: youtubeQuotaUsedToday,
      youtubeQuotaLimit: YOUTUBE_DAILY_QUOTA_LIMIT,
      youtubeQuotaRemaining: Math.max(0, YOUTUBE_DAILY_QUOTA_LIMIT - youtubeQuotaUsedToday),
      youtubeQuotaExceeded,
      publicFreeCallsToday,
      cacheHits,
      totalRequests,
      cacheEntries: cache.size,
      recentErrors: recentErrors.slice(0, 8)
    }
  };
}

export function updateSettings(input: { preferredProvider?: string; regionCode?: string }) {
  const allowed: ProviderPreference[] = ['auto', 'youtube_v3', 'public_free'];
  if (input.preferredProvider && allowed.includes(input.preferredProvider as ProviderPreference)) {
    preferredProvider = input.preferredProvider as ProviderPreference;
  }
  if (input.regionCode && REGION_REGEX.test(input.regionCode.trim().toUpperCase())) {
    preferredRegionCode = input.regionCode.trim().toUpperCase();
  }
  return getSettingsAndStatus();
}

function resolveProviderOrder(
  override?: string,
  supported: ProviderName[] = ['youtube_v3', 'public_free']
): ProviderName[] {
  const pref =
    override && ['auto', 'youtube_v3', 'public_free'].includes(override)
      ? (override as ProviderPreference)
      : preferredProvider;

  if (pref !== 'auto') {
    return supported.includes(pref) ? [pref] : [];
  }

  return supported;
}

// ============================================================================
// Provider 1: YouTube Data API v3
// ============================================================================
async function ytFetch<T>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
  quotaCost: number
): Promise<T> {
  rollDayIfNeeded();
  const apiKey = getEnvYoutubeKey();
  if (!apiKey) {
    throw new YouTubeServiceError(
      'YOUTUBE_API_KEY is not configured on the server.',
      503,
      'MISSING_YOUTUBE_API_KEY'
    );
  }
  if (youtubeQuotaExceeded || youtubeQuotaUsedToday + quotaCost > YOUTUBE_DAILY_QUOTA_LIMIT) {
    youtubeQuotaExceeded = true;
    throw new YouTubeServiceError(
      'YouTube Data API v3 daily quota limit (10,000 units) reached.',
      429,
      'QUOTA_EXCEEDED',
      true
    );
  }

  await throttleProvider('youtube_v3');

  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  url.searchParams.set('key', apiKey);

  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(10_000) });
  const body = (await res.json().catch(() => ({}))) as any;

  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason || '';
    const msg = body?.error?.message || `YouTube API returned HTTP ${res.status}`;
    const isQuota =
      res.status === 403 &&
      (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded');
    if (isQuota) {
      youtubeQuotaExceeded = true;
    }
    recordError('youtube_v3', msg);
    throw new YouTubeServiceError(msg, res.status, isQuota ? 'QUOTA_EXCEEDED' : 'YOUTUBE_API_ERROR', isQuota);
  }

  youtubeQuotaUsedToday += quotaCost;
  return body as T;
}

function mapYtVideoItem(item: any): YouTubeVideoResult {
  const id = typeof item.id === 'string' ? item.id : item.id?.videoId || '';
  const snippet = item.snippet || {};
  const stats = item.statistics || {};
  const content = item.contentDetails || {};
  const thumbs = snippet.thumbnails || {};
  const thumb =
    thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  return {
    id,
    title: snippet.title || 'Untitled Video',
    description: snippet.description || '',
    thumbnail: thumb,
    channelId: snippet.channelId || '',
    channelTitle: snippet.channelTitle || 'YouTube Channel',
    publishedAt: snippet.publishedAt || '',
    duration: content.duration,
    viewCount: stats.viewCount !== undefined ? Number(stats.viewCount) : undefined,
    likeCount: stats.likeCount !== undefined ? Number(stats.likeCount) : undefined,
    commentCount: stats.commentCount !== undefined ? Number(stats.commentCount) : undefined,
    categoryId: snippet.categoryId,
    tags: Array.isArray(snippet.tags) ? snippet.tags : undefined,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
    provider: 'youtube_v3'
  };
}

// ============================================================================
// Provider 2: Official Free Public YouTube Feeds (oEmbed & Atom RSS)
// ============================================================================
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractTag(xml: string, tag: string): string {
  const escaped = tag.replace(':', '\\:');
  const match = xml.match(new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
  return match ? decodeXmlEntities(match[1].trim()) : '';
}

function parseAtomFeedVideos(xml: string): {
  feedTitle: string;
  channelId: string;
  videos: YouTubeVideoResult[];
} {
  const feedTitle = extractTag(xml, 'title');
  const channelId = extractTag(xml, 'yt:channelId');
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];

  const videos: YouTubeVideoResult[] = entries.map((entry) => {
    const videoId = extractTag(entry, 'yt:videoId');
    const title = extractTag(entry, 'title') || 'YouTube Video';
    const publishedAt = extractTag(entry, 'published');
    const chId = extractTag(entry, 'yt:channelId') || channelId;
    const chTitle = extractTag(entry, 'name') || feedTitle || 'YouTube Channel';
    const description = extractTag(entry, 'media:description');
    const viewsMatch = entry.match(/<media:statistics[^>]+views="(\d+)"/i);
    const thumbMatch = entry.match(/<media:thumbnail[^>]+url="([^"]+)"/i);

    return {
      id: videoId,
      title,
      description,
      thumbnail: thumbMatch ? thumbMatch[1] : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      channelId: chId,
      channelTitle: chTitle,
      publishedAt,
      viewCount: viewsMatch ? Number(viewsMatch[1]) : undefined,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      provider: 'public_free' as const
    };
  });

  return { feedTitle, channelId, videos };
}

async function publicFetchVideoOEmbed(videoId: string): Promise<YouTubeVideoResult> {
  rollDayIfNeeded();
  await throttleProvider('public_free');
  const target = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(target)}&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) {
    throw new YouTubeServiceError(`Public oEmbed returned HTTP ${res.status}`, res.status, 'OEMBED_ERROR');
  }
  publicFreeCallsToday += 1;
  const data = (await res.json()) as any;
  let channelId = '';
  if (typeof data.author_url === 'string' && data.author_url.includes('/channel/')) {
    channelId = data.author_url.split('/channel/')[1]?.split('/')[0] || '';
  }

  return {
    id: videoId,
    title: data.title || 'YouTube Video',
    description: 'Loaded via free official YouTube oEmbed metadata.',
    thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    channelId,
    channelTitle: data.author_name || 'YouTube Creator',
    publishedAt: '',
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
    watchUrl: target,
    provider: 'public_free'
  };
}

async function publicFetchChannelFeed(channelId: string): Promise<{
  channel: YouTubeChannelResult;
  videos: YouTubeVideoResult[];
}> {
  rollDayIfNeeded();
  await throttleProvider('public_free');
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) {
    throw new YouTubeServiceError(
      `Public channel RSS feed returned HTTP ${res.status}`,
      res.status,
      'RSS_ERROR'
    );
  }
  publicFreeCallsToday += 1;
  const xml = await res.text();
  const parsed = parseAtomFeedVideos(xml);

  const channel: YouTubeChannelResult = {
    id: parsed.channelId || channelId,
    title: parsed.feedTitle || 'YouTube Channel',
    description: 'Loaded via official free YouTube Atom RSS feed.',
    thumbnail: parsed.videos[0]?.thumbnail || '',
    url: `https://www.youtube.com/channel/${channelId}`,
    provider: 'public_free'
  };

  return { channel, videos: parsed.videos };
}

async function publicFetchPlaylistFeed(playlistId: string): Promise<YouTubePlaylistResult> {
  rollDayIfNeeded();
  await throttleProvider('public_free');
  const url = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) {
    throw new YouTubeServiceError(
      `Public playlist RSS feed returned HTTP ${res.status}`,
      res.status,
      'RSS_ERROR'
    );
  }
  publicFreeCallsToday += 1;
  const xml = await res.text();
  const parsed = parseAtomFeedVideos(xml);

  return {
    id: playlistId,
    title: parsed.feedTitle || 'YouTube Playlist',
    description: 'Loaded via official free YouTube playlist RSS feed.',
    thumbnail: parsed.videos[0]?.thumbnail || '',
    channelId: parsed.channelId || '',
    channelTitle: parsed.videos[0]?.channelTitle || 'YouTube',
    itemCount: parsed.videos.length,
    embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlistId)}`,
    videos: parsed.videos,
    provider: 'public_free'
  };
}

// ============================================================================
// High-Level Operations with Caching & Automatic Fallback
// ============================================================================
async function executeWithFallback<T>(
  cacheKey: string,
  ttlMs: number,
  providers: ProviderName[],
  runners: Partial<Record<ProviderName, () => Promise<T>>>
): Promise<ProviderResponse<T>> {
  totalRequests += 1;

  const cached = getFromCache<T>(cacheKey);
  if (cached) {
    return {
      ok: true,
      data: cached.data,
      providerUsed: cached.providerUsed,
      cached: true,
      fallbackUsed: false
    };
  }

  const errors: YouTubeServiceError[] = [];
  let fallbackReason: string | undefined;

  for (let i = 0; i < providers.length; i++) {
    const provider = providers[i];
    const fn = runners[provider];
    if (!fn) continue;

    try {
      const data = await fn();
      setInCache(cacheKey, data, provider, ttlMs);
      return {
        ok: true,
        data,
        providerUsed: provider,
        cached: false,
        fallbackUsed: i > 0,
        fallbackReason: i > 0 ? fallbackReason : undefined
      };
    } catch (err: any) {
      const ytErr =
        err instanceof YouTubeServiceError
          ? err
          : new YouTubeServiceError(err?.message || 'Unexpected provider failure');
      errors.push(ytErr);
      fallbackReason = `${provider}: ${ytErr.message}`;
    }
  }

  const allMissingKeys =
    errors.length > 0 &&
    errors.every((e) => e.code === 'MISSING_YOUTUBE_API_KEY');

  const lastError = errors[errors.length - 1];

  return {
    ok: false,
    cached: false,
    fallbackUsed: providers.length > 1,
    fallbackReason,
    error: allMissingKeys
      ? 'This feature requires YOUTUBE_API_KEY (YouTube Data API v3 free tier) configured in server environment variables.'
      : lastError?.message ||
        'No configured provider could fulfill this request.',
    code: allMissingKeys ? 'SEARCH_REQUIRES_KEY' : lastError?.code || 'NO_AVAILABLE_PROVIDER'
  };
}

export async function searchYouTube(params: {
  q: string;
  type?: 'video' | 'channel' | 'playlist';
  categoryId?: string;
  maxResults?: number;
  regionCode?: string;
  provider?: string;
}): Promise<ProviderResponse<{ videos: YouTubeVideoResult[]; channels: YouTubeChannelResult[] }>> {
  const query = params.q.trim();
  if (!query || query.length > 120) {
    return {
      ok: false,
      cached: false,
      fallbackUsed: false,
      error: 'Search query must be between 1 and 120 characters.',
      code: 'INVALID_QUERY'
    };
  }

  const searchType = params.type === 'channel' ? 'channel' : 'video';
  const maxResults = Math.min(25, Math.max(1, Number(params.maxResults) || 12));
  const regionCode = validateRegionCode(params.regionCode);
  const categoryId = searchType === 'video' && params.categoryId ? params.categoryId.trim() : '';

  const providers = resolveProviderOrder(params.provider, ['youtube_v3']);
  if (providers.length === 0) {
    return {
      ok: false,
      cached: false,
      fallbackUsed: false,
      error:
        'Keyword search requires YOUTUBE_API_KEY (YouTube Data API v3 free tier). Official free RSS/oEmbed feeds support direct Video, Channel ID, and Playlist ID lookups without a key.',
      code: 'SEARCH_REQUIRES_KEY'
    };
  }

  const cacheKey = `search:${providers.join(',')}:${searchType}:${regionCode}:${categoryId}:${maxResults}:${query.toLowerCase()}`;

  return executeWithFallback(cacheKey, 5 * 60_000, providers, {
    youtube_v3: async () => {
      const searchRes = await ytFetch<any>(
        'search',
        {
          part: 'snippet',
          q: query,
          type: searchType,
          maxResults,
          regionCode,
          videoCategoryId: categoryId || undefined
        },
        100
      );

      const items = Array.isArray(searchRes.items) ? searchRes.items : [];
      if (searchType === 'channel') {
        const channelIds = items.map((i: any) => i.id?.channelId).filter(Boolean);
        if (channelIds.length === 0) return { videos: [], channels: [] };
        const detailsRes = await ytFetch<any>(
          'channels',
          { part: 'snippet,statistics,contentDetails', id: channelIds.join(',') },
          1
        );
        const channels: YouTubeChannelResult[] = (detailsRes.items || []).map((c: any) => ({
          id: c.id,
          title: c.snippet?.title || '',
          description: c.snippet?.description || '',
          thumbnail: c.snippet?.thumbnails?.high?.url || c.snippet?.thumbnails?.default?.url || '',
          customUrl: c.snippet?.customUrl,
          subscriberCount: c.statistics?.subscriberCount ? Number(c.statistics.subscriberCount) : undefined,
          videoCount: c.statistics?.videoCount ? Number(c.statistics.videoCount) : undefined,
          viewCount: c.statistics?.viewCount ? Number(c.statistics.viewCount) : undefined,
          publishedAt: c.snippet?.publishedAt,
          uploadsPlaylistId: c.contentDetails?.relatedPlaylists?.uploads,
          url: `https://www.youtube.com/channel/${c.id}`,
          provider: 'youtube_v3'
        }));
        return { videos: [], channels };
      }

      const videoIds = items.map((i: any) => i.id?.videoId).filter(Boolean);
      if (videoIds.length === 0) return { videos: [], channels: [] };
      const detailsRes = await ytFetch<any>(
        'videos',
        { part: 'snippet,contentDetails,statistics', id: videoIds.join(',') },
        1
      );
      const videos: YouTubeVideoResult[] = (detailsRes.items || []).map(mapYtVideoItem);
      return { videos, channels: [] };
    }
  });
}

export async function getVideoDetails(params: {
  id: string;
  provider?: string;
}): Promise<ProviderResponse<YouTubeVideoResult>> {
  const videoId = validateYoutubeId(params.id);
  const providers = resolveProviderOrder(params.provider, ['youtube_v3', 'public_free']);
  const cacheKey = `video:${providers.join(',')}:${videoId}`;

  return executeWithFallback(cacheKey, 10 * 60_000, providers, {
    youtube_v3: async () => {
      const res = await ytFetch<any>(
        'videos',
        { part: 'snippet,contentDetails,statistics', id: videoId },
        1
      );
      if (!res.items || res.items.length === 0) {
        throw new YouTubeServiceError('Video not found on YouTube.', 404, 'NOT_FOUND');
      }
      return mapYtVideoItem(res.items[0]);
    },
    public_free: async () => publicFetchVideoOEmbed(videoId)
  });
}

export async function getVideoComments(params: {
  id: string;
  maxResults?: number;
  provider?: string;
}): Promise<ProviderResponse<YouTubeComment[]>> {
  const videoId = validateYoutubeId(params.id);
  const maxResults = Math.min(50, Math.max(1, Number(params.maxResults) || 20));
  const providers = resolveProviderOrder(params.provider, ['youtube_v3']);

  if (providers.length === 0) {
    return {
      ok: false,
      cached: false,
      fallbackUsed: false,
      error: 'Comments require YOUTUBE_API_KEY configured on the server.',
      code: 'COMMENTS_REQUIRE_KEY'
    };
  }

  const cacheKey = `comments:${providers.join(',')}:${maxResults}:${videoId}`;
  return executeWithFallback(cacheKey, 5 * 60_000, providers, {
    youtube_v3: async () => {
      const res = await ytFetch<any>(
        'commentThreads',
        { part: 'snippet', videoId, maxResults, order: 'relevance', textFormat: 'plainText' },
        1
      );
      return (res.items || []).map((item: any) => {
        const s = item.snippet?.topLevelComment?.snippet || {};
        return {
          id: item.id,
          author: s.authorDisplayName || 'YouTube User',
          authorAvatar: s.authorProfileImageUrl,
          text: s.textDisplay || '',
          likeCount: Number(s.likeCount || 0),
          publishedAt: s.publishedAt || ''
        };
      });
    }
  });
}

export async function getChannelDetails(params: {
  id: string;
  provider?: string;
}): Promise<ProviderResponse<{ channel: YouTubeChannelResult; videos: YouTubeVideoResult[] }>> {
  const channelId = validateYoutubeId(params.id);
  const providers = resolveProviderOrder(params.provider, ['youtube_v3', 'public_free']);
  const cacheKey = `channel:${providers.join(',')}:${channelId}`;

  return executeWithFallback(cacheKey, 10 * 60_000, providers, {
    youtube_v3: async () => {
      const res = await ytFetch<any>(
        'channels',
        { part: 'snippet,statistics,contentDetails', id: channelId },
        1
      );
      if (!res.items || res.items.length === 0) {
        throw new YouTubeServiceError('Channel not found on YouTube.', 404, 'NOT_FOUND');
      }
      const c = res.items[0];
      const uploadsId = c.contentDetails?.relatedPlaylists?.uploads;
      let videos: YouTubeVideoResult[] = [];
      if (uploadsId) {
        const plItems = await ytFetch<any>(
          'playlistItems',
          { part: 'snippet,contentDetails', playlistId: uploadsId, maxResults: 12 },
          1
        );
        const videoIds = (plItems.items || [])
          .map((it: any) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId)
          .filter(Boolean);
        if (videoIds.length > 0) {
          const vidDetails = await ytFetch<any>(
            'videos',
            { part: 'snippet,contentDetails,statistics', id: videoIds.join(',') },
            1
          );
          videos = (vidDetails.items || []).map(mapYtVideoItem);
        }
      }

      const channel: YouTubeChannelResult = {
        id: c.id,
        title: c.snippet?.title || '',
        description: c.snippet?.description || '',
        thumbnail: c.snippet?.thumbnails?.high?.url || c.snippet?.thumbnails?.default?.url || '',
        customUrl: c.snippet?.customUrl,
        subscriberCount: c.statistics?.subscriberCount ? Number(c.statistics.subscriberCount) : undefined,
        videoCount: c.statistics?.videoCount ? Number(c.statistics.videoCount) : undefined,
        viewCount: c.statistics?.viewCount ? Number(c.statistics.viewCount) : undefined,
        publishedAt: c.snippet?.publishedAt,
        uploadsPlaylistId: uploadsId,
        url: `https://www.youtube.com/channel/${c.id}`,
        provider: 'youtube_v3'
      };
      return { channel, videos };
    },
    public_free: async () => publicFetchChannelFeed(channelId)
  });
}

export async function getPlaylistDetails(params: {
  id: string;
  provider?: string;
}): Promise<ProviderResponse<YouTubePlaylistResult>> {
  const playlistId = validateYoutubeId(params.id);
  const providers = resolveProviderOrder(params.provider, ['youtube_v3', 'public_free']);
  const cacheKey = `playlist:${providers.join(',')}:${playlistId}`;

  return executeWithFallback<YouTubePlaylistResult>(cacheKey, 10 * 60_000, providers, {
    youtube_v3: async () => {
      const plRes = await ytFetch<any>(
        'playlists',
        { part: 'snippet,contentDetails', id: playlistId },
        1
      );
      if (!plRes.items || plRes.items.length === 0) {
        throw new YouTubeServiceError('Playlist not found on YouTube.', 404, 'NOT_FOUND');
      }
      const pl = plRes.items[0];
      const itemsRes = await ytFetch<any>(
        'playlistItems',
        { part: 'snippet,contentDetails', playlistId, maxResults: 25 },
        1
      );
      const videoIds = (itemsRes.items || [])
        .map((it: any) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId)
        .filter(Boolean);
      let videos: YouTubeVideoResult[] = [];
      if (videoIds.length > 0) {
        const vidRes = await ytFetch<any>(
          'videos',
          { part: 'snippet,contentDetails,statistics', id: videoIds.join(',') },
          1
        );
        videos = (vidRes.items || []).map(mapYtVideoItem);
      }

      return {
        id: pl.id,
        title: pl.snippet?.title || 'YouTube Playlist',
        description: pl.snippet?.description || '',
        thumbnail:
          pl.snippet?.thumbnails?.high?.url ||
          pl.snippet?.thumbnails?.medium?.url ||
          videos[0]?.thumbnail ||
          '',
        channelId: pl.snippet?.channelId || '',
        channelTitle: pl.snippet?.channelTitle || 'YouTube',
        itemCount: Number(pl.contentDetails?.itemCount ?? videos.length),
        embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlistId)}`,
        videos,
        provider: 'youtube_v3'
      };
    },
    public_free: async () => publicFetchPlaylistFeed(playlistId)
  });
}

export async function getVideoCategories(params: {
  regionCode?: string;
  provider?: string;
}): Promise<ProviderResponse<YouTubeCategory[]>> {
  const regionCode = validateRegionCode(params.regionCode);
  const providers = resolveProviderOrder(params.provider, ['youtube_v3', 'public_free']);
  const cacheKey = `categories:${providers.join(',')}:${regionCode}`;

  return executeWithFallback(cacheKey, 60 * 60_000, providers, {
    youtube_v3: async () => {
      const res = await ytFetch<any>(
        'videoCategories',
        { part: 'snippet', regionCode },
        1
      );
      return (res.items || [])
        .filter((c: any) => c.snippet?.assignable)
        .map((c: any) => ({
          id: c.id,
          title: c.snippet?.title || 'Category'
        }));
    },
    public_free: async () => YOUTUBE_DEFAULT_CATEGORIES
  });
}

export async function testProviderConnection(provider: ProviderName): Promise<{
  ok: boolean;
  provider: ProviderName;
  latencyMs: number;
  message: string;
}> {
  const start = Date.now();
  try {
    if (provider === 'youtube_v3') {
      const res = await ytFetch<any>('videoCategories', { part: 'snippet', regionCode: 'US' }, 1);
      return {
        ok: true,
        provider,
        latencyMs: Date.now() - start,
        message: `Connected to YouTube Data API v3 (${(res.items || []).length} categories loaded).`
      };
    }

    // public_free
    await publicFetchVideoOEmbed('dQw4w9WgXcQ');
    return {
      ok: true,
      provider: 'public_free',
      latencyMs: Date.now() - start,
      message: 'Connected to official YouTube public oEmbed & Atom RSS endpoints.'
    };
  } catch (err: any) {
    return {
      ok: false,
      provider,
      latencyMs: Date.now() - start,
      message: err?.message || 'Connection test failed.'
    };
  }
}
