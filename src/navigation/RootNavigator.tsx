import React from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import HomeScreen from '../screens/HomeScreen';
import SearchScreen from '../screens/SearchScreen';
import WatchlistScreen from '../screens/WatchlistScreen';
import DownloadsScreen from '../screens/DownloadsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import DetailScreen from '../screens/DetailScreen';
import CategoryScreen from '../screens/CategoryScreen';
import PlayerScreen from '../screens/PlayerScreen';
import ExtensionsScreen from '../screens/ExtensionsScreen';

import {
  HomeIcon,
  SearchIcon,
  BookmarkIcon,
  DownloadIcon,
  SettingsIcon,
} from '../components/common';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ink, useLayout } from '../components/common/Design';
import type { RootStackParamList, MainTabParamList } from '../types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function MainTabs() {
  const { bg, width } = useLayout();

  const { bottom } = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarLabelPosition: 'below-icon',
        tabBarShowLabel: width >= 342,
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          backgroundColor: bg,
          borderTopColor: ink.hairline,
          borderTopWidth: 1,
          height: 62 + bottom,
          paddingBottom: 8 + bottom,
          paddingTop: 6,
        },
        tabBarActiveTintColor: ink.primary,
        tabBarInactiveTintColor: ink.muted,
        tabBarLabelStyle: {
          fontSize: width < 390 ? 10 : 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ focused, color }) => {
          const iconColor = focused ? ink.primary : color;
          switch (route.name) {
            case 'Home':
              return <HomeIcon color={iconColor} size={focused ? 24 : 22} />;
            case 'Search':
              return <SearchIcon color={iconColor} size={focused ? 24 : 22} />;
            case 'Watchlist':
              return <BookmarkIcon color={iconColor} size={focused ? 24 : 22} />;
            case 'Downloads':
              return <DownloadIcon color={iconColor} size={focused ? 24 : 22} />;
            case 'Settings':
              return <SettingsIcon color={iconColor} size={focused ? 24 : 22} />;
          }
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen
        name="Watchlist"
        component={WatchlistScreen}
        options={{ title: 'Library' }}
      />
      <Tab.Screen name="Downloads" component={DownloadsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { bg } = useLayout();

  const MamleTheme = {
    ...DefaultTheme,
    dark: true,
    colors: {
      ...DefaultTheme.colors,
      primary: ink.primary,
      background: bg,
      card: bg,
      text: '#E0E0E0',
      border: ink.hairline,
      notification: ink.primary,
    },
  };

  return (
    <NavigationContainer theme={MamleTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: bg },
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="Detail" component={DetailScreen} />
        <Stack.Screen name="Category" component={CategoryScreen} />
        <Stack.Screen
          name="Player"
          component={PlayerScreen}
          options={{
            animation: 'fade',
            orientation: 'landscape',
          }}
        />
        <Stack.Screen name="Extensions" component={ExtensionsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
