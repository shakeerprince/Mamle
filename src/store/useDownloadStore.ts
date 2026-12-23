import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import * as FileSystem from 'expo-file-system';
import { mmkvStorage } from './mmkvStorage';
import type { DownloadItem, Post, Stream, Episode } from '../types';

const DOWNLOADS_DIR = `${FileSystem.documentDirectory ?? ''}mamle-downloads/`;
const activeResumables = new Map<string, FileSystem.DownloadResumable>();

async function ensureDownloadsDir(): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  const info = await FileSystem.getInfoAsync(DOWNLOADS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(DOWNLOADS_DIR, { intermediates: true });
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
}

interface DownloadState {
  items: DownloadItem[];

  startDownload: (params: {
    post: Post;
    provider: string;
    stream: Stream;
    episode?: Episode;
  }) => Promise<void>;
  cancelDownload: (id: string) => Promise<void>;
  removeDownload: (id: string) => Promise<void>;
}

export const useDownloadStore = create<DownloadState>()(
  persist(
    (set, get) => ({
      items: [],

      startDownload: async ({ post, provider, stream, episode }) => {
        if (!FileSystem.documentDirectory) {
          throw new Error('Local file storage is unavailable on this device.');
        }

        await ensureDownloadsDir();

        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const extMatch = stream.url.match(/\.(mp4|mkv|webm)/i);
        const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.mp4';
        const baseName = sanitizeFilename(
          episode ? `${post.title}_${episode.title}` : post.title,
        );
        const filePath = `${DOWNLOADS_DIR}${baseName}_${id}${ext}`;

        const newItem: DownloadItem = {
          id,
          post,
          provider,
          episode,
          stream,
          status: 'downloading',
          progress: 0,
          filePath,
          startedAt: Date.now(),
        };

        set((state) => ({ items: [newItem, ...state.items] }));

        let lastPercent = -1;

        const downloadResumable = FileSystem.createDownloadResumable(
          stream.url,
          filePath,
          { headers: stream.headers },
          (progressData) => {
            const total = progressData.totalBytesExpectedToWrite;
            const written = progressData.totalBytesWritten;
            const percent =
              total > 0 ? Math.min(100, Math.round((written / total) * 100)) : 0;

            if (percent !== lastPercent) {
              lastPercent = percent;
              set((state) => ({
                items: state.items.map((item) =>
                  item.id === id
                    ? {
                        ...item,
                        progress: percent,
                        downloadedBytes: written,
                        totalBytes: total > 0 ? total : undefined,
                      }
                    : item,
                ),
              }));
            }
          },
        );

        activeResumables.set(id, downloadResumable);

        try {
          const result = await downloadResumable.downloadAsync();
          activeResumables.delete(id);

          if (result?.uri) {
            set((state) => ({
              items: state.items.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      status: 'completed',
                      progress: 100,
                      filePath: result.uri,
                      completedAt: Date.now(),
                    }
                  : item,
              ),
            }));
          } else {
            throw new Error('Download did not produce a file.');
          }
        } catch (error: any) {
          activeResumables.delete(id);
          // Don't overwrite if already removed/cancelled
          const stillExists = get().items.some((i) => i.id === id);
          if (stillExists) {
            set((state) => ({
              items: state.items.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      status: 'failed',
                      error: error?.message || 'Download failed',
                    }
                  : item,
              ),
            }));
          }
        }
      },

      cancelDownload: async (id) => {
        const resumable = activeResumables.get(id);
        if (resumable) {
          try {
            await resumable.pauseAsync();
          } catch {
            // ignore
          }
          activeResumables.delete(id);
        }
        await get().removeDownload(id);
      },

      removeDownload: async (id) => {
        const target = get().items.find((i) => i.id === id);
        if (target?.filePath) {
          try {
            await FileSystem.deleteAsync(target.filePath, { idempotent: true });
          } catch {
            // ignore
          }
        }
        set((state) => ({
          items: state.items.filter((i) => i.id !== id),
        }));
      },
    }),
    {
      name: 'mamle-downloads',
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);
