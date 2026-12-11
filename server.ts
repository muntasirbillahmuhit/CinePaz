import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  checkClientRateLimit,
  getChannelDetails,
  getPlaylistDetails,
  getSettingsAndStatus,
  getVideoCategories,
  getVideoComments,
  getVideoDetails,
  searchYouTube,
  testProviderConnection,
  updateSettings
} from './server/youtubeService.ts';
import type { ProviderName } from './server/youtubeService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '64kb' }));

// Sliding-window rate limiting middleware for /api/youtube/*
app.use('/api/youtube', (req, res, next) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const rate = checkClientRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec || 60));
    return res.status(429).json({
      ok: false,
      error: `Too many requests. Please wait ${rate.retryAfterSec}s before retrying.`,
      code: 'RATE_LIMITED'
    });
  }
  next();
});

// Status, provider config, & usage/quota telemetry
app.get('/api/youtube/status', (_req, res) => {
  res.json({ ok: true, ...getSettingsAndStatus() });
});

// Update non-secret preferences (preferredProvider & regionCode only)
app.post('/api/youtube/settings', (req, res) => {
  const { preferredProvider, regionCode } = req.body || {};
  const updated = updateSettings({ preferredProvider, regionCode });
  res.json({ ok: true, ...updated });
});

// Live connection test for a provider
app.post('/api/youtube/test', async (req, res) => {
  const provider = req.body?.provider as ProviderName;
  if (!['youtube_v3', 'public_free'].includes(provider)) {
    return res.status(400).json({ ok: false, error: 'Invalid provider name.' });
  }
  const result = await testProviderConnection(provider);
  res.status(result.ok ? 200 : 502).json(result);
});

// Video categories
app.get('/api/youtube/categories', async (req, res) => {
  const result = await getVideoCategories({
    regionCode: typeof req.query.regionCode === 'string' ? req.query.regionCode : undefined,
    provider: typeof req.query.provider === 'string' ? req.query.provider : undefined
  });
  res.status(result.ok ? 200 : 502).json(result);
});

// Search videos or channels
app.get('/api/youtube/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const type = req.query.type === 'channel' ? 'channel' : 'video';
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;
  const maxResults = typeof req.query.maxResults === 'string' ? Number(req.query.maxResults) : undefined;
  const regionCode = typeof req.query.regionCode === 'string' ? req.query.regionCode : undefined;
  const provider = typeof req.query.provider === 'string' ? req.query.provider : undefined;

  const result = await searchYouTube({ q, type, categoryId, maxResults, regionCode, provider });
  if (!result.ok) {
    const status =
      result.code === 'INVALID_QUERY'
        ? 400
        : result.code === 'QUOTA_EXCEEDED'
          ? 429
          : result.code === 'SEARCH_REQUIRES_KEY' || result.code === 'MISSING_YOUTUBE_API_KEY'
            ? 503
            : 502;
    return res.status(status).json(result);
  }
  res.json(result);
});

// Video details
app.get('/api/youtube/video/:id', async (req, res) => {
  try {
    const result = await getVideoDetails({
      id: req.params.id,
      provider: typeof req.query.provider === 'string' ? req.query.provider : undefined
    });
    if (!result.ok) {
      return res.status(result.code === 'NOT_FOUND' ? 404 : 502).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 400).json({ ok: false, error: err?.message || 'Invalid video ID' });
  }
});

// Video comments
app.get('/api/youtube/video/:id/comments', async (req, res) => {
  try {
    const result = await getVideoComments({
      id: req.params.id,
      maxResults: typeof req.query.maxResults === 'string' ? Number(req.query.maxResults) : 20,
      provider: typeof req.query.provider === 'string' ? req.query.provider : undefined
    });
    if (!result.ok) {
      const status = result.code === 'COMMENTS_REQUIRE_KEY' ? 503 : 502;
      return res.status(status).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 400).json({ ok: false, error: err?.message || 'Invalid video ID' });
  }
});

// Channel details & uploads
app.get('/api/youtube/channel/:id', async (req, res) => {
  try {
    const result = await getChannelDetails({
      id: req.params.id,
      provider: typeof req.query.provider === 'string' ? req.query.provider : undefined
    });
    if (!result.ok) {
      return res.status(result.code === 'NOT_FOUND' ? 404 : 502).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 400).json({ ok: false, error: err?.message || 'Invalid channel ID' });
  }
});

// Playlist details & videos
app.get('/api/youtube/playlist/:id', async (req, res) => {
  try {
    const result = await getPlaylistDetails({
      id: req.params.id,
      provider: typeof req.query.provider === 'string' ? req.query.provider : undefined
    });
    if (!result.ok) {
      return res.status(result.code === 'NOT_FOUND' ? 404 : 502).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(err?.status || 400).json({ ok: false, error: err?.message || 'Invalid playlist ID' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CinePaz server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
