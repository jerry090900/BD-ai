/**
 * Settings asks for a star and feedback, and no longer for a store rating.
 *
 * The rate row (and its store-name lookup) was removed on request, so this keeps the removal from
 * quietly coming back: whatever installer the system reports and whatever the platform, Settings
 * shows the GitHub star and the feedback row only.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SettingsCommunitySections } from '../../../src/screens/SettingsCommunitySections';
import { createStyles } from '../../../src/screens/SettingsScreen.styles';
import { useTheme } from '../../../src/theme';

function Host() {
  const theme = useTheme();
  return (
    <SettingsCommunitySections
      focusTrigger={0}
      styles={createStyles(theme.colors, theme.shadows)}
      colors={theme.colors}
      onSendFeedback={() => {}}
    />
  );
}

it('shows the GitHub star and feedback rows and no rate row', () => {
  render(<Host />);
  expect(screen.getByText('Star on GitHub')).toBeTruthy();
  expect(screen.getByText('Send feedback')).toBeTruthy();
  expect(screen.queryByText('Rate BD')).toBeNull();
  expect(screen.queryByText('Rate on Google Play')).toBeNull();
  expect(screen.queryByText('Rate on the App Store')).toBeNull();
});
