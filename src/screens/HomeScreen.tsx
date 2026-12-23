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
  Image,
  StatusBar,
  StyleSheet,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CategoryRow,
  EmptyState,
  LoadingSpinner,
  ExtensionIcon,
  PlayIcon,
  RefreshIcon,
} from '../components/common';
import { useProviderStore } from '../store/useProviderStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { useWatchlistStore } from '../store/useWatchlistStore';
import { useSettingsStore } from '../store/useSettingsStore';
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
  const insets = useSafeAreaInsets();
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
  const { addToWatchlist, removeFromWatchlist, isInWatchlist } =
    useWatchlistStore();
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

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
    loadContent();
  }, [loadContent]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await hydrateInstalledProviders();
    await loadContent();
    setRefreshing(false);
  }, [loadContent]);

  const handleReloadExtensions = useCallback(async () => {
    setRehydrating(true);
    await hydrateInstalledProviders();
    await loadContent();
    setRehydrating(false);
  }, [loadContent]);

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
    if (item.duration > 0) {
      progressMap[item.post.link] = item.position / item.duration;
    }
  }

  const anyLoading = categories.some((c) => c.loading);
  const totalPostsCount = categories.reduce(
    (sum, cat) => sum + cat.posts.length,
    0,
  );
  const firstFetchError = categories.find((c) => c.error)?.error;
  const featuredPost = categories.find((c) => c.posts.length > 0)?.posts[0];
  const featuredSaved = featuredPost ? isInWatchlist(featuredPost.link) : false;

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

  const headerTopPad = Math.max(insets.top + 8, 40);

  if (initialized && enabledProviders.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: bg }]}>
        <StatusBar barStyle="light-content" backgroundColor={bg} />
        <View
          style={[
            styles.header,
            { backgroundColor: bg, paddingTop: headerTopPad },
          ]}
        >
          <Text style={styles.logo}>MAMLE</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('Extensions')}
            style={styles.extensionsBtn}
          >
            <Text style={styles.extensionsBtnText}>+ Add Extensions</Text>
          </TouchableOpacity>
        </View>

        <EmptyState
          icon="🧩"
          title="No Extensions Active"
          subtitle="Install your built-in Filmy4wap extension or add a provider repository to start browsing and streaming."
          actionLabel="Open Extensions Manager"
          onAction={() => navigation.navigate('Extensions')}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />

      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: bg, paddingTop: headerTopPad },
        ]}
      >
        <View style={styles.brandRow}>
          <Text style={styles.logo}>MAMLE</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('Extensions')}
            style={styles.activePill}
          >
            <View style={styles.activeDot} />
            <Text style={styles.activePillText} numberOfLines={1}>
              {targetProviders.length === 1
                ? targetProviders[0].name
                : `${enabledProviders.length} active`}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={onRefresh}
            style={styles.headerBtn}
            disabled={refreshing || anyLoading}
          >
            <RefreshIcon color="#B388FF" size={17} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Extensions')}
            style={styles.headerBtn}
          >
            <ExtensionIcon color="#B388FF" size={18} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#7C4DFF"
            colors={['#7C4DFF']}
            progressBackgroundColor="#1E1E1E"
          />
        }
      >
        {/* Provider Filter Chips */}
        {enabledProviders.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <TouchableOpacity
              style={[
                styles.chip,
                !activeProviderId && styles.chipActive,
              ]}
              onPress={() => setActiveProvider(null)}
            >
              <Text
                style={[
                  styles.chipText,
                  !activeProviderId && styles.chipTextActive,
                ]}
              >
                All
              </Text>
            </TouchableOpacity>
            {enabledProviders.map((prov) => (
              <TouchableOpacity
                key={prov.id}
                style={[
                  styles.chip,
                  activeProviderId === prov.id && styles.chipActive,
                ]}
                onPress={() => setActiveProvider(prov.id)}
              >
                <Text
                  style={[
                    styles.chipText,
                    activeProviderId === prov.id && styles.chipTextActive,
                  ]}
                >
                  {prov.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Extension Runtime Missing Error */}
        {initialized && unloadedError && categories.length === 0 && (
          <EmptyState
            inline
            icon="⚠️"
            title="Extension Not Ready"
            subtitle={unloadedError}
            actionLabel={rehydrating ? 'Reloading...' : 'Reload Extensions'}
            onAction={rehydrating ? undefined : handleReloadExtensions}
            secondaryActionLabel="Open Extensions"
            onSecondaryAction={() => navigation.navigate('Extensions')}
          />
        )}

        {/* All Network Fetches Failed / Returned Empty */}
        {initialized &&
          !unloadedError &&
          categories.length > 0 &&
          !anyLoading &&
          totalPostsCount === 0 && (
            <EmptyState
              inline
              icon="📡"
              title="Couldn't Load Content"
              subtitle={
                firstFetchError
                  ? `${firstFetchError}\n\nCheck your internet connection or whether your network blocks the site domain (try Private DNS 1.1.1.1).`
                  : 'No titles returned by active extensions right now.'
              }
              actionLabel="Retry Now"
              onAction={onRefresh}
              secondaryActionLabel={
                activeProviderId && enabledProviders.length > 1
                  ? 'Show All Active'
                  : 'Extensions'
              }
              onSecondaryAction={
                activeProviderId && enabledProviders.length > 1
                  ? () => setActiveProvider(null)
                  : () => navigation.navigate('Extensions')
              }
            />
          )}

        {/* Featured Spotlight Skeleton while initial load runs */}
        {anyLoading && !featuredPost && categories.length > 0 && (
          <View style={styles.heroSkeleton} />
        )}

        {/* CloudStream-style Featured Spotlight */}
        {featuredPost && (
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.heroCard}
            onPress={() => handlePostPress(featuredPost)}
          >
            {featuredPost.image ? (
              <Image
                source={{ uri: featuredPost.image }}
                style={styles.heroImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.heroFallbackBg} />
            )}
            <View style={styles.heroScrimTop} />
            <View style={styles.heroScrimBottom} />
            <View style={styles.heroOverlayContent}>
              <View style={styles.heroBadges}>
                <View style={styles.heroFeaturedTag}>
                  <Text style={styles.heroFeaturedTagText}>FEATURED</Text>
                </View>
                {featuredPost.quality && (
                  <View style={styles.heroBadge}>
                    <Text style={styles.heroBadgeText}>
                      {featuredPost.quality}
                    </Text>
                  </View>
                )}
                {featuredPost.type && (
                  <View style={styles.heroTypeBadge}>
                    <Text style={styles.heroTypeBadgeText}>
                      {featuredPost.type === 'series' ? 'SERIES' : 'MOVIE'}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.heroTitle} numberOfLines={2}>
                {featuredPost.title}
              </Text>

              <View style={styles.heroActions}>
                <TouchableOpacity
                  style={styles.heroPlayBtn}
                  onPress={() => handlePostPress(featuredPost)}
                >
                  <PlayIcon color="#FFFFFF" size={14} />
                  <Text style={styles.heroPlayText}>Watch Now</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.heroSaveBtn,
                    featuredSaved && styles.heroSaveBtnActive,
                  ]}
                  onPress={() => {
                    const provId =
                      featuredPost.provider || targetProviders[0]?.id || '';
                    if (featuredSaved) {
                      removeFromWatchlist(featuredPost.link);
                    } else {
                      addToWatchlist(featuredPost, provId);
                    }
                  }}
                >
                  <Text style={styles.heroSaveText}>
                    {featuredSaved ? '✓ Saved' : '+ My List'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Quick Genre Shortcuts */}
        {genreShortcuts.length > 0 && totalPostsCount > 0 && (
          <View style={styles.genreSection}>
            <Text style={styles.genreLabel}>QUICK CATEGORIES</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.genreRow}
            >
              {genreShortcuts.map((g, idx) => (
                <TouchableOpacity
                  key={`${g.providerId}-${g.filter}-${idx}`}
                  style={styles.genreChip}
                  onPress={() =>
                    navigation.navigate('Category', {
                      title: g.title,
                      filter: g.filter,
                      providerId: g.providerId,
                    })
                  }
                >
                  <Text style={styles.genreChipText}>{g.title}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Continue Watching */}
        {continueWatching.length > 0 && (
          <CategoryRow
            title="Continue Watching"
            posts={continueWatching.map((item) => item.post)}
            onPostPress={handlePostPress}
            progressMap={progressMap}
          />
        )}

        {/* Category Rows (only show if loading or some posts loaded / partial failure) */}
        {(anyLoading || totalPostsCount > 0) &&
          categories
            .filter(
              (cat) =>
                !(
                  totalPostsCount > 0 &&
                  !cat.loading &&
                  cat.posts.length === 0 &&
                  failedProviderIds.has(cat.providerId)
                ),
            )
            .map((cat) => {
              const originalIndex = categories.indexOf(cat);
              return (
                <CategoryRow
                  key={`${cat.providerId}-${cat.filter}-${originalIndex}`}
                  title={cat.title}
                  posts={cat.posts}
                  onPostPress={handlePostPress}
                  loading={cat.loading}
                  error={cat.error}
                  onRetry={() => handleRetryCategory(originalIndex)}
                  onSeeAll={() =>
                    navigation.navigate('Category', {
                      title: cat.title,
                      filter: cat.filter,
                      providerId: cat.providerId,
                    })
                  }
                />
              );
            })}

        {/* Partial Provider Diagnostic Banner (when some providers work and one is blocked) */}
        {totalPostsCount > 0 && failedProviders.length > 0 && (
          <View style={styles.diagnosticCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.diagnosticTitle}>
                {failedProviders.map((f) => f.providerName).join(', ')}{' '}
                unavailable
              </Text>
              <Text style={styles.diagnosticMsg} numberOfLines={2}>
                {failedProviders[0].message}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.diagnosticBtn}
              onPress={onRefresh}
            >
              <Text style={styles.diagnosticBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!initialized && <LoadingSpinner message="Initializing extensions..." />}

        <View style={{ height: 40 }} />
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
    paddingBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  logo: {
    color: '#7C4DFF',
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 2.5,
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#181818',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    maxWidth: 150,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#69F0AE',
  },
  activePillText: {
    color: '#CFCFCF',
    fontSize: 11,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1E1E1E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  extensionsBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  extensionsBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  diagnosticCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#191522',
    borderWidth: 1,
    borderColor: '#3A2D5C',
  },
  diagnosticTitle: {
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: '700',
  },
  diagnosticMsg: {
    color: '#9E9E9E',
    fontSize: 11,
    marginTop: 2,
  },
  diagnosticBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  diagnosticBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  chipRow: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  chipActive: {
    backgroundColor: '#7C4DFF',
    borderColor: '#7C4DFF',
  },
  chipText: {
    color: '#9E9E9E',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  heroSkeleton: {
    marginHorizontal: 16,
    marginBottom: 20,
    height: 236,
    borderRadius: 14,
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#252525',
  },
  heroCard: {
    marginHorizontal: 16,
    marginBottom: 18,
    height: 236,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroFallbackBg: {
    flex: 1,
    backgroundColor: '#231D35',
  },
  heroScrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 90,
    backgroundColor: 'rgba(10, 10, 12, 0.25)',
  },
  heroScrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 170,
    backgroundColor: 'rgba(10, 10, 12, 0.72)',
  },
  heroOverlayContent: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
  },
  heroBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  heroFeaturedTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  heroFeaturedTagText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroBadge: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  heroTypeBadge: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  heroTypeBadgeText: {
    color: '#B388FF',
    fontSize: 10,
    fontWeight: '700',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 10,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
  },
  heroPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
  },
  heroPlayText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  heroSaveBtn: {
    backgroundColor: 'rgba(30, 30, 30, 0.88)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#3A3A3A',
  },
  heroSaveBtnActive: {
    borderColor: '#7C4DFF',
  },
  heroSaveText: {
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: '600',
  },
  genreSection: {
    marginBottom: 18,
  },
  genreLabel: {
    color: '#757575',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  genreRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  genreChip: {
    backgroundColor: '#181818',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  genreChipText: {
    color: '#D0D0D0',
    fontSize: 12,
    fontWeight: '600',
  },
});
