import React, { useState, useEffect } from 'react';
import { Search, Tv } from 'lucide-react';
import { VideoItem } from '../types';
import { ChannelLogo } from './ChannelLogo';
import { ALL_CHANNELS, CATEGORIES } from '../data/channels';
import { getAllCustomChannels } from '../utils/playlistParser';

interface LiveChannelsViewProps {
  onPlay: (video: VideoItem) => void;
}

export const LiveChannelsView: React.FC<LiveChannelsViewProps> = ({ onPlay }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [customChannels, setCustomChannels] = useState<VideoItem[]>([]);

  useEffect(() => {
    const sync = () => {
      setCustomChannels(getAllCustomChannels());
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('cinepaz_custom_playlists_updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('cinepaz_custom_playlists_updated', sync);
    };
  }, []);

  const combinedChannels = [...ALL_CHANNELS, ...customChannels];

  const categories = [
    { id: 'all', label: 'All Channels', count: combinedChannels.length },
    { id: 'Entertainment', label: 'Entertainment', count: combinedChannels.filter(c => c.category === 'Entertainment' || c.category === 'Movies').length },
    { id: 'News', label: 'News', count: combinedChannels.filter(c => c.category === 'News' || c.category === 'Weather').length },
    { id: 'Religion', label: 'Religion', count: combinedChannels.filter(c => c.category === 'Religion').length },
    ...(customChannels.length > 0
      ? [{ id: 'Custom', label: 'Custom Playlists', count: customChannels.length }]
      : [])
  ];

  const filteredChannels = combinedChannels.filter((c) => {
    const matchesCategory =
      selectedCategory === 'all' ||
      (selectedCategory === 'Custom' && c.tags?.includes('custom')) ||
      (selectedCategory === 'Entertainment' && (c.category === 'Entertainment' || c.category === 'Movies')) ||
      (selectedCategory === 'News' && (c.category === 'News' || c.category === 'Weather')) ||
      c.category.toLowerCase() === selectedCategory.toLowerCase();

    const q = searchFilter.toLowerCase().trim();
    const matchesSearch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      (c.description?.toLowerCase().includes(q) ?? false);

    return matchesCategory && matchesSearch;
  });

  return (
    <div id="live-channels-view" className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-red-600/20 text-red-400 rounded-xl border border-red-500/30">
              <Tv size={20} />
            </span>
            <h1 className="text-2xl font-black text-white tracking-tight">Live TV Channel Guide</h1>
          </div>
          <p className="text-xs text-zinc-400 mt-1.5">
            Browse and stream uninterrupted live broadcasts with instant failover routing
          </p>
        </div>

        {/* Quick Search within Live view */}
        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
          <input
            id="live-filter-input"
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Filter channels..."
            className="w-full min-h-[44px] glass-input rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500/60 transition-colors"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-1">
        {categories.map((cat) => (
          <button
            type="button"
            key={cat.id}
            id={`filter-pill-${cat.id.toLowerCase()}`}
            onClick={() => setSelectedCategory(cat.id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer flex items-center gap-2 ${
              selectedCategory === cat.id
                ? 'glass-pill-active text-white font-bold'
                : 'glass-pill text-zinc-300 hover:text-white'
            }`}
          >
            <span>{cat.label}</span>
            <span
              className={`text-[11px] tabular-nums ${
                selectedCategory === cat.id ? 'text-red-200' : 'text-zinc-400'
              }`}
            >
              {cat.count}
            </span>
          </button>
        ))}
      </div>

      {/* Channel Grid */}
      {filteredChannels.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredChannels.map((channel) => (
            <button
              type="button"
              key={channel.id}
              id={`live-card-${channel.id}`}
              onClick={() => onPlay(channel)}
              className="group relative glass-card glass-card-hover rounded-2xl overflow-hidden cursor-pointer flex flex-col text-left w-full"
            >
              {/* Thumbnail / Logo Aspect Ratio Box */}
              <div className="relative aspect-video w-full bg-zinc-950 overflow-hidden">
                <ChannelLogo
                  name={channel.title}
                  category={channel.category}
                  logoUrl={channel.thumbnail}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />

                <div className="absolute top-2 left-2 bg-red-600/90 backdrop-blur-xl border border-red-400/35 text-white text-[9px] font-black px-2 py-0.5 rounded-md flex items-center gap-1 shadow-md tracking-wide">
                  <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                  LIVE
                </div>
              </div>

              {/* Card Meta */}
              <div className="p-3.5 flex flex-col justify-between flex-grow w-full border-t border-white/10">
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-red-400 transition-colors line-clamp-1">
                    {channel.title}
                  </h3>
                  <p className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5 tabular-nums">
                    {channel.category}
                    {channel.viewers ? ` · ${channel.viewers.toLocaleString()}` : ''}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 glass-panel rounded-2xl p-6 max-w-md mx-auto">
          <Search size={32} className="text-zinc-500 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-white">No matching channels</h3>
          <p className="text-xs text-zinc-400 mt-1">
            Try adjusting your search query or selecting a different category tab.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchFilter('');
            }}
            className="min-h-[44px] mt-4 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
};
