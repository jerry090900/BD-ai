# Local CI stubs for @offgrid packages

`jerry090900/BD` normally consumes the private `jerry090900/shared` npm-workspace
through `file:../shared/packages/*` dependencies. A clean GitHub Actions runner does
not have that sibling checkout, so these minimal packages satisfy `npm install` and
Android autolinking for cloud APK builds.

They are build-time placeholders, not implementations. A build that needs the shared
runtime behavior should provision the real shared monorepo (see
`.github/actions/setup-mobile/action.yml`).
