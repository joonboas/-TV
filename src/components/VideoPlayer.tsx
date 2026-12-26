import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  PictureInPicture2,
  RotateCw,
  SkipBack,
  SkipForward,
  Star,
  Copy,
  Check,
  Shield,
  Tv,
  AlertCircle,
} from 'lucide-react';
import type { LiveChannel } from '../types';
import { copyToClipboard } from '../utils/exportPlaylist';

const STANDBY_BACKDROP = '/src/assets/images/player_standby_backdrop_1798326024886.jpg';

interface VideoPlayerProps {
  channel: LiveChannel | null;
  isFavorite: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onToggleFavorite: (channel: LiveChannel) => void;
  onPrev: () => void;
  onNext: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function VideoPlayer({
  channel,
  isFavorite,
  hasPrev,
  hasNext,
  onToggleFavorite,
  onPrev,
  onNext,
  onNotify,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const triedProxyRef = useRef(false);

  const [useProxy, setUseProxy] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [copied, setCopied] = useState(false);
  const [resolutionLabel, setResolutionLabel] = useState<string | null>(null);

  useEffect(() => {
    triedProxyRef.current = false;
    setErrorText(null);
    setResolutionLabel(null);
  }, [channel?.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      setIsPlaying(false);
      setIsLoading(false);
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const playbackUrl = useProxy
      ? `/api/proxy?url=${encodeURIComponent(channel.url)}`
      : channel.url;

    setIsLoading(true);
    setErrorText(null);

    const onCanPlay = () => {
      setIsLoading(false);
      setErrorText(null);
      if (video.videoWidth && video.videoHeight) {
        setResolutionLabel(`${video.videoWidth}×${video.videoHeight}`);
      }
    };
    const onPlaying = () => {
      setIsPlaying(true);
      setIsLoading(false);
      setErrorText(null);
      if (video.videoWidth && video.videoHeight) {
        setResolutionLabel(`${video.videoWidth}×${video.videoHeight}`);
      }
    };
    const onPause = () => setIsPlaying(false);
    const onNativeError = () => {
      if (!useProxy && !triedProxyRef.current) {
        triedProxyRef.current = true;
        setUseProxy(true);
        return;
      }
      setIsLoading(false);
      setIsPlaying(false);
      setErrorText('当前直播源无法直接播放，可能已失效、存在地区限制或需要切换通道重试。');
    };

    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('error', onNativeError);

    const isLikelyHls =
      channel.url.toLowerCase().includes('.m3u8') || channel.protocol.includes('HLS');

    if (isLikelyHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        manifestLoadingTimeOut: 14000,
        fragLoadingTimeOut: 15000,
        levelLoadingTimeOut: 14000,
      });
      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const bestLevel = data.levels?.[data.levels.length - 1];
        if (bestLevel?.width && bestLevel?.height) {
          setResolutionLabel(`${bestLevel.width}×${bestLevel.height}`);
        }
        video.play().catch(() => {
          setIsLoading(false);
          setIsPlaying(false);
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels?.[data.level];
        if (lvl?.width && lvl?.height) {
          setResolutionLabel(`${lvl.width}×${lvl.height}`);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        if (!useProxy && !triedProxyRef.current) {
          triedProxyRef.current = true;
          hls.destroy();
          hlsRef.current = null;
          setUseProxy(true);
          return;
        }
        setIsLoading(false);
        setIsPlaying(false);
        setErrorText('信号连接中断或源站拒绝访问，建议尝试切换「代理 / 直连」或更换其它频道。');
        hls.destroy();
        hlsRef.current = null;
      });

      hls.loadSource(playbackUrl);
      hls.attachMedia(video);
    } else if (isLikelyHls && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackUrl;
      video.play().catch(() => setIsLoading(false));
    } else {
      video.src = playbackUrl;
      video.play().catch(() => setIsLoading(false));
    }

    return () => {
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('error', onNativeError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [channel?.id, channel?.url, channel?.protocol, useProxy, reloadTick]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video || !channel) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handlePip = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      onNotify('当前浏览器或播放状态暂不支持画中画', 'info');
    }
  };

  const handleCopyUrl = async () => {
    if (!channel) return;
    const ok = await copyToClipboard(channel.url);
    if (ok) {
      setCopied(true);
      onNotify('已复制直播流地址', 'success');
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#101824] overflow-hidden">
      {/* 16:9 Viewport */}
      <div
        ref={containerRef}
        className="relative aspect-video w-full bg-[#070b12] overflow-hidden select-none"
      >
        {/* Always-present crisp studio backdrop for idle or error states */}
        <img
          src={STANDBY_BACKDROP}
          alt="播控中心待机画面"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            channel && !errorText ? 'opacity-20' : 'opacity-85'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b12]/90 via-[#070b12]/35 to-[#070b12]/40 pointer-events-none" />

        <video
          ref={videoRef}
          playsInline
          onClick={handleTogglePlay}
          className={`relative z-10 h-full w-full object-contain cursor-pointer transition-opacity duration-200 ${
            channel && !errorText ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Idle prompt */}
        {!channel && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/70 text-blue-400">
              <Tv className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-slate-100 text-balance">
              从下方列表选择频道开始实时播放
            </h2>
            <p className="mt-2 max-w-md text-sm text-slate-400">
              支持 HLS (.m3u8) 自适应清晰度解码与内置 CORS 代理切换，遇到海外跨域流可自动尝试代理播放。
            </p>
          </div>
        )}

        {/* Loading overlay */}
        {channel && isLoading && !errorText && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#070b12]/55 pointer-events-none">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-600 border-t-blue-500" />
            <p className="mt-3 text-sm text-slate-200">
              正在缓冲 {channel.name}...
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {useProxy ? '通道：内置代理转发' : '通道：浏览器直连'}
            </p>
          </div>
        )}

        {/* Error overlay */}
        {channel && errorText && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center bg-[#070b12]/75">
            <AlertCircle className="h-8 w-8 text-amber-400 mb-3" />
            <h3 className="text-base font-semibold text-slate-100">
              {channel.name} 暂时无法播放
            </h3>
            <p className="mt-2 max-w-lg text-sm text-slate-300 leading-relaxed">
              {errorText}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setUseProxy((prev) => !prev);
                  setReloadTick((t) => t + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="h-3.5 w-3.5" />
                {useProxy ? '尝试直连播放' : '切换代理播放'}
              </button>
              <button
                type="button"
                onClick={() => setReloadTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                重新连接
              </button>
              {hasNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  下一个频道
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Control & Metadata Bar */}
      <div className="flex flex-col gap-3 border-t border-slate-800/80 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-100">
              {channel ? channel.name : '未选择直播频道'}
            </h2>
            {channel && (
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                {channel.countryLabel} · {channel.category}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 font-mono tabular-nums">
            {channel ? (
              <>
                <span>{resolutionLabel || channel.resolution}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{channel.protocol}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{channel.latencyMs ? `${channel.latencyMs} ms` : '延迟未测'}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{useProxy ? '代理模式' : '直连模式'}</span>
              </>
            ) : (
              <span>就绪 · 等待选择频道或自动采集直播源</span>
            )}
          </div>
        </div>

        {/* Transport & Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            title="上一个频道"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!channel}
            onClick={handleTogglePlay}
            title={isPlaying ? '暂停' : '播放'}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            title="下一个频道"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 hidden h-5 w-px bg-slate-800 sm:block" />

          {/* Volume */}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              title={isMuted ? '取消静音' : '静音'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVolume(next);
                if (next > 0 && isMuted) setIsMuted(false);
              }}
              aria-label="音量调节"
              className="w-16 accent-blue-500 cursor-pointer"
            />
          </div>

          <div className="mx-1 hidden h-5 w-px bg-slate-800 sm:block" />

          {/* Proxy switch */}
          <button
            type="button"
            onClick={() => {
              setUseProxy((p) => !p);
              onNotify(!useProxy ? '已切换为内置代理播放' : '已切换为浏览器直连播放', 'info');
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              useProxy
                ? 'border-blue-500/40 bg-blue-600/15 text-blue-300 hover:bg-blue-600/25'
                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            {useProxy ? '代理' : '直连'}
          </button>

          <button
            type="button"
            disabled={!channel}
            onClick={() => setReloadTick((t) => t + 1)}
            title="刷新当前信号"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!channel}
            onClick={() => channel && onToggleFavorite(channel)}
            title={isFavorite ? '取消收藏' : '收藏频道'}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:opacity-35 cursor-pointer ${
              isFavorite
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
          </button>
          <button
            type="button"
            disabled={!channel}
            onClick={handleCopyUrl}
            title="复制流地址"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            disabled={!channel}
            onClick={handlePip}
            title="画中画"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 transition-colors sm:flex cursor-pointer"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFullscreen}
            title="全屏"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
