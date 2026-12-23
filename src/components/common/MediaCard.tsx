import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { Post } from '../../types';
import { Artwork, ink } from './Design';

interface Props {
  post: Post;
  width: number;
  onPress: (post: Post) => void;
  onLongPress?: (post: Post) => void;
  progress?: number;
  caption?: string;
}

export function MediaCard({ post, width, onPress, onLongPress, progress, caption }: Props) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={[post.title, post.quality, caption].filter(Boolean).join(', ')}
      accessibilityHint={onLongPress ? 'Hold to remove from library' : undefined}
      activeOpacity={0.75} onPress={() => onPress(post)}
      onLongPress={onLongPress ? () => onLongPress(post) : undefined} style={{ width }}>
      <View style={styles.poster}>
        <Artwork uri={post.image} title={post.title} />
        {!!post.quality && <View style={styles.badge}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.quality}>{post.quality}</Text>
        </View>}
        {!!progress && progress > 0 && <View style={styles.track}>
          <View style={{ height: 4, width: `${Math.min(100, Math.round(progress * 100))}%`, backgroundColor: ink.mint }} />
        </View>}
      </View>
      <Text style={styles.title} numberOfLines={2}>{post.title}</Text>
      {!!caption && <Text style={styles.caption} numberOfLines={1}>{caption}</Text>}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  poster: { width: '100%', aspectRatio: 0.68, borderRadius: 13, overflow: 'hidden', backgroundColor: ink.panel },
  badge: { position: 'absolute', maxWidth: '88%', left: 6, top: 6, borderRadius: 6, backgroundColor: '#10111CE8', paddingHorizontal: 6, paddingVertical: 3 },
  quality: { color: ink.text, fontSize: 10, fontWeight: '800' },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#666879' },
  title: { marginTop: 7, color: ink.text, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  caption: { marginTop: 2, fontSize: 12, color: ink.muted },
});
