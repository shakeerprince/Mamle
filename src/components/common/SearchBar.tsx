import React from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  onClear?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export function SearchBar({
  value,
  onChangeText,
  onSubmit,
  onClear,
  placeholder = 'Search movies, series...',
  autoFocus = false,
}: SearchBarProps) {
  return (
    <View style={styles.container}>
      {/* Search Icon */}
      <View style={styles.iconContainer}>
        <SearchIcon />
      </View>

      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor="#616161"
        autoFocus={autoFocus}
        returnKeyType="search"
        selectionColor="#7C4DFF"
      />

      {/* Clear button */}
      {value.length > 0 && (
        <TouchableOpacity
          onPress={() => {
            onChangeText('');
            onClear?.();
          }}
          style={styles.clearButton}
        >
          <View style={styles.clearIcon}>
            <View style={[styles.clearLine, { transform: [{ rotate: '45deg' }] }]} />
            <View style={[styles.clearLine, { transform: [{ rotate: '-45deg' }] }]} />
          </View>
        </TouchableOpacity>
      )}
    </View>
  );
}

function SearchIcon() {
  return (
    <View style={searchIconStyles.container}>
      <View style={searchIconStyles.circle} />
      <View style={searchIconStyles.handle} />
    </View>
  );
}

const searchIconStyles = StyleSheet.create({
  container: { width: 18, height: 18 },
  circle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#9E9E9E',
  },
  handle: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 6,
    height: 2,
    backgroundColor: '#9E9E9E',
    transform: [{ rotate: '45deg' }],
  },
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 12,
    marginHorizontal: 16,
    marginVertical: 8,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  iconContainer: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    color: '#E0E0E0',
    fontSize: 15,
    paddingVertical: 0,
  },
  clearButton: {
    padding: 6,
    marginLeft: 4,
  },
  clearIcon: {
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#333',
    borderRadius: 9,
  },
  clearLine: {
    position: 'absolute',
    width: 10,
    height: 1.5,
    backgroundColor: '#9E9E9E',
  },
});
