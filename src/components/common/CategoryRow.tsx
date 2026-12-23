import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { MediaCard } from './MediaCard';
import type { Post } from '../../types';

interface CategoryRowProps {
  title: string;
  posts: Post[];
  onPostPress: (post: Post) => void;
  onSeeAll?: () => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  progressMap?: Record<string, number>;
}

export function CategoryRow({
  title,
  posts,
  onPostPress,
  onSeeAll,
  loading = false,
  error,
  onRetry,
  progressMap,
}: CategoryRowProps) {
  if (!loading && !error && posts.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {onSeeAll && !error && (
          <TouchableOpacity onPress={onSeeAll} hitSlop={8}>
            <Text style={styles.seeAll}>See All ›</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          {[1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.skeletonWrap}>
              <View style={styles.skeleton} />
              <View style={styles.skeletonText} />
            </View>
          ))}
        </View>
      ) : error && posts.length === 0 ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText} numberOfLines={2}>
            {error}
          </Text>
          {onRetry && (
            <TouchableOpacity style={styles.retryChip} onPress={onRetry}>
              <Text style={styles.retryChipText}>Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item, index) => `${item.link}-${index}`}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <MediaCard
              post={item}
              onPress={onPostPress}
              progress={progressMap?.[item.link]}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 22,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  title: {
    color: '#E0E0E0',
    fontSize: 18,
    fontWeight: '700',
  },
  seeAll: {
    color: '#B388FF',
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: {
    paddingLeft: 16,
    paddingRight: 6,
  },
  loadingContainer: {
    flexDirection: 'row',
    paddingLeft: 16,
    gap: 10,
  },
  skeletonWrap: {
    gap: 6,
  },
  skeleton: {
    width: 112,
    height: 166,
    borderRadius: 10,
    backgroundColor: '#1E1E1E',
  },
  skeletonText: {
    width: 92,
    height: 11,
    borderRadius: 4,
    backgroundColor: '#191919',
  },
  errorBox: {
    marginHorizontal: 16,
    backgroundColor: '#181818',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  errorText: {
    flex: 1,
    color: '#9E9E9E',
    fontSize: 12,
  },
  retryChip: {
    backgroundColor: '#262038',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#7C4DFF',
  },
  retryChipText: {
    color: '#B388FF',
    fontSize: 12,
    fontWeight: '700',
  },
});
