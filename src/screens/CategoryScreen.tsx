import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StatusBar,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { LoadingSpinner, EmptyState } from '../components/common';
import { Masthead, useLayout } from '../components/common/Design';
import { PosterGrid } from '../components/common/PosterGrid';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import { hydrateInstalledProviders } from '../lib/sandbox/hydrateProviders';
import type { Post, RootStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProp = NativeStackScreenProps<RootStackParamList, 'Category'>['route'];

export default function CategoryScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp>();
  const { bg } = useLayout();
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
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />
      <Masthead title={title} back={() => navigation.goBack()} />
      {loading ? <LoadingSpinner fullScreen message="Loading titles…" /> :
        !posts.length ? (
          <EmptyState title={fetchError ? 'Could not load titles' : 'Nothing here yet'}
            subtitle={fetchError || 'This category has no titles.'} actionLabel="Try again" onAction={reloadFirstPage} />
        ) : (
          <PosterGrid posts={posts} more={handleLoadMore} loadingMore={loadingMore}
            open={post => navigation.navigate('Detail', { post, provider: providerId })} />
        )}
    </View>
  );
}
