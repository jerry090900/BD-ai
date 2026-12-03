/**
 * ToolsScreen tests.
 *
 * The tools picker is a full page (it replaced the old bottom-sheet drawer). Tests:
 * - Renders the page header and every offered tool row
 * - Tool toggles flow through the core settings store
 * - Back button leaves the screen
 */

import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ToolsScreen } from '../../../src/screens/ToolsScreen';
import { AVAILABLE_TOOLS } from '../../../src/services/tools/registry';
import { useAppStore } from '../../../src/stores/appStore';
import { withNavigatorRoutes } from '../../harness/realNavigation';

jest.unmock('@react-navigation/native');

const OFFERED_TOOLS = AVAILABLE_TOOLS.filter(tool => !['generate_video', 'make_film'].includes(tool.id));

jest.mock('react-native-vector-icons/Feather', () => {
  const { Text } = require('react-native');
  return ({ name, ...props }: any) => <Text {...props}>{name}</Text>;
});
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => {
  const { Text } = require('react-native');
  return ({ name, ...props }: any) => <Text {...props}>{name}</Text>;
});

const renderTools = () =>
  render(
    withNavigatorRoutes(<ToolsScreen />, {
      openedFrom: 'Chat',
      destinations: [],
    }),
  );

describe('ToolsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.getState().updateSettings({ enabledTools: ['web_search', 'calculator'] });
  });

  it('renders the page header and every offered tool row', () => {
    const { getByText, getByTestId } = renderTools();
    expect(getByText('Tools')).toBeTruthy();
    for (const tool of OFFERED_TOOLS) {
      expect(getByTestId(`tool-picker-row-${tool.id}`)).toBeTruthy();
    }
  });

  it('toggles a tool through the core settings store', () => {
    const { getByTestId } = renderTools();
    // web_search + calculator are enabled, get_current_datetime is not.
    fireEvent(getByTestId('tool-picker-toggle-get_current_datetime'), 'valueChange', true);
    expect(useAppStore.getState().settings.enabledTools).toEqual([
      'web_search',
      'calculator',
      'get_current_datetime',
    ]);
  });

  it('navigates back when the back button is pressed', async () => {
    const { getByText, queryByText } = renderTools();
    fireEvent.press(getByText('arrow-left'));
    await waitFor(() => expect(queryByText('Tools')).toBeNull());
  });
});
