import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StatusBar,
  StyleSheet,
  BackHandler,
  FlatList,
  Modal,
  ActivityIndicator,
  GestureResponderEvent,
  useWindowDimensions,
} from 'react-native';
import Video, {
  type OnProgressData,
  type OnLoadData,
  type VideoRef,
  ResizeMode,
} from 'react-native-video';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHistoryStore } from '../store/useHistoryStore';
import { PlayIcon, PauseIcon, BackIcon } from '../components/common';
import type { RootStackParamList, Stream } from '../types';

type RouteProp = NativeStackScreenProps<RootStackParamList, 'Player'>['route'];

const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];
const RESIZE_MODES: Array<{ mode: ResizeMode; label: string }> = [
  { mode: ResizeMode.CONTAIN, label: 'Fit' },
  { mode: ResizeMode.COVER, label: 'Fill' },
  { mode: ResizeMode.STRETCH, label: 'Stretch' },
];

export default function PlayerScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp>();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const {
    streams,
    title,
    post,
    provider,
    episode,
    initialStreamIndex = 0,
  } = route.params;

  const videoRef = useRef<VideoRef>(null);
  const [streamIndex, setStreamIndex] = useState(initialStreamIndex);
  const [retryNonce, setRetryNonce] = useState(0);
  const selectedStream: Stream | undefined = streams[streamIndex] || streams[0];

  const [paused, setPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [locked, setLocked] = useState(false);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [speedIdx, setSpeedIdx] = useState(1); // 1.0x
  const [resizeIdx, setResizeIdx] = useState(0); // contain
  const [progressWidth, setProgressWidth] = useState(1);

  const lastSavedRef = useRef(0);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const resumedRef = useRef(false);
  const hideControlsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { addOrUpdate, getResumePosition } = useHistoryStore();

  const saveProgress = useCallback(
    (pos: number, dur: number) => {
      if (!post || !provider || dur <= 0) return;
      addOrUpdate({
        post,
        provider,
        position: pos,
        duration: dur,
        episode,
      });
    },
    [addOrUpdate, episode, post, provider],
  );

  const handleExit = useCallback(() => {
    saveProgress(currentTimeRef.current, durationRef.current);
    navigation.goBack();
  }, [navigation, saveProgress]);

  // Auto-hide controls
  useEffect(() => {
    if (showControls && !paused && !playbackError) {
      hideControlsTimeout.current = setTimeout(() => {
        setShowControls(false);
      }, 4000);
    }
    return () => {
      if (hideControlsTimeout.current) {
        clearTimeout(hideControlsTimeout.current);
      }
    };
  }, [showControls, paused, playbackError]);

  // Save on unmount & handle hardware back
  useEffect(() => {
    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        handleExit();
        return true;
      },
    );
    return () => {
      backHandler.remove();
      saveProgress(currentTimeRef.current, durationRef.current);
    };
  }, [handleExit, saveProgress]);

  const onProgress = useCallback(
    (data: OnProgressData) => {
      setCurrentTime(data.currentTime);
      currentTimeRef.current = data.currentTime;

      if (Math.abs(data.currentTime - lastSavedRef.current) >= 5) {
        lastSavedRef.current = data.currentTime;
        saveProgress(data.currentTime, durationRef.current);
      }
    },
    [saveProgress],
  );

  const onLoad = useCallback(
    (data: OnLoadData) => {
      setDuration(data.duration);
      durationRef.current = data.duration;
      setBuffering(false);
      setPlaybackError(null);

      if (!resumedRef.current && post) {
        resumedRef.current = true;
        const resumeAt = getResumePosition(post.link, episode?.link);
        if (resumeAt > 5 && resumeAt < data.duration - 10) {
          videoRef.current?.seek(resumeAt);
          setCurrentTime(resumeAt);
        }
      }
    },
    [episode?.link, getResumePosition, post],
  );

  const onBuffer = useCallback(({ isBuffering }: { isBuffering: boolean }) => {
    setBuffering(isBuffering);
  }, []);

  const seekBy = (seconds: number) => {
    const newTime = Math.max(0, Math.min(currentTime + seconds, duration));
    videoRef.current?.seek(newTime);
    setCurrentTime(newTime);
    currentTimeRef.current = newTime;
  };

  const handleSeekBarTouch = (e: GestureResponderEvent) => {
    if (duration <= 0 || progressWidth <= 0) return;
    const ratio = Math.max(
      0,
      Math.min(1, e.nativeEvent.locationX / progressWidth),
    );
    const target = ratio * duration;
    videoRef.current?.seek(target);
    setCurrentTime(target);
    currentTimeRef.current = target;
  };

  const formatTime = (seconds: number): string => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const sidePad = Math.max(insets.left, insets.right, 18);

  if (!selectedStream?.url) {
    return (
      <View style={styles.errorOverlay}>
        <StatusBar hidden />
        <Text style={styles.errorTitle}>No Stream Available</Text>
        <Text style={styles.errorMsg}>
          This source does not have a valid playback URL.
        </Text>
        <TouchableOpacity style={styles.errorBtn} onPress={handleExit}>
          <Text style={styles.errorBtnText}>← Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar hidden />

      <TouchableOpacity
        activeOpacity={1}
        onPress={() => setShowControls((prev) => !prev)}
        style={styles.videoContainer}
      >
        <Video
          key={`${selectedStream.url}-${streamIndex}-${retryNonce}`}
          ref={videoRef}
          source={{
            uri: selectedStream.url,
            headers: selectedStream.headers,
            ...(selectedStream.type === 'hls' ? { type: 'm3u8' } : {}),
            ...(selectedStream.type === 'dash' ? { type: 'mpd' } : {}),
          }}
          style={styles.video}
          resizeMode={RESIZE_MODES[resizeIdx].mode}
          paused={paused}
          rate={SPEEDS[speedIdx]}
          ignoreSilentSwitch="ignore"
          progressUpdateInterval={500}
          onProgress={onProgress}
          onLoad={onLoad}
          onBuffer={onBuffer}
          onError={(err) => {
            setBuffering(false);
            setPlaybackError(
              err?.error?.errorString ||
                err?.error?.localizedDescription ||
                'Failed to play this stream source.',
            );
          }}
          bufferConfig={{
            minBufferMs: 15000,
            maxBufferMs: 50000,
            bufferForPlaybackMs: 2500,
            bufferForPlaybackAfterRebufferMs: 5000,
          }}
        />
      </TouchableOpacity>

      {buffering && !playbackError && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#7C4DFF" />
          <Text style={styles.bufferingText}>Buffering stream...</Text>
        </View>
      )}

      {playbackError && (
        <View style={styles.errorOverlay}>
          <Text style={styles.errorTitle}>Playback Error</Text>
          <Text style={styles.errorMsg}>{playbackError}</Text>
          <View style={styles.errorActions}>
            <TouchableOpacity
              style={styles.errorBtn}
              onPress={() => {
                setPlaybackError(null);
                setBuffering(true);
                setRetryNonce((n) => n + 1);
              }}
            >
              <Text style={styles.errorBtnText}>Retry</Text>
            </TouchableOpacity>

            {streams.length > 1 && (
              <TouchableOpacity
                style={styles.errorBtn}
                onPress={() => setShowSourcePicker(true)}
              >
                <Text style={styles.errorBtnText}>Switch Source</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.errorBtn, styles.errorBtnSecondary]}
              onPress={handleExit}
            >
              <Text style={styles.errorBtnText}>← Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {showControls && locked && !playbackError && (
        <View style={[styles.lockedOverlay, { left: sidePad }]}>
          <TouchableOpacity
            style={styles.pillControlBtn}
            onPress={() => setLocked(false)}
          >
            <Text style={styles.pillControlText}>Unlock</Text>
          </TouchableOpacity>
        </View>
      )}

      {showControls && !locked && !playbackError && (
        <View style={styles.controlsOverlay}>
          {/* Top bar */}
          <View style={[styles.topBar, { paddingHorizontal: sidePad }]}>
            <TouchableOpacity onPress={handleExit} style={styles.controlBtn}>
              <BackIcon color="#FFFFFF" size={20} />
            </TouchableOpacity>

            <View style={styles.titleBlock}>
              <Text style={styles.playerTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.sourceBadge} numberOfLines={1}>
                {selectedStream.server}
              </Text>
            </View>

            <View style={styles.topRightBtns}>
              <TouchableOpacity
                onPress={() => setLocked(true)}
                style={styles.pillControlBtn}
              >
                <Text style={styles.pillControlText}>Lock</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowSourcePicker(true)}
                style={styles.pillControlBtn}
              >
                <Text style={styles.pillControlText}>Sources</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Center controls */}
          <View style={styles.centerControls}>
            <TouchableOpacity
              onPress={() => seekBy(-10)}
              style={styles.seekBtn}
            >
              <Text style={styles.seekBtnText}>-10s</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setPaused((p) => !p)}
              style={styles.playPauseBtn}
            >
              {paused ? (
                <PlayIcon color="#FFFFFF" size={28} />
              ) : (
                <PauseIcon color="#FFFFFF" size={28} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => seekBy(10)}
              style={styles.seekBtn}
            >
              <Text style={styles.seekBtnText}>+10s</Text>
            </TouchableOpacity>
          </View>

          {/* Bottom bar */}
          <View style={[styles.bottomBar, { paddingHorizontal: sidePad }]}>
            <View
              style={styles.progressContainer}
              onLayout={(e) => setProgressWidth(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => true}
              onResponderRelease={handleSeekBarTouch}
            >
              <View style={styles.progressBar}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width:
                        duration > 0
                          ? `${(currentTime / duration) * 100}%`
                          : '0%',
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.bottomMetaRow}>
              <Text style={styles.timeText}>
                {formatTime(currentTime)} / {formatTime(duration)}
              </Text>

              <View style={styles.quickControls}>
                <TouchableOpacity
                  style={styles.pillBtn}
                  onPress={() =>
                    setSpeedIdx((prev) => (prev + 1) % SPEEDS.length)
                  }
                >
                  <Text style={styles.pillBtnText}>{SPEEDS[speedIdx]}x</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.pillBtn}
                  onPress={() =>
                    setResizeIdx((prev) => (prev + 1) % RESIZE_MODES.length)
                  }
                >
                  <Text style={styles.pillBtnText}>
                    {RESIZE_MODES[resizeIdx].label}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Source picker modal */}
      <Modal
        visible={showSourcePicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSourcePicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowSourcePicker(false)}
        >
          <View
            style={[
              styles.modalContent,
              { maxHeight: Math.min(windowHeight * 0.72, 340) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Video Source</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowSourcePicker(false)}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={streams}
              keyExtractor={(item, index) => `${item.url}-${index}`}
              renderItem={({ item, index }) => (
                <TouchableOpacity
                  style={[
                    styles.sourceItem,
                    index === streamIndex && styles.sourceItemActive,
                  ]}
                  onPress={() => {
                    setPlaybackError(null);
                    setBuffering(true);
                    setStreamIndex(index);
                    setRetryNonce((n) => n + 1);
                    setShowSourcePicker(false);
                  }}
                >
                  <Text style={styles.sourceServer} numberOfLines={1}>
                    {item.server}
                  </Text>
                  {item.quality && (
                    <Text style={styles.sourceQuality}>{item.quality}</Text>
                  )}
                </TouchableOpacity>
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
    backgroundColor: '#000000',
  },
  videoContainer: {
    flex: 1,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  bufferingText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    color: '#FF5252',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  errorMsg: {
    color: '#B0BEC5',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 18,
    maxWidth: 420,
  },
  errorActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  errorBtn: {
    backgroundColor: '#7C4DFF',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  errorBtnSecondary: {
    backgroundColor: '#2A2A2A',
  },
  errorBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  lockedOverlay: {
    position: 'absolute',
    top: 20,
  },
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 16,
  },
  topRightBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  controlBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillControlBtn: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  pillControlText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  titleBlock: {
    flex: 1,
    marginHorizontal: 12,
    alignItems: 'center',
  },
  playerTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  sourceBadge: {
    color: '#B388FF',
    fontSize: 11,
    marginTop: 2,
  },
  centerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 44,
  },
  seekBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seekBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  playPauseBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(124, 77, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    paddingBottom: 18,
  },
  progressContainer: {
    height: 28,
    justifyContent: 'center',
  },
  progressBar: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderRadius: 2,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#7C4DFF',
    borderRadius: 2,
  },
  bottomMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  timeText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '500',
  },
  quickControls: {
    flexDirection: 'row',
    gap: 8,
  },
  pillBtn: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pillBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1E1E1E',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    color: '#E0E0E0',
    fontSize: 17,
    fontWeight: '700',
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: '700',
  },
  sourceItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: '#252525',
  },
  sourceItemActive: {
    backgroundColor: 'rgba(124, 77, 255, 0.2)',
    borderWidth: 1,
    borderColor: '#7C4DFF',
  },
  sourceServer: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
    marginRight: 8,
  },
  sourceQuality: {
    color: '#B388FF',
    fontSize: 13,
    fontWeight: '600',
  },
});
