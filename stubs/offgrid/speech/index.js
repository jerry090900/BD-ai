// Standalone implementation for @offgrid/speech.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
const React = require('react');

const DEFAULT_SILENCE_AFTER_SPEECH_MS = 900;
const DEFAULT_SPEAKER_DRAIN_MS = 400;
const SILENCE_AFTER_SPEECH_CHOICES_MS = [600, 900, 1200];
const SPEAKER_DRAIN_CHOICES_MS = [200, 400, 800];
const SPEECH_ONSET_LOOKBACK_MS = 250;
const WAV_HEADER_BYTES = 44;
const WAV_HEADER_SCAN_BYTES = 4096;
const EMPTY_LIVE_TRANSCRIPT = { text: '', parts: [], settled: true };
const VOICE_TURN_LABELS = {
  tap: {
    label: 'Tap to start and stop',
    description: 'You start and end each turn yourself. Best when you think as you speak.',
  },
  silence: {
    label: 'Stop after a pause',
    description: 'The turn ends when you stop speaking; tap to start the next one.',
  },
  handsfree: {
    label: 'Hands-free',
    description: 'The turn ends at a pause and the mic opens again for your next turn.',
  },
};
const VOICE_DELAY_LABELS = {
  silenceAfterSpeech: {
    label: 'Pause to end a turn',
    description: 'How long a silence ends your turn.',
  },
  speakerDrain: {
    label: 'Wait after the reply',
    description: 'How long to wait before the mic opens again, so the reply is not heard as your voice.',
  },
};

function transcriptionLanguages() { return []; }
function transcriptionLanguageFor(code) { return String(code || 'en'); }
function whisperModelFor() { return null; }
function planWavTrim(head, front, fileBytes, tail) {
  return { start: 0, end: fileBytes || 0, head: head || 0, tail: tail || 0 };
}
function liveTranscriptText(session) { return session && session.text ? session.text : ''; }
function liveTranscriptParts(session) { return session && session.parts ? session.parts : []; }
function fromRealtimeSlices(slices) { return { text: '', parts: slices || [] }; }
function initialVoiceSession() { return { active: false, turns: [] }; }
function nextVoiceSession(session) { return session; }
function secondsLabel(ms) { return (Number(ms || 0) / 1000).toFixed(1) + 's'; }
function micShouldBeOpen() { return false; }
function speechMayPlay() { return false; }

class SpeechEndpointTimer {
  arm() { return undefined; }
  cancel() { return undefined; }
}

// The component form some screens render draws nothing.
function SpeechEndpointTimerComponent() { return React.createElement(React.Fragment, null); }

module.exports = {
  DEFAULT_SILENCE_AFTER_SPEECH_MS, DEFAULT_SPEAKER_DRAIN_MS,
  SILENCE_AFTER_SPEECH_CHOICES_MS, SPEAKER_DRAIN_CHOICES_MS, SPEECH_ONSET_LOOKBACK_MS,
  WAV_HEADER_BYTES, WAV_HEADER_SCAN_BYTES, EMPTY_LIVE_TRANSCRIPT, VOICE_TURN_LABELS,
  VOICE_DELAY_LABELS, transcriptionLanguages, transcriptionLanguageFor, whisperModelFor,
  planWavTrim, liveTranscriptText, liveTranscriptParts, fromRealtimeSlices,
  initialVoiceSession, nextVoiceSession, secondsLabel, micShouldBeOpen, speechMayPlay,
  SpeechEndpointTimer: SpeechEndpointTimerComponent,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.DEFAULT_SILENCE_AFTER_SPEECH_MS === undefined) module.exports.DEFAULT_SILENCE_AFTER_SPEECH_MS = 0;
if (module.exports.DEFAULT_SPEAKER_DRAIN_MS === undefined) module.exports.DEFAULT_SPEAKER_DRAIN_MS = 0;
if (module.exports.EMPTY_LIVE_TRANSCRIPT === undefined) module.exports.EMPTY_LIVE_TRANSCRIPT = {};
if (module.exports.SILENCE_AFTER_SPEECH_CHOICES_MS === undefined) module.exports.SILENCE_AFTER_SPEECH_CHOICES_MS = 0;
if (module.exports.SPEAKER_DRAIN_CHOICES_MS === undefined) module.exports.SPEAKER_DRAIN_CHOICES_MS = 0;
if (module.exports.SPEECH_ONSET_LOOKBACK_MS === undefined) module.exports.SPEECH_ONSET_LOOKBACK_MS = 0;
if (module.exports.SpeechEndpointTimer === undefined) module.exports.SpeechEndpointTimer = function () { return null; };
if (module.exports.VOICE_DELAY_LABELS === undefined) module.exports.VOICE_DELAY_LABELS = {};
if (module.exports.VOICE_TURN_LABELS === undefined) module.exports.VOICE_TURN_LABELS = '';
if (module.exports.WAV_HEADER_BYTES === undefined) module.exports.WAV_HEADER_BYTES = 0;
if (module.exports.WAV_HEADER_SCAN_BYTES === undefined) module.exports.WAV_HEADER_SCAN_BYTES = 0;
if (module.exports.fromRealtimeSlices === undefined) module.exports.fromRealtimeSlices = function () { return undefined; };
if (module.exports.initialVoiceSession === undefined) module.exports.initialVoiceSession = function () { return undefined; };
if (module.exports.liveTranscriptParts === undefined) module.exports.liveTranscriptParts = function () { return undefined; };
if (module.exports.liveTranscriptText === undefined) module.exports.liveTranscriptText = function () { return undefined; };
if (module.exports.micShouldBeOpen === undefined) module.exports.micShouldBeOpen = function () { return false; };
if (module.exports.nextVoiceSession === undefined) module.exports.nextVoiceSession = function () { return undefined; };
if (module.exports.planWavTrim === undefined) module.exports.planWavTrim = function () { return undefined; };
if (module.exports.secondsLabel === undefined) module.exports.secondsLabel = function () { return undefined; };
if (module.exports.speechMayPlay === undefined) module.exports.speechMayPlay = function () { return false; };
if (module.exports.transcriptionLanguageFor === undefined) module.exports.transcriptionLanguageFor = function () { return undefined; };
if (module.exports.transcriptionLanguages === undefined) module.exports.transcriptionLanguages = function () { return undefined; };
if (module.exports.whisperModelFor === undefined) module.exports.whisperModelFor = function () { return undefined; };
