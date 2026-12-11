import React, { useRef, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { motion } from 'motion/react';
import { VideoItem } from '../types';
import { ChannelLogo } from './ChannelLogo';
import { ShimmerOverlay } from './VideoSkeleton';

interface ChannelRowProps {
  title: string;
  videos: VideoItem[];
  onPlay: (video: VideoItem) => void;
}

export const ChannelRow: React.FC<ChannelRowProps> = ({ title, videos, onPlay }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = () => {
    if (rowRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = rowRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 10);
    }
  };

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScroll);
    checkScroll();
    const ro = new ResizeObserver(() => checkScroll());
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', checkScroll);
      ro.disconnect();
    };
  }, [videos]);

  const scroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const { clientWidth } = rowRef.current;
      const scrollAmount = clientWidth * 0.75;
      rowRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  return (
    <div className="space-y-2.5 relative group/row">
      <div className="px-4 sm:px-6 text-base sm:text-lg font-bold text-zinc-100 tracking-tight flex items-baseline gap-2">
        <h2 className="font-display">{title}</h2>
        <span className="text-xs text-zinc-400 font-medium tabular-nums select-none whitespace-nowrap">
          · {videos.length} channels
        </span>
      </div>

      <div className="relative px-4 sm:px-6">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scroll('left')}
            className="hidden sm:flex absolute left-8 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full glass-button text-white items-center justify-center cursor-pointer opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95 shadow-2xl"
            aria-label="Scroll Left"
          >
            <ChevronLeft size={20} />
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scroll('right')}
            className="hidden sm:flex absolute right-8 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full glass-button text-white items-center justify-center cursor-pointer opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 transition-all duration-200 hover:scale-105 active:scale-95 shadow-2xl"
            aria-label="Scroll Right"
          >
            <ChevronRight size={20} />
          </button>
        )}

        <div
          ref={rowRef}
          className="flex overflow-x-auto hide-scrollbar gap-3.5 pb-4 snap-x snap-mandatory will-change-scroll scroll-smooth"
        >
          {videos.map((video, idx) => (
            <motion.button
              type="button"
              layoutId={`player-container-${video.id}`}
              id={`channel-card-${video.id}`}
              key={video.id}
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1, margin: "100px" }}
              transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.2), ease: [0.25, 0.1, 0.25, 1] }}
              className="relative flex-none w-[196px] sm:w-[240px] aspect-[16/9] rounded-2xl overflow-hidden snap-start cursor-pointer group active:scale-95 transition-all duration-200 shadow-xl shadow-black/50 border border-white/12 hover:border-white/30 text-left"
              onClick={() => onPlay(video)}
            >
              <ChannelLogo
                name={video.title}
                category={video.category}
                logoUrl={video.thumbnail}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 will-change-transform font-sans"
              />

              {video.isLive && (
                <div className="absolute top-2.5 left-2.5 bg-red-600/90 backdrop-blur-xl border border-red-400/35 shadow text-[9px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 z-10 text-white tracking-wide">
                  <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                  LIVE
                </div>
              )}

              {/* Measured Bottom Gradient Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />

              {/* Clean Single-Layer Card Metadata */}
              <div className="absolute bottom-0 left-0 right-0 p-3 z-10">
                <p className="text-xs sm:text-sm font-bold text-white truncate drop-shadow-sm">
                  {video.title}
                </p>
                {video.viewers && (
                  <p className="text-[11px] text-zinc-300/90 font-medium tabular-nums mt-0.5 truncate">
                    {video.viewers.toLocaleString()} watching
                  </p>
                )}
              </div>

              {/* Play Button Hover with Frosted Glass Ring */}
              <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-20">
                <div className="w-11 h-11 rounded-full bg-white/15 border border-white/30 backdrop-blur-2xl flex items-center justify-center shadow-2xl shadow-black">
                  <Play size={16} fill="white" className="text-white ml-0.5" />
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const RowSkeleton: React.FC = () => {
  return (
    <div className="space-y-3 px-4 animate-pulse">
      <div className="flex items-center gap-2">
        <div className="h-5 w-44 bg-zinc-800 rounded-md" />
        <div className="h-4 w-16 bg-zinc-800/50 rounded-full" />
      </div>
      <div className="flex overflow-x-auto hide-scrollbar gap-3.5 pb-4">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className="relative flex-none w-[170px] sm:w-[230px] aspect-[16/9] rounded-md bg-zinc-900 border border-zinc-900/60 p-2.5 flex flex-col justify-between overflow-hidden"
          >
            <ShimmerOverlay />
            <div className="h-3 w-8 bg-zinc-800 rounded self-end mb-2" />
            <div className="space-y-1.5 mt-auto">
              <div className="h-3.5 w-11/12 bg-zinc-800 rounded" />
              <div className="h-3 w-3/5 bg-zinc-800/60 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
