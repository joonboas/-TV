import { useState } from 'react';
import {
  Play,
  Star,
  Copy,
  Check,
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Radio,
} from 'lucide-react';
import type { LiveChannel } from '../types';
import { copyToClipboard } from '../utils/exportPlaylist';

interface ChannelTableProps {
  channels: LiveChannel[];
  activeChannelId: string | null;
  favoriteIds: Set<string>;
  loading: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onPlay: (channel: LiveChannel) => void;
  onToggleFavorite: (channel: LiveChannel) => void;
  onProbeSingle: (channel: LiveChannel) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

function renderStatusCell(ch: LiveChannel) {
  if (ch.status === 'checking') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-blue-300 whitespace-nowrap">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        检测中
      </span>
    );
  }
  if (ch.status === 'online') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5" />
        在线
      </span>
    );
  }
  if (ch.status === 'slow') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-amber-400 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5" />
        较慢
      </span>
    );
  }
  if (ch.status === 'offline') {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-rose-400 whitespace-nowrap"
        title={ch.errorMessage || '无法连接'}
      >
        <XCircle className="h-3.5 w-3.5" />
        离线
      </span>
    );
  }
  return <span className="text-xs text-slate-500 whitespace-nowrap">未检测</span>;
}

export function ChannelTable({
  channels,
  activeChannelId,
  favoriteIds,
  loading,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  onPlay,
  onToggleFavorite,
  onProbeSingle,
  onNotify,
}: ChannelTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(120);

  const visibleChannels = channels.slice(0, visibleLimit);

  const handleCopy = async (e: React.MouseEvent, ch: LiveChannel) => {
    e.stopPropagation();
    const ok = await copyToClipboard(ch.url);
    if (ok) {
      setCopiedId(ch.id);
      onNotify(`已复制「${ch.name}」直播地址`, 'success');
      setTimeout(() => setCopiedId((prev) => (prev === ch.id ? null : prev)), 1600);
    }
  };

  if (loading && channels.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#101824] overflow-hidden">
        <div className="divide-y divide-slate-800/70">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3 animate-pulse">
              <div className="h-4 w-48 rounded bg-slate-800" />
              <div className="h-4 w-20 rounded bg-slate-800/80" />
              <div className="h-4 w-16 rounded bg-slate-800/70 hidden md:block" />
              <div className="ml-auto h-4 w-24 rounded bg-slate-800/70" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (channels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#101824] px-6 py-14 text-center">
        <Radio className="h-8 w-8 text-slate-500 mb-3" />
        <h3 className="text-sm font-semibold text-slate-200">{emptyTitle}</h3>
        <p className="mt-1.5 max-w-md text-xs text-slate-400 leading-relaxed">
          {emptyDescription}
        </p>
        {emptyActionLabel && onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-[#101824] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-800 bg-[#0d1420] text-xs font-medium text-slate-400">
              <th className="py-2.5 pl-4 pr-3">频道名称</th>
              <th className="py-2.5 px-3 w-28">地区</th>
              <th className="py-2.5 px-3 w-24">分类</th>
              <th className="py-2.5 px-3 w-24">清晰度 / 协议</th>
              <th className="py-2.5 px-3 w-24">连通状态</th>
              <th className="py-2.5 px-3 w-24 text-right">延迟</th>
              <th className="py-2.5 pl-3 pr-4 w-32 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {visibleChannels.map((ch) => {
              const isActive = ch.id === activeChannelId;
              const isFav = favoriteIds.has(ch.id);
              return (
                <tr
                  key={ch.id}
                  onClick={() => onPlay(ch)}
                  className={`group cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-blue-600/12 hover:bg-blue-600/18'
                      : 'hover:bg-slate-800/45'
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs transition-colors ${
                          isActive
                            ? 'border-blue-500/60 bg-blue-600 text-white'
                            : 'border-slate-700/80 bg-slate-900/70 text-slate-400 group-hover:border-slate-600 group-hover:text-slate-100'
                        }`}
                      >
                        <Play className="h-3 w-3 ml-0.5" />
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`truncate text-sm font-medium max-w-[280px] ${
                            isActive ? 'text-blue-300' : 'text-slate-100'
                          }`}
                          title={ch.name}
                        >
                          {ch.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 max-w-[280px]">
                          {ch.sourceName}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-300 whitespace-nowrap">
                    {ch.countryLabel}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-400 whitespace-nowrap">
                    {ch.category}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
                    {ch.resolution} · {ch.protocol}
                  </td>
                  <td className="py-2.5 px-3">{renderStatusCell(ch)}</td>
                  <td className="py-2.5 px-3 text-right text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {ch.latencyMs !== undefined ? `${ch.latencyMs} ms` : '—'}
                  </td>
                  <td className="py-2.5 pl-3 pr-4">
                    <div
                      className="flex items-center justify-end gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="测速检测"
                        onClick={() => onProbeSingle(ch)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-700/70 hover:text-slate-100 transition-colors cursor-pointer"
                      >
                        <Activity className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={isFav ? '取消收藏' : '收藏'}
                        onClick={() => onToggleFavorite(ch)}
                        className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                          isFav
                            ? 'text-amber-400 hover:bg-amber-500/15'
                            : 'text-slate-400 hover:bg-slate-700/70 hover:text-slate-100'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                      </button>
                      <button
                        type="button"
                        title="复制播放地址"
                        onClick={(e) => handleCopy(e, ch)}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-700/70 hover:text-slate-100 transition-colors cursor-pointer"
                      >
                        {copiedId === ch.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {channels.length > visibleLimit && (
        <div className="flex items-center justify-between border-t border-slate-800/80 px-4 py-2.5 text-xs text-slate-400">
          <span className="font-mono tabular-nums">
            当前显示 {visibleChannels.length} / {channels.length} 个频道
          </span>
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 160)}
            className="rounded-md border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            加载更多频道
          </button>
        </div>
      )}
    </div>
  );
}
