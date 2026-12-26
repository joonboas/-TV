const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dns = require('node:dns/promises');
const net = require('node:net');

const BUILTIN_SOURCES = [
  { id: 'iptv-cn', name: '中国大陆频道', url: 'https://iptv-org.github.io/iptv/countries/cn.m3u', regionLabel: '中国大陆', countryCode: 'CN', categoryHint: '综合', description: '来源：iptv-org 中国大陆公开直播信号', enabled: true },
  { id: 'iptv-hk', name: '中国香港频道', url: 'https://iptv-org.github.io/iptv/countries/hk.m3u', regionLabel: '中国香港', countryCode: 'HK', categoryHint: '综合', description: '来源：iptv-org 中国香港公开直播信号', enabled: true },
  { id: 'iptv-tw', name: '中国台湾频道', url: 'https://iptv-org.github.io/iptv/countries/tw.m3u', regionLabel: '中国台湾', countryCode: 'TW', categoryHint: '综合', description: '来源：iptv-org 中国台湾公开直播信号', enabled: true },
  { id: 'iptv-jp', name: '日本精选频道', url: 'https://iptv-org.github.io/iptv/countries/jp.m3u', regionLabel: '日本', countryCode: 'JP', categoryHint: '综合', description: '来源：iptv-org 日本公开电视台直播源', enabled: true },
  { id: 'iptv-sg', name: '新加坡频道', url: 'https://iptv-org.github.io/iptv/countries/sg.m3u', regionLabel: '新加坡', countryCode: 'SG', categoryHint: '综合', description: '来源：iptv-org 新加坡公开电视台直播源', enabled: true },
  { id: 'iptv-cat-news', name: '全球新闻专题', url: 'https://iptv-org.github.io/iptv/categories/news.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '新闻', description: '来源：iptv-org 全球新闻资讯类直播源集合', enabled: true },
  { id: 'iptv-us', name: '美国公开频道', url: 'https://iptv-org.github.io/iptv/countries/us.m3u', regionLabel: '美国', countryCode: 'US', categoryHint: '综合', description: '来源：iptv-org 美国公开电视台直播源', enabled: false },
  { id: 'iptv-gb', name: '英国公开频道', url: 'https://iptv-org.github.io/iptv/countries/gb.m3u', regionLabel: '英国', countryCode: 'GB', categoryHint: '综合', description: '来源：iptv-org 英国公开电视台直播源', enabled: false },
  { id: 'iptv-kr', name: '韩国精选频道', url: 'https://iptv-org.github.io/iptv/countries/kr.m3u', regionLabel: '韩国', countryCode: 'KR', categoryHint: '综合', description: '来源：iptv-org 韩国公开电视台直播源', enabled: false },
  { id: 'iptv-cat-sports', name: '全球体育专题', url: 'https://iptv-org.github.io/iptv/categories/sports.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '体育', description: '来源：iptv-org 全球体育赛事频道集合', enabled: false },
  { id: 'iptv-cat-movies', name: '全球影视专题', url: 'https://iptv-org.github.io/iptv/categories/movies.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '电影', description: '来源：iptv-org 全球公开影视剧频道集合', enabled: false },
  { id: 'iptv-cat-music', name: '全球音乐专题', url: 'https://iptv-org.github.io/iptv/categories/music.m3u', regionLabel: '全球', countryCode: 'GLOBAL', categoryHint: '音乐', description: '来源：iptv-org 全球公开音乐频道集合', enabled: false },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isBlockedIp(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const ver = net.isIP(ip);
  if (ver === 4) return isBlockedIpv4(ip);
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('::ffff:')) {
      const rest = ip.slice(7);
      if (net.isIP(rest) === 4) return isBlockedIpv4(rest);
      const m = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(rest);
      if (m) {
        const hi = parseInt(m[1], 16);
        const lo = parseInt(m[2], 16);
        return isBlockedIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
      }
      return true;
    }
    const first = parseInt(ip.split(':')[0] || '0', 16);
    if (Number.isNaN(first)) return true;
    return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
  }
  return true;
}

async function assertPublicUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('仅支持 HTTP/HTTPS 协议');
  if (u.username || u.password) throw new Error('不支持含认证信息的地址');
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('不允许访问内网地址');
  }
  if (net.isIP(host) !== 0) {
    if (isBlockedIp(host)) throw new Error('不允许访问私网地址');
    return u;
  }
  const records = await dns.lookup(host, { all: true });
  for (const r of records) {
    if (isBlockedIp(r.address)) throw new Error('目标域名解析至内网地址，已拦截');
  }
  return u;
}

