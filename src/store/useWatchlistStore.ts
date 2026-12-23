import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { mmkvStorage } from './mmkvStorage';
import type { WatchlistItem, Post, MediaInfo } from '../types';

interface WatchlistState {
  items: WatchlistItem[];
  addToWatchlist: (post: Post, provider: string, mediaInfo?: MediaInfo) => void;
  removeFromWatchlist: (link: string) => void;
  isInWatchlist: (link: string) => boolean;
  clearWatchlist: () => void;
}

export const useWatchlistStore = create<WatchlistState>()(
  persist(
    (set, get) => ({
      items: [],

      addToWatchlist: (post, provider, mediaInfo) =>
        set((state) => {
          // Don't add duplicates
          if (state.items.some((i) => i.post.link === post.link)) {
            return state;
          }
          return {
            items: [
              {
                post,
                mediaInfo,
                addedAt: Date.now(),
                provider,
              },
              ...state.items,
            ],
          };
        }),

      removeFromWatchlist: (link) =>
        set((state) => ({
          items: state.items.filter((i) => i.post.link !== link),
        })),

      isInWatchlist: (link) =>
        get().items.some((i) => i.post.link === link),

      clearWatchlist: () => set({ items: [] }),
    }),
    {
      name: 'mamle-watchlist',
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);
