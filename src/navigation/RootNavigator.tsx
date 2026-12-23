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
import { useSettingsStore } from '../store/useSettingsStore';
import type { RootStackParamList, MainTabParamList } from '../types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function MainTabs() {
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: bg,
          borderTopColor: '#1E1E1E',
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: '#7C4DFF',
        tabBarInactiveTintColor: '#757575',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ focused, color }) => {
          const iconColor = focused ? '#7C4DFF' : color;
          switch (route.name) {
            case 'Home':
              return <HomeIcon color={iconColor} size={21} />;
            case 'Search':
              return <SearchIcon color={iconColor} size={21} />;
            case 'Watchlist':
              return <BookmarkIcon color={iconColor} size={21} />;
            case 'Downloads':
              return <DownloadIcon color={iconColor} size={21} />;
            case 'Settings':
              return <SettingsIcon color={iconColor} size={21} />;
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
  const theme = useSettingsStore((s) => s.theme);
  const bg = theme === 'amoled' ? '#000000' : '#0F0F0F';

  const MamleTheme = {
    ...DefaultTheme,
    dark: true,
    colors: {
      ...DefaultTheme.colors,
      primary: '#7C4DFF',
      background: bg,
      card: bg,
      text: '#E0E0E0',
      border: '#1E1E1E',
      notification: '#7C4DFF',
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
