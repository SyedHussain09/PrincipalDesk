# Android release

Install Android Studio, SDK/NDK, Java, Rust Android targets, Node/pnpm, and Tauri mobile prerequisites. Initialize once with `pnpm --filter @nizamhq/tauri android:init`; review generated Gradle files before committing.

```bash
pnpm --filter @nizamhq/web build
pnpm --filter @nizamhq/tauri android:build
```

Use application ID `pk.principaldesk.app`. Store the upload keystore and passwords only in protected CI secrets; document key ownership and recovery outside the repository. Build an AAB for managed Play distribution and an APK only for controlled testing.

An unsigned or debug APK is not a customer release. Before producing the signed artifacts, record
the verified Play Console owner, account type, upload-key fingerprint, encrypted recovery location,
version code/name, Git commit, and artifact SHA-256 hashes. Never send the keystore, passwords, or
recovery codes through chat.

Test current supported Android versions, 360-pixel width, RTL, background/foreground transitions, network loss, IndexedDB persistence, camera permission only if QR scanning is enabled, and clearing sensitive webview state on sign-out. Payroll and policy operations remain online.

Roll back through managed Play tracks or the last signed artifact. Database compatibility must be backward-tolerant during staged rollout; mobile rollback does not undo migrations.

## PrincipalDesk direct APK channel

PrincipalDesk uses one application ID, one long-lived signing certificate, and one APK for every
customer. Customer separation happens after sign-in through tenant authorization; never build a
different APK per customer.

1. Build the release APK from the recorded Git commit.
2. Sign it with the protected production key and verify it with Android signing tools.
3. Install it on a clean device, sign in with a test tenant, test update installation, offline
   attendance, sign-out data clearing, and mandatory online operations.
4. Upload the immutable, versioned APK to the production `app-releases` bucket.
5. Generate `apps/web/public/releases/latest.json` with `pnpm release:android:manifest`, supplying
   the APK path, semantic version, increasing Android version code, and HTTPS public-object URL.
6. Deploy the web release. `/install` then publishes the checksum and download link, and older
   PrincipalDesk clients show an update notice.

Web/PWA releases update automatically through the service worker. Direct APK updates require the
user to approve Android's package installer. Android accepts an in-place update only when the
application ID and signing certificate match and the version code is not lower.
