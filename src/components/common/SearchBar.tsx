import React, { useState } from 'react';
import { TextInput, Text, TouchableOpacity, View } from 'react-native';
import { SearchIcon } from './SvgIcons';
import { ink, ui, useLayout } from './Design';

export function SearchBar({ value, onChangeText, onSubmit }: {
  value: string; onChangeText: (value: string) => void; onSubmit: () => void;
}) {
  const { edge } = useLayout();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[ui.line, { minHeight: 52, paddingLeft: 16, marginHorizontal: edge, backgroundColor: ink.panel,
      borderWidth: 1, borderRadius: 17, borderColor: focused ? ink.primary : ink.hairline }]}>
      <SearchIcon color={focused ? ink.primary : ink.muted} />
      <TextInput value={value} onChangeText={onChangeText} onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={{ flex: 1, minHeight: 50, color: ink.text, fontSize: 16 }}
        autoCorrect={false} returnKeyType="search" selectionColor={ink.primary}
        placeholder="Movies and series" placeholderTextColor={ink.muted}
        accessibilityLabel="Search movies and series" />
      {!!value && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search"
        style={ui.circle} onPress={() => onChangeText('')}>
        <Text style={ui.title}>×</Text>
      </TouchableOpacity>}
    </View>
  );
}
