import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Dimensions,
  StyleSheet,
} from 'react-native';
import type { Post } from '../../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH * 0.3;

interface MediaCardProps {
  post: Post;
  onPress: (post: Post) => void;
  size?: 'small' | 'medium' | 'large';
  /** Optional 0..1 watch progress for Continue Watching row */
  progress?: number;
  width?: number;
}

export function MediaCard({
  post,
  onPress,
  size = 'medium',
  progress,
  width,
}: MediaCardProps) {
  const cardWidth =
    width ??
    (size === 'small'
      ? CARD_WIDTH * 0.85
      : size === 'large'
        ? CARD_WIDTH * 1.18
        : CARD_WIDTH);
  const cardHeight = cardWidth * 1.48;

  return (
    <TouchableOpacity
      onPress={() => onPress(post)}
      activeOpacity={0.75}
      style={[styles.container, { width: cardWidth }]}
    >
      <View
        style={[
          styles.imageContainer,
          { width: cardWidth, height: cardHeight },
        ]}
      >
        {post.image ? (
          <Image
            source={{ uri: post.image }}
            style={styles.image}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>
              {post.title.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}

        {/* Bottom gradient fade */}
        <View style={styles.gradientOverlay} />

        {/* Quality badge */}
        {post.quality && (
          <View style={styles.qualityBadge}>
            <Text style={styles.qualityText}>{post.quality}</Text>
          </View>
        )}

        {/* Type badge */}
        {post.type && (
          <View style={styles.typeBadge}>
            <Text style={styles.typeText}>
              {post.type === 'series' ? 'TV' : 'MOV'}
            </Text>
          </View>
        )}

        {/* Progress bar for Continue Watching */}
        {typeof progress === 'number' && progress > 0 && (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.round(progress * 100))}%` },
              ]}
            />
          </View>
        )}
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {post.title}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    marginRight: 10,
    marginBottom: 10,
  },
  imageContainer: {
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#252525',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#222222',
  },
  placeholderText: {
    color: '#7C4DFF',
    fontSize: 28,
    fontWeight: '800',
  },
  gradientOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 44,
    backgroundColor: 'rgba(15, 15, 15, 0.45)',
  },
  qualityBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  qualityText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  typeBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(15, 15, 15, 0.78)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  typeText: {
    color: '#B388FF',
    fontSize: 9,
    fontWeight: '700',
  },
  progressTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#7C4DFF',
  },
  title: {
    color: '#E0E0E0',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 6,
    lineHeight: 16,
  },
});
