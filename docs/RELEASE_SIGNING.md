# APK signing

Android only installs an update over an existing app when the new APK is signed with the
same certificate. A changed debug key therefore forces an uninstall, which deletes chats,
models and settings. BD now signs local debug, local release and CI APKs with one
persistent key.

> **Upgrading an existing install?** Use the keystore your current APKs are signed with.
> Set the `BD_*` secrets below to that key. The committed key in this repo is a fresh
> identity: installing an APK signed with it over an older build signed with a different
> key still needs one uninstall. The official release workflow keeps using
> `ANDROID_KEYSTORE_*` through `OFFGRID_UPLOAD_*`, so published GitHub/Play APKs are
> unaffected.

## The committed fallback key

| | |
| --- | --- |
| File | `android/app/bd-release.keystore` |
| Format | PKCS#12 |
| Alias | `bd-key` |
| Store / key password | `bd-update-key` |
| Certificate | `CN=BD Update Key`, RSA-2048, valid 10,000 days |

It is committed on purpose so a clean checkout and CI produce the same certificate. It is
an update identity, not a secret: the password is public and the private key is in the
repository. **Back it up** (see below). If the key is lost or replaced, existing installs
must be uninstalled once before they can take the new APK.

> Already shipping with another key? Use that key instead of this one. Put it in the
> secrets described below and CI/local builds will use it. The first build with a new key
> still requires one uninstall of any APK signed with the old key.

## Local builds

Nothing to configure. `./gradlew assembleDebug` and `./gradlew assembleRelease` read
`android/app/bd-release.keystore`.

To sign with a different key without editing files, pass Gradle properties or export the
same names as environment variables:

```sh
./gradlew assembleRelease \
  -PBD_KEYSTORE_FILE=/secure/path/release.keystore \
  -PBD_STORE_PASSWORD='…' \
  -PBD_KEY_ALIAS='…' \
  -PBD_KEY_PASSWORD='…' \
  -PBD_KEYSTORE_TYPE=PKCS12   # or JKS
```

`BD_KEYSTORE_FILE` may be absolute or relative to `android/app`.

Release builds prefer `OFFGRID_UPLOAD_*` when the release workflow supplies it (that is
the GitHub/Play upload key); otherwise they use the same `BD_*` key as debug. Debug builds
never use `OFFGRID_UPLOAD_*`.

## GitHub Actions

`.github/workflows/build-debug-apk.yml` already passes these repository secrets into
Gradle and decodes the keystore when present:

| Secret | Value |
| --- | --- |
| `BD_KEYSTORE_BASE64` | `base64 -w0 android/app/bd-release.keystore` |
| `BD_STORE_PASSWORD` | keystore password |
| `BD_KEY_ALIAS` | `bd-key` |
| `BD_KEY_PASSWORD` | key password (same as the store password here) |
| `BD_KEYSTORE_TYPE` | optional, `PKCS12` (default) or `JKS` |

Set them once with the GitHub CLI (run from the repo root):

```sh
base64 -w0 android/app/bd-release.keystore > /tmp/bd-release.keystore.b64
gh secret set BD_KEYSTORE_BASE64   < /tmp/bd-release.keystore.b64
gh secret set BD_STORE_PASSWORD    --body 'bd-update-key'
gh secret set BD_KEY_ALIAS         --body 'bd-key'
gh secret set BD_KEY_PASSWORD      --body 'bd-update-key'
gh secret set BD_KEYSTORE_TYPE     --body 'PKCS12'
rm /tmp/bd-release.keystore.b64
```

Without `BD_KEYSTORE_BASE64` the workflow still signs with the committed fallback, so CI
never produces an unsigned or differently signed APK.

The workflow verifies the result before uploading:

```sh
apksigner verify --print-certs android/app/build/outputs/apk/debug/app-debug.apk
```

The certificate SHA-256 must stay the same across builds. Compare it with:

```sh
keytool -list -v -keystore android/app/bd-release.keystore \
  -storepass bd-update-key -alias bd-key | grep SHA256
```

(For the committed key the certificate digest is
`c18e81a4e3053d39cea0dee7ac4fc467e990d1cfdfbbc0e542ce4eb50f26a320`.)

## Back up the key

Losing the key breaks in-place updates for every install signed with it. Store two copies
outside the repo:

1. The keystore file itself, in a password manager or encrypted archive.
2. The base64 text plus the password/alias, in a second location (e.g. a printed recovery
   sheet or another password manager).

Do not commit a *new* keystore over `bd-release.keystore`; that changes the certificate and
breaks updates. Add private keystores to `.gitignore` (already covered by `*.keystore` and
`*.jks`, with only `debug.keystore` and `bd-release.keystore` un-ignored).

## Notes

- The debug APK built by CI is debuggable and loads JS from Metro. For a standalone APK
  that runs without a dev server, build `assembleRelease` with the same key.
- `applicationId` is unchanged, so the signature is the only update constraint.
