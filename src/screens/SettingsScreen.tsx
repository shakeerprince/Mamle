import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  StatusBar,
  StyleSheet,
  Alert,
  Modal,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettingsStore } from '../store/useSettingsStore';
import { useProviderStore } from '../store/useProviderStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { useWatchlistStore } from '../store/useWatchlistStore';
import type { RootStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const QUALITIES: Array<'auto' | '1080p' | '720p' | '480p' | '360p'> = [
  'auto',
  '1080p',
  '720p',
  '480p',
  '360p',
];

export default function SettingsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const settings = useSettingsStore();
  const providers = useProviderStore((s) => s.providers);
  const clearHistory = useHistoryStore((s) => s.clearHistory);
  const clearWatchlist = useWatchlistStore((s) => s.clearWatchlist);
  const [showQualityModal, setShowQualityModal] = useState(false);

  const bg = settings.theme === 'amoled' ? '#000000' : '#0F0F0F';
  const activeProviders = providers.filter((p) => p.enabled);
  const extensionsSummary =
    activeProviders.length > 0
      ? `${activeProviders.length} active • ${activeProviders.map((p) => p.name).join(', ')}`
      : 'No extensions active • Tap to install';

  const handleClearHistory = () => {
    Alert.alert('Clear Watch History', 'Remove all watch history & resume positions?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearHistory() },
    ]);
  };

  const handleClearWatchlist = () => {
    Alert.alert('Clear Library', 'Remove all saved titles?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearWatchlist() },
    ]);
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
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        {/* Extensions */}
        <Text style={styles.sectionTitle}>EXTENSIONS</Text>
        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => navigation.navigate('Extensions')}
        >
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.settingLabel}>Manage Extensions</Text>
            <Text style={styles.settingDescription} numberOfLines={1}>
              {extensionsSummary}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        {/* Player */}
        <Text style={styles.sectionTitle}>PLAYER</Text>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() => setShowQualityModal(true)}
        >
          <View>
            <Text style={styles.settingLabel}>Default Quality</Text>
            <Text style={styles.settingDescription}>
              {settings.defaultQuality.toUpperCase()}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <View style={styles.settingItem}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.settingLabel}>Auto Play</Text>
            <Text style={styles.settingDescription}>
              Skip source picker if preferred quality or single source exists
            </Text>
          </View>
          <Switch
            value={settings.autoPlay}
            onValueChange={settings.setAutoPlay}
            trackColor={{ false: '#333', true: '#7C4DFF' }}
            thumbColor="#FFFFFF"
          />
        </View>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() =>
            settings.setExternalPlayer(
              settings.externalPlayer === 'none' ? 'vlc' : 'none',
            )
          }
        >
          <View>
            <Text style={styles.settingLabel}>Player Mode</Text>
            <Text style={styles.settingDescription}>
              {settings.externalPlayer === 'none'
                ? 'Built-in ExoPlayer (Recommended)'
                : 'Open Stream URL Externally'}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        {/* Appearance */}
        <Text style={styles.sectionTitle}>APPEARANCE</Text>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={() =>
            settings.setTheme(
              settings.theme === 'dark' ? 'amoled' : 'dark',
            )
          }
        >
          <View>
            <Text style={styles.settingLabel}>Theme</Text>
            <Text style={styles.settingDescription}>
              {settings.theme === 'dark'
                ? 'CloudStream Dark (#0F0F0F)'
                : 'AMOLED Pure Black (#000000)'}
            </Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        {/* Data */}
        <Text style={styles.sectionTitle}>DATA</Text>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={handleClearHistory}
        >
          <View>
            <Text style={styles.settingLabel}>Clear Watch History</Text>
            <Text style={styles.settingDescription}>
              Remove all watch history and resume positions
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.settingItem}
          onPress={handleClearWatchlist}
        >
          <View>
            <Text style={styles.settingLabel}>Clear Library</Text>
            <Text style={styles.settingDescription}>
              Remove all saved titles
            </Text>
          </View>
        </TouchableOpacity>

        {/* About */}
        <Text style={styles.sectionTitle}>ABOUT</Text>

        <View style={styles.settingItem}>
          <View>
            <Text style={styles.settingLabel}>Mamle</Text>
            <Text style={styles.settingDescription}>
              Version 1.0.0 • Extension-based MP4 & HLS player
            </Text>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Quality Picker Modal */}
      <Modal
        visible={showQualityModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowQualityModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowQualityModal(false)}
        >
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Preferred Quality</Text>
            {QUALITIES.map((q) => (
              <TouchableOpacity
                key={q}
                style={[
                  styles.modalOption,
                  settings.defaultQuality === q && styles.modalOptionActive,
                ]}
                onPress={() => {
                  settings.setDefaultQuality(q);
                  setShowQualityModal(false);
                }}
              >
                <Text style={styles.modalOptionText}>{q.toUpperCase()}</Text>
              </TouchableOpacity>
            ))}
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
  header: {
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 12,
  },
  headerTitle: {
    color: '#E0E0E0',
    fontSize: 26,
    fontWeight: '800',
  },
  scrollView: {
    flex: 1,
  },
  sectionTitle: {
    color: '#7C4DFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E1E1E',
  },
  settingLabel: {
    color: '#E0E0E0',
    fontSize: 15,
    fontWeight: '500',
  },
  settingDescription: {
    color: '#616161',
    fontSize: 13,
    marginTop: 2,
  },
  chevron: {
    color: '#616161',
    fontSize: 24,
    fontWeight: '300',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBox: {
    width: '80%',
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  modalTitle: {
    color: '#E0E0E0',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 12,
  },
  modalOption: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: '#252525',
  },
  modalOptionActive: {
    backgroundColor: 'rgba(124, 77, 255, 0.25)',
    borderWidth: 1,
    borderColor: '#7C4DFF',
  },
  modalOptionText: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '600',
  },
});
