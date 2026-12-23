import './src/lib/polyfills';
import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { StatusBar, LogBox, View, Text, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import RootNavigator from './src/navigation/RootNavigator';
import { useSettingsStore } from './src/store/useSettingsStore';
import { hydrateInstalledProviders } from './src/lib/sandbox/hydrateProviders';

LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
]);

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[Mamle] Root render error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={errorStyles.container}>
          <Text style={errorStyles.title}>Mamle Startup Error</Text>
          <Text style={errorStyles.message}>
            {this.state.error.message || String(this.state.error)}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F0F0F',
    padding: 24,
    justifyContent: 'center',
  },
  title: {
    color: '#FF5252',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 12,
  },
  message: {
    color: '#E0E0E0',
    fontSize: 14,
    lineHeight: 20,
  },
});

export default function App() {
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});

    const hydrate = async () => {
      try {
        await hydrateInstalledProviders();
      } catch (error) {
        console.warn('[Mamle] Provider hydration error:', error);
      }
    };

    hydrate();
  }, []);

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: bg }}>
        <SafeAreaProvider style={{ flex: 1, backgroundColor: bg }}>
          <StatusBar barStyle="light-content" backgroundColor={bg} />
          <RootNavigator />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
