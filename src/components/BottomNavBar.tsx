import React from 'react';
import { Home, Tv, Flame, ListPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { NavTab } from '../types';

interface BottomNavBarProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  customCount?: number;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onChangeTab,
  customCount = 0
}) => {
  const tabs: { id: NavTab; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; badge?: number }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'live', label: 'Live TV', icon: Tv },
    { id: 'shorts', label: 'Shorts', icon: Flame },
    { id: 'playlists', label: 'Library', icon: ListPlus, badge: customCount > 0 ? customCount : undefined }
  ];

  return (
    <nav
      id="bottom-nav-bar"
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 glass-nav border-t border-white/10 px-2 sm:px-6 pt-1 pb-[max(0.3rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-md sm:max-w-lg mx-auto grid grid-cols-4 gap-1.5 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <motion.button
              key={tab.id}
              id={`nav-tab-${tab.id}`}
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onChangeTab(tab.id)}
              className={`relative flex flex-col items-center justify-center min-h-[46px] py-1 px-2 rounded-xl transition-colors duration-200 cursor-pointer select-none group ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              {/* Active Tab Ambient Pill */}
              {isActive && (
                <motion.div
                  layoutId="bottom-nav-active-indicator"
                  className="absolute inset-0 bg-gradient-to-b from-red-500/22 to-red-600/8 backdrop-blur-xl rounded-xl border border-red-500/38 shadow-[0_0_18px_rgba(239,68,68,0.24),inset_0_1px_0_rgba(255,255,255,0.18)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                />
              )}

              {/* Icon Container with Badge */}
              <div className="relative flex items-center justify-center">
                <Icon
                  size={19}
                  className={`transition-transform duration-200 z-10 ${
                    isActive ? 'scale-105 text-red-400' : 'group-hover:scale-105'
                  }`}
                />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="absolute -top-1 -right-2.5 min-w-[15px] h-[15px] px-1 bg-red-600 text-white text-[9px] font-bold tabular-nums rounded-full flex items-center justify-center z-20 shadow-md">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </div>

              {/* Text Label */}
              <span
                className={`text-[10px] tracking-tight mt-0.5 whitespace-nowrap z-10 transition-colors duration-200 ${
                  isActive ? 'font-bold text-white' : 'font-medium text-zinc-400 group-hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};
