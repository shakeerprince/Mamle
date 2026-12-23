<img src="assets/icon.png" alt="" width="72" align="left">

# Mamle

An Android video player with extension-based browsing, search, a watchlist, playback history and offline downloads.

**[Download Mamle 1.0.0 for Android](https://github.com/shakeerprince/Mamle/releases/download/v1.0.0/Mamle-v1.0.0.apk)** · [Latest release](https://github.com/shakeerprince/Mamle/releases/latest)

Android 7.0 or newer · Universal APK · 89.7 MiB

## UI preview

[Download the separate 1.1.0-preview.1 preview](https://github.com/shakeerprince/Mamle/releases/download/v1.1.0-preview.1/Mamle-v1.1.0-preview.1.apk) or [read the preview notes](https://github.com/shakeerprince/Mamle/releases/tag/v1.1.0-preview.1).

The preview uses the same Android app ID as the stable version. Installing it updates Mamle in place. Returning to an older Android version code may require uninstalling the preview, which removes local app data.

Open **Explore extensions** and tap **Install and enable** for the bundled provider. Tap the source name on Home or Search to choose a provider or switch extensions on and off. The lightning icon opens the full manager. Swipe Spotlight to discover titles and tap **Save** to add one to Library.

## Install the stable version on your phone

1. Tap **Download Mamle 1.0.0 for Android** above. If you're on the release page, choose **Mamle-v1.0.0.apk** under **Assets**.
2. Open the downloaded APK and tap **Install**. If Android prompts you, allow installation from the browser or file manager you used. You can turn that permission off afterward.
3. Open **Mamle** and tap **+ Add Extensions**. Install the bundled **Filmy4wap** extension. If it's already active, tap **Test** to check the feed and the first title’s sources.
4. Return to **Home** to browse, or open **Search**. Select a title, choose an episode if available, then pick a playback source.

This build uses the project's existing debug signing certificate. If you have an earlier build signed with the same certificate, install this APK over it to keep your app data.

## Providers and privacy

The APK contains the player and one bundled provider. Catalogs and playback links come from third-party services and can change or expire. Use only content you have permission to access. External extensions run JavaScript in the app, so install them only from repositories you trust.

For four provider and playback hosts, the Android app resolves names through Google DNS over HTTPS with system DNS as a fallback. This affects only the app. See [ProviderNetwork.kt](android/app/src/main/java/com/mamle/app/ProviderNetwork.kt) for the host list.

## Build from source

Use Node.js 20 or newer, npm, JDK 17 and the Android SDK with platform 35, Build Tools 35.0.0 and NDK 26.1.10909125. Set `JAVA_HOME` and `ANDROID_HOME`. The native Android project is included. Regenerating it can overwrite the custom networking code. Expo Go cannot run these native modules.

```sh
git clone https://github.com/shakeerprince/Mamle.git
cd Mamle
npm ci
npm --prefix extensions ci
node extensions/build.js
npm run typecheck
node --test test-ui.cjs extensions/test-filmy4wap.cjs
```

For development, start an Android emulator or connect a device, then run `npm run android`.

For an APK, run `cd android` and use `./gradlew assembleRelease` on macOS or Linux, or `.\gradlew.bat assembleRelease` in PowerShell. The output is `android/app/build/outputs/apk/release/app-release.apk`.

Signing keys are excluded from this repository. A fresh checkout uses the Android SDK’s local debug signing configuration. A locally built APK signed with a different key cannot update the published APK in place. Use a dedicated private signing key for your own distribution.

## Project layout

| Path | Contents |
| --- | --- |
| [src](src) | React Native screens, navigation, storage, provider runtime and stream extractors |
| [android](android) | Native Android app, Gradle wrapper, networking and resources |
| [extensions/providers](extensions/providers) | TypeScript providers |
| [extensions/manifest.json](extensions/manifest.json) | Bundled provider list |
| [extensions/dist](extensions/dist) | Standalone JavaScript bundles |

After changing a provider, run `node extensions/build.js` from the repository root. Commit the generated bundle and `src/lib/sandbox/localExtensions.json` together with the source changes.
