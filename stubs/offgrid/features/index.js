// Standalone implementation for @offgrid/features.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// The shared feature list is not bundled. Switches default OFF, onboarding picks
// default empty, readiness rules report "not ready".
const FEATURE_SWITCHES = [];
const DEFAULT_FEATURE_SWITCHES = {};
// The screens call onboardingGroups(platform) and read picks.groups / picks.parts, so the
// fallbacks keep those shapes: a function that lists nothing, and empty pick arrays.
const DEFAULT_PICKS = { groups: [], parts: [] };
const onboardingGroups = (_platform) => [];
const extensionStores = {};

function parseFeatureSwitches(raw) { return raw && typeof raw === 'object' ? raw : {}; }
function withFeatureSwitch(map, key, value) {
  return Object.assign({}, map || {}, { [key]: value });
}
function modelKindsFor() { return []; }
function partsFor() { return []; }
function guideTopicsFor() { return []; }
function toggleGroupPick(picks) { return picks; }
function togglePartPick(picks) { return picks; }
function togglePartAnywhere(picks) { return picks; }

const notReady = (reason) => ({ ready: false, status: 'unavailable', reason: reason || 'Not available in this build' });
function modelReadiness() { return notReady(); }
function permissionReadiness() { return notReady(); }
function wifiReadiness() { return notReady(); }
function productAction() { return null; }

module.exports = {
  FEATURE_SWITCHES, DEFAULT_FEATURE_SWITCHES, DEFAULT_PICKS, onboardingGroups,
  extensionStores, parseFeatureSwitches, withFeatureSwitch, modelKindsFor, partsFor,
  guideTopicsFor, toggleGroupPick, togglePartPick, togglePartAnywhere,
  modelReadiness, permissionReadiness, wifiReadiness, productAction,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.DEFAULT_FEATURE_SWITCHES === undefined) module.exports.DEFAULT_FEATURE_SWITCHES = 0;
if (module.exports.DEFAULT_PICKS === undefined) module.exports.DEFAULT_PICKS = 0;
if (module.exports.FEATURE_SWITCHES === undefined) module.exports.FEATURE_SWITCHES = [];
if (module.exports.extensionStores === undefined) module.exports.extensionStores = function () { return undefined; };
if (module.exports.guideTopicsFor === undefined) module.exports.guideTopicsFor = function () { return undefined; };
if (module.exports.modelKindsFor === undefined) module.exports.modelKindsFor = function () { return undefined; };
if (module.exports.modelReadiness === undefined) module.exports.modelReadiness = function () { return undefined; };
if (module.exports.onboardingGroups === undefined) module.exports.onboardingGroups = function () { return undefined; };
if (module.exports.parseFeatureSwitches === undefined) module.exports.parseFeatureSwitches = function () { return undefined; };
if (module.exports.partsFor === undefined) module.exports.partsFor = function () { return undefined; };
if (module.exports.permissionReadiness === undefined) module.exports.permissionReadiness = function () { return undefined; };
if (module.exports.productAction === undefined) module.exports.productAction = function () { return undefined; };
if (module.exports.toggleGroupPick === undefined) module.exports.toggleGroupPick = function () { return undefined; };
if (module.exports.togglePartAnywhere === undefined) module.exports.togglePartAnywhere = function () { return undefined; };
if (module.exports.togglePartPick === undefined) module.exports.togglePartPick = function () { return undefined; };
if (module.exports.wifiReadiness === undefined) module.exports.wifiReadiness = function () { return undefined; };
if (module.exports.withFeatureSwitch === undefined) module.exports.withFeatureSwitch = function () { return undefined; };
