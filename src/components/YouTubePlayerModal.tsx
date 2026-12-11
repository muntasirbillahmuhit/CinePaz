import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Eye,
  ThumbsUp,
  MessageSquare,
  Share2,
  ExternalLink,
  ListVideo,
  Info,
  AlertCircle,
  Check,
  SkipBack,
  SkipForward,
  Play,
  Users
} from 'lucide-react';
import {
  youtubeClient,
  YouTubeVideoResult,
  YouTubePlaylistResult,
  YouTubeChannelResult,
  YouTubeComment,
  formatCompactCount,
  formatISODuration,
  providerDisplayName,
  ProviderName
} from '../services/youtubeClient';

interface YouTubePlayerModalProps {
  initialVideo?: YouTubeVideoResult | null;
  initialPlaylist?: YouTubePlaylistResult | null;
  onClose: () => void;
  onSelectChannel?: (channelId: string) => void;
}

export const YouTubePlayerModal: React.FC<YouTubePlayerModalProps> = ({
  initialVideo,
  initialPlaylist,
  onClose,
  onSelectChannel
}) => {
  const [playlist] = useState<YouTubePlaylistResult | null>(initialPlaylist || null);
  const [playlistIndex, setPlaylistIndex] = useState<number>(0);

  const activeSeedVideo =
    playlist && playlist.videos.length > 0
      ? playlist.videos[playlistIndex] || playlist.videos[0]
      : initialVideo || null;

  const [videoDetails, setVideoDetails] = useState<YouTubeVideoResult | null>(activeSeedVideo);
  const [providerUsed, setProviderUsed] = useState<ProviderName | undefined>(
    activeSeedVideo?.provider
  );
  const [wasCached, setWasCached] = useState(false);
  const [fallbackNote, setFallbackNote] = useState<string | undefined>();

  const [channelInfo, setChannelInfo] = useState<YouTubeChannelResult | null>(null);
  const [comments, setComments] = useState<YouTubeComment[]>([]);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [loadingComments, setLoadingComments] = useState(false);

  const [activeTab, setActiveTab] = useState<'details' | 'comments'>('details');
  const [previewMuted, setPreviewMuted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const seed =
      playlist && playlist.videos.length > 0
        ? playlist.videos[playlistIndex] || playlist.videos[0]
        : initialVideo || null;
    if (!seed) return;

    setVideoDetails(seed);
    setComments([]);
    setCommentsError(null);

    let cancelled = false;

    const loadFullDetails = async () => {
      const res = await youtubeClient.getVideo(seed.id);
      if (cancelled) return;
      if (res.ok && res.data) {
        setVideoDetails(res.data);
        setProviderUsed(res.providerUsed);
        setWasCached(Boolean(res.cached));
        setFallbackNote(res.fallbackUsed ? res.fallbackReason : undefined);

        if (res.data.channelId) {
          const chRes = await youtubeClient.getChannel(res.data.channelId);
          if (!cancelled && chRes.ok && chRes.data) {
            setChannelInfo(chRes.data.channel);
          }
        }
      }
    };

    loadFullDetails();
    return () => {
      cancelled = true;
    };
  }, [initialVideo, playlist, playlistIndex]);

  const handleLoadComments = async () => {
    setActiveTab('comments');
    if (!videoDetails || comments.length > 0 || loadingComments) return;
    setLoadingComments(true);
    setCommentsError(null);
    const res = await youtubeClient.getComments(videoDetails.id, 20);
    setLoadingComments(false);
    if (res.ok && res.data) {
      setComments(res.data);
    } else {
      setCommentsError(res.error || 'Comments unavailable for this video.');
    }
  };

  if (!videoDetails && !playlist) return null;

  const videoId = videoDetails?.id || '';
  const embedSrc = (() => {
    const base = videoId
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`
      : playlist?.embedUrl || '';
    const params = new URLSearchParams({
      autoplay: '1',
      rel: '0',
      modestbranding: '1',
      mute: previewMuted ? '1' : '0'
    });
    if (playlist && !videoId) {
      params.set('list', playlist.id);
    } else if (playlist && videoId) {
      params.set('list', playlist.id);
    }
    return `${base}?${params.toString()}`;
  })();

  const safeWatchUrl =
    videoDetails?.watchUrl && videoDetails.watchUrl.startsWith('https://')
      ? videoDetails.watchUrl
      : `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-2xl overflow-y-auto">
      {/* Top Bar */}
      <div className="sticky top-0 z-30 glass-nav border-b border-white/10 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="w-11 h-11 flex items-center justify-center rounded-full glass-button text-white cursor-pointer shrink-0"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate font-display">
              {playlist ? playlist.title : videoDetails?.title}
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span>{providerDisplayName(providerUsed)}</span>
              {wasCached && (
                <span className="text-emerald-400 font-semibold">· Cached</span>
              )}
              {fallbackNote && (
                <span className="text-amber-300 font-semibold">· Fallback Used</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewMuted((m) => !m)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl glass-button text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            {previewMuted ? 'Preview (Muted)' : 'Full Audio'}
          </button>
          <a
            href={safeWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3 py-1.5 rounded-xl glass-button text-xs font-semibold text-zinc-200 hover:text-white flex items-center gap-1 whitespace-nowrap"
          >
            <ExternalLink size={13} /> YouTube
          </a>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left/Center: Player & Metadata */}
        <div className={playlist ? 'lg:col-span-2 space-y-4' : 'lg:col-span-3 space-y-4'}>
          {/* Responsive 16:9 Embedded Player */}
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl">
            <iframe
              key={embedSrc}
              src={embedSrc}
              title={videoDetails?.title || 'YouTube Video Player'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>

          {/* Playlist Controls if applicable */}
          {playlist && playlist.videos.length > 1 && (
            <div className="glass-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-zinc-300 font-semibold tabular-nums">
                <ListVideo size={16} className="text-red-400 shrink-0" />
                <span>
                  Playing {playlistIndex + 1} of {playlist.videos.length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={playlistIndex <= 0}
                  onClick={() => setPlaylistIndex((i) => Math.max(0, i - 1))}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl glass-button text-xs font-bold text-white disabled:opacity-35 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <SkipBack size={13} /> Prev
                </button>
                <button
                  type="button"
                  disabled={playlistIndex >= playlist.videos.length - 1}
                  onClick={() =>
                    setPlaylistIndex((i) => Math.min(playlist.videos.length - 1, i + 1))
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-xl glass-button text-xs font-bold text-white disabled:opacity-35 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  Next <SkipForward size={13} />
                </button>
              </div>
            </div>
          )}

          {/* Video Title & Stats */}
          {videoDetails && (
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="space-y-3">
                <h1 className="text-lg sm:text-xl font-bold text-white leading-snug font-display text-balance">
                  {videoDetails.title}
                </h1>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {/* Channel Card */}
                  <button
                    type="button"
                    onClick={() => {
                      if (videoDetails.channelId && onSelectChannel) {
                        onSelectChannel(videoDetails.channelId);
                      }
                    }}
                    className="min-h-[44px] flex items-center gap-3 text-left glass-card px-3 py-2 rounded-2xl hover:border-white/25 transition cursor-pointer"
                  >
                    {channelInfo?.thumbnail ? (
                      <img
                        src={channelInfo.thumbnail}
                        alt={videoDetails.channelTitle}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-8 h-8 rounded-full object-cover bg-zinc-900"
                      />
                    ) : (
                      <span className="w-8 h-8 rounded-full bg-red-600/80 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {videoDetails.channelTitle.charAt(0)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {videoDetails.channelTitle}
                      </div>
                      {channelInfo?.subscriberCount !== undefined && (
                        <div className="text-[10px] text-zinc-400 flex items-center gap-1 tabular-nums">
                          <Users size={10} />
                          {formatCompactCount(channelInfo.subscriberCount)} subscribers
                        </div>
                      )}
                    </div>
                  </button>

                  {/* Stats (unboxed) & Share */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300 tabular-nums">
                      {videoDetails.viewCount !== undefined && (
                        <span className="flex items-center gap-1.5">
                          <Eye size={13} className="text-zinc-400" />
                          {formatCompactCount(videoDetails.viewCount)} views
                        </span>
                      )}
                      {videoDetails.likeCount !== undefined && (
                        <>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="flex items-center gap-1.5">
                            <ThumbsUp size={13} className="text-red-400" />
                            {formatCompactCount(videoDetails.likeCount)}
                          </span>
                        </>
                      )}
                      {videoDetails.duration && (
                        <>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="font-mono text-zinc-400">
                            {formatISODuration(videoDetails.duration)}
                          </span>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(safeWatchUrl);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        } catch {
                          // Ignore
                        }
                      }}
                      className="min-h-[40px] glass-button px-3.5 py-1.5 rounded-full text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {copiedLink ? <Check size={13} className="text-emerald-400" /> : <Share2 size={13} />}
                      {copiedLink ? 'Copied' : 'Share'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('details')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                    activeTab === 'details'
                      ? 'glass-pill-active text-white'
                      : 'glass-pill text-zinc-400 hover:text-white'
                  }`}
                >
                  <Info size={13} /> Details & Tags
                </button>
                <button
                  type="button"
                  onClick={handleLoadComments}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                    activeTab === 'comments'
                      ? 'glass-pill-active text-white'
                      : 'glass-pill text-zinc-400 hover:text-white'
                  }`}
                >
                  <MessageSquare size={13} /> Comments
                  {videoDetails.commentCount !== undefined && (
                    <span className="opacity-80 tabular-nums">({formatCompactCount(videoDetails.commentCount)})</span>
                  )}
                </button>
              </div>

              {/* Tab Content */}
              {activeTab === 'details' && (
                <div className="space-y-3 text-xs text-zinc-300 leading-relaxed">
                  {videoDetails.publishedAt && (
                    <div className="text-[11px] text-zinc-400 tabular-nums">
                      Published: {new Date(videoDetails.publishedAt).toLocaleDateString()}
                    </div>
                  )}
                  <p className="whitespace-pre-line">{videoDetails.description || 'No description provided.'}</p>
                  {videoDetails.tags && videoDetails.tags.length > 0 && (
                    <div className="flex flex-wrap gap-x-2.5 gap-y-1 pt-2 text-[11px] text-zinc-400">
                      {videoDetails.tags.slice(0, 14).map((tag) => (
                        <span key={tag}>#{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'comments' && (
                <div className="space-y-3">
                  {loadingComments ? (
                    <p className="text-xs text-zinc-400">Loading comments...</p>
                  ) : commentsError ? (
                    <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200 flex items-center gap-2">
                      <AlertCircle size={15} className="shrink-0 text-red-400" />
                      <span>{commentsError}</span>
                    </div>
                  ) : comments.length === 0 ? (
                    <p className="text-xs text-zinc-400">No comments available.</p>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-white">{c.author}</span>
                            <span className="text-zinc-400 flex items-center gap-1 tabular-nums">
                              <ThumbsUp size={10} /> {c.likeCount}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-300 whitespace-pre-line">{c.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Playlist Queue */}
        {playlist && (
          <aside className="glass-card rounded-2xl p-4 h-fit max-h-[75vh] flex flex-col space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white font-display">{playlist.title}</h3>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  {playlist.channelTitle} · {playlist.videos.length} videos
                </p>
              </div>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1">
              {playlist.videos.map((v, idx) => {
                const isCurrent = idx === playlistIndex;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setPlaylistIndex(idx)}
                    className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition cursor-pointer border ${
                      isCurrent
                        ? 'glass-pill-active text-white'
                        : 'bg-black/30 hover:bg-white/5 border-white/5 text-zinc-300'
                    }`}
                  >
                    <span className="text-[10px] font-mono tabular-nums w-4 text-center shrink-0">
                      {isCurrent ? <Play size={11} fill="white" className="mx-auto" /> : idx + 1}
                    </span>
                    <img
                      src={v.thumbnail}
                      alt={v.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.opacity = '0';
                      }}
                      className="w-16 h-10 rounded-lg object-cover shrink-0 bg-zinc-900"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold line-clamp-2">{v.title}</p>
                      <p className="text-[10px] text-zinc-400 truncate">{v.channelTitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
