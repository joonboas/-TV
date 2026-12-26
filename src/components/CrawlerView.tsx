import {
  RefreshCw,
  Activity,
  Square,
  Trash2,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import type { AutoRefreshInterval, LiveChannel, PlaylistSource } from '../types';
import { formatTimeAgo } from '../utils/exportPlaylist';

interface CrawlerViewProps {
  sources: PlaylistSource[];
  channels: LiveChannel[];
  isFetching: boolean;
  fetchProgressText: string;
  isProbing: boolean;
  probeCompleted: number;
  probeTotal: number;
  autoRefreshInterval: AutoRefreshInterval;
  onChangeAutoRefresh: (interval: AutoRefreshInterval) => void;
  onToggleSource: (sourceId: string) => void;
  onFetchSelected: () => void;
  onStartBatchProbe: (scope: 'all' | 'unknown') => void;
  onStopProbe: () => void;
  onRemoveOffline: () => void;
  onOpenExport: () => void;
}

const REFRESH_OPTIONS: Array<{ value: AutoRefreshInterval; label: string }> = [
  { value: 0, label: '关闭自动更新' },
  { value: 30, label: '每 30 分钟' },
  { value: 60, label: '每 1 小时' },
  { value: 360, label: '每 6 小时' },
  { value: 1440, label: '每 24 小时' },
];

export function CrawlerView({
  sources,
  channels,
  isFetching,
  fetchProgressText,
  isProbing,
  probeCompleted,
  probeTotal,
  autoRefreshInterval,
  onChangeAutoRefresh,
  onToggleSource,
  onFetchSelected,
  onStartBatchProbe,
  onStopProbe,
  onRemoveOffline,
  onOpenExport,
}: CrawlerViewProps) {
  const enabledCount = sources.filter((s) => s.enabled).length;
  const onlineCount = channels.filter((c) => c.status === 'online').length;
  const slowCount = channels.filter((c) => c.status === 'slow').length;
  const offlineCount = channels.filter((c) => c.status === 'offline').length;
  const unknownCount = channels.filter((c) => c.status === 'unknown').length;
  const probePercent = probeTotal > 0 ? Math.min(100, Math.round((probeCompleted / probeTotal) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-[#101824] px-4 py-3.5">
          <div className="text-xs text-slate-400">已收录频道</div>
          <div className="mt-1 text-2xl font-semibold text-slate-100 font-mono tabular-nums">
            {channels.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101824] px-4 py-3.5">
          <div className="text-xs text-slate-400">检测在线</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-400 font-mono tabular-nums">
            {onlineCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101824] px-4 py-3.5">
          <div className="text-xs text-slate-400">响应较慢</div>
          <div className="mt-1 text-2xl font-semibold text-amber-400 font-mono tabular-nums">
            {slowCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101824] px-4 py-3.5">
          <div className="text-xs text-slate-400">已失效 / 离线</div>
          <div className="mt-1 text-2xl font-semibold text-rose-400 font-mono tabular-nums">
            {offlineCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101824] px-4 py-3.5 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-400">待检测</div>
          <div className="mt-1 text-2xl font-semibold text-slate-300 font-mono tabular-nums">
            {unknownCount}
          </div>
        </div>
      </div>

      {/* Control Actions Panel */}
      <div className="rounded-xl border border-slate-800 bg-[#101824] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              自动采集与批量测速任务
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              从勾选的 {enabledCount} 个全球公开订阅源自动抓取 M3U / TXT 频道列表，合并去重后可批量探测连通性与延迟。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-1.5 text-xs text-slate-300">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={autoRefreshInterval}
                onChange={(e) => onChangeAutoRefresh(Number(e.target.value) as AutoRefreshInterval)}
                className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer"
              >
                {REFRESH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0f1724] text-slate-100">
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={isFetching || enabledCount === 0}
              onClick={onFetchSelected}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              {isFetching ? '正在抓取...' : '一键抓取并合并去重'}
            </button>
          </div>
        </div>

        {(isFetching || fetchProgressText) && (
          <div className="mt-4 rounded-lg border border-slate-800 bg-[#0b111a] px-3.5 py-2.5 text-xs text-slate-300">
            {fetchProgressText || '正在同步远程订阅源...'}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-slate-800/80 pt-4">
          {!isProbing ? (
            <>
              <button
                type="button"
                disabled={channels.length === 0 || unknownCount === 0}
                onClick={() => onStartBatchProbe('unknown')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
              >
                <Activity className="h-3.5 w-3.5" />
                检测未测速频道（最多 80 条/轮）
              </button>
              <button
                type="button"
                disabled={channels.length === 0}
                onClick={() => onStartBatchProbe('all')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-transparent px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800/70 hover:text-slate-100 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
              >
                重新检测前 80 条
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStopProbe}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" />
              停止检测
            </button>
          )}

          <button
            type="button"
            disabled={offlineCount === 0 || isProbing}
            onClick={onRemoveOffline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            清理失效源 ({offlineCount})
          </button>

          <button
            type="button"
            disabled={channels.length === 0}
            onClick={onOpenExport}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-transparent px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            导出可用列表
          </button>
        </div>

        {(isProbing || probeTotal > 0) && (
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
              <span>{isProbing ? '正在并发测速检测...' : '最近一轮测速已完成'}</span>
              <span>
                {probeCompleted} / {probeTotal} ({probePercent}%)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-200"
                style={{ width: `${probePercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Source Selection Grid */}
      <div className="rounded-xl border border-slate-800 bg-[#101824] overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">待抓取订阅源列表</h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            已选 {enabledCount} / {sources.length}
          </span>
        </div>
        <div className="divide-y divide-slate-800/70">
          {sources.map((src) => (
            <label
              key={src.id}
              className="flex cursor-pointer items-center gap-4 px-5 py-3 hover:bg-slate-800/35 transition-colors"
            >
              <input
                type="checkbox"
                checked={src.enabled}
                onChange={() => onToggleSource(src.id)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-blue-600 cursor-pointer shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-sm font-medium text-slate-100">{src.name}</span>
                  <span className="text-xs text-slate-400">
                    {src.regionLabel} · {src.categoryHint}
                    {src.isCustom ? ' · 自定义' : ''}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-xs text-slate-500 font-mono">
                  {src.url}
                </div>
              </div>
              <div className="hidden text-right text-xs sm:block shrink-0">
                {src.lastError ? (
                  <span
                    className="inline-flex items-center gap-1 text-rose-400"
                    title={src.lastError}
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                    抓取失败
                  </span>
                ) : src.lastCount !== undefined ? (
                  <div className="font-mono tabular-nums text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {src.lastCount} 条
                  </div>
                ) : (
                  <span className="text-slate-500">尚未抓取</span>
                )}
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {formatTimeAgo(src.lastFetchedAt)}
                </div>
              </div>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
