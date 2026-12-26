import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Tv,
  Radar,
  Star,
  Globe,
  Package,
  RefreshCw,
  Download,
  Search,
  Menu,
  X,
  History,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react';
import type {
  AppView,
  AutoRefreshInterval,
  DesktopPackageConfig,
  LiveChannel,
  PlaylistSource,
  ProbeResult,
} from './types';
import { VideoPlayer } from './components/VideoPlayer';
import { ChannelTable } from './components/ChannelTable';
import { CrawlerView } from './components/CrawlerView';
import { SourcesView } from './components/SourcesView';
import { PackagerView } from './components/PackagerView';
import { downloadPlaylist, type ExportFormat } from './utils/exportPlaylist';

const STORAGE_KEYS = {
  sources: 'globaltv_sources_v1',
  channels: 'globaltv_channels_v1',
  favorites: 'globaltv_favorites_v1',
  history: 'globaltv_history_v1',
  autoRefresh: 'globaltv_autorefresh_v1',
  desktopConfig: 'globaltv_desktop_cfg_v1',
};

const DEFAULT_DESKTOP_CONFIG: DesktopPackageConfig = {
  appName: '云视聚合',
  productSlug: 'GlobalTV-Live',
  appId: 'com.globaltv.aggregator',
  version: '1.0.0',
  publisher: 'GlobalTV Open Desktop',
  target: 'both',
  minimizeToTray: true,
  autoLaunch: false,
  hardwareAcceleration: true,
  startMaximized: false,
  defaultPort: 18930,
};

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Tv }> = [
  { id: 'live', label: '频道直播', icon: Tv },
  { id: 'crawler', label: '自动采集', icon: Radar },
  { id: 'favorites', label: '收藏历史', icon: Star },
  { id: 'sources', label: '订阅源管理', icon: Globe },
  { id: 'packager', label: '打包为 .EXE', icon: Package },
];

const VIEW_TITLES: Record<AppView, string> = {
  live: '频道直播与实时筛选',
  crawler: '全球直播源自动采集',
  favorites: '我的收藏与播放记录',
  sources: '订阅源配置管理',
  packager: 'Windows 可执行程序 (.exe) 打包',
};

