# CinePaz YouTube Integration Setup

## 1. Free APIs & Providers Supported

CinePaz integrates two free provider layers behind secure server-side `/api/youtube/*` endpoints:

1. **YouTube Data API v3** (`YOUTUBE_API_KEY`) — **Free tier (10,000 quota units/day)**
   - Supports keyword search (videos & channels), full video statistics (views, likes, comments), channel details, playlists, playlist items, comments, and video categories.
2. **Official Free Public Feeds** (No API key required) — **100% Free**
   - Uses official YouTube `oEmbed` (`youtube.com/oembed`) and Atom RSS feeds (`youtube.com/feeds/videos.xml`) for direct Video URL/ID, Channel ID (`UC...`), and Playlist ID (`PL...`) lookups.

## 2. Environment Variable Setup

Never place API keys in frontend code. Set them on the server via environment variables (or AI Studio **Secrets**):

```env
YOUTUBE_API_KEY=your_youtube_data_api_v3_key
```

### How to get a free YouTube Data API v3 Key
1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project.
3. Navigate to **APIs & Services → Library** and enable **YouTube Data API v3**.
4. Go to **APIs & Services → Credentials → Create Credentials → API Key**.
5. Restrict the key to **YouTube Data API v3** and set it as `YOUTUBE_API_KEY`.

## 3. Running & Verifying

- Start the full-stack server (`Express` + `Vite`): `npm run dev`
- Open **Search → YouTube → API Settings & Quota** (or **Library → Settings → YouTube API & Quota Settings**) to:
  - Verify environment variable configuration status
  - Select provider fallback behavior (`Auto`, `YouTube Data API v3`, or `Free Public Feeds`)
  - Run live connection tests and inspect daily quota usage
