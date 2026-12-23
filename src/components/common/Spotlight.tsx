import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useWatchlistStore } from '../../store/useWatchlistStore';
import type { Post } from '../../types';
import { Artwork, Shade, ink, ui, useLayout } from './Design';
import { BookmarkIcon, PlayIcon } from './SvgIcons';

export function Spotlight({ posts, open }: { posts: Post[]; open: (post: Post) => void }) {
  const { hero, content, edge, wide, scale } = useLayout();
  const [index, setIndex] = useState(0);
  const pager = useRef<ScrollView>(null);
  const { isInWatchlist, addToWatchlist, removeFromWatchlist } = useWatchlistStore();

  return (
    <View style={{ marginHorizontal: edge }}>
      <View style={styles.frame}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
          ref={pager} onMomentumScrollEnd={e => setIndex(Math.round(e.nativeEvent.contentOffset.x / content))}>
          {posts.map((post, i) => {
            const saved = isInWatchlist(post.link);
            const meta = [post.type && (post.type === 'series' ? 'Series' : 'Movie'), post.quality].filter(Boolean).join('   ·   ');
            return (
              <View key={post.link + i} style={{ width: content, minHeight: hero, justifyContent: 'flex-end' }}>
                <View style={StyleSheet.absoluteFill}>
                  <Artwork uri={post.image} title={post.title} />
                  <Shade wide={wide} />
                </View>
                <View style={{ padding: wide ? 30 : 18, width: wide ? '61%' : '100%', paddingTop: 74 }}>
                  <TouchableOpacity activeOpacity={0.85} onPress={() => open(post)} accessibilityRole="button">
                    <View style={[ui.line, { flexWrap: 'wrap', marginBottom: 5 }]}>
                      <Text style={[ui.section, { color: ink.mint }]}>SPOTLIGHT</Text>
                      {!!meta && <Text style={styles.meta}>{meta}</Text>}
                    </View>
                    <Text numberOfLines={2} style={[styles.title, { fontSize: wide ? 36 : content < 330 ? 22 : 26 }]}>{post.title}</Text>
                  </TouchableOpacity>
                  <View style={[ui.line, { marginTop: 16 }]}>
                    <TouchableOpacity accessibilityRole="button" onPress={() => open(post)} style={[ui.button, { flexShrink: 1 }]}>
                      <PlayIcon size={19} color={ink.onPrimary} />
                      <Text style={ui.buttonText}>Watch</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.save} accessibilityRole="button"
                      accessibilityLabel={saved ? 'Remove from library' : 'Save to library'} accessibilityState={{ selected: saved }}
                      onPress={() => saved ? removeFromWatchlist(post.link) : addToWatchlist(post, post.provider!)}>
                      <BookmarkIcon size={18} color={saved ? ink.mint : ink.text} />
                      {content / scale > 308 && <Text style={[ui.label, saved && { color: ink.mint }]}>{saved ? 'Saved' : 'Save'}</Text>}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>
      <View style={styles.paging}>
        {posts.length > 1 && posts.map((item, i) => (
          <TouchableOpacity key={item.link + i} style={styles.target}
            accessibilityLabel={`Spotlight ${i + 1} of ${posts.length}`}
            accessibilityRole="button" accessibilityState={{ selected: i === index }}
            onPress={() => { setIndex(i); pager.current?.scrollTo({ x: content * i, animated: true }); }}>
            <View style={[styles.dot, i === index && styles.active]} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 22, backgroundColor: ink.panel },
  title: { fontWeight: '900', color: ink.text, letterSpacing: -0.7, textShadowColor: '#0009', textShadowRadius: 5 },
  meta: { fontWeight: '600', fontSize: 13, color: ink.text },
  save: { ...ui.button, backgroundColor: '#30313FD9', paddingHorizontal: 14, borderWidth: 1, borderColor: '#FFFFFF32' },
  paging: { ...ui.line, height: 32, gap: 0, justifyContent: 'center' },
  target: { minWidth: 24, height: 32, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#464657' },
  active: { width: 21, backgroundColor: ink.primary },
});
