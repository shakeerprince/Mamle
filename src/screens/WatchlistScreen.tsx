import React, { useState } from 'react';
import { View, ScrollView, StatusBar, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BookmarkIcon, EmptyState } from '../components/common';
import { Chip, ink, Masthead, useLayout } from '../components/common/Design';
import { PosterGrid } from '../components/common/PosterGrid';
import { useWatchlistStore } from '../store/useWatchlistStore';
import { useHistoryStore } from '../store/useHistoryStore';
import type { Post, RootStackParamList } from '../types';

export default function WatchlistScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { items, removeFromWatchlist } = useWatchlistStore();
  const { items: watched, removeItem } = useHistoryStore();
  const { bg, edge } = useLayout();
  const [history, setHistory] = useState(false);
  // The most recent episode represents a series in History.
  const latest = new Map<string, typeof watched[number]>();
  for (const entry of watched) {
    if (!latest.has(entry.post.link)) latest.set(entry.post.link, entry);
  }
  const entries = history ? Array.from(latest.values()) : items;
  function remove(post: Post) {
    Alert.alert(history ? 'Remove from history?' : 'Remove from saved titles?', post.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => history ? removeItem(post.link) : removeFromWatchlist(post.link) },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />
      <Masthead title="Library" />
      <View style={{ marginBottom: 12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: edge, gap: 8 }}>
          <Chip active={!history} label={'Saved  ' + items.length} onPress={() => setHistory(false)} />
          <Chip active={history} label={'History  ' + latest.size} onPress={() => setHistory(true)} />
        </ScrollView>
      </View>
      {entries.length ? (
        <PosterGrid key={String(history)} posts={entries.map(item => ({ ...item.post, provider: item.provider }))}
          open={post => navigation.navigate('Detail', { post, provider: post.provider! })} remove={remove}
          progress={post => {
            const recent = latest.get(post.link);
            return recent && recent.duration > 0 ? recent.position / recent.duration : undefined;
          }}
          caption={post => history ? latest.get(post.link)?.episode?.title :
            items.find(i => i.post.link === post.link)?.mediaInfo?.genre?.join(' · ')} />
      ) : (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
          <EmptyState icon={<BookmarkIcon color={ink.primary} size={28} />}
            title={history ? 'No watch history' : 'Save something for later'}
            subtitle={history ? 'Titles appear here as you watch.' : 'Tap Save on a movie or series to keep it here.'}
            actionLabel="Browse titles" onAction={() => navigation.navigate('MainTabs', { screen: 'Home' })} />
        </ScrollView>
      )}
    </View>
  );
}
