import React, { useState, useEffect } from 'react';
import {
  Bell,
  Settings,
  ChevronRight,
  ListVideo,
  ArrowDownToLine,
  Check,
  Plus,
  Trash2,
  Play,
  Upload,
  Link,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Tv,
  Server
} from 'lucide-react';
import { VideoItem } from '../types';
import { ALL_CHANNELS, CATEGORIES } from '../data/channels';
import { YouTubeSettingsModal } from './YouTubeSettingsModal';
import {
  CustomPlaylist,
  getCustomPlaylists,
  saveCustomPlaylist,
  deleteCustomPlaylist,
  parseM3U
} from '../utils/playlistParser';

interface PlaylistsViewProps {
  onPlay: (video: VideoItem) => void;
}

interface DisplayPlaylist {
  id: string;
  title: string;
  count: number;
  thumbnail: string;
  channels: VideoItem[];
  isCustom?: boolean;
  importedAt?: string;
}

const ScallopedRecapBadge: React.FC = () => (
  <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
    <svg viewBox="0 0 48 48" className="w-12 h-12 drop-shadow-md" aria-hidden="true">
      {/* 12-point scalloped seal */}
      <path
        d="M24 2.5L27.4 5.8L31.9 4.6L33.8 8.9L38.4 9.4L38.6 14L42.7 16.2L41.2 20.6L44.2 24L41.2 27.4L42.7 31.8L38.6 34L38.4 38.6L33.8 39.1L31.9 43.4L27.4 42.2L24 45.5L20.6 42.2L16.1 43.4L14.2 39.1L9.6 38.6L9.4 34L5.3 31.8L6.8 27.4L3.8 24L6.8 20.6L5.3 16.2L9.4 14L9.6 9.4L14.2 8.9L16.1 4.6L20.6 5.8Z"
        fill="#EF4444"
      />
      {/* Zigzag trend line */}
      <path
        d="M15 28.5L20.5 23L25 26.5L32.5 19"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="15" cy="28.5" r="1.8" fill="white" />
      <circle cx="20.5" cy="23" r="1.8" fill="white" />
      <circle cx="25" cy="26.5" r="1.8" fill="white" />
      <circle cx="32.5" cy="19" r="1.8" fill="white" />
      {/* Sparkle accents */}
      <path d="M18 16L18.7 17.8L20.5 18.5L18.7 19.2L18 21L17.3 19.2L15.5 18.5L17.3 17.8Z" fill="white" />
      <path d="M31.5 27.5L32 28.8L33.3 29.3L32 29.8L31.5 31.1L31 29.8L29.7 29.3L31 28.8Z" fill="white" />
    </svg>
  </div>
);

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({ onPlay }) => {
  const [customPlaylists, setCustomPlaylists] = useState<CustomPlaylist[]>([]);
  const [activeModal, setActiveModal] = useState<
    null | 'recap' | 'notifications' | 'settings' | 'all-playlists' | 'all-downloads' | 'import' | 'youtube-settings'
  >(null);
  const [selectedPlaylist, setSelectedPlaylist] = useState<DisplayPlaylist | null>(null);

  // Import state
  const [urlInput, setUrlInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [m3uTextInput, setM3uTextInput] = useState('');
  const [importTab, setImportTab] = useState<'url' | 'file' | 'text'>('url');
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const loadPlaylists = () => {
    setCustomPlaylists(getCustomPlaylists());
  };

  useEffect(() => {
    loadPlaylists();
    window.addEventListener('cinepaz_custom_playlists_updated', loadPlaylists);
    return () => {
      window.removeEventListener('cinepaz_custom_playlists_updated', loadPlaylists);
    };
  }, []);

  // Merge user custom playlists with curated channel collections for the Playlists horizontal shelf
  const curatedPlaylists: DisplayPlaylist[] = CATEGORIES.map((cat) => ({
    id: cat.id,
    title: cat.title.replace(/^[^\w\s]+\s*/, ''),
    count: cat.videos.length,
    thumbnail: cat.videos[0]?.cover || cat.videos[0]?.thumbnail || '',
    channels: cat.videos,
    isCustom: false
  }));

  const userDisplayPlaylists: DisplayPlaylist[] = customPlaylists.map((p) => ({
    id: p.id,
    title: p.name,
    count: p.channelsCount,
    thumbnail:
      p.channels[0]?.cover ||
      p.channels[0]?.thumbnail ||
      'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=800&auto=format&fit=crop&q=80',
    channels: p.channels,
    isCustom: true,
    importedAt: p.importedAt
  }));

  const displayPlaylists = [...userDisplayPlaylists, ...curatedPlaylists];

  // Offline / Saved Downloads shelf (square cards with checkmark badge)
  const downloadItems: VideoItem[] = ALL_CHANNELS.slice(0, 8);

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;

    setIsLoading(true);
    setStatusMessage(null);

    try {
      const targetUrl = urlInput.trim();

      if (targetUrl.endsWith('.m3u8') && !targetUrl.includes('playlist.m3u8')) {
        const customName = nameInput.trim() || 'Direct Stream';
        const newPlaylist: CustomPlaylist = {
          id: `playlist-${Date.now()}`,
          name: customName,
          url: targetUrl,
          importedAt: new Date().toLocaleDateString(),
          channelsCount: 1,
          channels: [
            {
              id: `direct-${Date.now()}`,
              title: customName,
              thumbnail:
                'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&auto=format&fit=crop&q=80',
              cover:
                'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=800&auto=format&fit=crop&q=80',
              url: targetUrl,
              urls: [targetUrl],
              category: 'Custom Streams',
              description: `Custom direct stream: ${targetUrl}`,
              isLive: true,
              viewers: 1200,
              tags: ['custom', 'm3u8', 'direct']
            }
          ]
        };

        saveCustomPlaylist(newPlaylist);
        setUrlInput('');
        setNameInput('');
        setStatusMessage({ text: `Added "${customName}" to your library.`, type: 'success' });
        setIsLoading(false);
        return;
      }

      const res = await fetch(targetUrl, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} response from URL`);
      const content = await res.text();

      const parsedChannels = parseM3U(content, nameInput.trim() || 'Custom Playlist');
      if (parsedChannels.length === 0) {
        throw new Error('No valid channel entries or stream URLs found');
      }

      const newPlaylist: CustomPlaylist = {
        id: `playlist-${Date.now()}`,
        name: nameInput.trim() || `Playlist (${parsedChannels.length} channels)`,
        url: targetUrl,
        importedAt: new Date().toLocaleDateString(),
        channelsCount: parsedChannels.length,
        channels: parsedChannels
      };

      saveCustomPlaylist(newPlaylist);
      setUrlInput('');
      setNameInput('');
      setStatusMessage({
        text: `Imported ${parsedChannels.length} channels to your library!`,
        type: 'success'
      });
    } catch {
      const customName = nameInput.trim() || 'Custom Stream URL';
      const fallbackPlaylist: CustomPlaylist = {
        id: `playlist-${Date.now()}`,
        name: customName,
        url: urlInput.trim(),
        importedAt: new Date().toLocaleDateString(),
        channelsCount: 1,
        channels: [
          {
            id: `custom-stream-${Date.now()}`,
            title: customName,
            thumbnail:
              'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=400&auto=format&fit=crop&q=80',
            cover:
              'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=800&auto=format&fit=crop&q=80',
            url: urlInput.trim(),
            urls: [urlInput.trim()],
            category: 'Custom Playlists',
            description: `Live custom stream: ${urlInput.trim()}`,
            isLive: true,
            viewers: 950,
            tags: ['custom', 'm3u8']
          }
        ]
      };
      saveCustomPlaylist(fallbackPlaylist);
      setUrlInput('');
      setNameInput('');
      setStatusMessage({ text: `Added stream "${customName}" to your library.`, type: 'success' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;

      const name = file.name.replace(/\.(m3u|m3u8|txt)$/i, '');
      const parsedChannels = parseM3U(content, name);

      if (parsedChannels.length > 0) {
        const newPlaylist: CustomPlaylist = {
          id: `playlist-${Date.now()}`,
          name,
          importedAt: new Date().toLocaleDateString(),
          channelsCount: parsedChannels.length,
          channels: parsedChannels
        };
        saveCustomPlaylist(newPlaylist);
        setStatusMessage({
          text: `Imported ${parsedChannels.length} channels from ${file.name}!`,
          type: 'success'
        });
      } else {
        setStatusMessage({ text: 'No channels found in uploaded file.', type: 'error' });
      }
    };
    reader.readAsText(file);
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!m3uTextInput.trim()) return;

    const parsedChannels = parseM3U(m3uTextInput, nameInput.trim() || 'Pasted Playlist');
    if (parsedChannels.length > 0) {
      const newPlaylist: CustomPlaylist = {
        id: `playlist-${Date.now()}`,
        name: nameInput.trim() || `Pasted List (${parsedChannels.length} channels)`,
        importedAt: new Date().toLocaleDateString(),
        channelsCount: parsedChannels.length,
        channels: parsedChannels
      };
      saveCustomPlaylist(newPlaylist);
      setM3uTextInput('');
      setNameInput('');
      setStatusMessage({
        text: `Imported ${parsedChannels.length} channels successfully!`,
        type: 'success'
      });
    } else {
      setStatusMessage({ text: 'Could not parse channels from text.', type: 'error' });
    }
  };

  return (
    <div id="playlists-view" className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-28 space-y-7">
      {/* Library Top Bar */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-bold tracking-tight text-white">Library</h1>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveModal('notifications')}
            aria-label="Notifications"
            className="w-11 h-11 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition flex items-center justify-center cursor-pointer"
          >
            <Bell size={20} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            aria-label="Library Settings"
            className="w-11 h-11 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition flex items-center justify-center cursor-pointer"
          >
            <Settings size={20} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('import')}
            aria-label="Profile and Import"
            className="w-9 h-9 rounded-full bg-rose-200 text-rose-950 font-bold text-sm flex items-center justify-center shadow-sm hover:opacity-90 transition cursor-pointer ml-1"
          >
            D
          </button>
        </div>
      </div>

      {/* Recap Banner Card */}
      <button
        type="button"
        onClick={() => setActiveModal('recap')}
        className="w-full text-left rounded-[28px] glass-card glass-card-hover px-5 py-4 flex items-center gap-4 cursor-pointer group"
      >
        <ScallopedRecapBadge />

        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-white leading-snug">Flow Recap</h2>
          <p className="text-[13px] text-zinc-400 leading-snug mt-0.5">
            What you watched and listened to, month by month
          </p>
        </div>

        <ChevronRight
          size={20}
          className="text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 transition shrink-0"
        />
      </button>

      {/* Playlists Section */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveModal('all-playlists')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <ListVideo size={20} className="text-red-500" />
            <h2 className="text-base font-bold text-white group-hover:text-red-400 transition">
              Playlists
            </h2>
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setStatusMessage(null);
                setActiveModal('import');
              }}
              aria-label="Add M3U Playlist"
              className="w-10 h-10 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition flex items-center justify-center cursor-pointer"
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('all-playlists')}
              aria-label="See all playlists"
              className="w-10 h-10 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition flex items-center justify-center cursor-pointer"
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </div>

        {/* Landscape 16:9 Horizontal Shelf */}
        <div className="flex gap-3.5 overflow-x-auto hide-scrollbar pb-1">
          {displayPlaylists.map((playlist) => (
            <div
              key={playlist.id}
              onClick={() => setSelectedPlaylist(playlist)}
              className="w-[215px] sm:w-[235px] shrink-0 cursor-pointer group"
            >
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-zinc-900/60 border border-white/15 shadow-xl shadow-black/50">
                <img
                  src={playlist.thumbnail}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.opacity = '0';
                  }}
                  alt={playlist.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />

                {/* Bottom-right video count pill */}
                <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-xl border border-white/15 text-white text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-md flex items-center gap-1 shadow-lg">
                  <ListVideo size={12} />
                  <span>{playlist.count}</span>
                </div>
              </div>

              <div className="mt-2 space-y-0.5 px-0.5">
                <h3 className="text-[14px] font-semibold text-white truncate group-hover:text-red-400 transition">
                  {playlist.title}
                </h3>
                <p className="text-[12px] text-zinc-400">
                  {playlist.count} {playlist.count === 1 ? 'video' : 'videos'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Downloads Section */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveModal('all-downloads')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <ArrowDownToLine size={19} className="text-red-500" />
            <h2 className="text-base font-bold text-white group-hover:text-red-400 transition">
              Downloads
            </h2>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('all-downloads')}
            aria-label="See all downloads"
            className="w-10 h-10 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition flex items-center justify-center cursor-pointer"
          >
            <ChevronRight size={19} />
          </button>
        </div>

        {/* Square Horizontal Shelf */}
        <div className="flex gap-3 overflow-x-auto hide-scrollbar pb-1">
          {downloadItems.map((item) => (
            <div
              key={item.id}
              onClick={() => onPlay(item)}
              className="w-[126px] sm:w-[140px] shrink-0 cursor-pointer group"
            >
              <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-zinc-900/60 border border-white/15 shadow-xl shadow-black/50">
                <img
                  src={item.cover || item.thumbnail}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.opacity = '0';
                  }}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />

                {/* Top-right checkmark circle badge */}
                <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-zinc-950/65 backdrop-blur-xl border border-white/25 flex items-center justify-center shadow-md">
                  <Check size={11} strokeWidth={3} className="text-white" />
                </span>
              </div>

              <div className="mt-2 space-y-0.5 px-0.5">
                <h3 className="text-[13px] font-semibold text-white truncate group-hover:text-red-400 transition">
                  {item.title}
                </h3>
                <p className="text-[11px] text-zinc-400 truncate">{item.category}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Selected Playlist Drawer Modal */}
      {selectedPlaylist && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedPlaylist(null)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[82vh] glass-panel rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">{selectedPlaylist.title}</h3>
                <p className="text-xs text-zinc-400">
                  {selectedPlaylist.count} {selectedPlaylist.count === 1 ? 'video' : 'videos'}
                  {selectedPlaylist.importedAt ? ` • Imported ${selectedPlaylist.importedAt}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {selectedPlaylist.isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      deleteCustomPlaylist(selectedPlaylist.id);
                      setSelectedPlaylist(null);
                    }}
                    aria-label="Delete playlist"
                    className="w-10 h-10 rounded-full glass-button text-zinc-300 hover:text-red-400 transition flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPlaylist(null)}
                  aria-label="Close playlist"
                  className="w-10 h-10 rounded-full glass-button text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-4 space-y-2.5">
              {selectedPlaylist.channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylist(null);
                    onPlay(ch);
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl glass-card glass-card-hover text-left cursor-pointer group"
                >
                  <img
                    src={ch.thumbnail || ch.cover}
                    alt={ch.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.opacity = '0';
                    }}
                    className="w-16 h-10 rounded-lg object-cover bg-zinc-950 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate group-hover:text-red-400">
                      {ch.title}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">{ch.category}</p>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-red-600/20 text-red-400 group-hover:bg-red-600 group-hover:text-white transition flex items-center justify-center shrink-0">
                    <Play size={12} fill="currentColor" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recap Modal */}
      {activeModal === 'recap' && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-md glass-panel rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ScallopedRecapBadge />
                <div>
                  <h3 className="text-base font-bold text-white">Flow Recap</h3>
                  <p className="text-xs text-zinc-400">Your monthly viewing overview</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close recap"
                className="w-10 h-10 rounded-full glass-button text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-2xl glass-card p-3.5">
                <p className="text-[11px] text-zinc-400">Available Playlists</p>
                <p className="text-xl font-black text-white mt-1">{displayPlaylists.length}</p>
              </div>
              <div className="rounded-2xl glass-card p-3.5">
                <p className="text-[11px] text-zinc-400">Saved Channels</p>
                <p className="text-xl font-black text-white mt-1">{downloadItems.length}</p>
              </div>
            </div>

            <div className="rounded-2xl glass-card p-3.5 flex items-center gap-3">
              <Sparkles size={18} className="text-red-400 shrink-0" />
              <p className="text-xs text-zinc-300 leading-relaxed">
                Top categories this month: Entertainment, Global News, and Cinema.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Notifications Modal */}
      {activeModal === 'notifications' && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-md glass-panel rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Notifications</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close notifications"
                className="w-10 h-10 rounded-full glass-button text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2.5 text-xs text-zinc-300">
              <div className="p-3.5 rounded-2xl glass-card flex items-center gap-3">
                <Tv size={16} className="text-red-400 shrink-0" />
                <span>Live TV failover routes are active across {ALL_CHANNELS.length} channels.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* All Playlists / All Downloads Modal */}
      {(activeModal === 'all-playlists' || activeModal === 'all-downloads') && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[82vh] glass-panel rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {activeModal === 'all-playlists' ? 'All Playlists' : 'All Downloads'}
              </h3>
              <div className="flex items-center gap-2">
                {activeModal === 'all-playlists' && (
                  <button
                    type="button"
                    onClick={() => setActiveModal('import')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus size={13} /> Import M3U
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Close modal"
                  className="w-10 h-10 rounded-full glass-button text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-4 space-y-2.5">
              {activeModal === 'all-playlists'
                ? displayPlaylists.map((playlist) => (
                    <button
                      key={playlist.id}
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        setSelectedPlaylist(playlist);
                      }}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl glass-card glass-card-hover text-left cursor-pointer"
                    >
                      <img
                        src={playlist.thumbnail}
                        alt={playlist.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.opacity = '0';
                        }}
                        className="w-20 h-12 rounded-lg object-cover bg-zinc-950 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{playlist.title}</p>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          {playlist.count} {playlist.count === 1 ? 'video' : 'videos'}
                        </p>
                      </div>
                      <ChevronRight size={16} className="text-zinc-400" />
                    </button>
                  ))
                : downloadItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onPlay(item);
                      }}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl glass-card glass-card-hover text-left cursor-pointer"
                    >
                      <img
                        src={item.cover || item.thumbnail}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.opacity = '0';
                        }}
                        className="w-12 h-12 rounded-xl object-cover bg-zinc-950 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                        <p className="text-xs text-zinc-400 truncate">{item.category}</p>
                      </div>
                      <span className="w-6 h-6 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
                        <Check size={11} strokeWidth={3} className="text-white" />
                      </span>
                    </button>
                  ))}
            </div>
          </div>
        </div>
      )}

      {/* Settings / Import M3U Modal */}
      {(activeModal === 'settings' || activeModal === 'import') && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85vh] glass-panel rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">
                  {activeModal === 'settings' ? 'Library Settings & M3U Import' : 'Import M3U / M3U8'}
                </h3>
                <p className="text-xs text-zinc-400">
                  Add custom IPTV playlists or stream URLs to your library
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close modal"
                className="w-10 h-10 rounded-full glass-button text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {activeModal === 'settings' && (
                <button
                  type="button"
                  onClick={() => setActiveModal('youtube-settings')}
                  className="w-full p-3.5 rounded-2xl glass-card glass-card-hover flex items-center justify-between gap-3 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3">
                    <span className="p-2 rounded-xl bg-red-600/20 border border-red-500/30 text-red-400">
                      <Server size={16} />
                    </span>
                    <div>
                      <div className="text-xs font-bold text-white">
                        YouTube API & Quota Settings
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Configure provider fallback, test connections & monitor quota
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-zinc-400" />
                </button>
              )}

              {statusMessage && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    statusMessage.type === 'success'
                      ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                      : 'bg-red-950/60 border border-red-500/40 text-red-300'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}

              <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                <button
                  type="button"
                  onClick={() => setImportTab('url')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    importTab === 'url' ? 'glass-pill-active text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Link size={13} /> URL / Stream
                </button>
                <button
                  type="button"
                  onClick={() => setImportTab('file')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    importTab === 'file' ? 'glass-pill-active text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Upload size={13} /> .M3U File
                </button>
                <button
                  type="button"
                  onClick={() => setImportTab('text')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    importTab === 'text' ? 'glass-pill-active text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <FileText size={13} /> Paste
                </button>
              </div>

              {importTab === 'url' && (
                <form onSubmit={handleImportUrl} className="space-y-3">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Playlist / Channel Name (Optional)"
                    className="w-full min-h-[42px] glass-input rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
                  />
                  <input
                    type="url"
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com/playlist.m3u8 or stream URL"
                    className="w-full min-h-[42px] glass-input rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[44px] px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus size={15} /> {isLoading ? 'Importing...' : 'Add to Library'}
                  </button>
                </form>
              )}

              {importTab === 'file' && (
                <div className="border-2 border-dashed border-white/15 hover:border-white/25 rounded-2xl p-6 text-center transition">
                  <Upload size={26} className="text-zinc-400 mx-auto mb-2" />
                  <p className="text-xs text-zinc-300 font-semibold">
                    Select an .m3u or .m3u8 playlist file
                  </p>
                  <label className="mt-3 min-h-[40px] inline-flex items-center px-4 py-2 glass-button text-white text-xs font-bold rounded-xl cursor-pointer transition">
                    Browse File
                    <input
                      type="file"
                      accept=".m3u,.m3u8,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {importTab === 'text' && (
                <form onSubmit={handlePasteSubmit} className="space-y-3">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Playlist Name"
                    className="w-full min-h-[42px] glass-input rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
                  />
                  <textarea
                    required
                    rows={4}
                    value={m3uTextInput}
                    onChange={(e) => setM3uTextInput(e.target.value)}
                    placeholder="#EXTM3U&#10;#EXTINF:-1 tvg-name=&quot;Channel 1&quot;,Channel 1&#10;https://stream.url/index.m3u8"
                    className="w-full glass-input rounded-xl p-3 text-xs font-mono text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-red-500 resize-none"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus size={15} /> Save Text Playlist
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {activeModal === 'youtube-settings' && (
        <YouTubeSettingsModal onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
};
