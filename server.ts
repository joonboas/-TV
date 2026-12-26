import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { BUILTIN_SOURCES } from './server/iptvData';
import { parsePlaylistContent } from './server/m3uParser';
import { safeFetch } from './server/urlSecurity';
import {
  DEFAULT_DESKTOP_CONFIG,
  generateDesktopTemplateFiles,
} from './server/desktopTemplates';
import type { DesktopEnvStatus, DesktopPackageConfig, ProbeResult } from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_PLAYLIST_BYTES = 12 * 1024 * 1024;
const MAX_PROXY_MANIFEST_BYTES = 2 * 1024 * 1024;

async function readTextWithLimit(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return '';
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          throw new Error('订阅列表体积超过安全上限（12MB）');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString('utf8');
}

function addDirToZip(zip: JSZip, fsDir: string, zipPrefix: string) {
  if (!fs.existsSync(fsDir)) return;
  const entries = fs.readdirSync(fsDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(fsDir, entry.name);
    const zipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(zip, fullPath, zipPath);
    } else if (entry.isFile()) {
      zip.file(zipPath, fs.readFileSync(fullPath));
    }
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Built-in global IPTV subscription presets
  app.get('/api/sources', (_req, res) => {
    res.json({ sources: BUILTIN_SOURCES });
  });

  // Fetch & parse real M3U / M3U8 / TXT playlist
  app.post('/api/fetch-playlist', async (req, res) => {
    try {
      const {
        sourceId,
        sourceName,
        url,
        countryCode,
        regionLabel,
        categoryHint,
        maxChannels,
      } = req.body ?? {};

      const preset = sourceId ? BUILTIN_SOURCES.find((s) => s.id === sourceId) : undefined;
      const targetUrl = String(preset?.url || url || '').trim();
      if (!targetUrl) {
        res.status(400).json({ error: '请提供有效的订阅源地址或内置源 ID' });
        return;
      }

      const { response, finalUrl } = await safeFetch(targetUrl, {
        method: 'GET',
        timeoutMs: 20000,
      });

      if (!response.ok) {
        response.body?.cancel().catch(() => {});
        res.status(502).json({
          error: `远程直播源响应异常（HTTP ${response.status}）`,
        });
        return;
      }

      const text = await readTextWithLimit(response, MAX_PLAYLIST_BYTES);
      const parsedChannels = parsePlaylistContent(text, {
        sourceId: preset?.id || String(sourceId || 'custom'),
        sourceName: preset?.name || String(sourceName || '自定义订阅源').slice(0, 60),
        defaultCountryCode: preset?.countryCode || String(countryCode || 'GLOBAL').slice(0, 6),
        defaultRegionLabel: preset?.regionLabel || String(regionLabel || '全球').slice(0, 24),
        categoryHint: preset?.categoryHint || String(categoryHint || '综合').slice(0, 24),
        maxChannels:
          typeof maxChannels === 'number' && maxChannels > 0 && maxChannels <= 1200
            ? Math.floor(maxChannels)
            : 500,
      });

      res.json({
        sourceId: preset?.id || String(sourceId || 'custom'),
        finalUrl,
        count: parsedChannels.length,
        fetchedAt: new Date().toISOString(),
        channels: parsedChannels,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '抓取直播源失败';
      res.status(400).json({ error: message });
    }
  });

  // Real batch connectivity & latency probe
  app.post('/api/probe', async (req, res) => {
    const rawUrls = req.body?.urls;
    if (!Array.isArray(rawUrls) || rawUrls.length === 0) {
      res.status(400).json({ error: '请提供需要检测的直播流地址列表' });
      return;
    }

    const urls = rawUrls
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 20);

    const results: ProbeResult[] = await Promise.all(
      urls.map(async (url): Promise<ProbeResult> => {
        const startedAt = Date.now();
        try {
          let probeResp = await safeFetch(url, {
            method: 'GET',
            headers: { Range: 'bytes=0-1024' },
            timeoutMs: 6000,
          });
          // Fallback to HEAD if server rejects ranged GET
          if (probeResp.response.status === 416 || probeResp.response.status === 405) {
            probeResp.response.body?.cancel().catch(() => {});
            probeResp = await safeFetch(url, {
              method: 'HEAD',
              timeoutMs: 5000,
            });
          }
          const latencyMs = Date.now() - startedAt;
          const statusCode = probeResp.response.status;
          const contentType = probeResp.response.headers.get('content-type') || undefined;
          probeResp.response.body?.cancel().catch(() => {});

          if ((statusCode >= 200 && statusCode < 300) || statusCode === 206) {
            return {
              url,
              status: latencyMs > 2200 ? 'slow' : 'online',
              latencyMs,
              httpStatus: statusCode,
              contentType,
            };
          }

          return {
            url,
            status: 'offline',
            latencyMs,
            httpStatus: statusCode,
            contentType,
            errorMessage: `HTTP ${statusCode}`,
          };
        } catch (err) {
          const latencyMs = Date.now() - startedAt;
          const rawMsg = err instanceof Error ? err.message : '连接失败';
          const errorMessage = rawMsg.includes('abort') ? '请求超时' : rawMsg;
          return {
            url,
            status: 'offline',
            latencyMs,
            errorMessage,
          };
        }
      })
    );

    res.json({ results });
  });

  // Safe CORS-friendly HLS / stream proxy for playback
  app.get('/api/proxy', async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawTarget) {
      res.status(400).json({ error: '缺少 url 参数' });
      return;
    }

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const rangeHeader = req.headers.range;
      const upstreamHeaders: Record<string, string> = {};
      if (typeof rangeHeader === 'string') {
        upstreamHeaders.Range = rangeHeader;
      }

      const { response, finalUrl } = await safeFetch(rawTarget, {
        method: 'GET',
        headers: upstreamHeaders,
        timeoutMs: 14000,
        signal: abortController.signal,
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const looksLikeM3u8 =
        contentType.includes('mpegurl') ||
        contentType.includes('m3u') ||
        /\.m3u8(\?|$)/i.test(finalUrl);

      if (looksLikeM3u8 && response.ok) {
        const text = await readTextWithLimit(response, MAX_PROXY_MANIFEST_BYTES);
        const rewritten = text
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/g, (_match, uriValue: string) => {
                try {
                  const abs = new URL(uriValue, finalUrl).toString();
                  if (/^https?:\/\//i.test(abs)) {
                    return `URI="/api/proxy?url=${encodeURIComponent(abs)}"`;
                  }
                } catch {
                  // leave untouched
                }
                return `URI="${uriValue}"`;
              });
            }
            try {
              const abs = new URL(trimmed, finalUrl).toString();
              if (/^https?:\/\//i.test(abs)) {
                return `/api/proxy?url=${encodeURIComponent(abs)}`;
              }
            } catch {
              return line;
            }
            return line;
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.status(response.status).send(rewritten);
        return;
      }

      res.status(response.status);
      if (contentType) {
        res.setHeader('Content-Type', contentType);
      } else {
        res.setHeader('Content-Type', 'application/octet-stream');
      }
      res.setHeader('Cache-Control', 'no-store');
      const acceptRanges = response.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = response.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (!response.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch (error) {
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : '代理转发失败';
        res.status(502).json({ error: message });
      }
    }
  });

  // Desktop .exe packaging status & dynamic template preview
  app.get('/api/desktop-status', (_req, res) => {
    const distDir = path.resolve(__dirname, 'dist');
    const electronDir = path.resolve(__dirname, 'electron');
    const status: DesktopEnvStatus = {
      platform: process.platform,
      nodeVersion: process.version,
      distReady: fs.existsSync(path.join(distDir, 'index.html')),
      canBuildWindowsExeLocally: process.platform === 'win32',
      electronDirExists: fs.existsSync(electronDir),
      recommendedBuildMethod:
        process.platform === 'win32'
          ? '当前环境支持本地直接编译 Windows .exe'
          : '当前为 Linux 云端构建环境，请下载完整打包工程后在 Windows 本地双击 build-exe.bat 或通过 GitHub Actions 生成 .exe',
    };
    res.json(status);
  });

  app.post('/api/desktop-files', (req, res) => {
    const config = (req.body?.config || DEFAULT_DESKTOP_CONFIG) as Partial<DesktopPackageConfig>;
    const files = generateDesktopTemplateFiles(config);
    res.json({ files });
  });

  // Download full customizable Windows .exe Electron packaging kit (.zip)
  app.post('/api/export/desktop-kit', async (req, res) => {
    try {
      const config = (req.body?.config || DEFAULT_DESKTOP_CONFIG) as Partial<DesktopPackageConfig>;
      const files = generateDesktopTemplateFiles(config);
      const zip = new JSZip();

      for (const file of files) {
        zip.file(file.path, file.content);
      }

      // Bundle pre-built frontend dist/ assets when available so Windows users can package directly
      const distDir = path.resolve(__dirname, 'dist');
      if (fs.existsSync(path.join(distDir, 'index.html'))) {
        addDirToZip(zip, distDir, 'dist');
      } else {
        zip.file(
          'dist-提示.txt',
          '当前环境尚未执行生产构建 dist/。请在解压后运行本项目根目录的 npm run build，并将生成的 dist 文件夹复制到此处再双击 scripts\\build-exe.bat。'
        );
      }

      const safeSlug = String(config.productSlug || 'GlobalTV-Live')
        .replace(/[^a-zA-Z0-9._-]/g, '-')
        .slice(0, 48) || 'GlobalTV-Live';

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeSlug}-Windows-EXE-Kit.zip"`
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '生成打包工程失败';
      res.status(500).json({ error: msg });
    }
  });

  // Dev Vite middleware or production static assets
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`云视聚合服务已启动: http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('服务启动失败:', err);
  process.exit(1);
});
