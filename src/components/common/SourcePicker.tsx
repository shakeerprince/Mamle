import React, { useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, { Path } from 'react-native-svg';
import { useProviderStore } from '../../store/useProviderStore';
import type { RootStackParamList } from '../../types';
import { ink, ui, useLayout } from './Design';
import { ExtensionIcon } from './SvgIcons';

export function SourcePicker() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [visible, setVisible] = useState(false);
  const { providers, activeProviderId, setActiveProvider, toggleProvider } = useProviderStore();
  const { bottom, content, height } = useLayout();
  const enabled = providers.filter(p => p.enabled);
  const selected = enabled.find(p => p.id === activeProviderId);
  const name = selected?.name || (enabled.length === 1 ? enabled[0].name : enabled.length ? 'All sources' : 'Extensions');
  const manage = () => {
    setVisible(false);
    navigation.navigate('Extensions');
  };
  const choose = (id: string | null) => {
    setActiveProvider(id);
    setVisible(false);
  };

  return (
    <>
      <TouchableOpacity style={[styles.trigger, { maxWidth: Math.min(240, content * 0.48) }]}
        accessibilityRole="button" accessibilityLabel={`Choose extensions, ${name}`}
        onPress={() => { Keyboard.dismiss(); providers.length ? setVisible(true) : manage(); }}>
        <View style={[styles.dot, { backgroundColor: enabled.length ? ink.mint : ink.muted }]} />
        <Text numberOfLines={1} style={[ui.label, { flexShrink: 1 }]}>{name}</Text>
        <Svg width={16} height={16} viewBox="0 0 16 16">
          <Path d="M3 6L8 11L13 6" stroke={ink.primary} strokeWidth={2} strokeLinecap="round" fill="none" />
        </Svg>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setVisible(false)}
            accessibilityRole="button" accessibilityLabel="Close extensions" />
          <View style={[styles.sheet, { maxHeight: height * 0.86, paddingBottom: bottom }]}>
            <View style={ui.line}>
              <Text style={ui.heading}>Choose sources</Text>
              <TouchableOpacity onPress={() => setVisible(false)} style={styles.done}>
                <Text style={ui.link}>Done</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={ui.meta}>Tap a source to use it on Home and Search. Switch it off to hide its titles.</Text>
              <TouchableOpacity style={styles.row} accessibilityRole="radio"
                accessibilityState={{ checked: !selected }} onPress={() => choose(null)}>
                <Choice selected={!selected} />
                <Text style={[ui.title, { flex: 1, fontSize: 16 }]}>All enabled</Text>
                <Text style={ui.meta}>{enabled.length} of {providers.length}</Text>
              </TouchableOpacity>
              {providers.map(p => (
                <View key={p.id} style={styles.row}>
                  <TouchableOpacity accessibilityRole="radio" disabled={!p.enabled}
                    accessibilityState={{ checked: p === selected, disabled: !p.enabled }}
                    onPress={() => choose(p.id)} style={[ui.line, { flex: 1, minHeight: 52 }]}>
                    <Choice selected={p === selected} />
                    <View style={{ flex: 1 }}>
                      <Text style={[ui.label, !p.enabled && { color: ink.muted }]}>{p.name}</Text>
                      <Text style={ui.meta}>{p.enabled ? 'Enabled' : 'Off'}  ·  v{p.version}</Text>
                    </View>
                  </TouchableOpacity>
                  <Switch accessibilityLabel={`Enable ${p.name}`} value={p.enabled}
                    trackColor={{ true: ink.action, false: ink.hairline }}
                    thumbColor={p.enabled ? ink.primary : ink.muted}
                    onValueChange={() => toggleProvider(p.id)} />
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity accessibilityRole="button" style={[ui.button, { marginTop: 14 }]} onPress={manage}>
              <ExtensionIcon color={ink.onPrimary} /><Text style={ui.buttonText}>Manage extensions</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Choice({ selected }: { selected: boolean }) {
  return <View style={[styles.radio, selected && { borderColor: ink.primary }]}>
    {selected && <View style={[styles.dot, { backgroundColor: ink.primary, width: 10, height: 10 }]} />}
  </View>;
}

const styles = StyleSheet.create({
  trigger: { ...ui.line, gap: 7, paddingHorizontal: 12, backgroundColor: ink.panel, minHeight: 42, borderRadius: 22, borderWidth: 1, borderColor: ink.hairline },
  dot: { width: 7, height: 7, borderRadius: 6 },
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#03040AB8' },
  sheet: { backgroundColor: ink.panel, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingTop: 12, paddingHorizontal: 20, width: '100%', maxWidth: 580 },
  done: { paddingVertical: 14, paddingLeft: 8 },
  row: { ...ui.line, paddingVertical: 6, minHeight: 62, borderBottomWidth: 1, borderColor: ink.hairline },
  radio: { width: 20, height: 20, borderRadius: 10, borderColor: ink.muted, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
