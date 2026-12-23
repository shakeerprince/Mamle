import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { ink, ui, useLayout } from './Design';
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
  const { edge, rail, columns, gap } = useLayout();
  if (!loading && !error && posts.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingHorizontal: edge }]}>
        <Text numberOfLines={2} style={styles.title}>{title}</Text>
        {onSeeAll && !error && (
          <TouchableOpacity onPress={onSeeAll} accessibilityRole="button" accessibilityLabel={`See all ${title}`} hitSlop={10}>
            <Text style={styles.seeAll}>See all  ›</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={[styles.loadingContainer, { paddingLeft: edge, gap }]}>
          {Array.from({length: columns + 1}, (_, i) => (
            <View key={i} style={[styles.skeletonWrap, { width: rail }]}>
              <View style={styles.skeleton} />
              <View style={styles.skeletonText} />
            </View>
          ))}
        </View>
      ) : error && posts.length === 0 ? (
        <View style={[styles.errorBox, { marginHorizontal: edge }]}>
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
          contentContainerStyle={{ paddingHorizontal: edge, gap }}
          initialNumToRender={columns + 1}
          windowSize={5}
          renderItem={({ item }) => (
            <MediaCard
              width={rail}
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
  container: { marginBottom: 24 },
  header: { ...ui.line, marginBottom: 12 },
  title: { ...ui.heading, fontSize: 19 },
  seeAll: ui.link,
  loadingContainer: { flexDirection: 'row' },
  skeletonWrap: { gap: 8 },
  skeleton: { width: '100%', aspectRatio: 0.68, borderRadius: 13, backgroundColor: ink.panel },
  skeletonText: { width: '75%', height: 12, borderRadius: 4, backgroundColor: ink.panel },
  errorBox: { ...ui.line, ...ui.panel },
  errorText: { ...ui.meta, flex: 1 },
  retryChip: { ...ui.chip, backgroundColor: ink.tint },
  retryChipText: ui.link,
});
