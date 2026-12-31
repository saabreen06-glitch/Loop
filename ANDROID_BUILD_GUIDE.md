# Building Loop as a Commercial Android App (APK & Google Play)

Loop is now configured with **Capacitor**, so you can turn this exact midnight-blue web app into a real Android app (`.apk` for testing and `.aab` for the Google Play Store).

---

## 0. Easiest Way — Phone Only, Free (No Laptop Needed!)

This project includes `.github/workflows/build-android-apk.yml`, which automatically builds Loop's installable Android APK on GitHub's free servers.

1. Click **Sync to GitHub** in AI Studio.
2. Open your Loop repository on GitHub (in your phone browser).
3. Tap the **Actions** tab → open the latest **Build Loop Android APK** run (wait about 2–4 minutes for the green checkmark).
4. Scroll to **Artifacts** at the bottom and tap **Loop-Android-APK** to download the zip.
5. Unzip it on your phone, tap **`app-debug.apk`**, allow installing from unknown sources if prompted, and install Loop!

*(If you ever want to trigger a fresh build manually, open **Actions → Build Loop Android APK → Run workflow**.)*

---

## 1. Prerequisites (One-Time Setup on a Computer)

1. Install **Node.js 22 (LTS) or newer** from https://nodejs.org
2. Install **Android Studio** (free) from https://developer.android.com/studio
3. Download or clone this project folder (you can export it using GitHub in AI Studio).

---

## 2. Generate the Android Project

Open a terminal inside the project folder and run:

```bash
npm install --legacy-peer-deps
npm run build
npx cap add android
npm run cap:sync
```

Then open it in Android Studio:

```bash
npm run cap:open
```

---

## 3. Enable Background Audio & Media Permissions

In Android Studio, open `android/app/src/main/AndroidManifest.xml` and make sure these permissions are listed inside `<manifest>`:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

And inside the `<application>` tag (if you use the optional local Termux helper at `http://127.0.0.1:5000`), make sure `android:usesCleartextTraffic="true"` is set.

---

## 4. Test on Your Android Phone (APK)

1. In Android Studio, click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
2. Copy the generated `app-debug.apk` to your phone and install it (or plug your phone in via USB and press the green **Run** button).

---

## 5. Commercial Google Play Store Checklist

Before publishing commercially:

- **Unique App ID:** In `capacitor.config.ts`, change `appId: 'com.loopplayer.app'` to a reverse domain you own (for example `com.yourbrand.loop`).
- **App Icons & Splash Screen:** Use `public/pwa-512x512.png` with `@capacitor/assets` to auto-generate all Android launcher icons and splash screens on `#02050a`.
- **Privacy Policy:** Google Play requires a public privacy policy URL. Loop stores uploaded music locally on the user's device with zero accounts, zero tracking, and zero ads—making the policy simple and transparent.
- **Keep It Store-Safe:** Loop plays user-owned local audio files, direct audio URLs, and official YouTube embeds (without downloading or ripping YouTube audio), which keeps your app compliant with Google Play policies and copyright law.
- **Signed Release Bundle:** In Android Studio, click **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**, save your keystore safely, and upload the `.aab` to the Google Play Console.
