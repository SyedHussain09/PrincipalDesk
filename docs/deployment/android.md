# Android release

Install Android Studio, SDK/NDK, Java, Rust Android targets, Node/pnpm, and Tauri mobile prerequisites. Initialize once with `pnpm --filter @nizamhq/tauri android:init`; review generated Gradle files before committing.

```bash
pnpm --filter @nizamhq/web build
pnpm --filter @nizamhq/tauri android:build
```

Use application ID `pk.nizamhq.app`. Store the upload keystore and passwords only in protected CI secrets; document key ownership and recovery outside the repository. Build an AAB for managed Play distribution and an APK only for controlled testing.

Test current supported Android versions, 360-pixel width, RTL, background/foreground transitions, network loss, IndexedDB persistence, camera permission only if QR scanning is enabled, and clearing sensitive webview state on sign-out. Payroll and policy operations remain online.

Roll back through managed Play tracks or the last signed artifact. Database compatibility must be backward-tolerant during staged rollout; mobile rollback does not undo migrations.
