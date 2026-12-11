// Standalone implementation for @offgrid/i18n.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// No translated copy ships with BD-ai, so English is the catalog and every other
// language falls back to it. t() still returns the source string, never a crash.

const LOCALES = [
  {
    "code": "en",
    "name": "English"
  },
  {
    "code": "de",
    "name": "Deutsch"
  },
  {
    "code": "es",
    "name": "Español"
  },
  {
    "code": "fr",
    "name": "Français"
  },
  {
    "code": "it",
    "name": "Italiano"
  },
  {
    "code": "nl",
    "name": "Nederlands"
  },
  {
    "code": "pl",
    "name": "Polski"
  },
  {
    "code": "pt",
    "name": "Português"
  },
  {
    "code": "tr",
    "name": "Türkçe"
  },
  {
    "code": "id",
    "name": "Bahasa Indonesia"
  },
  {
    "code": "ru",
    "name": "Русский"
  },
  {
    "code": "ja",
    "name": "日本語"
  },
  {
    "code": "zh",
    "name": "中文"
  },
  {
    "code": "hi",
    "name": "हिन्दी"
  },
  {
    "code": "mr",
    "name": "मराठी"
  },
  {
    "code": "gu",
    "name": "ગુજરાતી"
  },
  {
    "code": "te",
    "name": "తెలుగు"
  },
  {
    "code": "ta",
    "name": "தமிழ்"
  },
  {
    "code": "kn",
    "name": "ಕನ್ನಡ"
  },
  {
    "code": "ml",
    "name": "മലയാളം"
  },
  {
    "code": "bn",
    "name": "বাংলা"
  },
  {
    "code": "pa",
    "name": "ਪੰਜਾਬੀ"
  },
  {
    "code": "or",
    "name": "ଓଡ଼ିଆ"
  },
  {
    "code": "as",
    "name": "অসমীয়া"
  }
];

let currentLocale = LOCALES[0];
let currentCatalog = null;

const normalize = (tag) => String(tag || '').toLowerCase().split(/[-_]/)[0];

function resolveLocale(systemLanguages, picked) {
  const wanted = picked
    ? normalize(picked)
    : (systemLanguages || []).map(normalize).find((tag) => LOCALES.some((l) => l.code === tag));
  return LOCALES.find((l) => l.code === wanted) || LOCALES[0];
}

function setCatalog(code, strings) {
  currentLocale = LOCALES.find((l) => l.code === normalize(code)) || LOCALES[0];
  currentCatalog = strings && typeof strings === 'object' ? strings : null;
}

function activeLocale() {
  return currentLocale;
}

function interpolate(template, args) {
  return String(template).replace(/\{(\d+)\}/g, (match, i) => {
    const value = args[Number(i)];
    return value === undefined || value === null ? match : String(value);
  });
}

function t(key, ...args) {
  const table = currentCatalog || {};
  const raw = typeof key === 'string' && table[key] != null ? table[key] : key;
  return interpolate(raw, args);
}

function replyLanguageDefault() { return false; }

function replyLanguageLine(appLanguage, replyInLanguage) {
  if (!replyInLanguage) return '';
  const name = (LOCALES.find((l) => l.code === normalize(appLanguage)) || LOCALES[0]).name;
  return `Reply in ${name}.`;
}

// Languages that ship their own translated catalog. This build ships English only
// (every other language falls back to it), so the list is empty.
const TRANSLATED_LOCALES = [];

module.exports = {
  LOCALES, TRANSLATED_LOCALES, resolveLocale, setCatalog, activeLocale, t,
  replyLanguageDefault, replyLanguageLine,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.LOCALES === undefined) module.exports.LOCALES = [];
if (module.exports.activeLocale === undefined) module.exports.activeLocale = function () { return undefined; };
if (module.exports.replyLanguageDefault === undefined) module.exports.replyLanguageDefault = function () { return undefined; };
if (module.exports.replyLanguageLine === undefined) module.exports.replyLanguageLine = function () { return undefined; };
if (module.exports.resolveLocale === undefined) module.exports.resolveLocale = function () { return undefined; };
if (module.exports.setCatalog === undefined) module.exports.setCatalog = function () { return undefined; };
if (module.exports.t === undefined) module.exports.t = function () { return undefined; };
