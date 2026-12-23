import React from 'react';
import { FlatList, View } from 'react-native';
import { MediaCard } from './MediaCard';
import { useLayout } from './Design';
import { LoadingSpinner } from './LoadingSpinner';
import type { Post } from '../../types';

interface Props {
  posts: Post[];
  open: (post: Post) => void;
  remove?: (post: Post) => void;
  more?: () => void;
  loadingMore?: boolean;
  caption?: (post: Post) => string | undefined;
  progress?: (post: Post) => number | undefined;
}

export function PosterGrid({ posts, open, remove, more, loadingMore, caption, progress }: Props) {
  const { columns, card, gap, edge, bottom } = useLayout();
  return (
    <FlatList key={columns} numColumns={columns} data={posts}
      keyExtractor={(item, idx) => `${item.provider}/${item.link}/${idx}`}
      contentContainerStyle={{ paddingHorizontal: edge, paddingBottom: bottom, paddingTop: 6 }}
      columnWrapperStyle={columns > 1 ? { gap } : undefined}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false} onEndReached={more} onEndReachedThreshold={0.4}
      ItemSeparatorComponent={() => <View style={{ height: 18 }} />}
      renderItem={({ item }) => (
        <MediaCard post={item} width={card} onPress={open} onLongPress={remove}
          caption={caption?.(item)} progress={progress?.(item)} />
      )}
      ListFooterComponent={loadingMore ? <LoadingSpinner size="small" /> : null}
    />
  );
}
