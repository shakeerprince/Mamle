import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  CategoryRow,
  EmptyState,
  LoadingSpinner,
  ExtensionIcon,
} from '../components/common';
import { useProviderStore } from '../store/useProviderStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { Brand, Chip, ink, ui, useLayout } from '../components/common/Design';
import { SourcePicker } from '../components/common/SourcePicker';
import { Spotlight } from '../components/common/Spotlight';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import { hydrateInstalledProviders } from '../lib/sandbox/hydrateProviders';
import type { CatalogItem, Post, RootStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface CategoryData {
  title: string;
  filter: string;
  providerId: string;
  providerName: string;
  posts: Post[];
  loading: boolean;
  error?: string;
}

interface GenreShortcut extends CatalogItem {
  providerId: string;
}

export default function HomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { edge, content, hero, top, bg, scale } = useLayout();
  const {
    providers,
    activeProviderId,
    setActiveProvider,
    runtimeVersion,
  } = useProviderStore();
  const historyItems = useHistoryStore((s) => s.items);
  const continueWatching = useMemo(
    () =>
      historyItems.filter((item) => {
        if (item.duration <= 0) return false;
        const progress = item.position / item.duration;
        return progress > 0.05 && progress < 0.95;
      }),
    [historyItems],
  );
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [genreShortcuts, setGenreShortcuts] = useState<GenreShortcut[]>([]);
  const [unloadedError, setUnloadedError] = useState<string | null>(null);
  const [missingProviderErrors, setMissingProviderErrors] = useState<
    { providerId: string; providerName: string; message: string }[]
  >([]);
  const [refreshing, setRefreshing] = useState(false);
  const [rehydrating, setRehydrating] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const fetchIdRef = useRef(0);

  const enabledProviders = useMemo(
    () => providers.filter((p) => p.enabled),
    [providers],
  );

  const targetProviders = useMemo(() => {
    if (
      activeProviderId &&
      enabledProviders.some((p) => p.id === activeProviderId)
    ) {
      return enabledProviders.filter((p) => p.id === activeProviderId);
    }
    return enabledProviders;
  }, [activeProviderId, enabledProviders]);

  const loadSingleCategory = useCallback(
    async (
      cat: CategoryData,
      idx: number,
      requestId: number,
    ): Promise<void> => {
      const loaded = sandboxRuntime.getProvider(cat.providerId);
      if (!loaded) return;

      try {
        const posts = await loaded.getPosts(cat.filter, 1);
        if (requestId !== fetchIdRef.current) return;

        setCategories((prev) => {
          const next = [...prev];
          if (next[idx]) {
            next[idx] = {
              ...next[idx],
              posts: posts.map((p) => ({ ...p, provider: cat.providerId })),
              loading: false,
              error:
                posts.length === 0
                  ? 'No titles returned for this section.'
                  : undefined,
            };
          }
          return next;
        });
      } catch (error: any) {
        if (requestId !== fetchIdRef.current) return;
        const msg =
          error?.message || `Failed to load ${cat.title}`;
        console.error(`Failed to load ${cat.title}:`, msg);
        setCategories((prev) => {
          const next = [...prev];
          if (next[idx]) {
            next[idx] = {
              ...next[idx],
              loading: false,
              error: msg,
            };
          }
          return next;
        });
      }
    },
    [],
  );

  const loadContent = useCallback(async () => {
    const requestId = ++fetchIdRef.current;
    setUnloadedError(null);
    setMissingProviderErrors([]);

    if (targetProviders.length === 0) {
      setCategories([]);
      setGenreShortcuts([]);
      setInitialized(true);
      return;
    }

    const initialCats: CategoryData[] = [];
    const collectedGenres: GenreShortcut[] = [];
    const missingErrors: {
      providerId: string;
      providerName: string;
      message: string;
    }[] = [];
    const perProviderLimit = targetProviders.length > 1 ? 3 : 6;

    for (const provider of targetProviders) {
      const loaded = sandboxRuntime.getProvider(provider.id);
      if (!loaded) {
        const err =
          sandboxRuntime.getProviderError(provider.id) ||
          `${provider.name} is not loaded into runtime yet.`;
        missingErrors.push({
          providerId: provider.id,
          providerName: provider.name,
          message: err,
        });
        continue;
      }

      for (const cat of loaded.catalog.slice(0, perProviderLimit)) {
        initialCats.push({
          title:
            targetProviders.length > 1
              ? `${cat.title} • ${provider.name}`
              : cat.title,
          filter: cat.filter,
          providerId: provider.id,
          providerName: provider.name,
          posts: [],
          loading: true,
        });
      }

      for (const g of loaded.genres.slice(0, 12)) {
        collectedGenres.push({
          ...g,
          providerId: provider.id,
        });
      }
    }

    setMissingProviderErrors(missingErrors);
    if (initialCats.length === 0 && missingErrors.length > 0) {
      setUnloadedError(missingErrors[0].message);
    }

    setCategories(initialCats);
    setGenreShortcuts(collectedGenres);
    setInitialized(true);

    if (initialCats.length === 0) return;

    await Promise.all(
      initialCats.map((cat, idx) => loadSingleCategory(cat, idx, requestId)),
    );
  }, [loadSingleCategory, targetProviders, runtimeVersion]);

  useEffect(() => {
    void loadContent();
    return () => { fetchIdRef.current++; };
  }, [loadContent]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadContent();
    } finally {
      setRefreshing(false);
    }
  }, [loadContent]);

  const handleReloadExtensions = useCallback(async () => {
    setRehydrating(true);
    try {
      // Hydration bumps runtimeVersion and triggers one refresh.
      await hydrateInstalledProviders();
    } finally {
      setRehydrating(false);
    }
  }, []);

  const handleRetryCategory = useCallback(
    (idx: number) => {
      const target = categories[idx];
      if (!target) return;
      const requestId = fetchIdRef.current;
      setCategories((prev) => {
        const next = [...prev];
        if (next[idx]) {
          next[idx] = { ...next[idx], loading: true, error: undefined };
        }
        return next;
      });
      loadSingleCategory(target, idx, requestId);
    },
    [categories, loadSingleCategory],
  );

  const handlePostPress = (post: Post) => {
    navigation.navigate('Detail', {
      post,
      provider: post.provider || targetProviders[0]?.id || '',
    });
  };

  const progressMap: Record<string, number> = {};
  for (const item of continueWatching) {
    if (item.duration > 0 && progressMap[item.post.link] === undefined) {
      progressMap[item.post.link] = item.position / item.duration;
    }
  }

  const anyLoading = categories.some((c) => c.loading);
  const totalPostsCount = categories.reduce(
    (sum, cat) => sum + cat.posts.length,
    0,
  );
  const firstFetchError = categories.find((c) => c.error)?.error;
  const spotlight = categories.find(c => c.posts.length)?.posts.slice(0, 5) || [];
  const failedProviders = useMemo(() => {
    const failed: { providerId: string; providerName: string; message: string }[] = [
      ...missingProviderErrors,
    ];
    for (const prov of targetProviders) {
      if (failed.some((f) => f.providerId === prov.id)) continue;
      const provCats = categories.filter((c) => c.providerId === prov.id);
      if (
        provCats.length > 0 &&
        provCats.every((c) => !c.loading && c.posts.length === 0)
      ) {
        const errMsg =
          provCats.find((c) => c.error)?.error ||
          'No titles returned by this provider.';
        failed.push({
          providerId: prov.id,
          providerName: prov.name,
          message: errMsg,
        });
      }
    }
    return failed;
  }, [categories, missingProviderErrors, targetProviders]);

  const failedProviderIds = useMemo(
    () => new Set(failedProviders.map((f) => f.providerId)),
    [failedProviders],
  );

  const manage = () => navigation.navigate('Extensions');
  const off = enabledProviders.length === 0;
  const noContent = initialized && !off && !anyLoading && totalPostsCount === 0;
  const resume = continueWatching.filter((item, i, list) =>
    targetProviders.some(p => p.id === item.provider) &&
    list.findIndex(other => other.post.link === item.post.link) === i
  );

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />
      <View style={[ui.line, { paddingTop: top, paddingBottom: 12, paddingHorizontal: edge, gap: 8 }]}>
        <View style={{ flex: 1 }}><Brand compact={content / Math.min(1.2, scale) < 324} /></View>
        <SourcePicker />
        <TouchableOpacity style={ui.circle} accessibilityLabel="Manage extensions"
          accessibilityRole="button" onPress={manage}>
          <ExtensionIcon color={ink.primary} size={23} />
        </TouchableOpacity>
      </View>
      <ScrollView key={activeProviderId || 'all'} contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        refreshControl={off ? undefined : <RefreshControl refreshing={refreshing}
          onRefresh={onRefresh} colors={[ink.primary]} progressBackgroundColor={ink.panel} />}>
        {off && (
          <View style={styles.welcome}>
            <View style={styles.emblem}><Brand compact /></View>
            <Text style={styles.headline}>{providers.length ? 'Your sources are off' : 'Welcome to Mamle'}</Text>
            <Text style={styles.intro}>
              {providers.length ? 'Turn on an extension to bring its titles back to Home and Search.'
                : 'Choose an extension to start browsing movies and series. Filmy4wap is included with the app.'}
            </Text>
            <TouchableOpacity style={ui.button} accessibilityRole="button"
              onPress={providers.length === 1 ? () => useProviderStore.getState().toggleProvider(providers[0].id) : manage}>
              <ExtensionIcon color={ink.onPrimary} />
              <Text style={ui.buttonText}>{providers.length === 1 ? 'Enable ' + providers[0].name : 'Explore extensions'}</Text>
            </TouchableOpacity>
            {providers.length === 1 && <TouchableOpacity onPress={manage} style={{ padding: 12 }}>
              <Text style={ui.link}>Manage extensions</Text>
            </TouchableOpacity>}
          </View>
        )}
        {noContent && (
          <EmptyState inline title={unloadedError ? 'Extension unavailable' : 'No titles to show'}
            subtitle={unloadedError || firstFetchError || 'Check your connection or try another extension.'}
            actionLabel={rehydrating ? 'Reloading…' : 'Try again'}
            onAction={unloadedError ? handleReloadExtensions : onRefresh}
            secondaryActionLabel={activeProviderId && enabledProviders.length > 1 ? 'All sources' : 'Extensions'}
            onSecondaryAction={activeProviderId && enabledProviders.length > 1 ? () => setActiveProvider(null) : manage} />
        )}
        {!initialized && !off && <LoadingSpinner message="Loading extensions…" />}
        {anyLoading && !spotlight.length && <View style={{ marginHorizontal: edge, height: hero, backgroundColor: ink.panel, borderRadius: 22, marginBottom: 32 }} />}
        {spotlight.length > 0 && <Spotlight key={content + spotlight[0].link} posts={spotlight} open={handlePostPress} />}
        {!!totalPostsCount && !!genreShortcuts.length && (
          <View style={{ marginBottom: 22 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: edge, gap: 8 }}>
              {genreShortcuts.map((g, idx) => (
                <Chip key={g.providerId + idx} label={g.title} onPress={() => navigation.navigate('Category', {
                  title: g.title, filter: g.filter, providerId: g.providerId,
                })} />
              ))}
            </ScrollView>
          </View>
        )}
        {resume.length > 0 && <CategoryRow title="Continue watching" onPostPress={handlePostPress}
          posts={resume.map(item => ({ ...item.post, provider: item.provider }))} progressMap={progressMap} />}
        {(anyLoading || totalPostsCount > 0) && categories.map((cat, idx) => {
          if (failedProviderIds.has(cat.providerId)) return null;
          return <CategoryRow key={cat.providerId + cat.filter + idx} title={cat.title}
            posts={cat.posts} loading={cat.loading} error={cat.error}
            onPostPress={handlePostPress} onRetry={() => handleRetryCategory(idx)}
            onSeeAll={() => navigation.navigate('Category', {
              title: cat.title, filter: cat.filter, providerId: cat.providerId,
            })} />;
        })}
        {totalPostsCount > 0 && failedProviders.length > 0 &&
          <View style={[ui.panel, ui.line, { marginHorizontal: edge }]}>
            <View style={{ flex: 1 }}>
              <Text style={ui.label}>{failedProviders.map(f => f.providerName).join(', ')} unavailable</Text>
              <Text style={ui.meta} numberOfLines={2}>{failedProviders[0].message}</Text>
            </View>
            <TouchableOpacity onPress={onRefresh} style={ui.chip}><Text style={ui.link}>Retry</Text></TouchableOpacity>
          </View>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { flexGrow: 1, width: '100%', maxWidth: 460, alignSelf: 'center', justifyContent: 'center', alignItems: 'center', padding: 26 },
  emblem: { height: 84, width: 84, borderRadius: 28, backgroundColor: ink.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 24, transform: [{ rotate: '-6deg' }] },
  headline: { fontSize: 27, letterSpacing: -0.8, fontWeight: '900', color: ink.text, textAlign: 'center' },
  intro: { fontSize: 16, color: ink.muted, textAlign: 'center', lineHeight: 24, marginTop: 12, marginBottom: 26 },
});