const CATEGORY_TABS = ['全部', '新闻', '体育', '电影', '音乐', '纪录', '少儿', '综合'];

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('live');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sources, setSources] = useState<PlaylistSource[]>(() =>
    readJsonStorage<PlaylistSource[]>(STORAGE_KEYS.sources, [])
  );
  const [channels, setChannels] = useState<LiveChannel[]>(() =>
    readJsonStorage<LiveChannel[]>(STORAGE_KEYS.channels, [])
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_KEYS.favorites, [])
  );
  const [historyIds, setHistoryIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_KEYS.history, [])
  );
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<AutoRefreshInterval>(() =>
    readJsonStorage<AutoRefreshInterval>(STORAGE_KEYS.autoRefresh, 0)
  );
  const [desktopConfig, setDesktopConfig] = useState<DesktopPackageConfig>(() =>
    readJsonStorage<DesktopPackageConfig>(STORAGE_KEYS.desktopConfig, DEFAULT_DESKTOP_CONFIG)
  );

  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('全部');
  const [categoryFilter, setCategoryFilter] = useState('全部');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'slow' | 'offline' | 'unknown'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'latency' | 'name'>('default');
  const [favTab, setFavTab] = useState<'favorites' | 'history'>('favorites');

  const [isFetching, setIsFetching] = useState(false);
  const [fetchProgressText, setFetchProgressText] = useState('');
  const [isProbing, setIsProbing] = useState(false);
  const [probeCompleted, setProbeCompleted] = useState(0);
  const [probeTotal, setProbeTotal] = useState(0);
  const stopProbeRef = useRef(false);
  const didBootFetchRef = useRef(false);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('m3u');
  const [exportScope, setExportScope] = useState<'filtered' | 'online' | 'favorites' | 'all'>('filtered');

  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist user data locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sources, JSON.stringify(sources));
    } catch {
      // ignore quota error
    }
  }, [sources]);

  useEffect(() => {
    try {
      // Cap stored channel cache to keep localStorage responsive
      localStorage.setItem(STORAGE_KEYS.channels, JSON.stringify(channels.slice(0, 1500)));
    } catch {
      // ignore quota error
    }
  }, [channels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(favoriteIds));
    } catch {
      // ignore
    }
  }, [favoriteIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(historyIds));
    } catch {
      // ignore
    }
  }, [historyIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.autoRefresh, JSON.stringify(autoRefreshInterval));
    } catch {
      // ignore
    }
  }, [autoRefreshInterval]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.desktopConfig, JSON.stringify(desktopConfig));
    } catch {
      // ignore
    }
  }, [desktopConfig]);

  // Fetch playlists helper
  const fetchFromSources = useCallback(
    async (targetSources: PlaylistSource[], silentIfEmpty = false) => {
      if (targetSources.length === 0) {
        if (!silentIfEmpty) notify('请至少勾选一个订阅源后再抓取', 'error');
        return;
      }
      setIsFetching(true);
      let totalFetched = 0;
      let successSources = 0;
      const fetchedBySource = new Map<string, LiveChannel[]>();
      const sourceMetaUpdates = new Map<string, Partial<PlaylistSource>>();

      try {
        for (let i = 0; i < targetSources.length; i += 1) {
          const src = targetSources[i];
          setFetchProgressText(`正在抓取 (${i + 1}/${targetSources.length})：${src.name}...`);
          try {
            const resp = await fetch('/api/fetch-playlist', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sourceId: src.isCustom ? undefined : src.id,
                sourceName: src.name,
                url: src.url,
                countryCode: src.countryCode,
                regionLabel: src.regionLabel,
                categoryHint: src.categoryHint,
                maxChannels: src.id === 'iptv-global-index' ? 800 : 350,
              }),
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
              throw new Error(data.error || `HTTP ${resp.status}`);
            }
            const list: LiveChannel[] = Array.isArray(data.channels) ? data.channels : [];
            fetchedBySource.set(src.id, list);
            totalFetched += list.length;
            successSources += 1;
            sourceMetaUpdates.set(src.id, {
              lastFetchedAt: data.fetchedAt || new Date().toISOString(),
              lastCount: list.length,
              lastError: undefined,
            });
          } catch (err) {
            sourceMetaUpdates.set(src.id, {
              lastFetchedAt: new Date().toISOString(),
              lastError: err instanceof Error ? err.message : '抓取失败',
            });
          }
        }

        setSources((prev) =>
          prev.map((src) => {
            const update = sourceMetaUpdates.get(src.id);
            return update ? { ...src, ...update } : src;
          })
        );

        if (successSources > 0) {
          setChannels((prev) => {
            const existingMap = new Map<string, LiveChannel>();
            for (const ch of prev) {
              existingMap.set(ch.url, ch);
            }
            for (const list of fetchedBySource.values()) {
              for (const incoming of list) {
                const old = existingMap.get(incoming.url);
                if (old) {
                  // Preserve previously probed health info when refreshing
                  existingMap.set(incoming.url, {
                    ...incoming,
                    status: old.status,
                    latencyMs: old.latencyMs,
                    httpStatus: old.httpStatus,
                    lastCheckedAt: old.lastCheckedAt,
                    errorMessage: old.errorMessage,
                  });
                } else {
                  existingMap.set(incoming.url, incoming);
                }
              }
            }
            return Array.from(existingMap.values());
          });

          const msg = `抓取完成：成功更新 ${successSources}/${targetSources.length} 个源，获取并去重合并 ${totalFetched} 条信号。`;
          setFetchProgressText(msg);
          notify(`已更新 ${successSources} 个订阅源，获取 ${totalFetched} 条频道`, 'success');
        } else {
          const msg = '本次抓取未能连接远程订阅源，请检查网络连通性后重试。';
          setFetchProgressText(msg);
          notify(msg, 'error');
        }
      } finally {
        setIsFetching(false);
      }
    },
    [notify]
  );

  // Initial load: sync built-in source definitions and auto-fetch enabled sources on first run
  useEffect(() => {
    if (didBootFetchRef.current) return;
    didBootFetchRef.current = true;

    const init = async () => {
      let currentSources = sources;
      if (currentSources.length === 0) {
        try {
          const resp = await fetch('/api/sources');
          if (resp.ok) {
            const data = await resp.json();
            if (Array.isArray(data.sources) && data.sources.length > 0) {
              currentSources = data.sources;
              setSources(data.sources);
            }
          }
        } catch {
          // ignore
        }
      }
      if (channels.length === 0 && currentSources.length > 0) {
        const enabled = currentSources.filter((s) => s.enabled);
        await fetchFromSources(enabled, true);
      }
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scheduled auto-refresh
  useEffect(() => {
    if (autoRefreshInterval <= 0) return;
    const ms = autoRefreshInterval * 60 * 1000;
    const timer = window.setInterval(() => {
      const enabled = sources.filter((s) => s.enabled);
      if (enabled.length > 0 && !isFetching) {
        fetchFromSources(enabled, true);
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [autoRefreshInterval, sources, isFetching, fetchFromSources]);

  const applyProbeResults = useCallback((results: ProbeResult[]) => {
    const resultMap = new Map(results.map((r) => [r.url, r]));
    const nowIso = new Date().toISOString();
    setChannels((prev) =>
      prev.map((ch) => {
        const res = resultMap.get(ch.url);
        if (!res) return ch;
        return {
          ...ch,
          status: res.status,
          latencyMs: res.latencyMs,
          httpStatus: res.httpStatus,
          contentType: res.contentType,
          errorMessage: res.errorMessage,
          lastCheckedAt: nowIso,
        };
      })
    );
  }, []);

  const handleProbeSingle = useCallback(
    async (channel: LiveChannel) => {
      setChannels((prev) =>
        prev.map((ch) => (ch.id === channel.id ? { ...ch, status: 'checking' } : ch))
      );
      try {
        const resp = await fetch('/api/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ urls: [channel.url] }),
        });
        const data = await resp.json();
        if (resp.ok && Array.isArray(data.results)) {
          applyProbeResults(data.results);
          const item: ProbeResult = data.results[0];
          if (item.status === 'online') {
            notify(`「${channel.name}」连接正常（${item.latencyMs} ms）`, 'success');
          } else if (item.status === 'slow') {
            notify(`「${channel.name}」响应较慢（${item.latencyMs} ms）`, 'info');
          } else {
            notify(`「${channel.name}」检测不可用：${item.errorMessage || '超时'}`, 'error');
          }
        }
      } catch {
        applyProbeResults([{ url: channel.url, status: 'offline', errorMessage: '网络错误' }]);
      }
    },
    [applyProbeResults, notify]
  );

  const handleStartBatchProbe = useCallback(
    async (scope: 'all' | 'unknown') => {
      const candidates =
        scope === 'unknown'
          ? channels.filter((c) => c.status === 'unknown').slice(0, 80)
          : channels.slice(0, 80);

      if (candidates.length === 0) {
        notify('没有符合条件的待检测频道', 'info');
        return;
      }

      stopProbeRef.current = false;
      setIsProbing(true);
      setProbeCompleted(0);
      setProbeTotal(candidates.length);

      const batchSize = 10;
      for (let i = 0; i < candidates.length; i += batchSize) {
        if (stopProbeRef.current) {
          notify('已停止批量测速任务', 'info');
          break;
        }
        const batch = candidates.slice(i, i + batchSize);
        const batchUrls = new Set(batch.map((c) => c.url));
        setChannels((prev) =>
          prev.map((ch) => (batchUrls.has(ch.url) ? { ...ch, status: 'checking' } : ch))
        );

        try {
          const resp = await fetch('/api/probe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ urls: batch.map((c) => c.url) }),
          });
          const data = await resp.json();
          if (resp.ok && Array.isArray(data.results)) {
            applyProbeResults(data.results);
          }
        } catch {
          applyProbeResults(
            batch.map((c) => ({ url: c.url, status: 'offline', errorMessage: '检测请求失败' }))
          );
        }

        setProbeCompleted(Math.min(candidates.length, i + batch.length));
      }

      setIsProbing(false);
      if (!stopProbeRef.current) {
        notify(`已完成 ${candidates.length} 条直播源连通性测速`, 'success');
      }
    },
    [channels, applyProbeResults, notify]
  );

  const handleStopProbe = () => {
    stopProbeRef.current = true;
    setIsProbing(false);
  };

  const handleRemoveOffline = () => {
    const offlineCount = channels.filter((c) => c.status === 'offline').length;
    setChannels((prev) => prev.filter((c) => c.status !== 'offline'));
    notify(`已清理 ${offlineCount} 条失效频道`, 'success');
  };

  const handleToggleFavorite = useCallback(
    (channel: LiveChannel) => {
      setFavoriteIds((prev) => {
        if (prev.includes(channel.id)) {
          notify(`已取消收藏「${channel.name}」`, 'info');
          return prev.filter((id) => id !== channel.id);
        }
        notify(`已收藏「${channel.name}」`, 'success');
        return [channel.id, ...prev];
      });
    },
    [notify]
  );

  const handlePlayChannel = useCallback((channel: LiveChannel) => {
    setActiveChannelId(channel.id);
    setHistoryIds((prev) => [channel.id, ...prev.filter((id) => id !== channel.id)].slice(0, 60));
    setActiveView('live');
  }, []);

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const countryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ch of channels) {
      if (ch.countryLabel) set.add(ch.countryLabel);
    }
    return ['全部', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'))];
  }, [channels]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = channels.filter((ch) => {
      if (countryFilter !== '全部' && ch.countryLabel !== countryFilter) return false;
      if (categoryFilter !== '全部' && ch.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && ch.status !== statusFilter) return false;
      if (q) {
        const hay = `${ch.name} ${ch.countryLabel} ${ch.category} ${ch.sourceName} ${ch.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'latency') {
      return [...list].sort((a, b) => (a.latencyMs ?? 999999) - (b.latencyMs ?? 999999));
    }
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    }
    return list;
  }, [channels, searchQuery, countryFilter, categoryFilter, statusFilter, sortBy]);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) ?? null,
    [channels, activeChannelId]
  );

  const activeIndex = useMemo(
    () => (activeChannelId ? filteredChannels.findIndex((c) => c.id === activeChannelId) : -1),
    [filteredChannels, activeChannelId]
  );

  const favoriteChannels = useMemo(() => {
    const map = new Map(channels.map((c) => [c.id, c]));
    return favoriteIds.map((id) => map.get(id)).filter((c): c is LiveChannel => Boolean(c));
  }, [channels, favoriteIds]);

  const historyChannels = useMemo(() => {
    const map = new Map(channels.map((c) => [c.id, c]));
    return historyIds.map((id) => map.get(id)).filter((c): c is LiveChannel => Boolean(c));
  }, [channels, historyIds]);

  const handleToggleSource = (sourceId: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === sourceId ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleAddCustomSource = (
    draft: Omit<PlaylistSource, 'id' | 'enabled' | 'isCustom'>
  ) => {
    const newSource: PlaylistSource = {
      ...draft,
      id: `custom-${Date.now()}`,
      enabled: true,
      isCustom: true,
    };
    setSources((prev) => [newSource, ...prev]);
    notify(`已添加自定义订阅源「${newSource.name}」`, 'success');
    fetchFromSources([newSource]);
  };

  const handleDeleteCustomSource = (sourceId: string) => {
    setSources((prev) => prev.filter((s) => s.id !== sourceId));
    notify('已移除自定义订阅源', 'info');
  };

  const handleResetDefaultSources = async () => {
    try {
      const resp = await fetch('/api/sources');
      if (!resp.ok) throw new Error();
      const data = await resp.json();
      if (Array.isArray(data.sources)) {
        setSources(data.sources);
        notify('已恢复全部内置全球订阅源', 'success');
      }
    } catch {
      notify('无法获取默认订阅源配置', 'error');
    }
  };

  const exportCandidates = useMemo(() => {
    if (exportScope === 'filtered') return filteredChannels;
    if (exportScope === 'online') return channels.filter((c) => c.status === 'online' || c.status === 'slow');
    if (exportScope === 'favorites') return favoriteChannels;
    return channels;
  }, [exportScope, filteredChannels, channels, favoriteChannels]);

  const handleConfirmExport = () => {
    if (exportCandidates.length === 0) {
      notify('所选导出范围内没有频道', 'error');
      return;
    }
    downloadPlaylist(exportCandidates, exportFormat);
    setExportModalOpen(false);
    notify(`已导出 ${exportCandidates.length} 个频道（.${exportFormat}）`, 'success');
  };

  return (
    <div className="flex min-h-screen bg-[#0B111A] text-slate-100">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (240px desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-slate-800/80 bg-[#0D1420] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-5">
          <button
            type="button"
            onClick={() => setActiveView('live')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Tv className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-slate-100">
              云视聚合
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden cursor-pointer"
            aria-label="关闭菜单"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-300'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span>已收录频道</span>
            <span className="text-slate-200">{channels.length}</span>
          </div>
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span>我的收藏</span>
            <span className="text-slate-200">{favoriteIds.length}</span>
          </div>
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span>启用订阅源</span>
            <span className="text-slate-200">{sources.filter((s) => s.enabled).length}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#0B111A]/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 lg:hidden cursor-pointer shrink-0"
              aria-label="打开导航"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate text-sm font-semibold text-slate-100">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isFetching}
              onClick={() => fetchFromSources(sources.filter((s) => s.enabled))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              {isFetching ? '更新中...' : '更新直播源'}
            </button>
            <button
              type="button"
              disabled={channels.length === 0}
              onClick={() => setExportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              导出列表
            </button>
          </div>
        </header>

        {/* Scrollable View Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6 space-y-5">
          {activeView === 'live' && (
            <>
              <VideoPlayer
                channel={activeChannel}
                isFavorite={activeChannel ? favoriteIdSet.has(activeChannel.id) : false}
                hasPrev={activeIndex > 0}
                hasNext={activeIndex >= 0 && activeIndex < filteredChannels.length - 1}
                onToggleFavorite={handleToggleFavorite}
                onPrev={() => {
                  if (activeIndex > 0) handlePlayChannel(filteredChannels[activeIndex - 1]);
                }}
                onNext={() => {
                  if (activeIndex >= 0 && activeIndex < filteredChannels.length - 1) {
                    handlePlayChannel(filteredChannels[activeIndex + 1]);
                  }
                }}
                onNotify={notify}
              />

              {/* Filter Toolbar */}
              <div className="space-y-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  {/* Search */}
                  <div className="relative flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜索频道名称、地区或分组..."
                      className="w-full rounded-lg border border-slate-800 bg-[#101824] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  {/* Dropdown Filters */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={countryFilter}
                      onChange={(e) => setCountryFilter(e.target.value)}
                      aria-label="按地区筛选"
                      className="rounded-lg border border-slate-800 bg-[#101824] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      {countryOptions.map((label) => (
                        <option key={label} value={label} className="bg-[#0f1724]">
                          地区：{label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as typeof statusFilter)
                      }
                      aria-label="按状态筛选"
                      className="rounded-lg border border-slate-800 bg-[#101824] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="all" className="bg-[#0f1724]">状态：全部</option>
                      <option value="online" className="bg-[#0f1724]">状态：在线</option>
                      <option value="slow" className="bg-[#0f1724]">状态：较慢</option>
                      <option value="offline" className="bg-[#0f1724]">状态：离线</option>
                      <option value="unknown" className="bg-[#0f1724]">状态：未检测</option>
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      aria-label="排序方式"
                      className="rounded-lg border border-slate-800 bg-[#101824] px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
                    >
                      <option value="default" className="bg-[#0f1724]">排序：默认</option>
                      <option value="latency" className="bg-[#0f1724]">排序：延迟低到高</option>
                      <option value="name" className="bg-[#0f1724]">排序：频道名称</option>
                    </select>
                  </div>
                </div>

                {/* Category Segmented Bar + Result Count */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0d1420] p-1 border border-slate-800/80">
                    {CATEGORY_TABS.map((cat) => {
                      const active = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-slate-800 text-slate-100'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    共筛选出 {filteredChannels.length} 个频道
                  </div>
                </div>
              </div>

              <ChannelTable
                channels={filteredChannels}
                activeChannelId={activeChannelId}
                favoriteIds={favoriteIdSet}
                loading={isFetching}
                emptyTitle={channels.length === 0 ? '尚未获取到直播频道' : '未找到匹配的频道'}
                emptyDescription={
                  channels.length === 0
                    ? '点击下方按钮从全球公开订阅源自动抓取最新电视直播信号，或在「订阅源管理」中添加自定义 M3U 地址。'
                    : '尝试清空搜索关键字或放宽地区、分类和状态筛选条件。'
                }
                emptyActionLabel={channels.length === 0 ? '立即自动抓取直播源' : '重置筛选条件'}
                onEmptyAction={() => {
                  if (channels.length === 0) {
                    fetchFromSources(sources.filter((s) => s.enabled));
                  } else {
                    setSearchQuery('');
                    setCountryFilter('全部');
                    setCategoryFilter('全部');
                    setStatusFilter('all');
                  }
                }}
                onPlay={handlePlayChannel}
                onToggleFavorite={handleToggleFavorite}
                onProbeSingle={handleProbeSingle}
                onNotify={notify}
              />
            </>
          )}

          {activeView === 'crawler' && (
            <CrawlerView
              sources={sources}
              channels={channels}
              isFetching={isFetching}
              fetchProgressText={fetchProgressText}
              isProbing={isProbing}
              probeCompleted={probeCompleted}
              probeTotal={probeTotal}
              autoRefreshInterval={autoRefreshInterval}
              onChangeAutoRefresh={setAutoRefreshInterval}
              onToggleSource={handleToggleSource}
              onFetchSelected={() => fetchFromSources(sources.filter((s) => s.enabled))}
              onStartBatchProbe={handleStartBatchProbe}
              onStopProbe={handleStopProbe}
              onRemoveOffline={handleRemoveOffline}
              onOpenExport={() => setExportModalOpen(true)}
            />
          )}

          {activeView === 'favorites' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-lg border border-slate-800/80 bg-[#0d1420] p-1">
                  <button
                    type="button"
                    onClick={() => setFavTab('favorites')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      favTab === 'favorites'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" />
                    我的收藏（{favoriteChannels.length}）
                  </button>
                  <button
                    type="button"
                    onClick={() => setFavTab('history')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      favTab === 'history'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    最近观看（{historyChannels.length}）
                  </button>
                </div>
                {favTab === 'history' && historyIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryIds([]);
                      notify('已清空观看历史记录', 'info');
                    }}
                    className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    清空记录
                  </button>
                )}
              </div>

              <ChannelTable
                channels={favTab === 'favorites' ? favoriteChannels : historyChannels}
                activeChannelId={activeChannelId}
                favoriteIds={favoriteIdSet}
                loading={false}
                emptyTitle={favTab === 'favorites' ? '暂无收藏频道' : '暂无观看记录'}
                emptyDescription={
                  favTab === 'favorites'
                    ? '在频道直播列表中点击星标图标，即可将常看频道保存到这里。'
                    : '开始播放任意直播频道后，这里会自动记录最近观看列表。'
                }
                emptyActionLabel="前往频道直播"
                onEmptyAction={() => setActiveView('live')}
                onPlay={handlePlayChannel}
                onToggleFavorite={handleToggleFavorite}
                onProbeSingle={handleProbeSingle}
                onNotify={notify}
              />
            </div>
          )}

          {activeView === 'sources' && (
            <SourcesView
              sources={sources}
              isFetching={isFetching}
              onAddCustomSource={handleAddCustomSource}
              onToggleSource={handleToggleSource}
              onFetchSingleSource={(src) => fetchFromSources([src])}
              onDeleteCustomSource={handleDeleteCustomSource}
              onResetDefaults={handleResetDefaultSources}
            />
          )}

          {activeView === 'packager' && (
            <PackagerView
              config={desktopConfig}
              onChangeConfig={setDesktopConfig}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Export Playlist Modal */}
      {exportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setExportModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#101824] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">导出直播源播放列表</h2>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label="关闭弹窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 text-xs text-slate-300">导出范围</div>
                <select
                  value={exportScope}
                  onChange={(e) => setExportScope(e.target.value as typeof exportScope)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none cursor-pointer"
                >
                  <option value="filtered" className="bg-[#0f1724]">
                    当前筛选结果（{filteredChannels.length} 条）
                  </option>
                  <option value="online" className="bg-[#0f1724]">
                    仅在线 / 较慢可用源（
                    {channels.filter((c) => c.status === 'online' || c.status === 'slow').length} 条）
                  </option>
                  <option value="favorites" className="bg-[#0f1724]">
                    仅我的收藏（{favoriteChannels.length} 条）
                  </option>
                  <option value="all" className="bg-[#0f1724]">
                    全部已收录频道（{channels.length} 条）
                  </option>
                </select>
              </div>

              <div>
                <div className="mb-1.5 text-xs text-slate-300">文件格式</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'm3u', label: 'M3U 通用播放列表' },
                      { id: 'm3u8', label: 'M3U8 列表格式' },
                      { id: 'txt', label: 'TXT (TVBox/Kodi)' },
                      { id: 'json', label: 'JSON 数据格式' },
                    ] as Array<{ id: ExportFormat; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setExportFormat(item.id)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors text-left cursor-pointer ${
                        exportFormat === item.id
                          ? 'border-blue-500 bg-blue-600/15 text-blue-300'
                          : 'border-slate-700/80 bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                立即导出 ({exportCandidates.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg transition-all ${
            toast.tone === 'success'
              ? 'border-emerald-500/40 bg-[#0e1f1b] text-emerald-300'
              : toast.tone === 'error'
              ? 'border-rose-500/40 bg-[#211116] text-rose-300'
              : 'border-slate-700 bg-[#131d2b] text-slate-200'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-blue-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
