import React from 'react';
import {
  View,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

import { ink, useLayout } from './Design';
import { ExtensionIcon } from './SvgIcons';

interface LoadingSpinnerProps {
  message?: string;
  size?: 'small' | 'large';
  fullScreen?: boolean;
}

export function LoadingSpinner({
  message,
  size = 'large',
  fullScreen = false,
}: LoadingSpinnerProps) {
  const { bg } = useLayout();
  const content = (
    <View style={styles.inner}>
      <ActivityIndicator size={size} color={ink.primary} />
      {message && <Text style={styles.message}>{message}</Text>}
    </View>
  );

  if (fullScreen) {
    return <View style={[styles.fullScreen, { backgroundColor: bg }]}>{content}</View>;
  }

  return <View style={styles.container}>{content}</View>;
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  inline?: boolean;
}

export function EmptyState({
  icon = <ExtensionIcon size={28} color={ink.primary} />,
  title,
  subtitle,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  inline = false,
}: EmptyStateProps) {
  return (
    <View
      style={[
        styles.emptyContainer,
        inline && styles.emptyContainerInline,
      ]}
    >
      <View style={styles.emptyIcon}>
        {typeof icon === 'string' ? <Text style={styles.emptyIconText}>{icon}</Text> : icon}
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle && <Text style={styles.emptySubtitle}>{subtitle}</Text>}

      {(actionLabel || secondaryActionLabel) && (
        <View style={styles.actionsRow}>
          {actionLabel && onAction && (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={onAction}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryBtnText}>{actionLabel}</Text>
            </TouchableOpacity>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={onSecondaryAction}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryBtnText}>
                {secondaryActionLabel}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreen: {
    flex: 1,
    backgroundColor: '#0F0F0F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: {
    alignItems: 'center',
    gap: 12,
  },
  message: {
    color: ink.muted,
    fontSize: 14,
    marginTop: 8,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    maxWidth: 560,
    alignSelf: 'center',
  },
  emptyContainerInline: {
    flexGrow: 0,
    flexBasis: 'auto',
    minHeight: 280,
    paddingVertical: 44,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: ink.panel,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  emptyIconText: {
    fontSize: 28,
  },
  emptyTitle: {
    color: '#E0E0E0',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: ink.muted,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 20,
  },
  primaryBtn: {
    backgroundColor: ink.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: ink.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: ink.panel,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2E2E2E',
  },
  secondaryBtnText: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '600',
  },
});
