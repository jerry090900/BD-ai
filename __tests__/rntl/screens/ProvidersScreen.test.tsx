/**
 * Settings → Providers: capability rows, adding an endpoint, and importing a configuration.
 * The real screen, store, router and codec; navigation is the only fake.
 */
import React from 'react';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { ProvidersScreen } from '../../../src/screens/ProvidersScreen';
import {
  LOCAL_PROFILES,
  defaultCapabilityRoutes,
  useProviderStore,
} from '../../../src/services/providers/providerStore';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn() }),
}));

beforeEach(() => {
  useProviderStore.setState({ profiles: LOCAL_PROFILES, routes: defaultCapabilityRoutes() });
});

it('shows every capability on the phone by default', () => {
  const view = render(<ProvidersScreen />);
  expect(view.getByTestId('capability-chat')).toBeTruthy();
  expect(view.getByTestId('capability-tts')).toBeTruthy();
  // The voice capability and the provider list both name the on-device engine.
  expect(view.getAllByText('On-device voice (Kokoro)').length).toBeGreaterThan(0);
});

it('adds an OpenAI-compatible endpoint from the form', async () => {
  const view = render(<ProvidersScreen />);
  fireEvent.press(view.getByTestId('provider-add'));
  fireEvent.changeText(view.getByTestId('provider-form-name'), 'My PC');
  fireEvent.changeText(view.getByTestId('provider-form-url'), 'http://192.168.1.50:11434');
  fireEvent.changeText(view.getByTestId('provider-form-model'), 'qwen3');
  await act(async () => {
    fireEvent.press(view.getByTestId('provider-form-save'));
  });

  expect(view.getByText('My PC')).toBeTruthy();
  expect(useProviderStore.getState().profiles.some(p => p.name === 'My PC')).toBe(true);
});

it('assigns a capability from its picker', async () => {
  const profile = await useProviderStore.getState().addProfile({
    name: 'My PC',
    baseUrl: 'http://192.168.1.50:11434',
  });
  const view = render(<ProvidersScreen />);
  fireEvent.press(view.getByTestId('capability-chat'));
  await act(async () => {
    fireEvent.press(view.getByTestId(`capability-chat-${profile.id}`));
  });
  expect(useProviderStore.getState().routes.chat.providerId).toBe(profile.id);
});

it('checks the routes and says they all answer', async () => {
  const view = render(<ProvidersScreen />);
  await act(async () => {
    fireEvent.press(view.getByTestId('provider-check-routes'));
  });
  expect(view.getByTestId('provider-route-note').props.children).toMatch(/Every remote endpoint answers/);
});

it('imports a configuration pasted as JSON', async () => {
  const bundle = {
    version: 1,
    exportedAt: 'now',
    providers: [{ name: 'Imported PC', kind: 'openai-compatible', baseUrl: 'https://pc.test', modelId: 'm1' }],
  };
  const view = render(<ProvidersScreen />);
  fireEvent.changeText(view.getByTestId('provider-import-text'), JSON.stringify(bundle));
  await act(async () => {
    fireEvent.press(view.getByTestId('provider-import'));
  });
  expect(view.getByTestId('provider-transfer-status').props.children).toMatch(/1 added/);
  expect(useProviderStore.getState().profiles.some(p => p.name === 'Imported PC')).toBe(true);
});

it('keeps the status-bar inset at the top so the header is never clipped', () => {
  const view = render(<ProvidersScreen />);
  const root = view.getByTestId('providers-screen');
  // SafeAreaView normalizes the edges list to a map ('additive' = inset applied).
  expect(root.props.edges.top).not.toBe('off');
  expect(root.props.edges.bottom).toBe('off');
});

it('renders a long provider name on one line in the capability trigger', async () => {
  const profile = await useProviderStore.getState().addProfile({
    name: 'APINex',
    baseUrl: 'https://api.nex.test/v1',
  });
  useProviderStore.getState().setRoute('chat', { providerId: profile.id, modelId: '' });
  const view = render(<ProvidersScreen />);
  const value = within(view.getByTestId('capability-chat')).getByText('APINex');
  expect(value.props.numberOfLines).toBe(1);
  expect(value.props.ellipsizeMode).toBe('tail');
});
