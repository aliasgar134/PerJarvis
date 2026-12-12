# Ali Launcher — owned Android TV home screen (Jio JMSC200A)

Fully-owned, pure-framework Java launcher (no external dependencies, no
ads/trackers). Declares `HOME` + `LEANBACK_LAUNCHER`, so it can be trialled
side-by-side with Projectivy and only made default after on-TV verification.

## Editing the home rows (the customization point)

In `app/src/main/java/com/ali/launcher/LauncherActivity.java`, the `ROWS`
constant is the whole layout config:

```java
private static final Object[][] ROWS = {
        {"Ali",    new String[]{"com.duckduckgo.mobile.android", "org.smarttube.stable"}},
        {"Movies", new String[]{"org.smarttube.stable"}},
        {"Apps",   new String[]{"com.termux", "com.swordfish.lemuroid"}},
};
```

Add/remove rows or package names there, rebuild, reinstall. `All Apps` is
auto-discovered (leanback launchers first, then regular launchers), plus a
Settings row. Tiles are D-pad/mouse focusable with a pink focus ring;
Back stays on Home.

## Build (JDK 17 + Android SDK platform 34 / build-tools 34)

No Gradle wrapper is committed (binary). Generate one with a local Gradle
8.x once, or use the wrapper properties below with any Gradle 8.5+:

```sh
gradle wrapper --gradle-version 8.7   # one-time, produces gradlew + wrapper jar
./gradlew assembleDebug               # -> app/build/outputs/apk/debug/app-debug.apk
```

`compileSdk/targetSdk 34`, `minSdk 26` (the JMSC200A runs Android 11/API 30,
armeabi-v7a — the APK is Java-only, no native code).

## Install + trial on the STB (ADB already unlocked/persistent)

```sh
adb connect 192.168.1.250:5555
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n com.ali.launcher/.LauncherActivity
```

Verify rows/focus with the remote + mouse first. Only then switch the
default HOME:

```sh
adb shell cmd role add-role-holder android.app.role.HOME com.ali.launcher
adb shell cmd role get-role-holders android.app.role.HOME
```

Rollback anytime: `adb shell pm disable com.ali.launcher` (Projectivy
remains installed as the fallback HOME) or re-assign the HOME role.

## Status

Source complete; APK build pending a working local JDK 17 / Gradle /
Android SDK toolchain on the dev PC (downloads repeatedly reset — resumable
setup script kept at `Downloads/setup_toolchain.ps1` on that PC). Not yet
installed on the STB, and **not** set as default HOME.
