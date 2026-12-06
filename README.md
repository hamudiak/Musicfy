# 🎵 Musicfy — Multiple platforms in one place!

**Live Site:** [https://musicfyapp.live](https://musicfyapp.live)  
**Latest Android Release:** [![GitHub Release](https://img.shields.io/github/v/release/hamudiak/Musicfy?label=Latest%20Release&color=00E5FF)](https://github.com/hamudiak/Musicfy/releases/latest) · [Download APK on GitHub Releases](https://github.com/hamudiak/Musicfy/releases/latest) · [Direct APK (`musicfyapp.live`)](https://musicfyapp.live/Musicfy.apk)

Musicfy is a high-performance, full-stack music streaming web application designed to deliver an uninterrupted, ad-free listening experience. Built with a responsive glassmorphic UI and a lightweight Node.js streaming proxy engine, Musicfy bridges music catalogs across SoundCloud, Audius, Apple music and more; into one unified interface.

### ✨ Key Features
- **Multi-Source Streaming Engine:** Search and stream millions of tracks across SoundCloud, Audius, and YouTube without requiring premium subscriptions.
- **Spotify-Style Canvas Visuals:** Looping background video canvases automatically matched to playing songs.(in beta)
- **Spinning Vinyl & Lyrics Experience:** Interactive full-screen vinyl record animation with real-time synchronized lyrics display.
- **Offline Mode & Favorites:** One-click caching to download and listen to your saved library in airplane mode.
- **Dynamic Ambient Glow:** Adaptive background mesh lighting that real-time color-matches the current track's album art.
- **Direct MP3 Downloads:** Built-in audio downloader with ID3 tag preservation.
- **PWA & Mobile-First:** Responsive across desktop, tablet, and mobile with installable Progressive Web App (PWA) support.
- Installable on Android via [GitHub Releases](https://github.com/hamudiak/Musicfy/releases/latest) or [https://musicfyapp.live/Musicfy.apk](https://musicfyapp.live/Musicfy.apk)

### 🛠️ Architecture & Tech Stack
- **Frontend:** Vanilla ES6+ JavaScript, CSS3 Glassmorphism, Web Audio API, Service Workers.
- **Backend:** Node.js, Express.js.
- **Streaming & Media Pipe:** `@distube/ytdl-core`, `soundcloud-scraper`, HLS stream proxying.
- **Deployment & Edge:** Cloudflare SSL & Anycast DNS, cloud container hosting.
