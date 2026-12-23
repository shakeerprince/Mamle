import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { mmkvStorage } from './mmkvStorage';
import type { WatchHistoryItem, Post, MediaInfo, Episode } from '../types';

const MAX_HISTORY_ITEMS = 200;

interface HistoryState {
  items: WatchHistoryItem[];

  addOrUpdate: (params: {
    post: Post;
    provider: string;
    position: number;
    duration: number;
    mediaInfo?: MediaInfo;
    episode?: Episode;
  }) => void;

  getResumePosition: (link: string, episodeLink?: string) => number;
  removeItem: (link: string) => void;
  clearHistory: () => void;
  getContinueWatching: () => WatchHistoryItem[];
}

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set, get) => ({
      items: [],

      addOrUpdate: ({ post, provider, position, duration, mediaInfo, episode }) =>
        set((state) => {
          const key = episode ? `${post.link}::${episode.link}` : post.link;
          const existing = state.items.filter(
            (i) =>
              (i.episode
                ? `${i.post.link}::${i.episode.link}`
                : i.post.link) !== key,
          );
          const updated: WatchHistoryItem = {
            post,
            mediaInfo,
            episode,
            position,
            duration,
            watchedAt: Date.now(),
            provider,
          };
          const items = [updated, ...existing].slice(0, MAX_HISTORY_ITEMS);
          return { items };
        }),

      getResumePosition: (link, episodeLink) => {
        const key = episodeLink ? `${link}::${episodeLink}` : link;
        const item = get().items.find(
          (i) =>
            (i.episode
              ? `${i.post.link}::${i.episode.link}`
              : i.post.link) === key,
        );
        if (!item) return 0;
        // Don't resume if watched > 95%
        if (item.duration > 0 && item.position / item.duration > 0.95) return 0;
        return item.position;
      },

      removeItem: (link) =>
        set((state) => ({
          items: state.items.filter((i) => i.post.link !== link),
        })),

      clearHistory: () => set({ items: [] }),

      getContinueWatching: () =>
        get().items.filter((i) => {
          if (i.duration <= 0) return false;
          const progress = i.position / i.duration;
          return progress > 0.05 && progress < 0.95;
        }),
    }),
    {
      name: 'mamle-history',
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);
