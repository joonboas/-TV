import { useEffect, useState } from 'react';
import {
  Package,
  Download,
  Copy,
  Check,
  Terminal,
  CheckCircle2,
  Info,
  Loader2,
} from 'lucide-react';
import type { DesktopEnvStatus, DesktopPackageConfig, DesktopTemplateFile } from '../types';
import { copyToClipboard } from '../utils/exportPlaylist';

const DESKTOP_PREVIEW_IMAGE = '/src/assets/images/desktop_exe_preview_1798326027555.jpg';

const DEFAULT_CONFIG: DesktopPackageConfig = {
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

interface PackagerViewProps {
  config: DesktopPackageConfig;
  onChangeConfig: (next: DesktopPackageConfig) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PackagerView({ config, onChangeConfig, onNotify }: PackagerViewProps) {
  const [envStatus, setEnvStatus] = useState<DesktopEnvStatus | null>(null);
  const [files, setFiles] = useState<DesktopTemplateFile[]>([]);
  const [activePath, setActivePath] = useState<string>('electron-builder.yml');
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/desktop-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setEnvStatus(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetch('/api/desktop-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.files && Array.isArray(data.files)) {
            setFiles(data.files);
          }
        })
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [config]);

  const activeFile = files.find((f) => f.path === activePath) ?? files[0] ?? null;

  const handleDownloadZip = async () => {
    setIsDownloading(true);
    try {
      const resp = await fetch('/api/export/desktop-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || '生成打包工程失败');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${config.productSlug || 'GlobalTV-Live'}-Windows-EXE-Kit.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify('Windows .exe 打包工程压缩包已开始下载', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '下载失败，请重试', 'error');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopy = async (key: string, text: string, label: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      onNotify(`已复制${label}`, 'success');
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    }
  };

  const updateField = <K extends keyof DesktopPackageConfig>(
    key: K,
    value: DesktopPackageConfig[K]
  ) => {
    onChangeConfig({ ...config, [key]: value });
  };

  return (
    <div className="space-y-6">
      {/* Hero Split Banner */}
      <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-xl border border-slate-800 bg-[#101824] lg:grid-cols-12">
        <div className="flex flex-col justify-between p-6 lg:col-span-7">
          <div>
            <div className="text-xs text-blue-400">Electron 桌面端构建工程</div>
            <h2 className="mt-2 text-xl font-semibold text-slate-100 text-balance">
              一键导出 Windows 可执行程序 (.exe) 打包工程
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-400 max-w-xl">
              当前应用运行在 Linux 云端预览环境中，无法直接产出 Windows 原生二进制安装包。下方已内置完整的 Electron 壳程序、零依赖本地抓取/代理服务、NSIS 简体中文安装配置及 GitHub Actions 自动编译脚本，下载解压即可在 Windows 或云端生成正式 <span className="font-mono text-slate-200">.exe</span>。
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isDownloading}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isDownloading ? '正在生成压缩包...' : '下载 .exe 打包工程 (.zip)'}
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeConfig(DEFAULT_CONFIG);
                onNotify('已恢复默认打包参数', 'info');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              重置参数
            </button>
          </div>
        </div>

        <div className="relative min-h-[200px] lg:col-span-5 bg-[#080d14]">
          <img
            src={DESKTOP_PREVIEW_IMAGE}
            alt="桌面客户端外观示意"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080d14]/70 via-transparent to-transparent" />
          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-300 font-mono">
            <span>{config.productSlug}-{config.version}.exe</span>
            <span>x64 · 中文简体</span>
          </div>
        </div>
      </div>

      {/* Environment Status & Two Build Methods */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#101824] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Info className="h-3.5 w-3.5 text-blue-400" />
            当前运行环境检测
          </div>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">系统平台</dt>
              <dd className="font-mono text-slate-200">{envStatus?.platform || '检测中...'}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">Node.js 版本</dt>
              <dd className="font-mono text-slate-200">{envStatus?.nodeVersion || '—'}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">Electron 工程</dt>
              <dd className="inline-flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {envStatus?.electronDirExists ? '已就绪' : '按需生成'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">前端构建 dist/</dt>
              <dd className={envStatus?.distReady ? 'text-emerald-400' : 'text-amber-400'}>
                {envStatus?.distReady ? '已打包包含' : '导出后需 build'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#101824] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Terminal className="h-3.5 w-3.5 text-slate-400" />
            方式一：Windows 本地一键打包
          </div>
          <ol className="mt-3 space-y-1.5 text-xs text-slate-400 leading-relaxed list-decimal list-inside">
            <li>点击上方按钮下载并解压打包工程压缩包</li>
            <li>确保已安装 Node.js 20 LTS 或更高版本</li>
            <li>双击运行目录中的 <span className="font-mono text-slate-200">scripts\build-exe.bat</span></li>
            <li>等待自动完成，在 <span className="font-mono text-slate-200">release\</span> 中获取 .exe</li>
          </ol>
          <button
            type="button"
            onClick={() =>
              handleCopy(
                'cmd-win',
                'npm install && npm run dist:win',
                ' Windows 构建命令'
              )
            }
            className="mt-3 inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
          >
            {copiedKey === 'cmd-win' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            复制命令行打包指令
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#101824] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Package className="h-3.5 w-3.5 text-slate-400" />
            方式二：GitHub Actions 云端编译
          </div>
          <ol className="mt-3 space-y-1.5 text-xs text-slate-400 leading-relaxed list-decimal list-inside">
            <li>将解压后的项目推送到你的 GitHub 仓库</li>
            <li>打开仓库的 Actions 选项卡</li>
            <li>运行 <span className="font-mono text-slate-200">Build Windows EXE</span> 工作流</li>
            <li>构建完成后在 Artifacts 直接下载 <span className="font-mono text-slate-200">.exe</span></li>
          </ol>
          <button
            type="button"
            onClick={() =>
              setActivePath('.github/workflows/build-win-exe.yml')
            }
            className="mt-3 inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
          >
            查看工作流 YAML 配置
          </button>
        </div>
      </div>

      {/* Config Form */}
      <div className="rounded-xl border border-slate-800 bg-[#101824] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">自定义安装包参数</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            修改下方参数后，预览代码与导出的 .zip 打包工程会同步更新。
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1.5">
            <span className="block text-xs text-slate-300">应用显示名称（中文）</span>
            <input
              type="text"
              value={config.appName}
              onChange={(e) => updateField('appName', e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs text-slate-300">安装包文件名前缀（英文）</span>
            <input
              type="text"
              value={config.productSlug}
              onChange={(e) => updateField('productSlug', e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm font-mono text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs text-slate-300">应用标识 (App ID)</span>
            <input
              type="text"
              value={config.appId}
              onChange={(e) => updateField('appId', e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm font-mono text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs text-slate-300">版本号</span>
            <input
              type="text"
              value={config.version}
              onChange={(e) => updateField('version', e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm font-mono text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs text-slate-300">输出 .exe 格式</span>
            <select
              value={config.target}
              onChange={(e) =>
                updateField('target', e.target.value as DesktopPackageConfig['target'])
              }
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="both" className="bg-[#0f1724]">NSIS 安装包 + 免安装便携版</option>
              <option value="nsis" className="bg-[#0f1724]">仅 NSIS 安装向导版 (.exe)</option>
              <option value="portable" className="bg-[#0f1724]">仅单文件便携版 (.exe)</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs text-slate-300">内置本地服务端口</span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={config.defaultPort}
              onChange={(e) => updateField('defaultPort', Number(e.target.value) || 18930)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0b111a] px-3 py-2 text-sm font-mono tabular-nums text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-slate-800/80 pt-4 text-xs text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.minimizeToTray}
              onChange={(e) => updateField('minimizeToTray', e.target.checked)}
              className="h-4 w-4 accent-blue-600 cursor-pointer"
            />
            关闭窗口时最小化到系统托盘
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.startMaximized}
              onChange={(e) => updateField('startMaximized', e.target.checked)}
              className="h-4 w-4 accent-blue-600 cursor-pointer"
            />
            启动时默认最大化窗口
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.hardwareAcceleration}
              onChange={(e) => updateField('hardwareAcceleration', e.target.checked)}
              className="h-4 w-4 accent-blue-600 cursor-pointer"
            />
            启用硬件加速解码
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoLaunch}
              onChange={(e) => updateField('autoLaunch', e.target.checked)}
              className="h-4 w-4 accent-blue-600 cursor-pointer"
            />
            Windows 开机自启动
          </label>
        </div>
      </div>

      {/* Live Generated Files Preview */}
      <div className="rounded-xl border border-slate-800 bg-[#101824] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {files.map((file) => {
              const shortName = file.path.split('/').pop() || file.path;
              const isActive = file.path === activeFile?.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setActivePath(file.path)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  {shortName}
                </button>
              );
            })}
          </div>
          {activeFile && (
            <button
              type="button"
              onClick={() => handleCopy(activeFile.path, activeFile.content, activeFile.path)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedKey === activeFile.path ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              复制文件
            </button>
          )}
        </div>
        {activeFile && (
          <div>
            <div className="border-b border-slate-800/60 bg-[#0d1420] px-4 py-2 text-xs text-slate-400">
              <span className="font-mono text-slate-200 mr-2">{activeFile.path}</span>
              <span>· {activeFile.description}</span>
            </div>
            <pre className="max-h-[380px] overflow-auto bg-[#070b12] p-4 text-xs leading-relaxed font-mono text-slate-300">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
