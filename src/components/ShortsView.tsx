import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Heart,
  Bookmark,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  Radio,
  Tv,
  RotateCw
} from 'lucide-react';
import Hls from 'hls.js';
import { ShortItem, VideoItem } from '../types';
import { SHORTS_DATA } from '../data/shorts';
import { ALL_CHANNELS } from '../data/channels';

interface ShortsViewProps {
  onPlay: (video: VideoItem) => void;
}

const LIKES_STORAGE_KEY = 'cinepaz_shorts_liked';
const SAVED_STORAGE_KEY = 'cinepaz_shorts_saved';

function readStoredSet(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

interface ShortSlideProps {
  item: ShortItem;
  isActive: boolean;
  isMuted: boolean;
  isLiked: boolean;
  isSaved: boolean;
  onToggleMute: () => void;
  onToggleLike: (id: string) => void;
  onToggleSave: (id: string) => void;
  onShare: (item: ShortItem) => void;
  onOpenChannel?: (channel: VideoItem) => void;
}

const ShortSlide: React.FC<ShortSlideProps> = ({
  item,
  isActive,
  isMuted,
  isLiked,
  isSaved,
  onToggleMute,
  onToggleLike,
  onToggleSave,
  onShare,
  onOpenChannel,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [feedbackIcon, setFeedbackIcon] = useState<'play' | 'pause' | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const linkedChannel = item.linkedChannelId
    ? ALL_CHANNELS.find((c) => c.id === item.linkedChannelId)
    : undefined;

  // Attach/detach media only when active (or close to active) to conserve bandwidth
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!isActive) {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
      setIsPaused(false);
      return;
    }

    setHasError(false);
    setIsBuffering(true);
    setIsPaused(false);

    const isHls = item.videoUrl.includes('.m3u8');

    if (isHls) {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          maxBufferLength: 12,
        });
        hlsRef.current = hls;
        hls.loadSource(item.videoUrl);
        hls.attachMedia(videoEl);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsBuffering(false);
          videoEl.play().catch(() => {
            // Autoplay fallback
          });
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            setHasError(true);
            setIsBuffering(false);
            hls.destroy();
          }
        });
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        videoEl.src = item.videoUrl;
        videoEl.play().catch(() => {});
      } else {
        setHasError(true);
        setIsBuffering(false);
      }
    } else {
      videoEl.src = item.videoUrl;
      videoEl.play().catch(() => {});
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [isActive, item.videoUrl, retryToken]);

  // Sync mute state
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  const handleTapVideo = () => {
    const videoEl = videoRef.current;
    if (!videoEl || hasError) return;

    if (videoEl.paused) {
      videoEl.play().catch(() => {});
      setIsPaused(false);
      setFeedbackIcon('play');
    } else {
      videoEl.pause();
      setIsPaused(true);
      setFeedbackIcon('pause');
    }

    setTimeout(() => setFeedbackIcon(null), 550);
  };

  const displayLikes = item.likes + (isLiked ? 1 : 0);
  const formattedLikes =
    displayLikes >= 1000 ? `${(displayLikes / 1000).toFixed(1)}K` : String(displayLikes);

  return (
    <div className="snap-start snap-always w-full h-full flex items-center justify-center py-2 sm:py-3 px-2 sm:px-4 shrink-0">
      <div className="relative w-full max-w-[400px] h-full rounded-2xl overflow-hidden bg-zinc-950 border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.8)] flex items-center justify-center group">
        {/* Blurred Ambient Poster Backdrop */}
        <img
          src={item.posterUrl}
          referrerPolicy="no-referrer"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110 pointer-events-none"
        />

        {/* Video Element */}
        <video
          ref={videoRef}
          poster={item.posterUrl}
          playsInline
          loop={!item.isLiveClip}
          muted={isMuted}
          onClick={handleTapVideo}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsBuffering(false);
            setHasError(false);
          }}
          onCanPlay={() => setIsBuffering(false)}
          onError={() => {
            if (isActive && !item.videoUrl.includes('.m3u8')) {
              setHasError(true);
              setIsBuffering(false);
            }
          }}
          className="relative z-10 w-full h-full object-cover cursor-pointer"
        />

        {/* Gradient Scrims */}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-20 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/95 via-black/60 to-transparent z-20 pointer-events-none" />

        {/* Top Left Live Status Indicator */}
        {item.isLiveClip && (
          <div className="absolute top-3.5 left-3.5 z-30 flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-red-600/90 backdrop-blur-xl border border-red-400/40 text-white text-[10px] font-black tracking-wider uppercase flex items-center gap-1.5 shadow-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Live
            </span>
          </div>
        )}

        {/* Top Right Mute Button (44px touch target) */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={isMuted ? 'Unmute short' : 'Mute short'}
          className="absolute top-3 right-3 z-30 w-11 h-11 rounded-full glass-button text-white flex items-center justify-center cursor-pointer"
        >
          {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>

        {/* Center Buffering / Tap Feedback / Error State */}
        {isActive && isBuffering && !hasError && !isPaused && (
          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
            <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-red-500 animate-spin" />
          </div>
        )}

        {feedbackIcon && (
          <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
            <div className="p-4 rounded-full bg-black/60 backdrop-blur-md text-white scale-110 transition-transform">
              {feedbackIcon === 'play' ? <Play size={28} fill="white" /> : <Pause size={28} fill="white" />}
            </div>
          </div>
        )}

        {isPaused && !feedbackIcon && !hasError && (
          <button
            onClick={handleTapVideo}
            aria-label="Resume playback"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 cursor-pointer"
          >
            <div className="p-4 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white">
              <Play size={30} fill="white" />
            </div>
          </button>
        )}

        {hasError && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm p-6 text-center gap-3">
            <Radio size={28} className="text-red-500" />
            <p className="text-xs font-semibold text-zinc-200">
              Stream preview unavailable in mini-feed
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setRetryToken((n) => n + 1);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCw size={13} /> Retry
              </button>
              {linkedChannel && onOpenChannel && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenChannel(linkedChannel);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Tv size={13} /> Full Player
                </button>
              )}
            </div>
          </div>
        )}

        {/* Right Side Vertical Action Rail */}
        <div className="absolute right-3 bottom-5 z-30 flex flex-col items-center gap-4">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(item.id);
            }}
            className="flex flex-col items-center gap-1 cursor-pointer group/btn"
            aria-label="Like short"
          >
            <span
              className={`w-11 h-11 rounded-full backdrop-blur-xl border transition flex items-center justify-center ${
                isLiked
                  ? 'bg-red-600/90 border-red-400 text-white shadow-[0_0_18px_rgba(239,68,68,0.55)]'
                  : 'glass-button text-white'
              }`}
            >
              <Heart size={19} fill={isLiked ? 'white' : 'none'} />
            </span>
            <span className="text-[11px] font-bold tabular-nums text-white drop-shadow">{formattedLikes}</span>
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(item.id);
            }}
            className="flex flex-col items-center gap-1 cursor-pointer"
            aria-label="Save short"
          >
            <span
              className={`w-11 h-11 rounded-full backdrop-blur-xl border transition flex items-center justify-center ${
                isSaved
                  ? 'bg-amber-500/90 border-amber-300 text-white'
                  : 'glass-button text-white'
              }`}
            >
              <Bookmark size={19} fill={isSaved ? 'white' : 'none'} />
            </span>
            <span className="text-[11px] font-bold text-white drop-shadow">
              {isSaved ? 'Saved' : 'Save'}
            </span>
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onShare(item);
            }}
            className="flex flex-col items-center gap-1 cursor-pointer"
            aria-label="Share short"
          >
            <span className="w-11 h-11 rounded-full glass-button text-white transition flex items-center justify-center">
              <Share2 size={18} />
            </span>
            <span className="text-[11px] font-bold text-white drop-shadow">Share</span>
          </button>
        </div>

        {/* Bottom Left Metadata & Watch Full Channel CTA */}
        <div className="absolute left-3.5 right-16 bottom-4 z-30 space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-red-600/90 border border-white/20 flex items-center justify-center text-[11px] font-black text-white shadow">
              {item.creator.charAt(0)}
            </span>
            <span className="text-xs font-bold text-white drop-shadow">{item.creator}</span>
          </div>

          <h2 className="text-sm font-black text-white leading-snug line-clamp-2 drop-shadow">
            {item.title}
          </h2>

          <p className="text-[11px] text-zinc-200/90 line-clamp-2 leading-relaxed">
            {item.description}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {item.tags.map((tag) => (
              <span key={tag} className="text-[10px] font-semibold text-zinc-300">
                #{tag}
              </span>
            ))}
          </div>

          {linkedChannel && onOpenChannel && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenChannel(linkedChannel);
              }}
              className="mt-1 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg shadow-red-950/60 cursor-pointer transition"
            >
              <Tv size={13} />
              Watch {linkedChannel.title} Live
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ShortsView: React.FC<ShortsViewProps> = ({ onPlay }) => {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [likedIds, setLikedIds] = useState<string[]>(() => readStoredSet(LIKES_STORAGE_KEY));
  const [savedIds, setSavedIds] = useState<string[]>(() => readStoredSet(SAVED_STORAGE_KEY));
  const [toast, setToast] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;
    const nextIndex = Math.round(el.scrollTop / el.clientHeight);
    if (nextIndex !== activeIndex && nextIndex >= 0 && nextIndex < SHORTS_DATA.length) {
      setActiveIndex(nextIndex);
    }
  }, [activeIndex]);

  const scrollToIndex = useCallback((idx: number) => {
    const el = containerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(idx, SHORTS_DATA.length - 1));
    el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    setActiveIndex(clamped);
  }, []);

  // Keyboard up/down navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToIndex]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      showToast(exists ? 'Removed from saved shorts' : 'Saved to your shorts');
      return next;
    });
  };

  const handleShare = async (item: ShortItem) => {
    const shareText = `${item.title} on CinePaz Shorts`;
    if (navigator.share) {
      try {
        await navigator.share({ title: item.title, text: shareText, url: window.location.href });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} — ${window.location.href}`);
      showToast('Link copied to clipboard');
    } catch {
      showToast('Ready to share');
    }
  };

  return (
    <div id="shorts-view" className="relative h-[calc(100dvh-7.1rem)] flex flex-col overflow-hidden">
      {/* Vertical Snap Feed */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-scroll snap-y snap-mandatory hide-scrollbar"
      >
        {SHORTS_DATA.map((item, idx) => (
          <ShortSlide
            key={item.id}
            item={item}
            isActive={idx === activeIndex}
            isMuted={isMuted}
            isLiked={likedIds.includes(item.id)}
            isSaved={savedIds.includes(item.id)}
            onToggleMute={() => setIsMuted((m) => !m)}
            onToggleLike={toggleLike}
            onToggleSave={toggleSave}
            onShare={handleShare}
            onOpenChannel={onPlay}
          />
        ))}
      </div>

      {/* Desktop Prev / Next Controls */}
      <div className="hidden md:flex flex-col items-center gap-2 fixed right-6 top-1/2 -translate-y-1/2 z-30">
        <button
          type="button"
          onClick={() => scrollToIndex(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="Previous short"
          className="w-11 h-11 rounded-full glass-button text-white flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronUp size={20} />
        </button>
        <div className="text-[10px] font-mono tabular-nums text-zinc-400 text-center">
          {activeIndex + 1}/{SHORTS_DATA.length}
        </div>
        <button
          type="button"
          onClick={() => scrollToIndex(activeIndex + 1)}
          disabled={activeIndex >= SHORTS_DATA.length - 1}
          aria-label="Next short"
          className="w-11 h-11 rounded-full glass-button text-white flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronDown size={20} />
        </button>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl glass-panel text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
};
