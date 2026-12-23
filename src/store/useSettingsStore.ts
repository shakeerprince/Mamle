import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { mmkvStorage } from './mmkvStorage';

interface SettingsState {
  // Appearance
  theme: 'dark' | 'amoled';

  // Player
  defaultQuality: 'auto' | '360p' | '480p' | '720p' | '1080p' | '4K';
  autoPlay: boolean;
  externalPlayer: 'none' | 'vlc' | 'mx';

  // General
  showAdultContent: boolean;

  // Actions
  setTheme: (theme: 'dark' | 'amoled') => void;
  setDefaultQuality: (quality: SettingsState['defaultQuality']) => void;
  setAutoPlay: (autoPlay: boolean) => void;
  setExternalPlayer: (player: SettingsState['externalPlayer']) => void;
  setShowAdultContent: (show: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      defaultQuality: 'auto',
      autoPlay: true,
      externalPlayer: 'none',
      showAdultContent: false,

      setTheme: (theme) => set({ theme }),
      setDefaultQuality: (defaultQuality) => set({ defaultQuality }),
      setAutoPlay: (autoPlay) => set({ autoPlay }),
      setExternalPlayer: (externalPlayer) => set({ externalPlayer }),
      setShowAdultContent: (show) => set({ showAdultContent: show }),
    }),
    {
      name: 'mamle-settings',
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);
