/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Search, X } from 'lucide-react';
import { VideoItem, NavTab } from './types';
import { HomeScreen } from './components/HomeScreen';
import { LiveChannelsView } from './components/LiveChannelsView';
import { ShortsView } from './components/ShortsView';
import { SearchView } from './components/SearchView';
import { PlaylistsView } from './components/PlaylistsView';
import { BottomNavBar } from './components/BottomNavBar';
import { PlayerModal } from './components/PlayerModal';
import { getCustomPlaylists } from './utils/playlistParser';

const TAB_ORDER: Record<NavTab, number> = {
  home: 0,
  live: 1,
  shorts: 2,
  playlists: 3,
  search: 4
};

interface TransitionMeta {
  direction: number;
  isSearch: boolean;
}

const tabVariants = {
  enter: ({ direction, isSearch }: TransitionMeta) =>
    isSearch
      ? { opacity: 0, y: -14, scale: 0.985 }
      : { opacity: 0, x: direction * 28 },
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1] as const
    }
  },
  exit: ({ direction, isSearch }: TransitionMeta) =>
    isSearch
      ? {
          opacity: 0,
          y: -10,
          scale: 0.985,
          transition: { duration: 0.16, ease: [0.4, 0, 1, 1] as const }
        }
      : {
          opacity: 0,
          x: direction * -28,
          transition: { duration: 0.16, ease: [0.4, 0, 1, 1] as const }
        }
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [lastNonSearchTab, setLastNonSearchTab] = useState<NavTab>('home');
  const [transitionMeta, setTransitionMeta] = useState<TransitionMeta>({
    direction: 1,
    isSearch: false
  });
  const [playingVideo, setPlayingVideo] = useState<VideoItem | null>(null);
  const [customPlaylistsCount, setCustomPlaylistsCount] = useState<number>(0);

  const handleTabChange = (nextTab: NavTab) => {
    if (nextTab === activeTab) return;

    const isSearch = nextTab === 'search' || activeTab === 'search';
    const prevOrder = TAB_ORDER[activeTab === 'search' ? lastNonSearchTab : activeTab];
    const nextOrder = TAB_ORDER[nextTab === 'search' ? lastNonSearchTab : nextTab];
    const direction = nextOrder >= prevOrder ? 1 : -1;

    setTransitionMeta({ direction, isSearch });

    if (nextTab !== 'search') {
      setLastNonSearchTab(nextTab);
    }
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleToggleSearch = () => {
    if (activeTab === 'search') {
      setTransitionMeta({ direction: -1, isSearch: true });
      setActiveTab(lastNonSearchTab);
    } else {
      setLastNonSearchTab(activeTab);
      setTransitionMeta({ direction: 1, isSearch: true });
      setActiveTab('search');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    const updateCount = () => {
      setCustomPlaylistsCount(getCustomPlaylists().length);
    };
    updateCount();
    window.addEventListener('cinepaz_custom_playlists_updated', updateCount);
    return () => {
      window.removeEventListener('cinepaz_custom_playlists_updated', updateCount);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-red-500/30 relative overflow-x-hidden">
        {/* Ambient background light gradients for authentic frosted glass refraction */}
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-32 -right-32 w-[580px] h-[580px] bg-red-600/[0.11] rounded-full blur-[140px]" />
          <div className="absolute top-1/3 -left-32 w-[520px] h-[520px] bg-zinc-600/[0.12] rounded-full blur-[120px]" />
          <div className="absolute bottom-10 right-1/4 w-[480px] h-[480px] bg-red-800/[0.11] rounded-full blur-[130px]" />
        </div>

        {/* Global Top Header */}
        <header className="fixed top-0 left-0 right-0 z-40 h-14 glass-nav border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleTabChange('home')}
            className="flex items-center gap-2.5 cursor-pointer text-left min-h-[44px] pr-2 whitespace-nowrap shrink-0"
            aria-label="CinePaz Home"
          >
            <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
              {/* Glowing background aura */}
              <div className="absolute inset-0 bg-red-600/25 rounded-full blur-md" />
              
              {/* Custom SVG Logo */}
              <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className="relative w-full h-full drop-shadow-lg">
                {/* Background Plate */}
                <rect x="4" y="8" width="22" height="22" rx="6" fill="url(#grad1)" />
                {/* Foreground Plate */}
                <rect x="10" y="4" width="22" height="22" rx="6" fill="url(#grad2)" fillOpacity="0.95" style={{ mixBlendMode: 'screen' }} />
                {/* White Play Button */}
                <path d="M16 11.5L25 16.5L16 21.5V11.5Z" fill="white" />
                
                <defs>
                  <linearGradient id="grad1" x1="4" y1="8" x2="26" y2="30" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#991B1B" />
                    <stop offset="1" stopColor="#450A0A" />
                  </linearGradient>
                  <linearGradient id="grad2" x1="10" y1="4" x2="32" y2="26" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#EF4444" />
                    <stop offset="1" stopColor="#991B1B" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <span className="text-xl font-extrabold tracking-tight text-white font-display">
              CINE<span className="text-transparent bg-clip-text bg-gradient-to-b from-red-400 to-red-600">PAZ</span>
            </span>
          </button>

          {/* Upper Right Search Button */}
          <motion.button
            id="header-search-btn"
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={handleToggleSearch}
            title={activeTab === 'search' ? 'Close Search' : 'Search channels & YouTube'}
            aria-label={activeTab === 'search' ? 'Close Search' : 'Search channels & YouTube'}
            aria-pressed={activeTab === 'search'}
            className={`w-11 h-11 rounded-full transition-colors duration-200 cursor-pointer flex items-center justify-center shrink-0 ${
              activeTab === 'search'
                ? 'glass-pill-active text-white'
                : 'glass-button text-zinc-200 hover:text-white'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === 'search' ? (
                <motion.span
                  key="icon-close"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center justify-center"
                >
                  <X size={18} />
                </motion.span>
              ) : (
                <motion.span
                  key="icon-search"
                  initial={{ scale: 0.75, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.75, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center justify-center"
                >
                  <Search size={18} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </header>

        {/* Main Content Area based on Active Tab */}
        <main className="relative z-10 pt-14 overflow-x-hidden">
          <AnimatePresence mode="wait" custom={transitionMeta} initial={false}>
            {activeTab === 'home' && (
              <motion.div
                key="tab-home"
                custom={transitionMeta}
                variants={tabVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="will-change-transform"
              >
                <HomeScreen
                  onPlay={(v) => setPlayingVideo(v)}
                  searchQuery=""
                  setSearchQuery={() => {}}
                />
              </motion.div>
            )}

            {activeTab === 'live' && (
              <motion.div
                key="tab-live"
                custom={transitionMeta}
                variants={tabVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="will-change-transform"
              >
                <LiveChannelsView onPlay={(v) => setPlayingVideo(v)} />
              </motion.div>
            )}

            {activeTab === 'shorts' && (
              <motion.div
                key="tab-shorts"
                custom={transitionMeta}
                variants={tabVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="will-change-transform"
              >
                <ShortsView onPlay={(v) => setPlayingVideo(v)} />
              </motion.div>
            )}

            {activeTab === 'search' && (
              <motion.div
                key="tab-search"
                custom={transitionMeta}
                variants={tabVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="will-change-transform"
              >
                <SearchView onPlay={(v) => setPlayingVideo(v)} />
              </motion.div>
            )}

            {activeTab === 'playlists' && (
              <motion.div
                key="tab-playlists"
                custom={transitionMeta}
                variants={tabVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="will-change-transform"
              >
                <PlaylistsView onPlay={(v) => setPlayingVideo(v)} />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Persistent Bottom Navigation Bar */}
        <BottomNavBar
          activeTab={activeTab}
          onChangeTab={handleTabChange}
          customCount={customPlaylistsCount}
        />

        {/* Full-Screen Stream Player Modal */}
        <AnimatePresence>
          {playingVideo && (
            <PlayerModal
              key="player"
              video={playingVideo}
              onClose={() => setPlayingVideo(null)}
              onSelectVideo={(v) => setPlayingVideo(v)}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
