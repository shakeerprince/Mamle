import { useProviderStore } from '../../store/useProviderStore';
import sandboxRuntime, {
  type VegaModulesBundle,
} from './SandboxRuntime';
import localExtensions from './localExtensions.json';
import type { ProviderManifest } from '../../types';

export interface LocalBundle {
  manifest: ProviderManifest;
  script?: string;
  modules?: VegaModulesBundle;
}

/**
 * Hydrates all installed providers into SandboxRuntime and bumps runtimeVersion.
 * Local bundled providers always load cleanly from the bundled JSON so app
 * upgrades automatically update built-in extensions.
 */
export async function hydrateInstalledProviders(): Promise<void> {
  const {
    repos,
    providers,
    addRepo,
    installProvider,
    uninstallProvider,
    bumpRuntimeVersion,
  } = useProviderStore.getState();

  if (providers.length === 0) return;

  const localMap = new Map<string, LocalBundle>(
    (localExtensions as LocalBundle[]).map((b) => [b.manifest.value, b]),
  );

  // Prune any persisted local providers that were removed from localExtensions.json
  for (const repo of repos) {
    if (repo.sourceType === 'local' || repo.url === 'local://bundled') {
      const stale = providers.filter(
        (p) => p.repoId === repo.id && !localMap.has(p.value),
      );
      const updated = providers.filter(
        p => p.repoId === repo.id && localMap.has(p.value) &&
          localMap.get(p.value)?.manifest.version !== p.version,
      );
      if (stale.length || updated.length) {
        for (const p of updated) {
          installProvider(repo.id, localMap.get(p.value)!.manifest, p.enabled);
        }
        for (const p of stale) {
          await sandboxRuntime.unloadProvider(p.id);
          uninstallProvider(p.id);
        }
        addRepo({
          ...repo,
          providers: Array.from(localMap.values()).map((b) => b.manifest),
        });
      }
    }
  }

  const activeList = useProviderStore.getState().providers;

  await Promise.all(
    activeList.map(async (provider) => {
      try {
        const repo = repos.find((r) => r.id === provider.repoId);
        if (!repo) return;

        if (repo.sourceType === 'local' || repo.url === 'local://bundled') {
          const localBundle = localMap.get(provider.value);
          if (localBundle) {
            if (localBundle.modules) {
              await sandboxRuntime.loadProviderFromVegaModules(
                localBundle.modules,
                localBundle.manifest,
                provider.id,
              );
              return;
            }
            if (localBundle.script) {
              await sandboxRuntime.loadProviderFromScript(
                localBundle.script,
                localBundle.manifest,
                provider.id,
              );
              return;
            }
          }
        }

        const manifest = repo.providers.find(
          (m) => m.value === provider.value,
        );
        await sandboxRuntime.hydrateProvider(provider, repo.url, manifest);
      } catch (error: any) {
        console.warn(
          `[Mamle] Failed to hydrate ${provider.name}:`,
          error?.message || error,
        );
      }
    }),
  );

  bumpRuntimeVersion();
}
