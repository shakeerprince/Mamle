import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useSettingsStore } from '../../store/useSettingsStore';
import { BackIcon } from './SvgIcons';
import { measureLayout } from './layout';

export const ink = {
  bg: '#0D0E16', panel: '#191B27', lifted: '#252738', hairline: '#313446',
  primary: '#BFAAFF', action: '#7045DA', tint: '#342A51', text: '#F7F6FC',
  muted: '#ACAFBF', mint: '#70E5C0', danger: '#FFA3AC', onPrimary: '#201637',
};

export function useLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const theme = useSettingsStore(s => s.theme);
  return {
    ...measureLayout(width, height, fontScale, Math.max(insets.left, insets.right)),
    bg: theme === 'amoled' ? '#000000' : ink.bg,
    top: insets.top + 6,
    bottom: insets.bottom + 16,
  };
}

export function Masthead({ title, back, children }: {
  title: string; back?: () => void; children?: React.ReactNode;
}) {
  const { top, edge, wide } = useLayout();
  return (
    <View style={{ paddingTop: top, paddingHorizontal: edge, paddingBottom: 10 }}>
      <View style={[ui.line, { minHeight: 48 }]}>
        {back && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back"
          onPress={back} style={[ui.circle, { marginRight: 4 }]}>
          <BackIcon size={24} />
        </TouchableOpacity>}
        <Text accessibilityRole="header" numberOfLines={2}
          style={[ui.heading, { fontSize: back ? 21 : wide ? 32 : 27 }]}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <View style={[ui.line, { gap: 7 }]} accessible accessibilityLabel="Mamle">
      <Svg viewBox="0 0 36 32" width={34} height={31}>
        <Path fill={ink.primary} d="M1 28V6C1 2 5 1 8 4L18 15L28 4C31 1 35 2 35 6V28H28V14L18 25L8 14V28Z" />
        <Path fill={ink.mint} d="M11 1L25 1L18 9Z" />
      </Svg>
      {!compact && <Text maxFontSizeMultiplier={1.2} style={{ color: ink.text, fontSize: 24, letterSpacing: -1, fontWeight: '900' }}>Mamle</Text>}
    </View>
  );
}

// The same artwork treatment works for a poster, a backdrop and missing images.
export function Artwork({ uri, title, blur = 0 }: { uri?: string; title: string; blur?: number }) {
  const [failed, setFailed] = React.useState<string>();
  return uri && uri !== failed ? (
    <Image source={{ uri }} resizeMode="cover" blurRadius={blur}
      style={StyleSheet.absoluteFill} onError={() => setFailed(uri)} accessible={false} />
  ) : (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: ink.tint, justifyContent: 'center', alignItems: 'center' }]}>
      <Text style={{ color: ink.primary, fontSize: 32, fontWeight: '900' }}>{title.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export function Shade({ color = '#080911', wide = false }: { color?: string; wide?: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="fade" x1={wide ? '100%' : '0%'} y1="0%" x2="0%" y2={wide ? '35%' : '100%'}>
            <Stop offset="0%" stopColor={color} stopOpacity={0.06} />
            <Stop offset="30%" stopColor={color} stopOpacity={wide ? 0.25 : 0.12} />
            <Stop offset="70%" stopColor={color} stopOpacity={0.83} />
            <Stop offset="100%" stopColor={color} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: Boolean(active) }}
      onPress={onPress} style={[ui.chip, active && { backgroundColor: ink.primary, borderColor: ink.primary }]}>
      <Text style={[ui.label, active && { color: ink.onPrimary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export const ui = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { flex: 1, color: ink.text, fontSize: 21, letterSpacing: -0.6, fontWeight: '800' },
  title: { color: ink.text, fontSize: 18, letterSpacing: -0.3, fontWeight: '700' },
  label: { color: ink.text, fontSize: 14, fontWeight: '600' },
  meta: { color: ink.muted, fontSize: 13, lineHeight: 19 },
  link: { color: ink.primary, fontSize: 14, fontWeight: '700' },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.panel },
  chip: { backgroundColor: ink.panel, borderColor: ink.hairline, borderWidth: 1, borderRadius: 24, minHeight: 40, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: ink.primary, minHeight: 46, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 14, gap: 6 },
  buttonText: { color: ink.onPrimary, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  panel: { backgroundColor: ink.panel, borderRadius: 18, padding: 16, gap: 12 },
  section: { fontSize: 12, fontWeight: '800', color: ink.primary, letterSpacing: 1.5 },
});
