import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
  Modal,
  FlatList,
  Alert,
  Linking,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork, ink, Shade, ui, useLayout } from '../components/common/Design';
import { LoadingSpinner, PlayIcon, DownloadIcon, BackIcon, BookmarkIcon } from '../components/common';
import { useWatchlistStore } from '../store/useWatchlistStore';
import { useDownloadStore } from '../store/useDownloadStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { resolveStreams } from '../lib/extractors';
import sandboxRuntime from '../lib/sandbox/SandboxRuntime';
import { hydrateInstalledProviders } from '../lib/sandbox/hydrateProviders';
import type {
  RootStackParamList,
  MediaInfo,
  Episode,
  SeasonLink,
  Stream,
} from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProp = NativeStackScreenProps<RootStackParamList, 'Detail'>['route'];

export default function DetailScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp>();
  const insets = useSafeAreaInsets();
  const { post, provider } = route.params;

  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [selectedSeasonIndex, setSelectedSeasonIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [episodeError, setEpisodeError] = useState<string | null>(null);
  const [episodeRetry, setEpisodeRetry] = useState(0);
  const [loadingStream, setLoadingStream] = useState(false);

  const [extractedStreams, setExtractedStreams] = useState<Stream[]>([]);
  const [pendingEpisode, setPendingEpisode] = useState<Episode | undefined>();
  const [showSourceModal, setShowSourceModal] = useState(false);

  const { addToWatchlist, removeFromWatchlist, isInWatchlist } =
    useWatchlistStore();
  const startDownload = useDownloadStore((s) => s.startDownload);
  const { autoPlay, defaultQuality, externalPlayer } =
    useSettingsStore();
  const { bg, content, width, edge, wide, scale } = useLayout();
  const gutter = Math.max(edge, (width - 880) / 2);
  const narrow = content / scale < 350;
  const [expanded, setExpanded] = useState(false);
  const inWatchlist = isInWatchlist(post.link);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setMetaError(null);
    let loaded = sandboxRuntime.getProvider(provider);
    if (!loaded) {
      await hydrateInstalledProviders();
      loaded = sandboxRuntime.getProvider(provider);
    }

    if (!loaded) {
      setMetaError('Extension is not loaded. Enable it in Extensions Manager.');
      setLoading(false);
      return;
    }

    try {
      const info = await loaded.getMeta(post.link);
      setMediaInfo(info);
      setSelectedSeasonIndex(0);
    } catch (error: any) {
      console.error('Failed to load metadata:', error);
      setMetaError(error?.message || 'Could not load full details.');
    }
    setLoading(false);
  }, [post.link, provider]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const activeSeasonLink =
    mediaInfo?.linkList && mediaInfo.linkList.length > 0
      ? mediaInfo.linkList[selectedSeasonIndex]?.episodesLink
      : undefined;

  useEffect(() => {
    setEpisodes([]);
    setEpisodeError(null);
    if (!activeSeasonLink) {
      setLoadingEpisodes(false);
      return;
    }

    let cancelled = false;
    const loadEpisodes = async () => {
      setLoadingEpisodes(true);
      const loaded = sandboxRuntime.getProvider(provider);
      if (!loaded) {
        if (!cancelled) setLoadingEpisodes(false);
        return;
      }

      try {
        const eps = await loaded.getEpisodes(activeSeasonLink);
        if (!cancelled) {
          setEpisodes(eps);
          if (!eps.length) setEpisodeError('No episodes returned for this season.');
        }
      } catch (error: any) {
        if (!cancelled) setEpisodeError(error?.message || 'Unable to load episodes.');
      }
      if (!cancelled) setLoadingEpisodes(false);
    };

    loadEpisodes();
    return () => {
      cancelled = true;
    };
  }, [activeSeasonLink, provider, episodeRetry]);

  const launchPlayer = (streams: Stream[], initialIndex: number, ep?: Episode) => {
    const target = streams[initialIndex];
    if (externalPlayer !== 'none' && target?.url) {
      Linking.openURL(target.url).catch(() => {
        Alert.alert('External Player', 'Could not launch external player.');
      });
      return;
    }

    navigation.navigate('Player', {
      streams,
      title: ep ? `${post.title} - ${ep.title}` : post.title,
      post,
      provider,
      episode: ep,
      initialStreamIndex: initialIndex,
    });
  };

  const handleFetchStreams = async (
    link: string,
    type: 'movie' | 'series',
    ep?: Episode,
    forcePicker = false,
  ) => {
    setLoadingStream(true);
    let loaded = sandboxRuntime.getProvider(provider);
    if (!loaded) {
      await hydrateInstalledProviders();
      loaded = sandboxRuntime.getProvider(provider);
    }

    if (!loaded) {
      setLoadingStream(false);
      Alert.alert(
        'Extension Not Loaded',
        'Enable this extension in Extensions Manager first.',
      );
      return;
    }

    try {
      const rawStreams = await loaded.getStream(link, type);
      const streams = await resolveStreams(rawStreams);

      setLoadingStream(false);

      if (streams.length === 0) {
        Alert.alert(
          'No Streams Found',
          'Could not extract any playable MP4/MKV links from this title. Some mirrors may be temporarily down.',
        );
        return;
      }

      if (!forcePicker && autoPlay && streams.length === 1) {
        launchPlayer(streams, 0, ep);
        return;
      }

      // Check preferred quality match when autoPlay is enabled and not forced picker
      if (!forcePicker && autoPlay && defaultQuality !== 'auto') {
        const matchIdx = streams.findIndex((s) =>
          s.quality?.toLowerCase().includes(defaultQuality.toLowerCase()),
        );
        if (matchIdx >= 0) {
          launchPlayer(streams, matchIdx, ep);
          return;
        }
      }

      setPendingEpisode(ep);
      setExtractedStreams(streams);
      setShowSourceModal(true);
    } catch (error: any) {
      setLoadingStream(false);
      Alert.alert(
        'Extraction Failed',
        error?.message || 'Unable to fetch streaming links.',
      );
    }
  };

  const handleDownloadStream = (stream: Stream) => {
    setShowSourceModal(false);
    startDownload({
      post,
      provider,
      stream,
      episode: pendingEpisode,
    });
    Alert.alert(
      'Download Started',
      `Downloading "${post.title}" in the background. Check the Downloads tab for progress.`,
    );
  };

  const toggleWatchlist = () => {
    if (inWatchlist) {
      removeFromWatchlist(post.link);
    } else {
      addToWatchlist(post, provider, mediaInfo || undefined);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen message="Loading details..." />;
  }

  const info = mediaInfo || {
    title: post.title,
    synopsis: '',
    image: post.image,
    type: post.type || 'movie',
    quality: post.quality,
  };

  const linkList = info.linkList || [];
  const selectedSeason: SeasonLink | null =
    linkList.length > 0
      ? linkList[selectedSeasonIndex] ?? linkList[0]
      : null;
  const directLinks = selectedSeason?.directLinks ?? [];
  const hasEpisodeSubpages = linkList.some((s) => Boolean(s.episodesLink));
  const showSeasonTabs = linkList.length > 1;
  const primaryDirectLink = directLinks[0] ?? linkList[0]?.directLinks?.[0];
  const primaryPlayLink = primaryDirectLink?.link || post.link;
  const primaryPlayType = primaryDirectLink?.type || info.type;
  const heroBackTop = insets.top + 8;

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingTop: heroBackTop, paddingHorizontal: gutter, minHeight: wide ? 360 : 286 }}>
          <View style={StyleSheet.absoluteFill}>
            <Artwork uri={info.backdrop || info.image || post.image} title={info.title} blur={8} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: '#08091655' }]} />
            <Shade color={bg} />
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back"
            style={[ui.circle, { backgroundColor: '#090A14BB' }]} onPress={() => navigation.goBack()}>
            <BackIcon size={26} />
          </TouchableOpacity>
          <View style={{ flex: 1, minHeight: 24 }} />
          <View style={[ui.line, { gap: wide ? 24 : 14, alignItems: 'flex-end', paddingBottom: 8 }]}>
            <View style={{ width: Math.min(wide ? 178 : 124, content * (narrow ? 0.25 : 0.32)),
              aspectRatio: 0.68, overflow: 'hidden', borderRadius: 16, backgroundColor: ink.panel }}>
              <Artwork uri={info.image || post.image} title={info.title} />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <Text style={ui.section}>{info.type === 'series' ? 'SERIES' : 'MOVIE'}</Text>
              <Text accessibilityRole="header" style={[ui.title, { fontSize: wide ? 32 : narrow ? 19 : 23 }]}>{info.title}</Text>
              <View style={[ui.line, { flexWrap: 'wrap', gap: 6 }]}>
                {[info.year, info.language, info.quality, info.duration, info.rating && '★ ' + info.rating].map((value, i) =>
                  value ? <Text key={i} style={ui.meta}>{value}</Text> : null)}
              </View>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: Math.max(0, gutter - 16) }}>
        {/* Partial Meta Retry Banner */}
        {metaError && (
          <View style={styles.metaErrorBanner}>
            <Text style={styles.metaErrorText} numberOfLines={2}>
              {metaError}
            </Text>
            <TouchableOpacity style={styles.metaRetryBtn} onPress={loadMeta}>
              <Text style={styles.metaRetryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Action Buttons */}
        <View style={[styles.actionRow, { flexWrap: 'wrap' }]}>
          {!hasEpisodeSubpages && (
            <TouchableOpacity
              style={[styles.playButton, narrow && { flex: 0, width: '100%' }]}
              onPress={() => handleFetchStreams(primaryPlayLink, primaryPlayType)}
              disabled={loadingStream}
            >
              <PlayIcon color={ink.onPrimary} size={19} />
              <Text style={styles.playButtonText}>
                {loadingStream ? 'Extracting...' : 'Watch'}
              </Text>
            </TouchableOpacity>
          )}

          {!hasEpisodeSubpages && (
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() =>
                handleFetchStreams(primaryPlayLink, primaryPlayType, undefined, true)
              }
              disabled={loadingStream}
            >
              <DownloadIcon color="#E0E0E0" size={16} />
              <Text style={styles.actionButtonText}>Sources</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[
              styles.actionButton,
              inWatchlist && styles.actionButtonActive,
            ]}
            onPress={toggleWatchlist}
            accessibilityRole="button" accessibilityState={{ selected: inWatchlist }}
          >
            <BookmarkIcon color={inWatchlist ? ink.mint : ink.text} size={17} />
            <Text style={styles.actionButtonText}>
              {inWatchlist ? 'Saved' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Genre Chips */}
        {info.genre && info.genre.length > 0 && (
          <View style={styles.genreRow}>
            {info.genre.map((g, idx) => (
              <View key={`${g}-${idx}`} style={styles.genrePill}>
                <Text style={styles.genrePillText}>{g}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Synopsis */}
        {info.synopsis ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Synopsis</Text>
            <Text numberOfLines={expanded || info.synopsis.length <= 115 ? undefined : 4} style={styles.synopsis}>{info.synopsis}</Text>
            {info.synopsis.length > 115 && <TouchableOpacity onPress={() => setExpanded(v => !v)} style={{ paddingVertical: 10 }}>
              <Text style={ui.link}>{expanded ? 'Show less' : 'Read more'}</Text>
            </TouchableOpacity>}
          </View>
        ) : null}

        {/* Seasons / Releases */}
        {showSeasonTabs && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {hasEpisodeSubpages ? 'Seasons' : 'Releases / Qualities'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.seasonTabs}
            >
              {linkList.map((season, idx) => {
                const active = idx === selectedSeasonIndex;
                return (
                  <TouchableOpacity
                    key={`${season.title}-${season.episodesLink || idx}`}
                    style={[
                      styles.seasonTab,
                      active && styles.seasonTabActive,
                    ]}
                    onPress={() => setSelectedSeasonIndex(idx)}
                  >
                    <Text
                      style={[
                        styles.seasonTabText,
                        active && styles.seasonTabTextActive,
                      ]}
                    >
                      {season.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Direct Links / Quality Options */}
        {!loadingEpisodes && directLinks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {info.type === 'series' && !selectedSeason?.episodesLink
                ? 'Episodes / Links'
                : 'Select Quality / Link'}
            </Text>
            {directLinks.map((dl, idx) => (
              <TouchableOpacity
                key={`${dl.link}-${idx}`}
                style={styles.episodeItem}
                onPress={() =>
                  handleFetchStreams(
                    dl.link,
                    dl.type || info.type,
                    info.type === 'series'
                      ? {
                          title: dl.title || `Episode ${idx + 1}`,
                          link: dl.link,
                          episode: idx + 1,
                        }
                      : undefined,
                    true,
                  )
                }
              >
                <View style={styles.directLinkBadge}>
                  <Text style={styles.directLinkBadgeText}>
                    {dl.quality || selectedSeason?.quality || idx + 1}
                  </Text>
                </View>
                <View style={styles.episodeInfo}>
                  <Text style={styles.episodeTitle} numberOfLines={2}>
                    {dl.title || selectedSeason?.title || `Stream ${idx + 1}`}
                  </Text>
                  {(selectedSeason?.quality || dl.type) && (
                    <Text style={styles.episodeMeta}>
                      {selectedSeason?.quality ||
                        (dl.type === 'series' ? 'Episode' : 'Direct Source')}
                    </Text>
                  )}
                </View>
                <PlayIcon color={ink.primary} size={16} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Episodes */}
        {loadingEpisodes && <LoadingSpinner message="Loading episodes..." />}
        {episodeError && !loadingEpisodes && (
          <View style={styles.metaErrorBanner}>
            <Text style={styles.metaErrorText}>{episodeError}</Text>
            <TouchableOpacity style={styles.metaRetryBtn} onPress={() => setEpisodeRetry(n => n + 1)}>
              <Text style={styles.metaRetryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {!loadingEpisodes && episodes.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Episodes</Text>
            {episodes.map((ep) => (
              <TouchableOpacity
                key={ep.link}
                style={styles.episodeItem}
                disabled={loadingStream}
                onPress={() =>
                  handleFetchStreams(ep.link, 'series', ep, true)
                }
              >
                <View style={styles.episodeNumber}>
                  <Text style={styles.episodeNumberText}>{ep.episode}</Text>
                </View>
                <View style={styles.episodeInfo}>
                  <Text style={styles.episodeTitle}>{ep.title}</Text>
                  {ep.season && (
                    <Text style={styles.episodeMeta}>Season {ep.season}</Text>
                  )}
                </View>
                <PlayIcon color={ink.primary} size={16} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        </View>
        <View style={{ height: Math.max(insets.bottom + 24, 40) }} />
      </ScrollView>

      {/* Loading Stream Overlay */}
      {loadingStream && (
        <View style={styles.streamOverlay}>
          <LoadingSpinner message="Checking playback sources..." />
        </View>
      )}

      {/* Extracted Sources Modal (Play or Download) */}
      <Modal
        visible={showSourceModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSourceModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowSourceModal(false)}
        >
          <View
            style={[
              styles.modalContent,
              { paddingBottom: Math.max(insets.bottom + 16, 20) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Playback sources</Text>
                <Text style={styles.modalSubtitle}>
                  {extractedStreams.length} available
                </Text>
              </View>
              <TouchableOpacity
                accessibilityLabel="Close sources" style={styles.modalCloseBtn}
                onPress={() => setShowSourceModal(false)}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={extractedStreams}
              keyExtractor={(item, idx) => `${item.url}-${idx}`}
              renderItem={({ item, index }) => (
                <View style={styles.sourceRow}>
                  <TouchableOpacity
                    style={styles.sourcePlayArea}
                    onPress={() => {
                      setShowSourceModal(false);
                      launchPlayer(extractedStreams, index, pendingEpisode);
                    }}
                  >
                    <View style={styles.sourceInfo}>
                      <Text style={styles.sourceServer} numberOfLines={1}>
                        {item.server}
                      </Text>
                      <View style={styles.sourceTags}>
                        {item.quality && (
                          <View style={styles.sourceQualityTag}>
                            <Text style={styles.sourceQualityText}>
                              {item.quality}
                            </Text>
                          </View>
                        )}
                        <Text style={styles.sourceFormatText}>
                          {(item.type || 'mp4').toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.sourcePlayBadge}>
                      <PlayIcon color="#FFFFFF" size={14} />
                    </View>
                  </TouchableOpacity>

                  {item.isDownloadable !== false && (
                    <TouchableOpacity
                      accessibilityLabel={'Download ' + item.server} style={styles.sourceDownloadBtn}
                      onPress={() => handleDownloadStream(item)}
                    >
                      <DownloadIcon color="#B388FF" size={18} />
                    </TouchableOpacity>
                  )}
                </View>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  metaErrorBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: ink.panel,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#332940',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  metaErrorText: {
    flex: 1,
    color: '#B0BEC5',
    fontSize: 12,
  },
  metaRetryBtn: {
    backgroundColor: ink.action,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  metaRetryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  playButton: { ...ui.button, flex: 1.2, paddingHorizontal: 8 },
  playButtonText: ui.buttonText,
  actionButton: { ...ui.button, flex: 1, minWidth: 114, backgroundColor: ink.panel, paddingHorizontal: 7 },
  actionButtonActive: {
    borderColor: ink.primary,
    backgroundColor: 'rgba(124, 77, 255, 0.14)',
  },
  actionButtonText: {
    flexShrink: 1,
    color: ink.text,
    fontSize: 14,
    fontWeight: '600',
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 6,
    marginBottom: 6,
  },
  genrePill: {
    backgroundColor: ink.panel,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ink.hairline,
  },
  genrePillText: {
    color: ink.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  section: {
    paddingHorizontal: 16,
    marginTop: 14,
  },
  sectionTitle: {
    color: ink.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 8,
  },
  synopsis: {
    color: ink.muted,
    fontSize: 14,
    lineHeight: 22,
  },
  seasonTabs: {
    gap: 8,
  },
  seasonTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: ink.panel,
    borderWidth: 1,
    borderColor: ink.hairline,
  },
  seasonTabActive: {
    backgroundColor: ink.action,
    borderColor: ink.primary,
  },
  seasonTabText: {
    color: ink.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  seasonTabTextActive: {
    color: '#FFFFFF',
  },
  episodeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ink.panel,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  episodeNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ink.lifted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  episodeNumberText: {
    color: ink.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  directLinkBadge: {
    minWidth: 38,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: ink.lifted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  directLinkBadgeText: {
    color: ink.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  episodeInfo: {
    flex: 1,
  },
  episodeTitle: {
    color: ink.text,
    fontSize: 14,
    fontWeight: '500',
  },
  episodeMeta: {
    color: ink.muted,
    fontSize: 12,
    marginTop: 2,
  },
  streamOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 15, 15, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    width: '100%', maxWidth: 620, alignSelf: 'center',
    backgroundColor: ink.panel,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
    borderTopWidth: 1,
    borderTopColor: ink.hairline,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    color: ink.text,
    fontSize: 18,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: ink.muted,
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ink.lifted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    color: ink.text,
    fontSize: 14,
    fontWeight: '700',
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sourcePlayArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ink.lifted,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#2D2D2D',
  },
  sourceInfo: {
    flex: 1,
    marginRight: 10,
  },
  sourceServer: {
    color: ink.text,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  sourceTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sourceQualityTag: {
    backgroundColor: 'rgba(124, 77, 255, 0.25)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sourceQualityText: {
    color: ink.primary,
    fontSize: 10,
    fontWeight: '700',
  },
  sourceFormatText: {
    color: '#69F0AE',
    fontSize: 10,
    fontWeight: '700',
  },
  sourcePlayBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: ink.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceDownloadBtn: {
    width: 48,
    height: 54,
    borderRadius: 10,
    backgroundColor: ink.lifted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2D2D2D',
  },
});