async function safeFetch(rawUrl, options = {}) {
  let current = rawUrl;
  for (let i = 0; i <= 3; i += 1) {
    const valid = await assertPublicUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 15000);
    try {
      const res = await fetch(valid.toString(), {
        method: options.method || 'GET',
        headers: { 'User-Agent': 'GlobalTV-Desktop/1.0', ...(options.headers || {}) },
        redirect: 'manual',
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        res.body?.cancel().catch(() => {});
        current = new URL(res.headers.get('location'), valid).toString();
        continue;
      }
      return { res, finalUrl: valid.toString() };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('重定向次数过多');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) {
        req.destroy();
        reject(new Error('请求体过大'));
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('JSON 格式错误'));
      }
    });
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function parseM3u(text, source) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const seen = new Set();
  const out = [];
  let ext = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) { ext = line; continue; }
    if (line.startsWith('#')) continue;
    if (!/^https?:\/\//i.test(line) || seen.has(line)) { ext = ''; continue; }
    seen.add(line);
    const comma = ext.lastIndexOf(',');
    const name = (comma >= 0 ? ext.slice(comma + 1).trim() : '') || '未命名频道';
    const groupMatch = /group-title="([^"]*)"/i.exec(ext);
    const logoMatch = /tvg-logo="([^"]*)"/i.exec(ext);
    const group = (groupMatch && groupMatch[1]) || source.categoryHint || '综合';
    out.push({
      id: crypto.createHash('sha1').update(line).digest('hex').slice(0, 14),
      name,
      url: line,
      logo: logoMatch && /^https?:\/\//i.test(logoMatch[1]) ? logoMatch[1] : undefined,
      group,
      category: source.categoryHint || '综合',
      countryCode: source.countryCode || 'GLOBAL',
      countryLabel: source.regionLabel || '全球',
      resolution: /4k|2160p|uhd/i.test(name) ? '4K' : /1080/i.test(name) ? '1080P' : /720|hd/i.test(name) ? '720P' : '未知',
      protocol: line.toLowerCase().includes('.m3u8') ? 'HLS' : 'HTTP',
      sourceId: source.id,
      sourceName: source.name,
      status: 'unknown',
    });
    ext = '';
    if (out.length >= 600) break;
  }
  return out;
}

function startLocalServer({ distDir, preferredPort }) {
  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (reqUrl.pathname === '/api/sources' && req.method === 'GET') {
        return sendJson(res, 200, { sources: BUILTIN_SOURCES });
      }
      if (reqUrl.pathname === '/api/fetch-playlist' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const preset = body.sourceId ? BUILTIN_SOURCES.find((s) => s.id === body.sourceId) : undefined;
        const source = {
          id: preset?.id || String(body.sourceId || 'custom'),
          name: preset?.name || String(body.sourceName || '自定义源'),
          url: preset?.url || String(body.url || ''),
          countryCode: preset?.countryCode || String(body.countryCode || 'GLOBAL'),
          regionLabel: preset?.regionLabel || String(body.regionLabel || '全球'),
          categoryHint: preset?.categoryHint || String(body.categoryHint || '综合'),
        };
        const { res: upstream } = await safeFetch(source.url, { timeoutMs: 18000 });
        if (!upstream.ok) return sendJson(res, 502, { error: '源站返回 HTTP ' + upstream.status });
        const text = await upstream.text();
        const channels = parseM3u(text, source);
        return sendJson(res, 200, { channels, count: channels.length, fetchedAt: new Date().toISOString() });
      }
      if (reqUrl.pathname === '/api/probe' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const urls = Array.isArray(body.urls) ? body.urls.slice(0, 20) : [];
        const results = await Promise.all(urls.map(async (url) => {
          const started = Date.now();
          try {
            const { res: r } = await safeFetch(url, { method: 'GET', headers: { Range: 'bytes=0-1024' }, timeoutMs: 5500 });
            r.body?.cancel().catch(() => {});
            const latencyMs = Date.now() - started;
            if (r.ok || r.status === 206) {
              return { url, status: latencyMs > 2200 ? 'slow' : 'online', latencyMs, httpStatus: r.status };
            }
            return { url, status: 'offline', latencyMs, httpStatus: r.status, errorMessage: 'HTTP ' + r.status };
          } catch (err) {
            return { url, status: 'offline', latencyMs: Date.now() - started, errorMessage: err.message || '连接超时' };
          }
        }));
        return sendJson(res, 200, { results });
      }
      if (reqUrl.pathname === '/api/proxy' && req.method === 'GET') {
        const target = reqUrl.searchParams.get('url') || '';
        const { res: upstream, finalUrl } = await safeFetch(target, { timeoutMs: 12000 });
        const ct = (upstream.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('mpegurl') || finalUrl.toLowerCase().includes('.m3u8')) {
          const text = await upstream.text();
          const rewritten = text.split(/\r?\n/).map((line) => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            try {
              const abs = new URL(trimmed, finalUrl).toString();
              return /^https?:\/\//i.test(abs) ? '/api/proxy?url=' + encodeURIComponent(abs) : line;
            } catch {
              return line;
            }
          }).join('\n');
          res.writeHead(upstream.status, { 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8' });
          return res.end(rewritten);
        }
        res.writeHead(upstream.status, { 'Content-Type': ct || 'application/octet-stream' });
        const buf = Buffer.from(await upstream.arrayBuffer());
        return res.end(buf);
      }
      if (reqUrl.pathname === '/api/desktop-status') {
        return sendJson(res, 200, {
          platform: process.platform,
          nodeVersion: process.version,
          distReady: fs.existsSync(path.join(distDir, 'index.html')),
          canBuildWindowsExeLocally: process.platform === 'win32',
          electronDirExists: true,
          recommendedBuildMethod: '已在桌面客户端中运行',
        });
      }

      const relPath = reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname.replace(/^\/+/, '');
      const baseDir = path.resolve(distDir);
      const resolved = path.resolve(baseDir, relPath);
      const safeTarget =
        resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
          ? resolved
          : path.join(baseDir, 'index.html');
      const ext = path.extname(safeTarget).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(safeTarget).pipe(res);
    } catch (err) {
      sendJson(res, 500, { error: err && err.message ? err.message : '内部错误' });
    }
  });

  return new Promise((resolve) => {
    server.on('error', () => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        resolve({ url: 'http://127.0.0.1:' + addr.port, close: () => new Promise((r) => server.close(r)) });
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ url: 'http://127.0.0.1:' + addr.port, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

module.exports = { startLocalServer };
