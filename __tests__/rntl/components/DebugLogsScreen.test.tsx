import React from 'react';
import { FlatList } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { DebugLogsScreen } from '../../../src/components/DebugLogsScreen';
import { useDebugLogsStore } from '../../../src/stores/debugLogsStore';

describe('DebugLogsScreen', () => {
  beforeEach(() => {
    useDebugLogsStore.setState({ logs: [] });
  });

  it('lists logs in an inverted list that never clips its rows', () => {
    useDebugLogsStore.getState().addLog({ timestamp: 1, level: 'log', message: 'first line' });
    useDebugLogsStore.getState().addLog({ timestamp: 2, level: 'warn', message: 'second line' });

    const { getByText, UNSAFE_getByType } = render(<DebugLogsScreen visible onClose={jest.fn()} />);

    expect(getByText('second line')).toBeTruthy();
    const list = UNSAFE_getByType(FlatList);
    expect(list.props.inverted).toBe(true);
    expect(list.props.removeClippedSubviews).toBe(false);
  });

  it('filters logs by tag and copies only the filtered lines', async () => {
    const add = useDebugLogsStore.getState().addLog;
    add({ timestamp: 1, level: 'log', message: '[LLM] Loading model: qwen.gguf threads=4' });
    add({ timestamp: 2, level: 'log', message: '[GEN-SM] ensureModelReady → already loaded' });
    add({ timestamp: 3, level: 'log', message: '[LLM] Model loaded, vision: false' });

    const { getByTestId, queryByText } = render(<DebugLogsScreen visible onClose={jest.fn()} />);
    const input = getByTestId('debug-logs-filter');
    fireEvent.changeText(input, '[llm]');

    expect(queryByText('[GEN-SM] ensureModelReady → already loaded')).toBeNull();
    expect(getByTestId('debug-logs-match-count').props.children).toBe('2 matching');

    const { Clipboard } = require('react-native');
    Clipboard.setString.mockClear?.();
    fireEvent.press(getByTestId('debug-logs-copy-filtered'));
    await Promise.resolve();
    expect(Clipboard.setString).toHaveBeenCalledTimes(1);
    const copied = Clipboard.setString.mock.calls[0][0] as string;
    expect(copied).toContain('[LLM] Loading model: qwen.gguf threads=4');
    expect(copied).toContain('[LLM] Model loaded, vision: false');
    expect(copied).not.toContain('[GEN-SM]');
  });

  it('does not copy when the filter matches nothing', () => {
    useDebugLogsStore.getState().addLog({ timestamp: 1, level: 'log', message: '[LLM] Loading model' });
    const { getByTestId } = render(<DebugLogsScreen visible onClose={jest.fn()} />);
    fireEvent.changeText(getByTestId('debug-logs-filter'), 'no-such-tag');
    const { Clipboard } = require('react-native');
    Clipboard.setString.mockClear?.();
    fireEvent.press(getByTestId('debug-logs-copy-filtered'));
    expect(Clipboard.setString).not.toHaveBeenCalled();
  });

  it('keeps Copy filtered disabled until a filter is typed', () => {
    useDebugLogsStore.getState().addLog({ timestamp: 1, level: 'log', message: '[LLM] Loading model' });
    const { getByTestId } = render(<DebugLogsScreen visible onClose={jest.fn()} />);
    const button = getByTestId('debug-logs-copy-filtered');
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    const { Clipboard } = require('react-native');
    Clipboard.setString.mockClear?.();
    fireEvent.press(button);
    expect(Clipboard.setString).not.toHaveBeenCalled();

    fireEvent.changeText(getByTestId('debug-logs-filter'), '[LLM]');
    expect(getByTestId('debug-logs-copy-filtered').props.accessibilityState)
      .toEqual(expect.objectContaining({ disabled: false }));
  });

  it('toggles a quick-filter chip, clears it on second tap, and enables Copy filtered', () => {
    const add = useDebugLogsStore.getState().addLog;
    add({ timestamp: 1, level: 'log', message: '[LLM] Loading model: qwen.gguf' });
    add({ timestamp: 2, level: 'warn', message: 'playback underrun' });
    add({ timestamp: 3, level: 'log', message: '[Kokoro] synthesizing chunk 1' });

    const { getByTestId, queryByText } = render(<DebugLogsScreen visible onClose={jest.fn()} />);
    expect(getByTestId('debug-logs-copy-filtered').props.accessibilityState)
      .toEqual(expect.objectContaining({ disabled: true }));

    fireEvent.press(getByTestId('debug-logs-chip-llm'));
    expect(getByTestId('debug-logs-filter').props.value).toBe('[LLM]');
    expect(queryByText('[Kokoro] synthesizing chunk 1')).toBeNull();
    expect(getByTestId('debug-logs-match-count').props.children).toBe('1 matching');
    expect(getByTestId('debug-logs-copy-filtered').props.accessibilityState)
      .toEqual(expect.objectContaining({ disabled: false }));

    fireEvent.press(getByTestId('debug-logs-chip-llm'));
    expect(getByTestId('debug-logs-filter').props.value).toBe('');
    expect(getByTestId('debug-logs-copy-filtered').props.accessibilityState)
      .toEqual(expect.objectContaining({ disabled: true }));
  });

  it('the WARN chip selects warn-level logs even when the message has no "warn"', () => {
    const add = useDebugLogsStore.getState().addLog;
    add({ timestamp: 1, level: 'log', message: '[LLM] Loading model' });
    add({ timestamp: 2, level: 'warn', message: 'playback underrun' });

    const { getByTestId, queryByText } = render(<DebugLogsScreen visible onClose={jest.fn()} />);
    fireEvent.press(getByTestId('debug-logs-chip-warn'));

    expect(getByTestId('debug-logs-filter').props.value).toBe('WARN');
    expect(queryByText('playback underrun')).not.toBeNull();
    expect(queryByText('[LLM] Loading model')).toBeNull();
    expect(getByTestId('debug-logs-match-count').props.children).toBe('1 matching');
  });
});
