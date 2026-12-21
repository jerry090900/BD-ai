/**
 * The boot probes are only real if the app root installs them. The installers have their own
 * unit tests, but nothing else proves App.tsx calls them, and an unwired probe is dead code
 * (the TTS RAM probe shipped uncalled once). This pins both call sites at boot.
 */
import fs from 'fs';
import path from 'path';

const app = fs.readFileSync(path.join(__dirname, '../../App.tsx'), 'utf8');

describe('boot probes', () => {
  it.each(['installTtsMemoryProbe', 'installLlmThreadProbe'])(
    'App.tsx installs %s at boot',
    name => {
      expect(app).toMatch(new RegExp(`${name}\\s*\\(`));
    },
  );
});
