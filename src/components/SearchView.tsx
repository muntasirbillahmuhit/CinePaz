import React, { useState, useEffect } from 'react';
import {
  Search,
  X,
  Radio,
  TrendingUp,
  Youtube,
  Tv,
  SlidersHorizontal,
  Eye,
  Users,
  Play,
  ListVideo,
  AlertCircle,
  ArrowLeft
} from 'lucide-react';
import { VideoItem } from '../types';
import { ChannelLogo } from './ChannelLogo';
import { ALL_CHANNELS } from '../data/channels';
import { getAllCustomChannels } from '../utils/playlistParser';
import {
  youtubeClient,
  parseYouTubeInput,
  formatCompactCount,
  formatISODuration,
  providerDisplayName,
  YouTubeVideoResult,
  YouTubeChannelResult,
  YouTubePlaylistResult,
  YouTubeCategory,
  ProviderName
} from '../services/youtubeClient';
import { YouTubePlayerModal } from './YouTubePlayerModal';
import { YouTubeSettingsModal } from './YouTubeSettingsModal';

interface SearchViewProps {
  onPlay: (video: VideoItem) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({ onPlay }) => {
  const [mode, setMode] = useState<'live' | 'youtube'>('live');
  const [query, setQuery] = useState('');
  const [customChannels, setCustomChannels] = useState<VideoItem[]>([]);

  // YouTube state
  const [ytSearchType, setYtSearchType] = useState<'video' | 'channel'>('video');
  const [ytCategories, setYtCategories] = useState<YouTubeCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [ytVideos, setYtVideos] = useState<YouTubeVideoResult[]>([]);
  const [ytChannels, setYtChannels] = useState<YouTubeChannelResult[]>([]);
  const [ytPlaylist, setYtPlaylist] = useState<YouTubePlaylistResult | null>(null);
  const [inspectedChannel, setInspectedChannel] = useState<{
    channel: YouTubeChannelResult;
    videos: YouTubeVideoResult[];
  } | null>(null);

  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytProviderUsed, setYtProviderUsed] = useState<ProviderName | undefined>();
  const [ytCached, setYtCached] = useState(false);
  const [ytFallbackNote, setYtFallbackNote] = useState<string | undefined>();

