import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  StatusBar,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  SearchBar,
  MediaCard,
  LoadingSpinner,
  EmptyState,
} from '../components/common';
import { useProviderStore } from '../store/useProviderStore';
import { useSettingsStore } from '../store/useSettingsStore';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import { hydrateInstalledProviders } from '../lib/sandbox/hydrateProviders';
import type { Post, RootStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const NUM_COLUMNS = 3;
const CARD_WIDTH = (SCREEN_WIDTH - 32 - 20) / NUM_COLUMNS;

export default function SearchScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const providers = useProviderStore((s) => s.providers);
  const runtimeVersion = useProviderStore((s) => s.runtimeVersion);
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRequestRef = useRef(0);

  const performSearch = useCallback(
    async (searchQuery: string, requestId: number) => {
      const trimmed = searchQuery.trim();
      if (trimmed.length < 2) {
        if (requestId === searchRequestRef.current) {
          setResults([]);
          setSearched(false);
          setSearchError(null);
          setLoading(false);
        }
        return;
      }

      const enabledProviders = providers.filter((p) => p.enabled);
      setLoading(true);
      setSearched(true);
      setSearchError(null);

      if (enabledProviders.length === 0) {
        setResults([]);
        setSearchError(
          'Install or enable an extension in Extensions Manager to search.',
        );
        setLoading(false);
        return;
      }

      try {
        // Ensure extensions are hydrated before searching
        const anyMissing = enabledProviders.some(
          (p) => !sandboxRuntime.getProvider(p.id),
        );
        if (anyMissing) {
          await hydrateInstalledProviders();
        }

        if (requestId !== searchRequestRef.current) return;

        let loadedProvidersCount = 0;
        let successfulSearches = 0;
        let lastErr = '';

        const providerLists = await Promise.all(
          enabledProviders.map(async (provider): Promise<Post[]> => {
            const loaded = sandboxRuntime.getProvider(provider.id);
            if (!loaded) return [];
            loadedProvidersCount += 1;
            try {
              const posts = await loaded.getSearchPosts(trimmed, 1);
              successfulSearches += 1;
              return posts.map((p) => ({ ...p, provider: provider.id }));
            } catch (err: any) {
              lastErr = err?.message || 'Search failed';
              return [];
            }
          }),
        );

        if (requestId !== searchRequestRef.current) return;

        const allResults: Post[] = [];
        for (const list of providerLists) {
          allResults.push(...list);
        }

        setResults(allResults);
        if (loadedProvidersCount === 0) {
          setSearchError(
            'Enabled extension is not loaded. Open Extensions and tap Reinstall.',
          );
        } else if (successfulSearches === 0) {
          setSearchError(
            lastErr ||
              'Search failed across active extensions. Check your connection.',
          );
        }
      } finally {
        if (requestId === searchRequestRef.current) setLoading(false);
      }
    },
    [providers, runtimeVersion],
  );

  const handleChangeText = useCallback(
    (text: string) => {
      setQuery(text);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = null;

      const requestId = ++searchRequestRef.current;
      setResults([]);
      setSearchError(null);

      if (text.trim().length < 2) {
        setSearched(false);
        setLoading(false);
        return;
      }

      setSearched(true);
      setLoading(true);
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        void performSearch(text, requestId);
      }, 500);
    },
    [performSearch],
  );

  const handleSubmit = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = null;
    void performSearch(query, ++searchRequestRef.current);
  }, [performSearch, query]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      searchRequestRef.current += 1;
    },
    [],
  );

  const handlePostPress = (post: Post) => {
    navigation.navigate('Detail', {
      post,
      provider: post.provider || '',
    });
  };

  const hasEnabled = providers.some((p) => p.enabled);

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + 8, 40) },
        ]}
      >
        <Text style={styles.headerTitle}>Search</Text>
      </View>

      <SearchBar
        value={query}
        onChangeText={handleChangeText}
        onSubmit={handleSubmit}
        autoFocus={false}
      />

      {loading && <LoadingSpinner message="Searching providers..." />}

      {!loading && searchError && (
        <EmptyState
          icon="⚠️"
          title="Search Unavailable"
          subtitle={searchError}
          actionLabel={hasEnabled ? 'Retry' : 'Open Extensions'}
          onAction={
            hasEnabled
              ? handleSubmit
              : () => navigation.navigate('Extensions')
          }
          secondaryActionLabel={hasEnabled ? 'Extensions' : undefined}
          onSecondaryAction={
            hasEnabled ? () => navigation.navigate('Extensions') : undefined
          }
        />
      )}

      {!loading && !searchError && searched && results.length === 0 && (
        <EmptyState
          icon="🔍"
          title="No Results Found"
          subtitle="Try another movie or series title"
        />
      )}

      {!loading && results.length > 0 && (
        <FlatList
          data={results}
          keyExtractor={(item, index) => `${item.link}-${index}`}
          numColumns={NUM_COLUMNS}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.columnWrapper}
          renderItem={({ item }) => (
            <MediaCard
              post={item}
              width={CARD_WIDTH}
              onPress={handlePostPress}
            />
          )}
        />
      )}

      {!searched && !loading && (
        <View style={styles.hintContainer}>
          <Text style={styles.hintText}>
            {hasEnabled
              ? 'Search across all your enabled extensions'
              : 'Install an extension first to enable search'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  headerTitle: {
    color: '#E0E0E0',
    fontSize: 26,
    fontWeight: '800',
  },
  gridContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 80,
  },
  columnWrapper: {
    justifyContent: 'flex-start',
    gap: 10,
  },
  hintContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 100,
  },
  hintText: {
    color: '#616161',
    fontSize: 15,
    textAlign: 'center',
  },
});
