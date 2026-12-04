// Stands in for @offgrid/i18n's JSX runtime: delegates straight to React's.
// The app's own wrapper (src/i18n/jsxRuntime.js) layers its device-word swap on top.
const base = require('react/jsx-runtime');
module.exports = { Fragment: base.Fragment, jsx: base.jsx, jsxs: base.jsxs };
