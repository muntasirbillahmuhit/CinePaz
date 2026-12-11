import React, { useState, useEffect } from 'react';
import {
  X,
  KeyRound,
  Activity,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Server,
  Gauge,
  Copy,
  Check
} from 'lucide-react';
import {
  youtubeClient,
  YouTubeStatusResponse,
  ProviderName,
  ProviderPreference
} from '../services/youtubeClient';

interface YouTubeSettingsModalProps {
  onClose: () => void;
  onSettingsUpdated?: () => void;
}

const REGIONS = [
  { code: 'US', label: 'United States (US)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'IN', label: 'India (IN)' },
  { code: 'BD', label: 'Bangladesh (BD)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'AU', label: 'Australia (AU)' },
  { code: 'DE', label: 'Germany (DE)' },
  { code: 'JP', label: 'Japan (JP)' }
];

export const YouTubeSettingsModal: React.FC<YouTubeSettingsModalProps> = ({
  onClose,
  onSettingsUpdated
}) => {
  const [status, setStatus] = useState<YouTubeStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingProvider, setTestingProvider] = useState<ProviderName | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<ProviderName, { ok: boolean; latencyMs: number; message: string }>>
  >({});
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await youtubeClient.getStatus();
      if (data.ok) {
        setStatus(data);
      } else {
        setErrorMsg('Could not load YouTube server status.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to connect to backend API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleSavePreference = async (
    preferredProvider: ProviderPreference,
    regionCode: string
  ) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await youtubeClient.updateSettings({ preferredProvider, regionCode });
      if (updated.ok) {
        setStatus(updated);
        onSettingsUpdated?.();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: ProviderName) => {
    setTestingProvider(provider);
    try {
      const res = await youtubeClient.testProvider(provider);
      setTestResults((prev) => ({
        ...prev,
        [provider]: { ok: res.ok, latencyMs: res.latencyMs, message: res.message }
      }));
      await loadStatus();
    } catch (err: any) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: { ok: false, latencyMs: 0, message: err?.message || 'Test request failed.' }
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText('YOUTUBE_API_KEY=');
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const quotaPct = status
    ? Math.min(100, Math.round((status.usage.youtubeQuotaUsed / status.usage.youtubeQuotaLimit) * 100))
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88vh] glass-panel rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-red-600/20 border border-red-500/30 text-red-400 shrink-0">
              <Server size={18} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white truncate font-display">YouTube API Configuration & Quota</h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Server-side keys, provider fallback, diagnostics, and daily quota
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadStatus}
              aria-label="Refresh status"
              className="w-11 h-11 flex items-center justify-center rounded-full glass-button text-zinc-300 hover:text-white cursor-pointer"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-11 h-11 flex items-center justify-center rounded-full glass-button text-zinc-300 hover:text-white cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {status && (
            <>
              {/* 1. Environment Variables & Security Boundary */}
              <section className="glass-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                      Server Environment Credentials
                    </h3>
                  </div>
                  <span className="text-[11px] text-emerald-300 font-semibold whitespace-nowrap">
                    Server-Only Proxy
                  </span>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  For security, API credentials are read exclusively from server environment variables
                  and are never exposed in frontend code. Configure them in your environment or AI
                  Studio Secrets panel:
                </p>

                <div className="rounded-xl bg-black/40 border border-white/10 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <KeyRound size={13} className="text-red-400 shrink-0" />
                      <span className="text-xs font-mono font-bold text-white">YOUTUBE_API_KEY</span>
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-0.5">
                      {status.providers.youtube_v3.freeTier}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                      status.providers.youtube_v3.configured
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {status.providers.youtube_v3.configured ? 'Configured' : 'Not Set'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-950/70 border border-white/10 px-3 py-2">
                  <code className="text-[11px] font-mono text-zinc-300 truncate">
                    YOUTUBE_API_KEY=...
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyEnv}
                    className="min-h-[36px] px-2.5 text-[11px] font-semibold text-zinc-300 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    {copiedEnv ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                    {copiedEnv ? 'Copied' : 'Copy .env'}
                  </button>
                </div>
              </section>

              {/* 2. Provider Selection & Region */}
              <section className="glass-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    Active Provider & Region
                  </h3>
                  {saving && <span className="text-[10px] text-zinc-400">Saving...</span>}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'auto',
                        title: 'Auto (Smart Fallback)',
                        desc: 'YouTube Data API v3 → Free Public Feeds'
                      },
                      {
                        id: 'youtube_v3',
                        title: 'YouTube Data API v3',
                        desc: 'Official Google API (10,000 units/day free)'
                      },
                      {
                        id: 'public_free',
                        title: 'Free Public Feeds',
                        desc: 'No-key oEmbed & RSS for Videos/Channels/Playlists'
                      }
                    ] as const
                  ).map((opt) => {
                    const active = status.settings.preferredProvider === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={saving}
                        onClick={() => handleSavePreference(opt.id, status.settings.regionCode)}
                        className={`min-h-[56px] p-3 rounded-xl text-left transition cursor-pointer border ${
                          active
                            ? 'glass-pill-active text-white'
                            : 'bg-black/30 hover:bg-white/5 border-white/10 text-zinc-300'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <label htmlFor="yt-region-select" className="text-xs font-semibold text-zinc-300">
                    Content Region Code
                  </label>
                  <select
                    id="yt-region-select"
                    value={status.settings.regionCode}
                    disabled={saving}
                    onChange={(e) =>
                      handleSavePreference(status.settings.preferredProvider, e.target.value)
                    }
                    className="min-h-[40px] glass-input rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                  >
                    {REGIONS.map((r) => (
                      <option key={r.code} value={r.code} className="bg-zinc-950 text-white">
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </section>

              {/* 3. Connection Testing */}
              <section className="glass-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Activity size={16} className="text-red-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    Connection Testing
                  </h3>
                </div>

                <div className="space-y-2">
                  {(['youtube_v3', 'public_free'] as ProviderName[]).map((prov) => {
                    const info = status.providers[prov];
                    const res = testResults[prov];
                    const isTesting = testingProvider === prov;
                    return (
                      <div
                        key={prov}
                        className="rounded-xl bg-black/35 border border-white/10 p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">{info.label}</div>
                            <div className="text-[10px] text-zinc-400">{info.freeTier}</div>
                          </div>
                          <button
                            type="button"
                            disabled={isTesting}
                            onClick={() => handleTest(prov)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl glass-button text-xs font-bold text-white whitespace-nowrap cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {isTesting ? 'Testing...' : 'Test Connection'}
                          </button>
                        </div>

                        {res && (
                          <div
                            className={`text-[11px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${
                              res.ok
                                ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-300'
                                : 'bg-red-950/60 border border-red-500/30 text-red-300'
                            }`}
                          >
                            {res.ok ? (
                              <CheckCircle2 size={13} className="shrink-0" />
                            ) : (
                              <AlertCircle size={13} className="shrink-0" />
                            )}
                            <span className="flex-1">{res.message}</span>
                            {res.latencyMs > 0 && (
                              <span className="font-mono tabular-nums text-[10px] opacity-80 shrink-0">
                                {res.latencyMs}ms
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 4. Usage & Quota Monitoring */}
              <section className="glass-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gauge size={16} className="text-amber-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200 tabular-nums">
                      Usage & Quota Monitoring ({status.usage.date})
                    </h3>
                  </div>
                  {status.usage.youtubeQuotaExceeded && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600/30 border border-red-500/40 text-red-300 whitespace-nowrap">
                      Quota Exceeded (Fallback Active)
                    </span>
                  )}
                </div>

                {/* Daily Quota Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300 font-medium">YouTube Data API v3 Daily Units</span>
                    <span className="font-mono tabular-nums text-white font-bold">
                      {status.usage.youtubeQuotaUsed.toLocaleString()} /{' '}
                      {status.usage.youtubeQuotaLimit.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-900 overflow-hidden border border-white/10">
                    <div
                      className={`h-full transition-all duration-300 ${
                        quotaPct > 85 ? 'bg-red-500' : quotaPct > 55 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 tabular-nums">
                  <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                    <div className="text-[10px] text-zinc-400">Cache Hits</div>
                    <div className="text-sm font-black text-emerald-400 mt-0.5">
                      {status.usage.cacheHits}
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                    <div className="text-[10px] text-zinc-400">Cached Items</div>
                    <div className="text-sm font-black text-white mt-0.5">
                      {status.usage.cacheEntries}
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                    <div className="text-[10px] text-zinc-400">Free Public Calls</div>
                    <div className="text-sm font-black text-zinc-200 mt-0.5">
                      {status.usage.publicFreeCallsToday}
                    </div>
                  </div>
                </div>

                {status.usage.recentErrors.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold text-zinc-400">Recent Provider Notices</div>
                    <div className="max-h-28 overflow-y-auto space-y-1">
                      {status.usage.recentErrors.map((err, idx) => (
                        <div
                          key={idx}
                          className="text-[10px] font-mono bg-red-950/40 border border-red-500/20 rounded-lg px-2.5 py-1.5 text-red-200"
                        >
                          [{err.provider}] {err.message}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
