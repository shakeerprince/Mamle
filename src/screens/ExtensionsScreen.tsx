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
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Chip, ink, Masthead, ui, useLayout } from '../components/common/Design';
import { useProviderStore } from '../store/useProviderStore';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import localExtensions from '../lib/sandbox/localExtensions.json';
import type { LocalBundle } from '../lib/sandbox/hydrateProviders';
import { RefreshIcon, ExtensionIcon } from '../components/common';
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
  const { bg, edge, width, bottom } = useLayout();
  const [repositories, setRepositories] = useState(false);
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

      let repoUrl = input.startsWith('github.com/') ? 'https://' + input : input;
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
        setRepositories(false);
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
        if (!sandboxRuntime.getProvider(provider.id)) throw new Error('Extension unavailable. Check its repository.');
        bumpRuntimeVersion();
        setStatusBanner({
          type: 'success',
          message: `${provider.name} reloaded.`,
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

  const remaining = localBundles.filter(bundle =>
    !providers.some(p => p.id === LOCAL_REPO_ID + '/' + bundle.manifest.value));
  const remote = repos.filter(r => r.sourceType !== 'local' && r.url !== 'local://bundled');
  const gutter = Math.max(edge, (width - 760) / 2);

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />
      <Masthead title="Extensions" back={goBack}>
        <Text style={[ui.meta, { color: activeProviders.length ? ink.mint : ink.muted }]}>
          {activeProviders.length} active
        </Text>
      </Masthead>
      <View style={{ marginBottom: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, gap: 8 }}>
          <Chip active={!repositories} label="Providers" onPress={() => setRepositories(false)} />
          <Chip active={repositories} label="Repositories" onPress={() => setRepositories(true)} />
        </ScrollView>
      </View>
      <ScrollView key={String(repositories)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 14, paddingHorizontal: gutter, paddingBottom: bottom + 12 }}>
        {statusBanner && (
          <TouchableOpacity style={[ui.line, styles.notice]} onPress={() => setStatusBanner(null)}
            accessibilityRole="button" accessibilityHint="Dismiss message">
            <Text style={[ui.meta, { flex: 1, color: statusBanner.type === 'error' ? ink.danger : ink.mint }]}>
              {statusBanner.message}
            </Text>
            <Text style={ui.label}>×</Text>
          </TouchableOpacity>
        )}
        {!repositories ? (
          <>
            {providers.length > 0 && (
              <>
                <Text style={ui.section}>INSTALLED</Text>
                {providers.map(p => {
                  const repo = repos.find(r => r.id === p.repoId);
                  const runtime = sandboxRuntime.getProvider(p.id);
                  const test = testResults[p.id];
                  const busy = loading || loadingProviders.has(p.id) || test?.status === 'testing';
                  const state = !p.enabled ? 'Off' : runtime ? 'Ready' : 'Unavailable';
                  return (
                    <View key={p.id} style={ui.panel}>
                      <View style={ui.line}>
                        <Monogram name={p.name} />
                        <View style={{ flex: 1 }}>
                          <Text style={ui.title}>{p.name}</Text>
                          <Text style={ui.meta}>v{p.version}  ·  {p.repoId === LOCAL_REPO_ID ? 'Built in' : repo?.name || p.repoId}</Text>
                        </View>
                        <Switch accessibilityLabel={'Enable ' + p.name} value={p.enabled}
                          disabled={busy} trackColor={{ true: ink.action, false: ink.hairline }}
                          thumbColor={p.enabled ? ink.primary : ink.muted}
                          onValueChange={async value => {
                            setStatusBanner(null);
                            if (value && !runtime && repo) {
                              await handleReloadSingleProvider(repo, p);
                              if (!sandboxRuntime.getProvider(p.id)) return;
                            }
                            toggleProvider(p.id);
                          }} />
                      </View>
                      <Text style={[ui.meta, p.enabled && { color: runtime ? ink.mint : ink.danger }]}>
                        {state}{p.enabled && runtime ? '  ·  ' + runtime.catalog.length + ' categories' : ''}
                        {p.language ? '  ·  ' + p.language.toUpperCase() : ''}
                      </Text>
                      {!runtime && p.enabled && <Text style={styles.error}>
                        {sandboxRuntime.getProviderError(p.id) || 'Reload this extension to try again.'}
                      </Text>}
                      <View style={styles.controls}>
                        {repo && <TouchableOpacity style={styles.control} accessibilityRole="button"
                          disabled={busy} onPress={() => handleTestProvider(repo, p)}>
                          {test?.status === 'testing' ? <ActivityIndicator color={ink.primary} /> : <Text style={ui.link}>Test</Text>}
                        </TouchableOpacity>}
                        {repo && <TouchableOpacity style={styles.control} accessibilityRole="button"
                          disabled={busy} onPress={() => handleReloadSingleProvider(repo, p)}>
                          <Text style={ui.link}>{loadingProviders.has(p.id) ? 'Loading…' : 'Reload'}</Text>
                        </TouchableOpacity>}
                        <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.control}
                          onPress={() => Alert.alert('Uninstall ' + p.name + '?', 'Your saved titles will stay in Library.', [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Uninstall', style: 'destructive', onPress: () => handleUninstallProvider(p) },
                          ])}>
                          <Text style={styles.error}>Uninstall</Text>
                        </TouchableOpacity>
                      </View>
                      {test && <Text accessibilityLiveRegion="polite" style={[ui.meta, {
                        color: test.status === 'error' ? ink.danger : test.status === 'ok' ? ink.mint : ink.muted,
                      }]}>{test.message}</Text>}
                    </View>
                  );
                })}
                {activeProviders.length > 0 && <TouchableOpacity onPress={goHome} style={ui.button} accessibilityRole="button">
                  <Text style={ui.buttonText}>Browse titles</Text>
                </TouchableOpacity>}
              </>
            )}
            {remaining.length > 0 && <>
              <Text style={ui.section}>INCLUDED WITH MAMLE</Text>
              {remaining.map(bundle => {
                const m = bundle.manifest;
                const busy = loadingProviders.has(LOCAL_REPO_ID + '/' + m.value);
                return (
                  <View key={m.value} style={ui.panel}>
                    <View style={ui.line}>
                      <Monogram name={m.name} />
                      <View style={{ flex: 1 }}>
                        <Text style={ui.title}>{m.display_name || m.name}</Text>
                        <Text style={ui.meta}>v{m.version}  ·  {m.language?.toUpperCase() || m.type}</Text>
                      </View>
                    </View>
                    {!!m.description && <Text style={ui.meta}>{m.description}</Text>}
                    <TouchableOpacity style={ui.button} accessibilityRole="button" disabled={busy || loading}
                      onPress={() => handleInstallSingleLocal(bundle)}>
                      {busy ? <ActivityIndicator color={ink.onPrimary} /> :
                        <><ExtensionIcon color={ink.onPrimary} /><Text style={ui.buttonText}>Install and enable</Text></>}
                    </TouchableOpacity>
                  </View>
                );
              })}
              {localBundles.length > 1 && !allLocalInstalled && <Chip label="Install all" onPress={handleInstallAllLocal} />}
            </>}
            <TouchableOpacity style={[ui.line, styles.notice]} accessibilityRole="button" onPress={() => setRepositories(true)}>
              <View style={{ flex: 1 }}>
                <Text style={ui.label}>Add a repository</Text>
                <Text style={ui.meta}>Find more extensions on GitHub or use a manifest URL.</Text>
              </View>
              <Text style={ui.link}>＋</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={ui.panel}>
              <Text style={ui.title}>Add a repository</Text>
              <Text style={ui.meta}>Enter owner/repo, a GitHub URL or a manifest.json URL. Only install extensions you trust.</Text>
              <TextInput style={styles.input} value={repoInput} onChangeText={setRepoInput}
                placeholder="owner/repository" placeholderTextColor={ink.muted}
                accessibilityLabel="Repository URL" autoCapitalize="none" autoCorrect={false}
                editable={!loading} onSubmitEditing={() => handleAddRepo()} />
              <TouchableOpacity accessibilityRole="button" onPress={() => handleAddRepo()}
                disabled={loading || !repoInput.trim()} style={[ui.button, !repoInput.trim() && { opacity: 0.55 }]}>
                {loading ? <ActivityIndicator color={ink.onPrimary} /> : <Text style={ui.buttonText}>Add repository</Text>}
              </TouchableOpacity>
            </View>
            {remote.map(repo => {
              const query = repoSearch[repo.id]?.trim().toLowerCase();
              const matches = repo.providers.filter(m => !m.disabled &&
                (!query || [m.display_name, m.name, m.value, m.type].join(' ').toLowerCase().includes(query)));
              return (
                <View key={repo.id} style={ui.panel}>
                  <View style={ui.line}>
                    <View style={{ flex: 1 }}>
                      <Text style={ui.title}>{repo.name}</Text>
                      <Text style={ui.meta}>{matches.length} available</Text>
                    </View>
                    <TouchableOpacity style={ui.circle} disabled={loading} accessibilityLabel={'Refresh ' + repo.name}
                      accessibilityRole="button" onPress={() => handleRefreshRepo(repo)}><RefreshIcon /></TouchableOpacity>
                    <TouchableOpacity style={ui.circle} disabled={loading} accessibilityLabel={'Remove ' + repo.name}
                      accessibilityRole="button" onPress={() => handleRemoveRepo(repo.id, repo.name)}>
                      <Text style={[ui.title, { color: ink.danger }]}>×</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput style={styles.input} value={repoSearch[repo.id] || ''}
                    placeholder="Find an extension" placeholderTextColor={ink.muted} autoCorrect={false}
                    onChangeText={q => setRepoSearch(prev => ({ ...prev, [repo.id]: q }))} />
                  {!matches.length && <Text style={ui.meta}>No matching extensions.</Text>}
                  {matches.map(m => {
                    const id = repo.id + '/' + m.value;
                    const installed = providers.some(p => p.id === id);
                    const busy = loadingProviders.has(id);
                    return (
                      <View key={id} style={ui.line}>
                        <View style={{ flex: 1 }}>
                          <Text style={ui.label}>{m.display_name || m.name}</Text>
                          <Text style={ui.meta}>v{m.version}  ·  {m.type || 'Global'}</Text>
                        </View>
                        <TouchableOpacity style={styles.control} disabled={busy || installed || loading}
                          accessibilityRole="button" onPress={() => handleInstallRepoProvider(repo, m)}>
                          <Text style={installed ? ui.meta : ui.link}>{installed ? 'Installed' : busy ? 'Installing…' : 'Install'}</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Monogram({ name }: { name: string }) {
  return <View style={[ui.circle, { borderRadius: 15, backgroundColor: ink.tint }]}>
    <Text style={[ui.title, { color: ink.primary }]}>{name.charAt(0).toUpperCase()}</Text>
  </View>;
}

const styles = StyleSheet.create({
  notice: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: ink.hairline },
  controls: { ...ui.line, flexWrap: 'wrap', gap: 8 },
  control: { ...ui.chip, minHeight: 44, backgroundColor: ink.lifted, paddingHorizontal: 14 },
  error: { ...ui.label, color: ink.danger },
  input: { borderWidth: 1, borderColor: ink.hairline, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, color: ink.text, fontSize: 15 },
});
