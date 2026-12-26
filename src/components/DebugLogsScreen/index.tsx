/**
 * Debug Logs Screen
 * Simple modal showing captured debug logs with copy and clear options
 */

import React from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Clipboard,
  Share,
  SafeAreaView,
  Modal,
} from 'react-native';
import { TouchableOpacity } from '../Touchable';
import { LIST_CLIPPING_PROPS } from '../../constants/listClipping';
import Icon from 'react-native-vector-icons/Feather';
import { useTheme, useThemedStyles } from '../../theme';
import { useDebugLogsStore } from '../../stores/debugLogsStore';
import { createStyles } from './styles';

/** One-tap filter chips; tapping sets the filter query, tapping again clears it. */
const FILTER_CHIPS = ['[LLM]', '[Kokoro]', 'WARN'] as const;
const chipTestId = (chip: string) => `debug-logs-chip-${chip.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;

interface DebugLogsScreenProps {
  visible: boolean;
  onClose: () => void;
  syncOnly?: boolean;
  /** Report a problem: the person reads the log here, then sends it to support. */
  onSend?: () => void;
}

export const DebugLogsScreen: React.FC<DebugLogsScreenProps> = ({ visible, onClose, syncOnly = false, onSend }) => {
  const theme = useTheme();
  const styles = useThemedStyles(createStyles);
  const { logs, clearLogs } = useDebugLogsStore();
  const [syncFilter, setSyncFilter] = React.useState<'state' | 'files' | 'startup' | 'all'>('state');
  const [filter, setFilter] = React.useState('');
  const syncLogs = React.useMemo(
    () => (syncOnly
      ? logs.filter(log => /\[(?:BOOT-SYNC|StateSync|SYNC_DIAGNOSTIC|REPAIR)\]/i.test(log.message))
      : logs),
    [logs, syncOnly],
  );
  const visibleLogs = React.useMemo(() => {
    const scoped = !syncOnly || syncFilter === 'all'
      ? syncLogs
      : syncLogs.filter(log => {
          if (syncFilter === 'state') return /\[StateSync\]/i.test(log.message);
          if (syncFilter === 'files') return /\[SYNC_DIAGNOSTIC\]/i.test(log.message);
          return /\[(?:BOOT-SYNC|REPAIR)\]/i.test(log.message);
        });
    const needle = filter.trim().toLowerCase();
    if (!needle) return scoped;
    // Match the message text or the level, so the WARN chip also catches warn-level lines
    // whose message carries no literal "warn".
    return scoped.filter(
      log => log.message.toLowerCase().includes(needle) || String(log.level ?? '').toLowerCase().includes(needle),
    );
  }, [syncLogs, syncOnly, syncFilter, filter]);

  const toggleFilterChip = (chip: string) => {
    setFilter(current => (current.trim().toLowerCase() === chip.toLowerCase() ? '' : chip));
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };

  const getLogColor = (level: string) => {
    switch (level) {
      case 'error':
        return theme.colors.error;
      case 'warn':
        return theme.colors.trending;
      default:
        return theme.colors.textSecondary;
    }
  };

  const logsAsText = (entries: typeof visibleLogs) =>
    entries
      .map(
        (log: any) =>
          `[${formatTime(log.timestamp)}] ${log.level.toUpperCase()}: ${log.message}`
      )
      .join('\n');

  const handleCopyAllLogs = async () => {
    try {
      await Clipboard.setString(logsAsText(visibleLogs));
    } catch {
      // Failed to copy
    }
  };

  // Only meaningful once a filter is typed; with no filter it would copy exactly Copy All.
  const canCopyFiltered = filter.trim().length > 0 && visibleLogs.length > 0;

  const handleCopyFiltered = async () => {
    if (!canCopyFiltered) return;
    try {
      await Clipboard.setString(logsAsText(visibleLogs));
    } catch {
      // Failed to copy
    }
  };

  const handleShare = async () => {
    const logsText = logsAsText(visibleLogs);

    try {
      await Share.share({
        message: logsText,
        title: 'Debug Logs',
      });
    } catch {
      // Cancelled
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>{syncOnly ? 'Sync Debug Logs' : 'Debug Logs'}</Text>
            <Text style={styles.subtitle}>{visibleLogs.length} log entries</Text>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }} testID="debug-logs-close">
            <Icon name="x" size={24} color={theme.colors.text} />
          </TouchableOpacity>
        </View>

        {syncOnly && (
          <View style={styles.actionBar}>
            {(['state', 'files', 'startup', 'all'] as const).map(cap => (
              <TouchableOpacity
                key={cap}
                accessibilityRole="button"
                accessibilityState={{ selected: syncFilter === cap }}
                onPress={() => setSyncFilter(cap)}
                style={[styles.actionButton, syncFilter === cap && styles.filterSelected]}
              >
                <Text style={styles.actionButtonText}>
                  {{ state: 'State ops', files: 'Files', startup: 'Startup', all: 'All' }[cap]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {onSend && (
          <View style={styles.actionBar}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={onSend}
              accessibilityRole="button"
              testID="debug-logs-send-report"
            >
              <Icon name="send" size={16} color={theme.colors.primary} style={styles.actionIcon} />
              <Text style={styles.actionButtonText}>Send to support</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Filter by tag/text so one log stream (e.g. [LLM]) can be copied in one tap */}
        <View style={styles.filterBar}>
          <TextInput
            testID="debug-logs-filter"
            style={styles.filterInput}
            value={filter}
            onChangeText={setFilter}
            placeholder="Filter logs (e.g. [LLM])"
            placeholderTextColor={theme.colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Filter logs"
          />
          <View style={styles.chipRow}>
            {FILTER_CHIPS.map(chip => {
              const active = filter.trim().toLowerCase() === chip.toLowerCase();
              return (
                <TouchableOpacity
                  key={chip}
                  testID={chipTestId(chip)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => toggleFilterChip(chip)}
                  style={[styles.chip, active && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextSelected]}>{chip}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {filter.trim().length > 0 && (
            <Text testID="debug-logs-match-count" style={styles.matchCount}>
              {`${visibleLogs.length} matching`}
            </Text>
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionBar}>
          <TouchableOpacity style={styles.actionButton} onPress={handleCopyAllLogs}>
            <Icon name="copy" size={16} color={theme.colors.primary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>Copy All</Text>
          </TouchableOpacity>

          <TouchableOpacity
            testID="debug-logs-copy-filtered"
            accessibilityRole="button"
            accessibilityState={{ disabled: !canCopyFiltered }}
            disabled={!canCopyFiltered}
            style={[styles.actionButton, !canCopyFiltered && styles.actionButtonDisabled]}
            onPress={handleCopyFiltered}
          >
            <Icon name="filter" size={16} color={theme.colors.primary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>Copy filtered</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
            <Icon name="share-2" size={16} color={theme.colors.primary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>Share</Text>
          </TouchableOpacity>

          {/* Report a problem sends the log file; clearing only this view would hide what is sent. */}
          {!syncOnly && !onSend && <TouchableOpacity style={styles.actionButton} onPress={clearLogs}>
            <Icon name="trash-2" size={16} color={theme.colors.error} style={styles.actionIcon} />
            <Text style={[styles.actionButtonText, { color: theme.colors.error }]}>Clear</Text>
          </TouchableOpacity>}
        </View>

        {/* Logs List */}
        {visibleLogs.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>{syncOnly ? 'No sync debug logs yet' : 'No logs yet'}</Text>
          </View>
        ) : (
          <FlatList
            {...LIST_CLIPPING_PROPS}
            // Transformed list (inverted / animated pager): keep the iOS default, no clipping.
            removeClippedSubviews={false}
            data={visibleLogs}
            keyExtractor={(_, index) => `${index}`}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }: { item: any }) => (
              <View style={styles.logEntry}>
                <Text style={styles.logTime}>{formatTime(item.timestamp)}</Text>
                <Text style={[styles.logLevel, { color: getLogColor(item.level) }]}>
                  {item.level.toUpperCase()}
                </Text>
                <Text style={[styles.logMessage, { color: theme.colors.text }]}>
                  {item.message}
                </Text>
              </View>
            )}
            inverted
          />
        )}
      </SafeAreaView>
    </Modal>
  );
};
