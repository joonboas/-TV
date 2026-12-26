export type StreamStatus = 'unknown' | 'online' | 'slow' | 'offline' | 'checking';

export interface LiveChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  group: string;
  category: string;
  countryCode: string;
  countryLabel: string;
  language?: string;
  resolution: string;
  protocol: string;
  sourceId: string;
  sourceName: string;
  status: StreamStatus;
  latencyMs?: number;
  httpStatus?: number;
  lastCheckedAt?: string;
  contentType?: string;
  errorMessage?: string;
}

export interface PlaylistSource {
  id: string;
  name: string;
  url: string;
  regionLabel: string;
  countryCode: string;
  categoryHint: string;
  description: string;
  enabled: boolean;
  isCustom?: boolean;
  lastFetchedAt?: string;
  lastCount?: number;
  lastError?: string;
}

export interface ProbeResult {
  url: string;
  status: Exclude<StreamStatus, 'unknown' | 'checking'>;
  latencyMs?: number;
  httpStatus?: number;
  contentType?: string;
  errorMessage?: string;
}

export interface DesktopPackageConfig {
  appName: string;
  productSlug: string;
  appId: string;
  version: string;
  publisher: string;
  target: 'both' | 'nsis' | 'portable';
  minimizeToTray: boolean;
  autoLaunch: boolean;
  hardwareAcceleration: boolean;
  startMaximized: boolean;
  defaultPort: number;
}

export interface DesktopTemplateFile {
  path: string;
  language: 'javascript' | 'yaml' | 'json' | 'batch' | 'shell' | 'markdown';
  description: string;
  content: string;
}

export interface DesktopEnvStatus {
  platform: string;
  nodeVersion: string;
  distReady: boolean;
  canBuildWindowsExeLocally: boolean;
  electronDirExists: boolean;
  recommendedBuildMethod: string;
}

export type AppView = 'live' | 'crawler' | 'favorites' | 'sources' | 'packager';

export type AutoRefreshInterval = 0 | 30 | 60 | 360 | 1440;
