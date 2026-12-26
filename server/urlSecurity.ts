import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    value = (value << 8) | num;
  }
  return value >>> 0;
}

function inCidr(ipInt: number, base: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return true;
  return (
    inCidr(ipInt, '0.0.0.0', 8) ||
    inCidr(ipInt, '10.0.0.0', 8) ||
    inCidr(ipInt, '100.64.0.0', 10) ||
    inCidr(ipInt, '127.0.0.0', 8) ||
    inCidr(ipInt, '169.254.0.0', 16) ||
    inCidr(ipInt, '172.16.0.0', 12) ||
    inCidr(ipInt, '192.0.0.0', 24) ||
    inCidr(ipInt, '192.0.2.0', 24) ||
    inCidr(ipInt, '192.168.0.0', 16) ||
    inCidr(ipInt, '198.18.0.0', 15) ||
    inCidr(ipInt, '198.51.100.0', 24) ||
    inCidr(ipInt, '203.0.113.0', 24) ||
    ipInt >= 0xe0000000
  );
}

export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version === 6) {
    const clean = ip.split('%')[0];
    if (clean === '::' || clean === '::1') return true;
    // IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
    if (clean.startsWith('::ffff:')) {
      const rest = clean.slice(7);
      if (net.isIP(rest) === 4) return isBlockedIpv4(rest);
      const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(rest);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const mapped = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIpv4(mapped);
      }
      return true;
    }
    const firstHextet = clean.split(':')[0] || '0';
    const firstVal = parseInt(firstHextet, 16);
    if (Number.isNaN(firstVal)) return true;
    // fc00::/7 (unique local), fe80::/10 (link-local), ff00::/8 (multicast)
    if ((firstVal & 0xfe00) === 0xfc00) return true;
    if ((firstVal & 0xffc0) === 0xfe80) return true;
    if ((firstVal & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

export function validateExternalHttpUrl(rawUrl: string): URL {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('无效的地址：URL 不能为空');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('无效的地址：无法解析为合法 URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http:// 或 https:// 协议的直播源地址');
  }
  if (parsed.username || parsed.password) {
    throw new Error('不支持包含账号密码凭证的 URL');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    throw new Error('URL 缺少主机名');
  }
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('出于安全限制，不允许访问本地或内网地址');
  }
  if (net.isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    throw new Error('出于安全限制，不允许访问私网或保留 IP 地址');
  }
  return parsed;
}

export async function assertPublicUrl(rawUrl: string): Promise<URL> {
  const parsed = validateExternalHttpUrl(rawUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new Error('出于安全限制，不允许访问私网或保留 IP 地址');
    }
    return parsed;
  }
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('域名解析失败，请检查地址或网络连通性');
  }
  if (!records.length) {
    throw new Error('域名未返回有效 IP 地址');
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('目标域名解析至受限的内网或本地地址，已拦截');
    }
  }
  return parsed;
}

export interface SafeFetchOptions {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRedirects?: number;
  signal?: AbortSignal;
}

export async function safeFetch(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<{ response: Response; finalUrl: string }> {
  const {
    method = 'GET',
    headers = {},
    timeoutMs = 15000,
    maxRedirects = 3,
    signal: externalSignal,
  } = options;

  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const validated = await assertPublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        throw new Error('请求已取消');
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(validated.toString(), {
        method,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) GlobalTV/1.0 Safari/537.36',
          Accept: '*/*',
          ...headers,
        },
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return { response, finalUrl: validated.toString() };
        }
        // Drain redirect body so socket is released promptly
        response.body?.cancel().catch(() => {});
        const nextUrl = new URL(location, validated).toString();
        currentUrl = nextUrl;
        continue;
      }

      return { response, finalUrl: validated.toString() };
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  throw new Error('重定向次数过多，已中止请求');
}
