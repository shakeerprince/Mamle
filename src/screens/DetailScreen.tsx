import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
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
import { LoadingSpinner, PlayIcon, DownloadIcon } from '../components/common';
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
  const { autoPlay, defaultQuality, externalPlayer, theme } =
    useSettingsStore();
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';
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
  const heroBackTop = Math.max(insets.top + 8, 42);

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
        {/* Backdrop / Poster Hero */}
        <View style={styles.heroContainer}>
          <Image
            source={{ uri: info.backdrop || info.image || post.image }}
            style={styles.heroImage}
            resizeMode="cover"
            blurRadius={4}
          />
          <View style={styles.heroOverlay} />

          <TouchableOpacity
            style={[styles.backButton, { top: heroBackTop }]}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>

          <View style={styles.heroContent}>
            <Image
              source={{ uri: info.image || post.image }}
              style={styles.poster}
              resizeMode="cover"
            />
            <View style={styles.heroInfo}>
              <Text style={styles.title} numberOfLines={3}>
                {info.title}
              </Text>
              <View style={styles.metaRow}>
                {info.year && <Text style={styles.metaText}>{info.year}</Text>}
                {info.language && (
                  <Text style={styles.metaText}>{info.language}</Text>
                )}
                {info.rating && (
                  <Text style={styles.metaText}>⭐ {info.rating}</Text>
                )}
              </View>
              {info.quality && (
                <Text style={styles.qualityLabel}>{info.quality}</Text>
              )}
            </View>
          </View>
        </View>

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
        <View style={styles.actionRow}>
          {!hasEpisodeSubpages && (
            <TouchableOpacity
              style={styles.playButton}
              onPress={() => handleFetchStreams(primaryPlayLink, primaryPlayType)}
              disabled={loadingStream}
            >
              <PlayIcon color="#FFFFFF" size={16} />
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
          >
            <Text style={styles.actionButtonText}>
              {inWatchlist ? '✓ Saved' : '+ Watchlist'}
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
            <Text style={styles.synopsis}>{info.synopsis}</Text>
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
                <PlayIcon color="#7C4DFF" size={16} />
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
                <PlayIcon color="#7C4DFF" size={16} />
              </TouchableOpacity>
            ))}
          </View>
        )}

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
              <View>
                <Text style={styles.modalTitle}>Select Source</Text>
                <Text style={styles.modalSubtitle}>
                  {extractedStreams.length} stream(s) ready to play
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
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
                      style={styles.sourceDownloadBtn}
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
  heroContainer: {
    height: 315,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 15, 15, 0.65)',
  },
  backButton: {
    position: 'absolute',
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 20,
  },
  heroContent: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  poster: {
    width: 102,
    height: 152,
    borderRadius: 10,
    backgroundColor: '#1E1E1E',
  },
  heroInfo: {
    flex: 1,
    marginLeft: 14,
    marginBottom: 4,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 4,
  },
  metaText: {
    color: '#B0BEC5',
    fontSize: 13,
  },
  qualityLabel: {
    color: '#B388FF',
    fontSize: 12,
    fontWeight: '700',
  },
  metaErrorBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: '#181818',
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
    backgroundColor: '#7C4DFF',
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
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  playButton: {
    flex: 1.2,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#7C4DFF',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#1E1E1E',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  actionButtonActive: {
    borderColor: '#7C4DFF',
    backgroundColor: 'rgba(124, 77, 255, 0.14)',
  },
  actionButtonText: {
    color: '#E0E0E0',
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
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  genrePillText: {
    color: '#9E9E9E',
    fontSize: 11,
    fontWeight: '600',
  },
  section: {
    paddingHorizontal: 16,
    marginTop: 14,
  },
  sectionTitle: {
    color: '#E0E0E0',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 8,
  },
  synopsis: {
    color: '#9E9E9E',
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
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  seasonTabActive: {
    backgroundColor: '#7C4DFF',
    borderColor: '#7C4DFF',
  },
  seasonTabText: {
    color: '#9E9E9E',
    fontSize: 13,
    fontWeight: '600',
  },
  seasonTabTextActive: {
    color: '#FFFFFF',
  },
  episodeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  episodeNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#252525',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  episodeNumberText: {
    color: '#7C4DFF',
    fontSize: 14,
    fontWeight: '700',
  },
  directLinkBadge: {
    minWidth: 38,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#252525',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  directLinkBadgeText: {
    color: '#B388FF',
    fontSize: 12,
    fontWeight: '700',
  },
  episodeInfo: {
    flex: 1,
  },
  episodeTitle: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '500',
  },
  episodeMeta: {
    color: '#616161',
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
    backgroundColor: '#181818',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '65%',
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    color: '#E0E0E0',
    fontSize: 18,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: '#9E9E9E',
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#252525',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    color: '#E0E0E0',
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
    backgroundColor: '#222222',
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
    color: '#E0E0E0',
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
    color: '#B388FF',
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
    backgroundColor: '#7C4DFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceDownloadBtn: {
    width: 48,
    height: 54,
    borderRadius: 10,
    backgroundColor: '#222222',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2D2D2D',
  },
});
