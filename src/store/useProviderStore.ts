import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { mmkvStorage } from './mmkvStorage';
import type {
  ProviderRepo,
  InstalledProvider,
  ProviderManifest,
} from '../types';

interface ProviderState {
  repos: ProviderRepo[];
  providers: InstalledProvider[];
  activeProviderId: string | null;
  /** Incrementing counter that notifies screens whenever sandbox providers load/change */
  runtimeVersion: number;

  addRepo: (repo: ProviderRepo) => void;
  removeRepo: (repoId: string) => void;
  setProviders: (
    repoId: string,
    manifests: ProviderManifest[],
    forceEnable?: boolean,
  ) => void;
  installProvider: (
    repoId: string,
    manifest: ProviderManifest,
    enable?: boolean,
  ) => void;
  uninstallProvider: (providerId: string) => void;
  toggleProvider: (providerId: string) => void;
  setActiveProvider: (providerId: string | null) => void;
  bumpRuntimeVersion: () => void;
  getEnabledProviders: () => InstalledProvider[];
}

function toInstalledProvider(
  repoId: string,
  m: ProviderManifest,
  enabled: boolean,
): InstalledProvider {
  return {
    id: `${repoId}/${m.value}`,
    repoId,
    value: m.value,
    name: m.name || m.display_name || m.value,
    icon: m.icon || '',
    version: String(m.version || '1.0'),
    description: m.description,
    language: m.language,
    enabled,
    moduleFormat:
      m.moduleFormat || (m.display_name ? 'vega' : 'single'),
    path: m.path,
  };
}

export const useProviderStore = create<ProviderState>()(
  persist(
    (set, get) => ({
      repos: [],
      providers: [],
      activeProviderId: null,
      runtimeVersion: 0,

      addRepo: (repo) =>
        set((state) => ({
          repos: [...state.repos.filter((r) => r.id !== repo.id), repo],
        })),

      removeRepo: (repoId) =>
        set((state) => ({
          repos: state.repos.filter((r) => r.id !== repoId),
          providers: state.providers.filter((p) => p.repoId !== repoId),
          activeProviderId:
            state.activeProviderId?.startsWith(`${repoId}/`)
              ? null
              : state.activeProviderId,
          runtimeVersion: state.runtimeVersion + 1,
        })),

      setProviders: (repoId, manifests, forceEnable = false) =>
        set((state) => {
          const existing = state.providers.filter((p) => p.repoId !== repoId);
          const newProviders: InstalledProvider[] = manifests.map((m) => {
            const id = `${repoId}/${m.value}`;
            const prev = state.providers.find((p) => p.id === id);
            const enabled = forceEnable
              ? true
              : (prev?.enabled ?? !m.disabled);
            return toInstalledProvider(repoId, m, enabled);
          });
          return {
            providers: [...existing, ...newProviders],
            runtimeVersion: state.runtimeVersion + 1,
          };
        }),

      installProvider: (repoId, manifest, enable = true) =>
        set((state) => {
          const id = `${repoId}/${manifest.value}`;
          const nextItem = toInstalledProvider(repoId, manifest, enable);
          const filtered = state.providers.filter((p) => p.id !== id);
          return {
            providers: [...filtered, nextItem],
            runtimeVersion: state.runtimeVersion + 1,
          };
        }),

      uninstallProvider: (providerId) =>
        set((state) => ({
          providers: state.providers.filter((p) => p.id !== providerId),
          activeProviderId:
            state.activeProviderId === providerId
              ? null
              : state.activeProviderId,
          runtimeVersion: state.runtimeVersion + 1,
        })),

      toggleProvider: (providerId) =>
        set((state) => ({
          activeProviderId: state.activeProviderId === providerId ? null : state.activeProviderId,
          providers: state.providers.map((p) =>
            p.id === providerId ? { ...p, enabled: !p.enabled } : p,
          ),
          runtimeVersion: state.runtimeVersion + 1,
        })),

      setActiveProvider: (providerId) =>
        set({ activeProviderId: providerId }),

      bumpRuntimeVersion: () =>
        set((state) => ({ runtimeVersion: state.runtimeVersion + 1 })),

      getEnabledProviders: () => get().providers.filter((p) => p.enabled),
    }),
    {
      name: 'mamle-providers',
      storage: createJSONStorage(() => mmkvStorage),
      partialize: (state) => ({
        repos: state.repos,
        providers: state.providers.map(({ script, ...rest }) => rest),
        activeProviderId: state.activeProviderId,
      }),
    },
  ),
);
