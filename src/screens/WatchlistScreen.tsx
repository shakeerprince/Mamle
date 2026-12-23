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
import { EmptyState } from '../components/common';
import { useWatchlistStore } from '../store/useWatchlistStore';
import { useSettingsStore } from '../store/useSettingsStore';
import type { RootStackParamList, WatchlistItem } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function WatchlistScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { items, removeFromWatchlist } = useWatchlistStore();
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  const handlePress = (item: WatchlistItem) => {
    navigation.navigate('Detail', {
      post: item.post,
      provider: item.provider,
    });
  };

  const handleLongPress = (item: WatchlistItem) => {
    Alert.alert('Remove from Watchlist', `Remove "${item.post.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => removeFromWatchlist(item.post.link),
      },
    ]);
  };

  const renderItem = ({ item }: { item: WatchlistItem }) => (
    <TouchableOpacity
      style={styles.item}
      onPress={() => handlePress(item)}
      onLongPress={() => handleLongPress(item)}
      activeOpacity={0.75}
    >
      <Image
        source={{ uri: item.post.image }}
        style={styles.poster}
        resizeMode="cover"
      />
      <View style={styles.itemInfo}>
        <Text style={styles.itemTitle} numberOfLines={2}>
          {item.post.title}
        </Text>
        {item.mediaInfo?.genre && item.mediaInfo.genre.length > 0 && (
          <Text style={styles.itemMeta} numberOfLines={1}>
            {item.mediaInfo.genre.join(' • ')}
          </Text>
        )}
        <Text style={styles.itemDate}>
          Saved {new Date(item.addedAt).toLocaleDateString()}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + 8, 40) },
        ]}
      >
        <Text style={styles.headerTitle}>Library</Text>
        {items.length > 0 && (
          <Text style={styles.count}>{items.length} saved</Text>
        )}
      </View>

      {items.length === 0 ? (
        <EmptyState
          title="Library is Empty"
          subtitle="Tap + Watchlist on any movie or series to save it here."
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.post.link}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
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
  item: {
    flexDirection: 'row',
    backgroundColor: '#181818',
    borderRadius: 12,
    marginBottom: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#222222',
  },
  poster: {
    width: 80,
    height: 116,
    backgroundColor: '#1E1E1E',
  },
  itemInfo: {
    flex: 1,
    padding: 12,
    justifyContent: 'center',
  },
  itemTitle: {
    color: '#E0E0E0',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  itemMeta: {
    color: '#9E9E9E',
    fontSize: 12,
    marginBottom: 4,
  },
  itemDate: {
    color: '#616161',
    fontSize: 11,
  },
});
