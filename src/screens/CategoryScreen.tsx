import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaCard, LoadingSpinner, EmptyState } from '../components/common';
import { useSettingsStore } from '../store/useSettingsStore';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import { hydrateInstalledProviders } from '../lib/sandbox/hydrateProviders';
import type { Post, RootStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProp = NativeStackScreenProps<RootStackParamList, 'Category'>['route'];

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = (SCREEN_WIDTH - 32 - 20) / 3;

export default function CategoryScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp>();
  const insets = useSafeAreaInsets();
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  const { title, filter, providerId } = route.params;

  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (pageNum: number) => {
      let loaded = sandboxRuntime.getProvider(providerId);
      if (!loaded) {
        await hydrateInstalledProviders();
        loaded = sandboxRuntime.getProvider(providerId);
      }

      if (!loaded) {
        setFetchError('Extension is not loaded.');
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      try {
        const items = await loaded.getPosts(filter, pageNum);
        const tagged = items.map((p) => ({ ...p, provider: providerId }));
        setFetchError(null);
        if (tagged.length === 0) {
          setHasMore(false);
        } else {
          setPosts((prev) =>
            pageNum === 1 ? tagged : [...prev, ...tagged],
          );
        }
      } catch (error: any) {
        console.error('Category fetch error:', error);
        if (pageNum === 1) {
          setFetchError(error?.message || 'Could not load category.');
        }
        setHasMore(false);
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [filter, providerId],
  );

  const reloadFirstPage = useCallback(() => {
    setLoading(true);
    setHasMore(true);
    setFetchError(null);
    setPage(1);
    fetchPage(1);
  }, [fetchPage]);

  useEffect(() => {
    reloadFirstPage();
  }, [reloadFirstPage]);

  const handleLoadMore = () => {
    if (!loadingMore && !loading && hasMore) {
      const next = page + 1;
      setPage(next);
      setLoadingMore(true);
      fetchPage(next);
    }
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
          onPress={() => navigation.goBack()}
          style={styles.backPill}
          hitSlop={10}
        >
          <Text style={styles.backBtn}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={{ width: 64 }} />
      </View>

      {loading ? (
        <LoadingSpinner fullScreen message="Loading titles..." />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={fetchError ? '📡' : '📭'}
          title={fetchError ? 'Failed to Load' : 'Nothing Found'}
          subtitle={fetchError || 'No titles returned for this category.'}
          actionLabel="Retry"
          onAction={reloadFirstPage}
        />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item, idx) => `${item.link}-${idx}`}
          numColumns={3}
          contentContainerStyle={[
            styles.grid,
            { paddingBottom: Math.max(insets.bottom + 24, 40) },
          ]}
          columnWrapperStyle={styles.row}
          showsVerticalScrollIndicator={false}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <MediaCard
              post={item}
              width={CARD_WIDTH}
              onPress={(p) =>
                navigation.navigate('Detail', {
                  post: p,
                  provider: p.provider || providerId,
                })
              }
            />
          )}
          ListFooterComponent={
            loadingMore ? <LoadingSpinner size="small" /> : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    flex: 1,
    color: '#E0E0E0',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginHorizontal: 8,
  },
  grid: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  row: {
    justifyContent: 'flex-start',
    gap: 10,
  },
});
