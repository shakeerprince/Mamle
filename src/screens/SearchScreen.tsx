import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StatusBar, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { EmptyState, LoadingSpinner, SearchBar, SearchIcon } from '../components/common';
import { Chip, ink, Masthead, ui, useLayout } from '../components/common/Design';
import { SourcePicker } from '../components/common/SourcePicker';
import { PosterGrid } from '../components/common/PosterGrid';
import { useProviderStore } from '../store/useProviderStore';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import { hydrateInstalledProviders } from '../lib/sandbox/hydrateProviders';
import type { Post, RootStackParamList } from '../types';

export default function SearchScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { edge, bg } = useLayout();
  const { providers, activeProviderId } = useProviderStore();
  const sources = useMemo(() => {
    const enabled = providers.filter(p => p.enabled);
    const active = enabled.find(p => p.id === activeProviderId);
    return active ? [active] : enabled;
  }, [providers, activeProviderId]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Post[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('All');
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const term = query.trim();
  const canSearch = term.length >= 2 && sources.length > 0;

  const search = useCallback(async () => {
    if (!canSearch) return;
    clearTimeout(timer.current);
    const id = ++request.current;
    setError('');
    setLoading(true);
    try {
      if (sources.some(p => !sandboxRuntime.getProvider(p.id))) await hydrateInstalledProviders();
      if (request.current !== id) return;
      const batches = await Promise.all(sources.map(async p => {
        try {
          const runtime = sandboxRuntime.getProvider(p.id);
          if (!runtime) return null;
          const posts = await runtime.getSearchPosts(term, 1);
          return posts.map(post => ({ ...post, provider: p.id }));
        } catch {
          return null;
        }
      }));
      if (request.current !== id) return;
      const matches: Post[] = [];
      batches.forEach(list => { if (list) matches.push(...list); });
      setResults(matches);
      if (batches.every(list => !list)) setError('Check your connection or select another source.');
      else if (batches.includes(null)) setError('Some sources did not respond.');
    } catch {
      if (request.current === id) setError('Open Extensions to reload your sources.');
    } finally {
      if (request.current === id) setLoading(false);
    }
  }, [sources, term, canSearch]);

  useEffect(() => {
    setResults([]);
    setError('');
    setFilter('All');
    setLoading(canSearch);
    if (canSearch) timer.current = setTimeout(search, 400);
    return () => {
      clearTimeout(timer.current);
      request.current++;
    };
  }, [search, canSearch]);

  const shown = results.filter(p => filter === 'All' || p.type === (filter === 'Movies' ? 'movie' : 'series'));
  const manage = () => navigation.navigate('Extensions');
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle="light-content" backgroundColor={bg} />
      <Masthead title="Search"><SourcePicker /></Masthead>
      <SearchBar value={query} onChangeText={setQuery} onSubmit={search} />
      {!sources.length ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <EmptyState title="No sources enabled" subtitle="Enable an extension to search its catalog."
            actionLabel="Manage extensions" onAction={manage} />
        </ScrollView>
      ) : !canSearch ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: edge, gap: 16 }}>
          <Text style={ui.meta}>{term ? 'Enter at least two characters.' : 'Browse by category or search by title.'}</Text>
          {sources.map(p => {
            const runtime = sandboxRuntime.getProvider(p.id);
            if (!runtime) return null;
            return <View key={p.id} style={{ gap: 12 }}>
              <Text style={ui.title}>{p.name}</Text>
              <View style={[ui.line, { flexWrap: 'wrap' }]}>
                {[...runtime.catalog, ...runtime.genres].map((c, i) =>
                  <Chip key={c.filter + i} label={c.title} onPress={() => navigation.navigate('Category', {
                    filter: c.filter, title: c.title, providerId: p.id,
                  })} />
                )}
              </View>
            </View>;
          })}
        </ScrollView>
      ) : loading ? <LoadingSpinner message="Searching…" /> : !results.length ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <EmptyState icon={<SearchIcon color={ink.primary} size={28} />}
            title={error ? 'Search unavailable' : 'No matches'} subtitle={error || 'Try another title or a different source.'}
            actionLabel={error ? 'Try again' : 'Clear search'} onAction={error ? search : () => setQuery('')} />
        </ScrollView>
      ) : (
        <>
          <View style={{ marginVertical: 12 }}>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: edge, gap: 8 }}>
              {['All', 'Movies', 'Series'].map(f => <Chip key={f} active={filter === f}
                label={f === 'All' ? 'All  ' + results.length : f} onPress={() => setFilter(f)} />)}
            </ScrollView>
            {!!error && <Text style={[ui.meta, { paddingHorizontal: edge }]}>{error}</Text>}
          </View>
          {shown.length ? <PosterGrid posts={shown} open={post => navigation.navigate('Detail', { post, provider: post.provider! })}
            caption={post => sources.length > 1 ? sources.find(p => p.id === post.provider)?.name : undefined} />
            : <EmptyState title="No matches in this filter" actionLabel="Show all" onAction={() => setFilter('All')} />}
        </>
      )}
    </View>
  );
}
