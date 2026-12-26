import crypto from 'node:crypto';
import type { LiveChannel } from '../src/types';
import { COUNTRY_LABELS } from './iptvData';

function extractAttr(attrLine: string, key: string): string {
  const regex = new RegExp(`${key}="([^"]*)"`, 'i');
  const match = regex.exec(attrLine);
  return match ? match[1].trim() : '';
}

function normalizeCategory(rawGroup: string, name: string, fallbackHint: string): string {
  const text = `${rawGroup} ${name}`.toLowerCase();
  if (/news|新闻|资讯|财经|business|央视|cctv-13|凤凰资讯/.test(text)) return '新闻';
  if (/sport|体育|足球|篮球|golf|tennis|espn|racing|f1/.test(text)) return '体育';
  if (/movie|film|cinema|电影|影院|剧场|series|drama|电视剧/.test(text)) return '电影';
  if (/music|音乐|mtv|concert|radio|audio/.test(text)) return '音乐';
  if (/doc|纪录|记录|地理|历史|科学|discovery|science|nature/.test(text)) return '纪录';
  if (/kid|child|cartoon|anime|animation|少儿|动漫|卡通|动画/.test(text)) return '少儿';
  if (/entertain|variety|综艺|娱乐|comedy|lifestyle|生活|美食|旅游|travel/.test(text)) return '综合';
  if (fallbackHint && fallbackHint !== '综合') return fallbackHint;
  return '综合';
}

function detectResolution(name: string, url: string): string {
  const text = `${name} ${url}`.toLowerCase();
  if (/(^|[^a-z0-9])(4k|2160p|uhd)([^a-z0-9]|$)/.test(text)) return '4K';
  if (/(1080p|1080i|fhd)/.test(text)) return '1080P';
  if (/(720p|hd)/.test(text)) return '720P';
  if (/(480p|360p|sd)/.test(text)) return 'SD';
  return '未知';
}

function detectProtocol(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('.m3u8')) return 'HLS';
  if (lower.includes('.flv')) return 'FLV';
  if (lower.includes('.mpd')) return 'DASH';
  if (lower.includes('.mp4') || lower.includes('.ts')) return 'HTTP';
  return 'HLS/HTTP';
}

function safeLogoUrl(logo: string): string | undefined {
  if (!logo) return undefined;
  try {
    const u = new URL(logo);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function makeChannelId(url: string): string {
  return crypto.createHash('sha1').update(url).digest('hex').slice(0, 14);
}

export interface ParsePlaylistMeta {
  sourceId: string;
  sourceName: string;
  defaultCountryCode: string;
  defaultRegionLabel: string;
  categoryHint: string;
  maxChannels?: number;
}

export function parsePlaylistContent(rawText: string, meta: ParsePlaylistMeta): LiveChannel[] {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/);
  const maxChannels = meta.maxChannels ?? 600;
  const seenUrls = new Set<string>();
  const channels: LiveChannel[] = [];

  const isM3u = cleaned.includes('#EXTM3U') || cleaned.includes('#EXTINF');

  if (isM3u) {
    let pendingExtinf: string | null = null;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF')) {
        pendingExtinf = line;
        continue;
      }
      if (line.startsWith('#')) {
        continue;
      }
      if (!/^https?:\/\//i.test(line)) {
        pendingExtinf = null;
        continue;
      }
      const streamUrl = line;
      if (seenUrls.has(streamUrl)) {
        pendingExtinf = null;
        continue;
      }
      seenUrls.add(streamUrl);

      const extinf = pendingExtinf ?? '';
      pendingExtinf = null;

      const commaIdx = extinf.lastIndexOf(',');
      const attrPart = commaIdx >= 0 ? extinf.slice(0, commaIdx) : extinf;
      const tailName = commaIdx >= 0 ? extinf.slice(commaIdx + 1).trim() : '';

      const tvgName = extractAttr(attrPart, 'tvg-name');
      const rawName = (tailName || tvgName || '未命名频道').replace(/\s+/g, ' ').trim();
      const groupTitle = extractAttr(attrPart, 'group-title') || meta.categoryHint || '综合';
      const logo = safeLogoUrl(extractAttr(attrPart, 'tvg-logo'));
      const rawCountry = extractAttr(attrPart, 'tvg-country').toUpperCase();
      const countryCode = rawCountry && /^[A-Z]{2}$/.test(rawCountry)
        ? rawCountry
        : meta.defaultCountryCode || 'GLOBAL';
      const countryLabel = COUNTRY_LABELS[countryCode] || meta.defaultRegionLabel || '全球';
      const language = extractAttr(attrPart, 'tvg-language') || undefined;

      channels.push({
        id: makeChannelId(streamUrl),
        name: rawName,
        url: streamUrl,
        logo,
        group: groupTitle,
        category: normalizeCategory(groupTitle, rawName, meta.categoryHint),
        countryCode,
        countryLabel,
        language,
        resolution: detectResolution(rawName, streamUrl),
        protocol: detectProtocol(streamUrl),
        sourceId: meta.sourceId,
        sourceName: meta.sourceName,
        status: 'unknown',
      });

      if (channels.length >= maxChannels) break;
    }
  } else {
    // Support classic TXT playlist format: "分组名,#genre#" and "频道名,http://..."
    let currentGroup = meta.categoryHint || '综合';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (line.includes('#genre#')) {
        currentGroup = line.split(',')[0].trim() || currentGroup;
        continue;
      }
      const sepIdx = line.indexOf(',');
      if (sepIdx <= 0) continue;
      const name = line.slice(0, sepIdx).trim();
      const rest = line.slice(sepIdx + 1).trim();
      const candidates = rest.split('#').map((u) => u.trim()).filter(Boolean);
      for (const streamUrl of candidates) {
        if (!/^https?:\/\//i.test(streamUrl) || seenUrls.has(streamUrl)) continue;
        seenUrls.add(streamUrl);
        const countryCode = meta.defaultCountryCode || 'GLOBAL';
        const countryLabel = COUNTRY_LABELS[countryCode] || meta.defaultRegionLabel || '全球';
        channels.push({
          id: makeChannelId(streamUrl),
          name: name || '未命名频道',
          url: streamUrl,
          group: currentGroup,
          category: normalizeCategory(currentGroup, name, meta.categoryHint),
          countryCode,
          countryLabel,
          resolution: detectResolution(name, streamUrl),
          protocol: detectProtocol(streamUrl),
          sourceId: meta.sourceId,
          sourceName: meta.sourceName,
          status: 'unknown',
        });
        if (channels.length >= maxChannels) break;
      }
      if (channels.length >= maxChannels) break;
    }
  }

  return channels;
}