  const [activePlayerVideo, setActivePlayerVideo] = useState<YouTubeVideoResult | null>(null);
  const [activePlayerPlaylist, setActivePlayerPlaylist] = useState<YouTubePlaylistResult | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    setCustomChannels(getAllCustomChannels());
  }, []);

  useEffect(() => {
    if (mode !== 'youtube' || ytCategories.length > 0) return;
    youtubeClient.getCategories().then((res) => {
      if (res.ok && res.data) {
        setYtCategories(res.data);
      }
    });
  }, [mode, ytCategories.length]);

  const allAvailable = [...ALL_CHANNELS, ...customChannels];
  const popularTags = ['News', 'Entertainment', 'Movies', 'Religion', '4K', 'HD', 'Sports', 'Live'];

  const liveResults = query.trim()
    ? allAvailable.filter((c) => {
        const q = query.toLowerCase().trim();
        const titleMatch = c.title.toLowerCase().includes(q);
        const catMatch = c.category.toLowerCase().includes(q);
        const descMatch = c.description?.toLowerCase().includes(q) ?? false;
        const tagMatch = c.tags?.some((t) => t.toLowerCase().includes(q)) ?? false;
        return titleMatch || catMatch || descMatch || tagMatch;
      })
    : [];

  const runYouTubeSearch = async (overrideQuery?: string, categoryOverride?: string) => {
    const raw = (overrideQuery ?? query).trim();
    if (!raw) return;

    setYtLoading(true);
    setYtError(null);
    setYtPlaylist(null);
    setInspectedChannel(null);
    setYtVideos([]);
    setYtChannels([]);

    const parsed = parseYouTubeInput(raw);

    if (parsed.kind === 'video') {
      const res = await youtubeClient.getVideo(parsed.id);
      setYtLoading(false);
      setYtProviderUsed(res.providerUsed);
      setYtCached(Boolean(res.cached));
      setYtFallbackNote(res.fallbackUsed ? res.fallbackReason : undefined);
      if (res.ok && res.data) {
        setYtVideos([res.data]);
      } else {
        setYtError(res.error || 'Could not load video details.');
      }
      return;
    }

    if (parsed.kind === 'playlist') {
      const res = await youtubeClient.getPlaylist(parsed.id);
      setYtLoading(false);
      setYtProviderUsed(res.providerUsed);
      setYtCached(Boolean(res.cached));
      setYtFallbackNote(res.fallbackUsed ? res.fallbackReason : undefined);
      if (res.ok && res.data) {
        setYtPlaylist(res.data);
      } else {
        setYtError(res.error || 'Could not load playlist.');
      }
      return;
    }

    if (parsed.kind === 'channel') {
      const res = await youtubeClient.getChannel(parsed.id);
      setYtLoading(false);
      setYtProviderUsed(res.providerUsed);
      setYtCached(Boolean(res.cached));
      setYtFallbackNote(res.fallbackUsed ? res.fallbackReason : undefined);
      if (res.ok && res.data) {
        setInspectedChannel(res.data);
      } else {
        setYtError(res.error || 'Could not load channel details.');
      }
      return;
    }

    const cat = categoryOverride !== undefined ? categoryOverride : selectedCategoryId;
    const res = await youtubeClient.search({
      q: parsed.query,
      type: ytSearchType,
      categoryId: cat || undefined,
      maxResults: 12
    });
    setYtLoading(false);
    setYtProviderUsed(res.providerUsed);
    setYtCached(Boolean(res.cached));
    setYtFallbackNote(res.fallbackUsed ? res.fallbackReason : undefined);

    if (res.ok && res.data) {
      setYtVideos(res.data.videos || []);
      setYtChannels(res.data.channels || []);
    } else {
      setYtError(res.error || 'YouTube search failed.');
    }
  };

  const handleOpenChannel = async (channelId: string) => {
    setActivePlayerVideo(null);
    setActivePlayerPlaylist(null);
    setMode('youtube');
    setYtLoading(true);
    setYtError(null);
    const res = await youtubeClient.getChannel(channelId);
    setYtLoading(false);
    setYtProviderUsed(res.providerUsed);
    setYtCached(Boolean(res.cached));
    if (res.ok && res.data) {
      setInspectedChannel(res.data);
    } else {
      setYtError(res.error || 'Failed to load channel info.');
    }
  };

  const handleYouTubeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runYouTubeSearch();
  };

  return (
    <div id="search-view" className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 space-y-5">
      {/* Mode Switcher + YouTube Settings Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl glass-card">
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
              mode === 'live' ? 'glass-pill-active text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Tv size={14} /> Live TV Channels
          </button>
          <button
            type="button"
            onClick={() => setMode('youtube')}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
              mode === 'youtube' ? 'glass-pill-active text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Youtube size={14} /> YouTube
          </button>
        </div>

        {mode === 'youtube' && (
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl glass-button text-xs font-semibold text-zinc-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal size={14} className="text-red-400" />
            API Settings & Quota
          </button>
        )}
      </div>

      {/* Search Input Bar */}
      <form onSubmit={mode === 'youtube' ? handleYouTubeSubmit : (e) => e.preventDefault()} className="relative flex items-stretch gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            id="global-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mode === 'youtube'
                ? 'Search YouTube or paste Video / Channel / Playlist URL...'
                : 'Search channel name, category, or tag...'
            }
            autoFocus
            className="w-full min-h-[46px] glass-input rounded-2xl pl-11 pr-11 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500/70 focus:ring-2 focus:ring-red-500/20 transition-all shadow-xl"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-zinc-400 hover:text-white rounded-full hover:bg-white/10 transition cursor-pointer"
              aria-label="Clear Search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {mode === 'youtube' && (
          <button
            type="submit"
            disabled={ytLoading || !query.trim()}
            className="min-h-[46px] px-4 sm:px-5 rounded-2xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition cursor-pointer shadow-lg shadow-red-950/40 whitespace-nowrap shrink-0"
          >
            {ytLoading ? 'Searching...' : 'Search'}
          </button>
        )}
      </form>

      {mode === 'live' ? (
        <>
          {/* Suggested Quick Tags */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-semibold">
              <TrendingUp size={14} className="text-red-500" />
              <span>Popular Searches</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {popularTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQuery(tag)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium glass-pill text-zinc-300 hover:text-white hover:border-white/25 whitespace-nowrap shrink-0 transition cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>

          {/* Live TV Search Results */}
          {query.trim() ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-zinc-300 truncate">
                  Results for <span className="text-red-400 font-semibold">"{query}"</span>
                </h2>
                <span className="text-xs text-zinc-400 font-medium tabular-nums shrink-0">
                  {liveResults.length} channel{liveResults.length === 1 ? '' : 's'} found
                </span>
              </div>

              {liveResults.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {liveResults.map((channel) => (
                    <button
                      type="button"
                      key={channel.id}
                      id={`search-item-${channel.id}`}
                      onClick={() => onPlay(channel)}
                      className="flex items-center gap-3.5 p-2.5 glass-card glass-card-hover rounded-2xl cursor-pointer group text-left w-full"
                    >
                      <div className="relative w-24 h-14 rounded-xl overflow-hidden bg-zinc-950 flex-shrink-0">
                        <ChannelLogo
                          name={channel.title}
                          category={channel.category}
                          logoUrl={channel.thumbnail}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-1 left-1 bg-red-600/95 text-white text-[8px] font-black px-1.5 py-0.5 rounded flex items-center gap-0.5 tracking-wider">
                          LIVE
                        </div>
                      </div>

                      <div className="flex-grow min-w-0">
                        <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-red-400 transition-colors truncate">
                          {channel.title}
                        </h3>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">{channel.category}</p>
                        {channel.viewers && (
                          <span className="text-[10px] text-zinc-400 tabular-nums flex items-center gap-1 mt-1">
                            <Radio size={9} className="text-red-500" />
                            {channel.viewers.toLocaleString()} watching
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-16 glass-panel rounded-2xl p-6 max-w-md mx-auto">
                  <Search size={32} className="text-zinc-500 mx-auto mb-3" />
                  <h3 className="text-sm font-bold text-white">No results found</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    We couldn't find any channels matching "{query}". Try checking for spelling errors or search a different keyword.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              <h2 className="text-sm font-bold text-zinc-200 font-display">
                Explore Channels
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {allAvailable.slice(0, 8).map((channel) => (
                  <button
                    type="button"
                    key={channel.id}
                    onClick={() => onPlay(channel)}
                    className="glass-card glass-card-hover p-2.5 rounded-2xl cursor-pointer group text-left w-full"
                  >
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-zinc-950 mb-2">
                      <ChannelLogo
                        name={channel.title}
                        category={channel.category}
                        logoUrl={channel.thumbnail}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <h4 className="text-xs font-bold text-white group-hover:text-red-400 truncate">
                      {channel.title}
                    </h4>
                    <p className="text-[10px] text-zinc-400 truncate mt-0.5">{channel.category}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        /* YouTube Mode */
        <div className="space-y-5">
          {/* Type & Video Category Controls */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setYtSearchType('video')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  ytSearchType === 'video' ? 'glass-pill-active text-white' : 'glass-pill text-zinc-300 hover:text-white'
                }`}
              >
                Videos
              </button>
              <button
                type="button"
                onClick={() => setYtSearchType('channel')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  ytSearchType === 'channel' ? 'glass-pill-active text-white' : 'glass-pill text-zinc-300 hover:text-white'
                }`}
              >
                Channels
              </button>

              {ytProviderUsed && (
                <span className="ml-auto text-[11px] text-zinc-400 whitespace-nowrap">
                  Source: <strong className="text-zinc-100">{providerDisplayName(ytProviderUsed)}</strong>
                  {ytCached ? ' · Cached' : ''}
                  {ytFallbackNote ? ' · Fallback' : ''}
                </span>
              )}
            </div>

            {ytSearchType === 'video' && ytCategories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('');
                    if (query.trim()) runYouTubeSearch(query, '');
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                    selectedCategoryId === '' ? 'glass-pill-active text-white' : 'glass-pill text-zinc-400 hover:text-white'
                  }`}
                >
                  All Categories
                </button>
                {ytCategories.slice(0, 12).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId(cat.id);
                      if (query.trim()) runYouTubeSearch(query, cat.id);
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                      selectedCategoryId === cat.id
                        ? 'glass-pill-active text-white'
                        : 'glass-pill text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cat.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Error Banner */}
          {ytError && (
            <div className="glass-card border-red-500/40 rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-red-200">
                <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">{ytError}</p>
                  <p className="text-[11px] text-zinc-400">
                    Tip: You can configure <code className="text-zinc-200">YOUTUBE_API_KEY</code>{' '}
                    in server environment variables, or paste any direct YouTube Video URL/ID,
                    Channel ID (UC...), or Playlist ID (PL...) above to stream via free public
                    feeds.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl glass-button text-xs font-bold text-white whitespace-nowrap cursor-pointer"
              >
                Open API Configuration
              </button>
            </div>
          )}

          {/* Free Public Demo Shortcuts when empty */}
          {!ytLoading &&
            !ytError &&
            ytVideos.length === 0 &&
            ytChannels.length === 0 &&
            !ytPlaylist &&
            !inspectedChannel && (
              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white font-display">
                  Quick Direct Lookups
                </h3>
                <p className="text-xs text-zinc-400">
                  Paste any YouTube Video, Channel, or Playlist URL above—or test with a public
                  channel/playlist feed right now:
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = 'UC_x5XG1OV2P6uZZ5FSM9Ttw';
                      setQuery(id);
                      runYouTubeSearch(id);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl glass-button text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    Channel: Google for Developers
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
                      setQuery(id);
                      runYouTubeSearch(id);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl glass-button text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    Playlist Feed Lookup
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
                      setQuery(url);
                      runYouTubeSearch(url);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl glass-button text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    Video Metadata & Player (Big Buck Bunny)
                  </button>
                </div>
              </div>
            )}

          {/* Inspected Channel View */}
          {inspectedChannel && (
            <div className="space-y-4">
              <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setInspectedChannel(null)}
                    className="w-11 h-11 flex items-center justify-center rounded-full glass-button text-white cursor-pointer shrink-0"
                    aria-label="Back"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  {inspectedChannel.channel.thumbnail ? (
                    <img
                      src={inspectedChannel.channel.thumbnail}
                      alt={inspectedChannel.channel.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0 bg-zinc-900"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-red-600/80 text-white font-bold text-lg flex items-center justify-center shrink-0">
                      {inspectedChannel.channel.title.charAt(0)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-white truncate font-display">
                      {inspectedChannel.channel.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5 tabular-nums">
                      {inspectedChannel.channel.subscriberCount !== undefined && (
                        <span>
                          {formatCompactCount(inspectedChannel.channel.subscriberCount)} subscribers
                        </span>
                      )}
                      {inspectedChannel.channel.videoCount !== undefined && (
                        <span>· {formatCompactCount(inspectedChannel.channel.videoCount)} videos</span>
                      )}
                    </div>
                    {inspectedChannel.channel.description && (
                      <p className="text-xs text-zinc-400 line-clamp-2 mt-1">
                        {inspectedChannel.channel.description}
                      </p>
                    )}
                  </div>
                </div>

                {inspectedChannel.channel.uploadsPlaylistId && (
                  <button
                    type="button"
                    onClick={async () => {
                      const plRes = await youtubeClient.getPlaylist(
                        inspectedChannel.channel.uploadsPlaylistId!
                      );
                      if (plRes.ok && plRes.data) {
                        setActivePlayerPlaylist(plRes.data);
                      }
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <ListVideo size={14} /> Play Uploads Playlist
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {inspectedChannel.videos.map((v) => (
                  <button
                    type="button"
                    key={v.id}
                    onClick={() => setActivePlayerVideo(v)}
                    className="glass-card glass-card-hover rounded-2xl overflow-hidden cursor-pointer group text-left w-full"
                  >
                    <div className="relative aspect-video bg-zinc-950 overflow-hidden">
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.opacity = '0';
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {v.duration && (
                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-md text-[10px] font-mono tabular-nums text-white">
                          {formatISODuration(v.duration)}
                        </span>
                      )}
                    </div>
                    <div className="p-3 space-y-1">
                      <h3 className="text-xs font-bold text-white line-clamp-2 group-hover:text-red-400">
                        {v.title}
                      </h3>
                      <div className="text-[11px] text-zinc-400 flex items-center gap-2 tabular-nums">
                        {v.viewCount !== undefined && <span>{formatCompactCount(v.viewCount)} views</span>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Playlist Result */}
          {ytPlaylist && (
            <div className="space-y-4">
              <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {ytPlaylist.thumbnail && (
                    <img
                      src={ytPlaylist.thumbnail}
                      alt={ytPlaylist.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-24 h-14 rounded-xl object-cover border border-white/15 shrink-0 bg-zinc-900"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-white truncate font-display">{ytPlaylist.title}</h2>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      {ytPlaylist.channelTitle} · {ytPlaylist.itemCount} videos
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePlayerPlaylist(ytPlaylist)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Play size={14} fill="white" /> Play Playlist
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {ytPlaylist.videos.map((v) => (
                  <button
                    type="button"
                    key={v.id}
                    onClick={() => setActivePlayerVideo(v)}
                    className="glass-card glass-card-hover rounded-2xl overflow-hidden cursor-pointer group text-left w-full"
                  >
                    <div className="relative aspect-video bg-zinc-950 overflow-hidden">
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.opacity = '0';
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <h3 className="text-xs font-bold text-white line-clamp-2 group-hover:text-red-400">
                        {v.title}
                      </h3>
                      <p className="text-[11px] text-zinc-400 truncate">{v.channelTitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Video Results Grid */}
          {ytVideos.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {ytVideos.map((v) => (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => setActivePlayerVideo(v)}
                  className="glass-card glass-card-hover rounded-2xl overflow-hidden cursor-pointer group flex flex-col text-left w-full"
                >
                  <div className="relative aspect-video w-full bg-zinc-950 overflow-hidden">
                    <img
                      src={v.thumbnail}
                      alt={v.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.opacity = '0';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {v.duration && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-md text-[10px] font-mono tabular-nums text-white">
                        {formatISODuration(v.duration)}
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="w-11 h-11 rounded-full bg-red-600/90 text-white flex items-center justify-center shadow-xl">
                        <Play size={18} fill="white" className="ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between w-full">
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-white line-clamp-2 group-hover:text-red-400 transition-colors">
                        {v.title}
                      </h3>
                      <p className="text-[11px] text-zinc-400 truncate mt-1">{v.channelTitle}</p>
                    </div>
                    {(v.viewCount !== undefined || v.likeCount !== undefined) && (
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400 pt-1 tabular-nums">
                        {v.viewCount !== undefined && (
                          <span className="flex items-center gap-1">
                            <Eye size={11} /> {formatCompactCount(v.viewCount)}
                          </span>
                        )}
                        {v.viewCount !== undefined && v.likeCount !== undefined && (
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                        )}
                        {v.likeCount !== undefined && (
                          <span>{formatCompactCount(v.likeCount)} likes</span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Channel Search Results Grid */}
          {ytChannels.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ytChannels.map((ch) => (
                <button
                  type="button"
                  key={ch.id}
                  onClick={() => handleOpenChannel(ch.id)}
                  className="glass-card glass-card-hover rounded-2xl p-3.5 flex items-center gap-3.5 cursor-pointer group text-left w-full"
                >
                  <img
                    src={ch.thumbnail}
                    alt={ch.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.opacity = '0';
                    }}
                    className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0 bg-zinc-900"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-white truncate group-hover:text-red-400">
                      {ch.title}
                    </h3>
                    <div className="text-[11px] text-zinc-400 flex items-center gap-2 mt-0.5 tabular-nums">
                      {ch.subscriberCount !== undefined && (
                        <span className="flex items-center gap-1">
                          <Users size={11} /> {formatCompactCount(ch.subscriberCount)} subscribers
                        </span>
                      )}
                      {ch.videoCount !== undefined && (
                        <span>· {formatCompactCount(ch.videoCount)} videos</span>
                      )}
                    </div>
                    {ch.description && (
                      <p className="text-[11px] text-zinc-500 line-clamp-1 mt-1">{ch.description}</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Embedded YouTube Player Modal */}
      {(activePlayerVideo || activePlayerPlaylist) && (
        <YouTubePlayerModal
          initialVideo={activePlayerVideo}
          initialPlaylist={activePlayerPlaylist}
          onClose={() => {
            setActivePlayerVideo(null);
            setActivePlayerPlaylist(null);
          }}
          onSelectChannel={handleOpenChannel}
        />
      )}

      {/* YouTube API Settings Modal */}
      {showSettings && (
        <YouTubeSettingsModal
          onClose={() => setShowSettings(false)}
          onSettingsUpdated={() => {
            youtubeClient.getCategories().then((res) => {
              if (res.ok && res.data) setYtCategories(res.data);
            });
          }}
        />
      )}
    </div>
  );
};
