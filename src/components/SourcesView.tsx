import { useState } from 'react';
import { Plus, Trash2, RefreshCw, RotateCcw, Globe } from 'lucide-react';
import type { PlaylistSource } from '../types';
import { formatTimeAgo } from '../utils/exportPlaylist';

interface SourcesViewProps {
  sources: PlaylistSource[];
  isFetching: boolean;
  onAddCustomSource: (source: Omit<PlaylistSource, 'id' | 'enabled' | 'isCustom'>) => void;
  onToggleSource: (sourceId: string) => void;
  onFetchSingleSource: (source: PlaylistSource) => void;
  onDeleteCustomSource: (sourceId: string) => void;
  onResetDefaults: () => void;
}

const REGION_PRESETS = [
  { code: 'CN', label: '中国大陆' },
  { code: 'HK', label: '中国香港' },
  { code: 'TW', label: '中国台湾' },
  { code: 'SG', label: '新加坡' },
  { code: 'JP', label: '日本' },
  { code: 'KR', label: '韩国' },
  { code: 'US', label: '美国' },
  { code: 'GB', label: '英国' },
  { code: 'GLOBAL', label: '全球' },
];

const CATEGORY_PRESETS = ['综合', '新闻', '体育', '电影', '音乐', '纪录', '少儿'];

export function SourcesView({
  sources,
  isFetching,
  onAddCustomSource,
  onToggleSource,
  onFetchSingleSource,
  onDeleteCustomSource,
  onResetDefaults,
}: SourcesViewProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [regionCode, setRegionCode] = useState('GLOBAL');
  const [categoryHint, setCategoryHint] = useState('综合');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      setFormError('请输入订阅源名称');
      return;
    }
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      setFormError('订阅源地址必须以 http:// 或 https:// 开头');
      return;
    }
    const regionObj = REGION_PRESETS.find((r) => r.code === regionCode) ?? REGION_PRESETS[8];
    setFormError(null);
    onAddCustomSource({
      name: trimmedName,
      url: trimmedUrl,
      countryCode: regionObj.code,
      regionLabel: regionObj.label,
      categoryHint,
      description: description.trim() || '用户自定义 M3U / TXT 直播源订阅',
    });
    setName('');
    setUrl('');
    setDescription('');
  };

  return (
    <div className="space-y-6">
      {/* Add Custom Source Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-800 bg-[#101824] p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-100">添加自定义直播源订阅</h2>
          <p className="mt-1 text-xs text-slate-400">
            支持标准 M3U / M3U8 列表以及 TXT 分组格式（频道名,播放地址）。
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300">订阅名称</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：自建高清电视源"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <label className="block text-xs text-slate-300">订阅地址 (URL)</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/playlist.m3u"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm text-slate-100 font-mono placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">默认地区</label>
              <select
                value={regionCode}
                onChange={(e) => setRegionCode(e.target.value)}
                className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                {REGION_PRESETS.map((r) => (
                  <option key={r.code} value={r.code} className="bg-[#0f1724]">
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">默认分类</label>
              <select
                value={categoryHint}
                onChange={(e) => setCategoryHint(e.target.value)}
                className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-2.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                {CATEGORY_PRESETS.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#0f1724]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="备注说明（可选）"
            className="w-full max-w-md rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            添加订阅源
          </button>
        </div>

        {formError && <p className="text-xs text-rose-400">{formError}</p>}
      </form>

      {/* Configured Sources Table */}
      <div className="rounded-xl border border-slate-800 bg-[#101824] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              全部订阅源（{sources.length}）
            </h3>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            恢复内置源
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0d1420] text-xs font-medium text-slate-400">
                <th className="py-2.5 pl-5 pr-3 w-16">启用</th>
                <th className="py-2.5 px-3">名称与地址</th>
                <th className="py-2.5 px-3 w-28">地区 / 分类</th>
                <th className="py-2.5 px-3 w-24 text-right">上次条数</th>
                <th className="py-2.5 px-3 w-24">更新时间</th>
                <th className="py-2.5 pl-3 pr-5 w-28 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-slate-800/35 transition-colors">
                  <td className="py-3 pl-5 pr-3">
                    <input
                      type="checkbox"
                      checked={src.enabled}
                      onChange={() => onToggleSource(src.id)}
                      aria-label={`启用 ${src.name}`}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-blue-600 cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-100">{src.name}</span>
                      {src.isCustom && (
                        <span className="text-[11px] text-blue-300">自定义</span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate max-w-[380px] text-xs text-slate-500 font-mono">
                      {src.url}
                    </div>
                    {src.lastError && (
                      <div className="mt-0.5 text-[11px] text-rose-400">{src.lastError}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-300 whitespace-nowrap">
                    {src.regionLabel} · {src.categoryHint}
                  </td>
                  <td className="py-3 px-3 text-right text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {src.lastCount !== undefined ? src.lastCount : '—'}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-400 whitespace-nowrap">
                    {formatTimeAgo(src.lastFetchedAt)}
                  </td>
                  <td className="py-3 pl-3 pr-5">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={isFetching}
                        onClick={() => onFetchSingleSource(src)}
                        title="立即抓取该源"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-700/70 hover:text-slate-100 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                      </button>
                      {src.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomSource(src.id)}
                          title="删除自定义源"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
