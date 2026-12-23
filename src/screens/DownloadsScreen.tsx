import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  StatusBar,
  StyleSheet,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState, PlayIcon } from '../components/common';
import { useDownloadStore } from '../store/useDownloadStore';
import { useSettingsStore } from '../store/useSettingsStore';
import type { DownloadItem, RootStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export default function DownloadsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { items, cancelDownload, removeDownload } = useDownloadStore();
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  const handlePlayOffline = (item: DownloadItem) => {
    if (item.status !== 'completed' || !item.filePath) return;
    navigation.navigate('Player', {
      streams: [
        {
          server: 'Offline File',
          url: item.filePath,
          quality: item.stream.quality,
          type: item.stream.type || 'mp4',
        },
      ],
      title: item.episode
        ? `${item.post.title} - ${item.episode.title}`
        : item.post.title,
      post: item.post,
      provider: item.provider,
      episode: item.episode,
    });
  };

  const handleDelete = (item: DownloadItem) => {
    Alert.alert(
      item.status === 'downloading' ? 'Cancel Download' : 'Delete Download',
      `Remove "${item.post.title}"?`,
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            if (item.status === 'downloading') {
              cancelDownload(item.id);
            } else {
              removeDownload(item.id);
            }
          },
        },
      ],
    );
  };

  const renderItem = ({ item }: { item: DownloadItem }) => {
    const isCompleted = item.status === 'completed';
    const isDownloading = item.status === 'downloading';

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.8}
        onPress={() => isCompleted && handlePlayOffline(item)}
        onLongPress={() => handleDelete(item)}
      >
        <Image
          source={{ uri: item.post.image }}
          style={styles.poster}
          resizeMode="cover"
        />

        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {item.post.title}
          </Text>

          <Text style={styles.serverText} numberOfLines={1}>
            {item.stream.server}
          </Text>

          {isDownloading && (
            <View style={styles.progressSection}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${item.progress}%` },
                  ]}
                />
              </View>
              <Text style={styles.statusText}>
                {item.progress}%{' '}
                {item.totalBytes
                  ? `• ${formatBytes(item.downloadedBytes)} / ${formatBytes(item.totalBytes)}`
                  : ''}
              </Text>
            </View>
          )}

          {isCompleted && (
            <Text style={styles.completedText}>
              Downloaded {formatBytes(item.totalBytes) || 'Ready offline'}
            </Text>
          )}

          {item.status === 'failed' && (
            <Text style={styles.failedText} numberOfLines={1}>
              Failed: {item.error || 'Unknown error'}
            </Text>
          )}
        </View>

        <View style={styles.actions}>
          {isCompleted && (
            <TouchableOpacity
              style={styles.playBtn}
              onPress={() => handlePlayOffline(item)}
            >
              <PlayIcon color="#FFFFFF" size={14} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => handleDelete(item)}
          >
            <Text style={styles.deleteBtnText}>✕</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + 8, 40) },
        ]}
      >
        <Text style={styles.headerTitle}>Downloads</Text>
        {items.length > 0 && (
          <Text style={styles.count}>{items.length} file(s)</Text>
        )}
      </View>

      {items.length === 0 ? (
        <EmptyState
          title="No Downloads Yet"
          subtitle="Tap Sources on any movie or series to download MP4/MKV files for offline viewing."
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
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
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 12,
  },
  headerTitle: {
    color: '#E0E0E0',
    fontSize: 26,
    fontWeight: '800',
  },
  count: {
    color: '#616161',
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 80,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#181818',
    borderRadius: 12,
    marginBottom: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#222222',
    alignItems: 'center',
  },
  poster: {
    width: 72,
    height: 104,
    backgroundColor: '#1E1E1E',
  },
  info: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  title: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  serverText: {
    color: '#9E9E9E',
    fontSize: 12,
    marginBottom: 6,
  },
  progressSection: {
    gap: 4,
  },
  progressTrack: {
    height: 4,
    backgroundColor: '#2A2A2A',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#7C4DFF',
  },
  statusText: {
    color: '#B388FF',
    fontSize: 11,
  },
  completedText: {
    color: '#69F0AE',
    fontSize: 12,
    fontWeight: '600',
  },
  failedText: {
    color: '#FF5252',
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
    gap: 6,
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#7C4DFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#252525',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    color: '#FF5252',
    fontSize: 14,
    fontWeight: '700',
  },
});
