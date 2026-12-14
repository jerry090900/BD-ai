/**
 * The QR code for a provider configuration, in its own module so the app (and App tests)
 * only loads react-native-svg when a person actually asks to see the code.
 */
import React from 'react';
import QRCode from 'react-native-qrcode-svg';

export const ProviderQrCode: React.FC<{ value: string }> = ({ value }) => (
  <QRCode value={value} size={220} backgroundColor="#FFFFFF" color="#111111" />
);
