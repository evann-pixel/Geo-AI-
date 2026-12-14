# 🌍 Geo AI

A simple, ChatGPT-style AI chat app for Android. Bring your own API key, or try the basic offline mode.

## ⬇️ [Download the APK](https://github.com/evann-pixel/Geo-AI-/raw/main/download/GeoAI-1.0.1.apk)

Android 5.0 or newer.

<p>
  <img src="docs/home.png" width="260" alt="Geo AI welcome screen">
  <img src="docs/chat.png" width="260" alt="Geo AI chat in offline mode">
</p>

## Features

- Chat bubbles with animations and streaming replies
- Multiple saved chats
- Stop, Retry and Copy
- Markdown replies with code blocks
- Custom personality for online mode
- Offline mode: math, time and date, jokes, coin flip and dice

## Install

1. Tap **Download the APK** near the top of this page.
2. Open it on your phone (Android 5.0 or newer).
3. Allow installs from that app when asked.

## Connect an AI service

Offline mode needs no setup. For full conversations:

1. Create an API key with [Groq](https://console.groq.com/keys), [OpenRouter](https://openrouter.ai) or [Google AI Studio](https://aistudio.google.com). Check each service's age requirement, limits and pricing first.
2. In Geo AI, tap **⚙**, choose the service and paste your key.
3. Tap **Load models**, pick one, then tap **Save**.

A custom OpenAI-compatible server also works if it uses `https`.

## Privacy

- Chats and API keys are stored on your phone, inside the app.
- In online mode, your messages and key are sent to the service you choose.
- Offline mode sends nothing.

Never commit an API key to this repository.

## Build it yourself

On Ubuntu or Debian:

```bash
sudo apt-get install default-jdk-headless aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
./build.sh
```

The APK appears at `build/GeoAI.apk`. You can also run the **Build APK** workflow under the **Actions** tab and download the `GeoAI-apk` artifact.

The script creates `geoai.keystore` to sign the app. Keep it private and reuse it: Android will not update an installed app with an APK signed by a different key.

## Project layout

| Path | Purpose |
|---|---|
| `app/assets/` | Chat interface and logic (HTML, CSS, JavaScript) |
| `app/src/` | Android wrapper (Java) |
| `app/res/` | App icon and name |
| `build.sh` | Builds and signs the APK |
| `.github/workflows/` | Automatic builds on GitHub |
