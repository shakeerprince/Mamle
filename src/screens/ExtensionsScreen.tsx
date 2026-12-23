import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Switch,
  Alert,
  StatusBar,
  Image,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useProviderStore } from '../store/useProviderStore';
import { useSettingsStore } from '../store/useSettingsStore';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import localExtensions from '../lib/sandbox/localExtensions.json';
import type { LocalBundle } from '../lib/sandbox/hydrateProviders';
import { EmptyState } from '../components/common';
import type {
  InstalledProvider,
  ProviderManifest,
  ProviderRepo,
  RootStackParamList,
} from '../types';

const LOCAL_REPO_ID = 'local/mamle-custom';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface TestResult {
  status: 'testing' | 'ok' | 'error';
  message: string;
}

export default function ExtensionsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const {
    repos,
    providers,
    addRepo,
    removeRepo,
    setProviders,
    installProvider,
    uninstallProvider,
    toggleProvider,
    bumpRuntimeVersion,
  } = useProviderStore();
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  const [repoInput, setRepoInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [loadingProviders, setLoadingProviders] = useState<Set<string>>(
    new Set(),
  );
  const [repoSearch, setRepoSearch] = useState<Record<string, string>>({});
  const [testResults, setTestResults] = useState<Record<string, TestResult>>(
    {},
  );

  const localBundles = localExtensions as LocalBundle[];
  const activeProviders = providers.filter(
    (p) => p.enabled && sandboxRuntime.getProvider(p.id),
  );

  const allLocalInstalled =
    localBundles.length > 0 &&
    localBundles.every((b) =>
      providers.some((p) => p.id === `${LOCAL_REPO_ID}/${b.manifest.value}`),
    );

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'Home' });
    }
  }, [navigation]);

  const goHome = useCallback(() => {
    navigation.navigate('MainTabs', { screen: 'Home' });
  }, [navigation]);

  const loadLocalBundle = useCallback(
    async (bundle: LocalBundle, providerId: string) => {
      if (bundle.modules) {
        return sandboxRuntime.loadProviderFromVegaModules(
          bundle.modules,
          bundle.manifest,
          providerId,
        );
      }
      if (bundle.script) {
        return sandboxRuntime.loadProviderFromScript(
          bundle.script,
          bundle.manifest,
          providerId,
        );
      }
      throw new Error(`Bundle "${bundle.manifest.name}" has no executable code.`);
    },
    [],
  );

  const ensureLocalRepoRecord = useCallback(() => {
    const manifests = localBundles.map((b) => b.manifest);
    const repo: ProviderRepo = {
      id: LOCAL_REPO_ID,
      url: 'local://bundled',
      name: 'Bundled Extensions',
      providers: manifests,
      addedAt: Date.now(),
      sourceType: 'local',
      repoFormat: 'vega',
    };
    addRepo(repo);
    return manifests;
  }, [addRepo, localBundles]);

  // Install/Reinstall a single bundled extension
  const handleInstallSingleLocal = useCallback(
    async (bundle: LocalBundle) => {
      const providerId = `${LOCAL_REPO_ID}/${bundle.manifest.value}`;
      const displayName = bundle.manifest.display_name || bundle.manifest.name;
      setLoadingProviders((prev) => new Set(prev).add(providerId));
      setStatusBanner(null);

      try {
        ensureLocalRepoRecord();
        await loadLocalBundle(bundle, providerId);
        installProvider(LOCAL_REPO_ID, bundle.manifest, true);
        bumpRuntimeVersion();

        setStatusBanner({
          type: 'success',
          message: `${displayName} installed and active.`,
        });
      } catch (error: any) {
        const msg = error?.message || `Failed to load ${displayName}.`;
        setStatusBanner({ type: 'error', message: msg });
        Alert.alert('Install Failed', msg);
      }

      setLoadingProviders((prev) => {
        const next = new Set(prev);
        next.delete(providerId);
        return next;
      });
    },
    [bumpRuntimeVersion, ensureLocalRepoRecord, installProvider, loadLocalBundle],
  );

  // Install or reinstall the bundled extensions.
  const handleInstallAllLocal = useCallback(async () => {
    if (localBundles.length === 0) return;

    setLoading(true);
    setStatusBanner(null);

    const succeeded: ProviderManifest[] = [];
    const failures: string[] = [];

    try {
      ensureLocalRepoRecord();
      for (const bundle of localBundles) {
        const providerId = `${LOCAL_REPO_ID}/${bundle.manifest.value}`;
        try {
          await loadLocalBundle(bundle, providerId);
          succeeded.push(bundle.manifest);
        } catch (err: any) {
          failures.push(
            `${bundle.manifest.display_name || bundle.manifest.name}: ${
              err?.message || 'failed'
            }`,
          );
        }
      }

      if (succeeded.length > 0) {
        setProviders(LOCAL_REPO_ID, succeeded, true);
        bumpRuntimeVersion();

        const names = succeeded
          .map((m) => m.display_name || m.name)
          .join(', ');
        const msg =
          failures.length > 0
            ? `Loaded ${succeeded.length}/${localBundles.length}: ${names}. Failed: ${failures.join('; ')}`
            : `${names} are now active!`;

        setStatusBanner({
          type: failures.length > 0 ? 'error' : 'success',
          message: msg,
        });

        Alert.alert(
          'Extensions Ready',
          `${names} installed and active. Open Home to browse and play content.`,
          [
            { text: 'Stay Here', style: 'cancel' },
            { text: 'Go to Home', onPress: goHome },
          ],
        );
      } else {
        const errMsg = failures[0] || 'Could not load bundled extensions.';
        setStatusBanner({ type: 'error', message: errMsg });
        Alert.alert('Install Failed', errMsg);
      }
    } catch (error: any) {
      const msg = error?.message || 'Could not load extension bundles.';
      setStatusBanner({ type: 'error', message: msg });
      Alert.alert('Install Failed', msg);
    }

    setLoading(false);
  }, [
    bumpRuntimeVersion,
    ensureLocalRepoRecord,
    goHome,
    loadLocalBundle,
    localBundles,
    setProviders,
  ]);

  // Fetch & store manifest.json only (CloudStream/Vega style — install on demand)
  const handleAddRepo = useCallback(
    async (overrideInput?: string) => {
      const input = (overrideInput ?? repoInput).trim();
      if (!input) return;

      let repoUrl = input;
      if (
        !input.startsWith('http://') &&
        !input.startsWith('https://') &&
        !input.includes('github.com')
      ) {
        if (!input.includes('/')) {
          repoUrl = `https://github.com/${input}/mamle-providers`;
        } else {
          repoUrl = `https://github.com/${input}`;
        }
      }

      const ghMatch = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
      const repoId = ghMatch
        ? `${ghMatch[1]}/${ghMatch[2]}`
        : repoUrl.replace(/^https?:\/\//, '').replace(/\/manifest\.json$/, '');

      const existingRepo = repos.find(
        (r) => r.id.toLowerCase() === repoId.toLowerCase(),
      );

      setLoading(true);
      setStatusBanner(null);

      try {
        const { manifests, resolvedBaseUrl } =
          await sandboxRuntime.fetchManifest(repoUrl);

        const isVega = manifests.some(
          (m) => Boolean(m.display_name) || m.moduleFormat === 'vega',
        );

        const repo: ProviderRepo = {
          id: existingRepo?.id || repoId,
          url: resolvedBaseUrl,
          name: ghMatch ? ghMatch[2] : repoId,
          providers: manifests,
          addedAt: existingRepo?.addedAt || Date.now(),
          sourceType: ghMatch ? 'github' : 'url',
          repoFormat: isVega ? 'vega' : 'single',
        };

        addRepo(repo);
        if (!overrideInput) {
          setRepoInput('');
        }

        const activeManifestCount = manifests.filter((m) => !m.disabled).length;
        setStatusBanner({
          type: 'success',
          message: `${repo.name} catalog loaded (${activeManifestCount} providers). Tap Install on any extension below.`,
        });
      } catch (error: any) {
        const msg = error?.message || 'Could not fetch manifest.json';
        setStatusBanner({ type: 'error', message: msg });
        Alert.alert(
          'Failed to Add Repository',
          `Could not fetch manifest.json from repository.\n\n${msg}`,
        );
      }

      setLoading(false);
    },
    [addRepo, repoInput, repos],
  );

  // Install a specific provider from a remote repository catalog
  const handleInstallRepoProvider = useCallback(
    async (repo: ProviderRepo, manifest: ProviderManifest) => {
      const providerId = `${repo.id}/${manifest.value}`;
      const displayName = manifest.display_name || manifest.name;
      setLoadingProviders((prev) => new Set(prev).add(providerId));
      setStatusBanner(null);

      try {
        await sandboxRuntime.loadProvider(repo.url, manifest, providerId, true);
        installProvider(repo.id, manifest, true);
        bumpRuntimeVersion();

        setStatusBanner({
          type: 'success',
          message: `${displayName} installed & ready.`,
        });
      } catch (error: any) {
        const msg = error?.message || `Failed to load ${displayName}`;
        setStatusBanner({ type: 'error', message: msg });
        Alert.alert('Extension Load Error', msg);
      }

      setLoadingProviders((prev) => {
        const next = new Set(prev);
        next.delete(providerId);
        return next;
      });
    },
    [bumpRuntimeVersion, installProvider],
  );

  const handleUninstallProvider = useCallback(
    async (provider: InstalledProvider) => {
      await sandboxRuntime.unloadProvider(provider.id);
      uninstallProvider(provider.id);
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[provider.id];
        return next;
      });
      setStatusBanner({
        type: 'success',
        message: `${provider.name} uninstalled.`,
      });
    },
    [uninstallProvider],
  );

  const handleRefreshRepo = async (repo: ProviderRepo) => {
    if (repo.sourceType === 'local' || repo.url === 'local://bundled') {
      await handleInstallAllLocal();
      return;
    }

    setLoading(true);
    setStatusBanner(null);
    try {
      const { manifests, resolvedBaseUrl } =
        await sandboxRuntime.fetchManifest(repo.url);

      // Reload any already-installed providers in this repo
      const installedInRepo = providers.filter((p) => p.repoId === repo.id);
      for (const inst of installedInRepo) {
        const updatedManifest = manifests.find((m) => m.value === inst.value);
        if (updatedManifest) {
          try {
            await sandboxRuntime.loadProvider(
              resolvedBaseUrl,
              updatedManifest,
              inst.id,
              true,
            );
          } catch (err: any) {
            console.warn(`Refresh ${inst.name} failed:`, err?.message);
          }
        }
      }

      addRepo({ ...repo, url: resolvedBaseUrl, providers: manifests });
      bumpRuntimeVersion();
      setStatusBanner({
        type: 'success',
        message: `${repo.name} manifest refreshed (${manifests.length} extensions).`,
      });
    } catch (error: any) {
      const msg = error?.message || 'Update failed';
      setStatusBanner({ type: 'error', message: msg });
      Alert.alert('Update Failed', msg);
    }
    setLoading(false);
  };

  const handleReloadSingleProvider = useCallback(
    async (repo: ProviderRepo, provider: InstalledProvider) => {
      setLoadingProviders((prev) => new Set(prev).add(provider.id));
      try {
        if (repo.sourceType === 'local' || repo.url === 'local://bundled') {
          const bundle = localBundles.find(
            (b) => b.manifest.value === provider.value,
          );
          if (bundle) {
            await loadLocalBundle(bundle, provider.id);
          }
        } else {
          const manifest = repo.providers.find(
            (m) => m.value === provider.value,
          );
          if (manifest) {
            await sandboxRuntime.loadProvider(
              repo.url,
              manifest,
              provider.id,
              true,
            );
          }
        }
        bumpRuntimeVersion();
        setStatusBanner({
          type: 'success',
          message: `${provider.name} reloaded cleanly.`,
        });
      } catch (error: any) {
        setStatusBanner({
          type: 'error',
          message: error?.message || 'Reload failed',
        });
      }
      setLoadingProviders((prev) => {
        const next = new Set(prev);
        next.delete(provider.id);
        return next;
      });
    },
    [bumpRuntimeVersion, loadLocalBundle, localBundles],
  );

  // The bundled provider also checks one title and a bounded media sample.
  const handleTestProvider = useCallback(
    async (repo: ProviderRepo, provider: InstalledProvider) => {
      setTestResults((prev) => ({
        ...prev,
        [provider.id]: { status: 'testing', message: 'Fetching sample feed...' },
      }));

      try {
        let loaded = sandboxRuntime.getProvider(provider.id);
        if (!loaded) {
          if (repo.sourceType === 'local' || repo.url === 'local://bundled') {
            const bundle = localBundles.find(
              (b) => b.manifest.value === provider.value,
            );
            if (bundle) {
              loaded = await loadLocalBundle(bundle, provider.id);
            }
          } else {
            const manifest = repo.providers.find(
              (m) => m.value === provider.value,
            );
            if (manifest) {
              loaded = await sandboxRuntime.loadProvider(
                repo.url,
                manifest,
                provider.id,
                false,
              );
            }
          }
          bumpRuntimeVersion();
        }

        if (!loaded) {
          throw new Error(
            sandboxRuntime.getProviderError(provider.id) ||
              'Failed to initialize runtime',
          );
        }

        const firstFilter = loaded.catalog[0]?.filter ?? '';
        const posts = await loaded.getPosts(firstFilter, 1);

        if (posts.length === 0) {
          setTestResults((prev) => ({
            ...prev,
            [provider.id]: {
              status: 'error',
              message: 'Returned 0 posts (site may be empty or blocked).',
            },
          }));
        } else if (provider.value === 'filmy4wap' &&
                   (repo.sourceType === 'local' || repo.url === 'local://bundled')) {
          const host = new URL(posts[0].link).hostname;
          const feed = `${host} · ${posts.length} titles`;
          setTestResults(prev => ({
            ...prev,
            [provider.id]: { status: 'testing', message: feed + ' · Checking first title…' },
          }));
          try {
            const info = await loaded.getMeta(posts[0].link);
            const season = info.linkList?.[0]?.episodesLink;
            const episode = season ? (await loaded.getEpisodes(season))[0] : null;
            const streams = await loaded.getStream(episode?.link || posts[0].link, info.type);
            if (!streams.length) throw new Error('No playable sources on this title.');
            setTestResults(prev => ({
              ...prev,
              [provider.id]: {
                status: 'ok',
                message: `${feed} · Verified sources for the first title · ${streams.length}`,
              },
            }));
          } catch (error: any) {
            throw new Error(`${feed} · First title failed. ${error?.message || 'Try another title.'}`);
          }
        } else {
          setTestResults((prev) => ({
            ...prev,
            [provider.id]: {
              status: 'ok',
              message: `Working: ${posts.length} posts (e.g. "${posts[0].title}")`,
            },
          }));
        }
      } catch (error: any) {
        setTestResults((prev) => ({
          ...prev,
          [provider.id]: {
            status: 'error',
            message: error?.message || 'Test request failed',
          },
        }));
      }
    },
    [bumpRuntimeVersion, loadLocalBundle, localBundles],
  );

  const handleRemoveRepo = (repoId: string, repoName: string) => {
    Alert.alert(
      'Remove Repository',
      `Remove "${repoName}" and all its extensions?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const toUnload = providers.filter((p) => p.repoId === repoId);
            await Promise.all(
              toUnload.map((p) => sandboxRuntime.unloadProvider(p.id)),
            );
            removeRepo(repoId);
            setStatusBanner(null);
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + 10, 44) },
        ]}
      >
        <TouchableOpacity
          onPress={goBack}
          style={styles.backPill}
          hitSlop={8}
        >
          <Text style={styles.backBtn}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Extensions</Text>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>
            {activeProviders.length} active
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Banner with direct shortcut back to Home */}
        {statusBanner && (
          <View
            style={[
              styles.banner,
              statusBanner.type === 'success'
                ? styles.bannerSuccess
                : styles.bannerError,
            ]}
          >
            <Text style={styles.bannerText} numberOfLines={3}>
              {statusBanner.message}
            </Text>
            {statusBanner.type === 'success' && activeProviders.length > 0 && (
              <TouchableOpacity style={styles.bannerBtn} onPress={goHome}>
                <Text style={styles.bannerBtnText}>Browse ›</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Community Repositories Section */}
        <View style={styles.addSection}>
          <Text style={styles.sectionTitle}>Add Provider Repository</Text>
          <Text style={styles.sectionDescription}>
            GitHub repo URL, owner/repo, or direct manifest.json URL
          </Text>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={repoInput}
              onChangeText={setRepoInput}
              placeholder="github.com/user/mamle-providers"
              placeholderTextColor="#616161"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />
            <TouchableOpacity
              style={[
                styles.addBtn,
                (loading || !repoInput.trim()) && styles.addBtnDisabled,
              ]}
              onPress={() => handleAddRepo()}
              disabled={loading || !repoInput.trim()}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.addBtnText}>Add</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Bundled Extension(s) */}
        {localBundles.length > 0 && (
          <View style={styles.localSection}>
            <View style={styles.localHeadingRow}>
              <Text style={styles.localHeading}>BUNDLED EXTENSIONS</Text>
              {localBundles.length > 1 && (
                <TouchableOpacity
                  style={styles.installAllBtn}
                  onPress={handleInstallAllLocal}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.installAllBtnText}>
                      {allLocalInstalled
                        ? `Reinstall All (${localBundles.length})`
                        : `Install All Working (${localBundles.length})`}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.localList}>
              {localBundles.map((bundle) => {
                const providerId = `${LOCAL_REPO_ID}/${bundle.manifest.value}`;
                const displayName =
                  bundle.manifest.display_name || bundle.manifest.name;
                const installed = providers.find((p) => p.id === providerId);
                const loaded = sandboxRuntime.getProvider(providerId);
                const isBusy = loadingProviders.has(providerId);
                const isActive = Boolean(installed?.enabled && loaded);

                return (
                  <View key={bundle.manifest.value} style={styles.localCard}>
                    {bundle.manifest.icon ? (
                      <Image
                        source={{ uri: bundle.manifest.icon }}
                        style={styles.providerIcon}
                      />
                    ) : (
                      <View style={styles.providerIconPlaceholder}>
                        <Text style={styles.providerIconText}>
                          {displayName.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}

                    <View style={styles.providerInfo}>
                      <View style={styles.nameBadgeRow}>
                        <Text style={styles.providerName}>{displayName}</Text>
                        <View style={styles.formatPill}>
                          <Text style={styles.formatPillText}>
                            {bundle.manifest.moduleFormat === 'vega'
                              ? 'VEGA'
                              : 'MAMLE'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.providerVersion} numberOfLines={2}>
                        {bundle.manifest.description ||
                          `v${bundle.manifest.version}`}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.installLocalBtn,
                        isActive && styles.activeLocalBtn,
                      ]}
                      onPress={() => handleInstallSingleLocal(bundle)}
                      disabled={loading || isBusy}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text
                          style={[
                            styles.installLocalBtnText,
                            isActive && styles.activeLocalBtnText,
                          ]}
                        >
                          {isActive
                            ? 'Active'
                            : installed
                              ? 'Reload'
                              : 'Install'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Installed & Remote Repos */}
        {repos.length === 0 ? (
          <EmptyState
            inline
            title="No Extensions Installed"
            subtitle="Tap Install on Filmy4wap above or add a GitHub provider repository URL."
          />
        ) : (
          repos.map((repo) => {
            const installedProviders = providers.filter(
              (p) => p.repoId === repo.id,
            );
            const installedValues = new Set(
              installedProviders.map((p) => p.value),
            );
            const query = (repoSearch[repo.id] || '').trim().toLowerCase();
            const isRemoteCatalog =
              repo.sourceType !== 'local' && repo.url !== 'local://bundled';

            const filteredCatalog = isRemoteCatalog
              ? repo.providers.filter((m) => {
                  if (m.disabled) return false;
                  if (!query) return true;
                  const label = (
                    m.display_name ||
                    m.name ||
                    ''
                  ).toLowerCase();
                  return (
                    label.includes(query) ||
                    m.value.toLowerCase().includes(query) ||
                    (m.type || '').toLowerCase().includes(query)
                  );
                })
              : [];

            return (
              <View key={repo.id} style={styles.repoCard}>
                <View style={styles.repoHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.repoName}>{repo.name}</Text>
                    <Text style={styles.repoId} numberOfLines={1}>
                      {repo.id} • {installedProviders.length} installed
                      {isRemoteCatalog
                        ? ` / ${repo.providers.filter((m) => !m.disabled).length} available`
                        : ''}
                    </Text>
                  </View>
                  <View style={styles.repoActions}>
                    <TouchableOpacity
                      onPress={() => handleRefreshRepo(repo)}
                      style={styles.repoActionBtn}
                      disabled={loading}
                    >
                      <Text style={styles.refreshBtn}>↻</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRemoveRepo(repo.id, repo.name)}
                      style={styles.repoActionBtn}
                      disabled={loading}
                    >
                      <Text style={styles.removeBtn}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Installed Providers with Test / Switch / Uninstall */}
                {installedProviders.map((provider) => {
                  const loaded = sandboxRuntime.getProvider(provider.id);
                  const runtimeError = sandboxRuntime.getProviderError(
                    provider.id,
                  );
                  const isBusy = loadingProviders.has(provider.id);
                  const testResult = testResults[provider.id];

                  return (
                    <View key={provider.id} style={styles.providerItem}>
                      <View style={styles.providerRowMain}>
                        {provider.icon ? (
                          <Image
                            source={{ uri: provider.icon }}
                            style={styles.providerIcon}
                          />
                        ) : (
                          <View style={styles.providerIconPlaceholder}>
                            <Text style={styles.providerIconText}>
                              {provider.name.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}

                        <View style={styles.providerInfo}>
                          <Text style={styles.providerName}>
                            {provider.name}
                          </Text>
                          <Text style={styles.providerVersion}>
                            v{provider.version}
                            {provider.language
                              ? ` • ${provider.language.toUpperCase()}`
                              : ''}
                            {isBusy
                              ? ' • Loading...'
                              : loaded
                                ? ` • Ready (${loaded.catalog.length} lists)`
                                : ' • Not loaded'}
                          </Text>
                        </View>

                        <View style={styles.providerControls}>
                          <TouchableOpacity
                            style={styles.testBtn}
                            onPress={() => handleTestProvider(repo, provider)}
                            disabled={testResult?.status === 'testing' || isBusy}
                          >
                            {testResult?.status === 'testing' ? (
                              <ActivityIndicator
                                size="small"
                                color="#B388FF"
                              />
                            ) : (
                              <Text style={styles.testBtnText}>Test</Text>
                            )}
                          </TouchableOpacity>

                          <Switch
                            value={provider.enabled}
                            onValueChange={async () => {
                              if (!provider.enabled && !loaded) {
                                await handleReloadSingleProvider(repo, provider);
                              }
                              toggleProvider(provider.id);
                            }}
                            trackColor={{ false: '#333', true: '#7C4DFF' }}
                            thumbColor="#FFFFFF"
                          />

                          <TouchableOpacity
                            style={styles.uninstallBtn}
                            onPress={() => handleUninstallProvider(provider)}
                          >
                            <Text style={styles.uninstallBtnText}>✕</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {runtimeError && (
                        <TouchableOpacity
                          onPress={() =>
                            handleReloadSingleProvider(repo, provider)
                          }
                        >
                          <Text
                            style={styles.providerErrorText}
                            numberOfLines={2}
                          >
                            {runtimeError} (Tap to retry)
                          </Text>
                        </TouchableOpacity>
                      )}

                      {testResult && (
                        <Text
                          style={
                            testResult.status !== 'error'
                              ? styles.testOkText
                              : styles.providerErrorText
                          }
                          numberOfLines={4}
                        >
                          {testResult.message}
                        </Text>
                      )}
                    </View>
                  );
                })}

                {/* Searchable Remote Repo Catalog */}
                {isRemoteCatalog && repo.providers.length > 0 && (
                  <View style={styles.catalogBlock}>
                    <Text style={styles.catalogHeader}>
                      AVAILABLE IN {repo.name.toUpperCase()} ({filteredCatalog.length})
                    </Text>
                    <View style={styles.catalogSearchWrap}>
                      <TextInput
                        style={styles.catalogSearchInput}
                        value={repoSearch[repo.id] || ''}
                        onChangeText={(text) =>
                          setRepoSearch((prev) => ({
                            ...prev,
                            [repo.id]: text,
                          }))
                        }
                        placeholder="Search extensions in repository..."
                        placeholderTextColor="#616161"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      {Boolean(repoSearch[repo.id]) && (
                        <TouchableOpacity
                          onPress={() =>
                            setRepoSearch((prev) => ({
                              ...prev,
                              [repo.id]: '',
                            }))
                          }
                          style={styles.catalogClearBtn}
                        >
                          <Text style={styles.catalogClearText}>✕</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {filteredCatalog.length === 0 ? (
                      <Text style={styles.noMatchText}>
                        No matching providers in this repository.
                      </Text>
                    ) : (
                      filteredCatalog.map((m) => {
                        const providerId = `${repo.id}/${m.value}`;
                        const isInstalled = installedValues.has(m.value);
                        const isBusy = loadingProviders.has(providerId);
                        const displayName = m.display_name || m.name;

                        return (
                          <View
                            key={`${repo.id}-cat-${m.value}`}
                            style={styles.catalogRow}
                          >
                            {m.icon ? (
                              <Image
                                source={{ uri: m.icon }}
                                style={styles.catalogIcon}
                              />
                            ) : (
                              <View style={styles.catalogIconPlaceholder}>
                                <Text style={styles.catalogIconText}>
                                  {displayName.charAt(0).toUpperCase()}
                                </Text>
                              </View>
                            )}

                            <View style={styles.providerInfo}>
                              <Text style={styles.providerName} numberOfLines={1}>
                                {displayName}
                              </Text>
                              <Text style={styles.providerVersion} numberOfLines={1}>
                                {m.value} • v{m.version} • {m.type || 'global'}
                              </Text>
                            </View>

                            <TouchableOpacity
                              style={[
                                styles.installLocalBtn,
                                isInstalled && styles.installedCatalogBtn,
                              ]}
                              onPress={() => handleInstallRepoProvider(repo, m)}
                              disabled={isBusy}
                            >
                              {isBusy ? (
                                <ActivityIndicator
                                  size="small"
                                  color="#FFFFFF"
                                />
                              ) : (
                                <Text
                                  style={[
                                    styles.installLocalBtnText,
                                    isInstalled && styles.installedCatalogText,
                                  ]}
                                >
                                  {isInstalled ? 'Installed' : 'Install'}
                                </Text>
                              )}
                            </TouchableOpacity>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* Bottom Home CTA whenever active extensions exist */}
        {activeProviders.length > 0 && (
          <TouchableOpacity style={styles.exploreCta} onPress={goHome}>
            <Text style={styles.exploreCtaText}>
              Explore Content on Home →
            </Text>
          </TouchableOpacity>
        )}

        <View style={{ height: Math.max(insets.bottom + 24, 40) }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  backPill: {
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2E2E2E',
  },
  backBtn: {
    color: '#B388FF',
    fontSize: 14,
    fontWeight: '700',
  },
  headerTitle: {
    color: '#E0E0E0',
    fontSize: 19,
    fontWeight: '800',
  },
  headerBadge: {
    backgroundColor: 'rgba(124, 77, 255, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(124, 77, 255, 0.35)',
  },
  headerBadgeText: {
    color: '#B388FF',
    fontSize: 11,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  banner: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
  },
  bannerSuccess: {
    backgroundColor: 'rgba(105, 240, 174, 0.12)',
    borderColor: 'rgba(105, 240, 174, 0.35)',
  },
  bannerError: {
    backgroundColor: 'rgba(255, 82, 82, 0.12)',
    borderColor: 'rgba(255, 82, 82, 0.35)',
  },
  bannerText: {
    flex: 1,
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: '600',
  },
  bannerBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  bannerBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  addSection: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  sectionTitle: {
    color: '#E0E0E0',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  sectionDescription: {
    color: '#757575',
    fontSize: 13,
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#1E1E1E',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#E0E0E0',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  addBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnDisabled: {
    opacity: 0.45,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  localSection: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  localHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  localHeading: {
    color: '#7C4DFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  installAllBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    minWidth: 120,
    alignItems: 'center',
  },
  installAllBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  localList: {
    gap: 8,
  },
  localCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#181818',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  formatPill: {
    backgroundColor: 'rgba(124, 77, 255, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  formatPillText: {
    color: '#B388FF',
    fontSize: 9,
    fontWeight: '800',
  },
  installLocalBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 72,
    alignItems: 'center',
  },
  activeLocalBtn: {
    backgroundColor: 'rgba(105, 240, 174, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(105, 240, 174, 0.45)',
  },
  installedCatalogBtn: {
    backgroundColor: '#252525',
    borderWidth: 1,
    borderColor: '#3A3A3A',
  },
  installLocalBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  activeLocalBtnText: {
    color: '#69F0AE',
  },
  installedCatalogText: {
    color: '#B388FF',
  },
  repoCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#181818',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  repoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  repoName: {
    color: '#E0E0E0',
    fontSize: 16,
    fontWeight: '700',
  },
  repoId: {
    color: '#757575',
    fontSize: 12,
    marginTop: 2,
  },
  repoActions: {
    flexDirection: 'row',
    gap: 8,
  },
  repoActionBtn: {
    padding: 6,
  },
  refreshBtn: {
    color: '#B388FF',
    fontSize: 18,
    fontWeight: '700',
  },
  removeBtn: {
    color: '#FF5252',
    fontSize: 18,
    fontWeight: '600',
  },
  providerItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  providerRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  providerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testBtn: {
    backgroundColor: '#23232A',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#343444',
    minWidth: 46,
    alignItems: 'center',
  },
  testBtnText: {
    color: '#B388FF',
    fontSize: 11,
    fontWeight: '700',
  },
  uninstallBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  uninstallBtnText: {
    color: '#9E9E9E',
    fontSize: 14,
    fontWeight: '700',
  },
  providerIcon: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#252525',
  },
  providerIconPlaceholder: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#7C4DFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerIconText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  providerInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  providerName: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '600',
  },
  providerVersion: {
    color: '#888888',
    fontSize: 12,
    marginTop: 2,
  },
  providerErrorText: {
    color: '#FF5252',
    fontSize: 11,
    marginTop: 6,
    marginLeft: 50,
  },
  testOkText: {
    color: '#69F0AE',
    fontSize: 11,
    marginTop: 6,
    marginLeft: 50,
  },
  catalogBlock: {
    padding: 12,
    backgroundColor: '#141416',
  },
  catalogHeader: {
    color: '#888888',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  catalogSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  catalogSearchInput: {
    flex: 1,
    color: '#E0E0E0',
    fontSize: 13,
    paddingVertical: 8,
  },
  catalogClearBtn: {
    padding: 4,
  },
  catalogClearText: {
    color: '#888888',
    fontSize: 13,
  },
  noMatchText: {
    color: '#757575',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 14,
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#1F1F24',
  },
  catalogIcon: {
    width: 32,
    height: 32,
    borderRadius: 7,
    backgroundColor: '#252525',
  },
  catalogIconPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 7,
    backgroundColor: '#2E2547',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogIconText: {
    color: '#B388FF',
    fontSize: 13,
    fontWeight: '800',
  },
  exploreCta: {
    marginHorizontal: 16,
    marginTop: 20,
    backgroundColor: '#7C4DFF',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
