import type { LiveChannel } from '../types';

export type ExportFormat = 'm3u' | 'm3u8' | 'txt' | 'json';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildPlaylistContent(channels: LiveChannel[], format: ExportFormat): string {
  if (format === 'json') {
    return JSON.stringify(
      channels.map((ch) => ({
        name: ch.name,
        url: ch.url,
        category: ch.category,
        country: ch.countryLabel,
        resolution: ch.resolution,
        protocol: ch.protocol,
        status: ch.status,
        latencyMs: ch.latencyMs ?? null,
        logo: ch.logo ?? null,
      })),
      null,
      2
    );
  }

  if (format === 'txt') {
    const grouped = new Map<string, LiveChannel[]>();
    for (const ch of channels) {
      const key = `${ch.countryLabel} · ${ch.category}`;
      const list = grouped.get(key) ?? [];
      list.push(ch);
      grouped.set(key, list);
    }
    const lines: string[] = [];
    for (const [groupName, items] of grouped.entries()) {
      lines.push(`${groupName},#genre#`);
      for (const ch of items) {
        lines.push(`${ch.name.replace(/,/g, ' ')},${ch.url}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  // m3u / m3u8 format
  const lines: string[] = ['#EXTM3U'];
  for (const ch of channels) {
    const safeName = ch.name.replace(/\r?\n/g, ' ').trim();
    const safeGroup = (ch.group || ch.category || '综合').replace(/"/g, '');
    const safeCountry = (ch.countryCode || '').replace(/"/g, '');
    const safeLogo = ch.logo ? ` tvg-logo="${ch.logo.replace(/"/g, '')}"` : '';
    lines.push(
      `#EXTINF:-1 tvg-name="${safeName.replace(/"/g, '')}"${safeLogo} tvg-country="${safeCountry}" group-title="${safeGroup}",${safeName}`
    );
    lines.push(ch.url);
  }
  return lines.join('\n');
}

export function downloadPlaylist(channels: LiveChannel[], format: ExportFormat, prefix = '云视聚合直播源') {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const content = buildPlaylistContent(channels, format);
  const ext = format;
  const mime =
    format === 'json'
      ? 'application/json;charset=utf-8'
      : format === 'txt'
      ? 'text/plain;charset=utf-8'
      : 'audio/x-mpegurl;charset=utf-8';
  triggerDownload(`${prefix}-${dateStamp}.${ext}`, content, mime);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatTimeAgo(iso?: string): string {
  if (!iso) return '未更新';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return '刚刚';
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return '刚刚';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  return `${day} 天前`;
}
