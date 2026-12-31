import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  Compass,
  Crosshair,
  Gauge,
  MapPin,
  Menu,
  Navigation,
  Radio,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type { GlimpseShare, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface LiveGpsViewProps {
  self: UserProfile;
  glimpses: GlimpseShare[];
  activeChannelId: string;
  activeChannelLabel: string;
  focusUserId: string | null;
  onClearFocus: () => void;
  sendWs: (payload: Record<string, unknown>) => void;
  onOpenMenu: () => void;
  showToast: (text: string) => void;
}

const DURATION_OPTIONS = [
  { minutes: 15, label: '15m' },
  { minutes: 30, label: '30m' },
  { minutes: 60, label: '1h' },
  { minutes: 120, label: '2h' },
];

const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };

function formatRemaining(expiresAt: number, now: number): string {
  const ms = Math.max(0, expiresAt - now);
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSpeedMph(speedMetersPerSec: number | null | undefined): string | null {
  if (speedMetersPerSec === null || speedMetersPerSec === undefined || !Number.isFinite(speedMetersPerSec)) {
    return null;
  }
  const mph = speedMetersPerSec * 2.23694;
  return `${Math.max(0, mph).toFixed(mph < 10 ? 1 : 0)} mph`;
}

interface MinimalPolyline {
  setMap: (map: unknown) => void;
  setPath: (path: Array<{ lat: number; lng: number }>) => void;
  setOptions: (options: { strokeColor?: string }) => void;
}

interface MinimalLatLngBounds {
  extend: (point: { lat: number; lng: number }) => void;
}

interface MinimalGoogleMaps {
  maps?: {
    Polyline?: new (opts: {
      map: unknown;
      path: Array<{ lat: number; lng: number }>;
      geodesic?: boolean;
      strokeColor?: string;
      strokeOpacity?: number;
      strokeWeight?: number;
    }) => MinimalPolyline;
    LatLngBounds?: new () => MinimalLatLngBounds;
  };
}

function getGoogleMaps(): MinimalGoogleMaps['maps'] | undefined {
  return (globalThis as { google?: MinimalGoogleMaps }).google?.maps;
}

/**
 * Draws brushed-gold breadcrumb trails for each active Glimpse share
 * using imperative google.maps.Polyline instances stored in a ref.
 */
const GlimpseTrailsLayer: React.FC<{ glimpses: GlimpseShare[] }> = ({ glimpses }) => {
  const map = useMap();
  const polylinesRef = useRef<Record<string, MinimalPolyline>>({});

  useEffect(() => {
    const gmaps = getGoogleMaps();
    if (!map || !gmaps?.Polyline) return;

    const currentIds = new Set(glimpses.map((g) => g.userId));

    // Remove stale trails
    for (const userId of Object.keys(polylinesRef.current)) {
      if (!currentIds.has(userId)) {
        polylinesRef.current[userId].setMap(null);
        delete polylinesRef.current[userId];
      }
    }

    // Create or update active trails
    for (const g of glimpses) {
      if (g.trail.length < 2) {
        if (polylinesRef.current[g.userId]) {
          polylinesRef.current[g.userId].setMap(null);
          delete polylinesRef.current[g.userId];
        }
        continue;
      }

      const existing = polylinesRef.current[g.userId];
      if (existing) {
        existing.setPath(g.trail);
        existing.setOptions({ strokeColor: g.color || '#D4AF37' });
      } else {
        polylinesRef.current[g.userId] = new gmaps.Polyline({
          map,
          path: g.trail,
          geodesic: true,
          strokeColor: g.color || '#D4AF37',
          strokeOpacity: 0.85,
          strokeWeight: 3.5,
        });
      }
    }
  }, [map, glimpses]);

  useEffect(() => {
    return () => {
      for (const userId of Object.keys(polylinesRef.current)) {
        polylinesRef.current[userId].setMap(null);
      }
      polylinesRef.current = {};
    };
  }, []);

  return null;
};

/**
 * Smoothly pans/zooms the map when a user selects a sharer or clicks Fit All.
 */
const CameraController: React.FC<{
  target: { lat: number; lng: number; zoom?: number; seq: number } | null;
  fitAllSeq: number;
  glimpses: GlimpseShare[];
}> = ({ target, fitAllSeq, glimpses }) => {
  const map = useMap();
  const glimpsesRef = useRef(glimpses);
  glimpsesRef.current = glimpses;

  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    if (target.zoom) {
      map.setZoom(target.zoom);
    }
  }, [map, target?.seq, target?.lat, target?.lng, target?.zoom]);

  useEffect(() => {
    const gmaps = getGoogleMaps();
    if (!map || fitAllSeq === 0 || !gmaps?.LatLngBounds) {
      return;
    }
    const list = glimpsesRef.current;
    if (list.length === 0) return;
    if (list.length === 1) {
      map.panTo({ lat: list[0].lat, lng: list[0].lng });
      map.setZoom(14);
      return;
    }
    const bounds = new gmaps.LatLngBounds();
    for (const g of list) {
      bounds.extend({ lat: g.lat, lng: g.lng });
    }
    map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], 64);
  }, [map, fitAllSeq]);

  return null;
};

export const LiveGpsView: React.FC<LiveGpsViewProps> = ({
  self,
  glimpses,
  activeChannelId,
  activeChannelLabel,
  focusUserId,
  onClearFocus,
  sendWs,
  onOpenMenu,
  showToast,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [note, setNote] = useState<string>('');
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [cameraTarget, setCameraTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [fitAllSeq, setFitAllSeq] = useState<number>(0);

  const watchIdRef = useRef<number | null>(null);
  const startedShareRef = useRef<boolean>(false);
  const seqRef = useRef<number>(1);
  const initialAutoFittedRef = useRef<boolean>(false);

  const selfGlimpse = useMemo(
    () => glimpses.find((g) => g.userId === self.id) || null,
    [glimpses, self.id]
  );

  // Tick countdown timers once per second
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const stopWatcherOnly = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    startedShareRef.current = false;
    setIsStarting(false);
  }, []);

  const stopSharing = useCallback(
    (notify = true) => {
      stopWatcherOnly();
      sendWs({ type: 'glimpse:stop' });
      if (notify) {
        showToast('Live location sharing stopped.');
      }
    },
    [sendWs, showToast, stopWatcherOnly]
  );

  // Stop local GPS watcher automatically if self's share expires
  useEffect(() => {
    if (selfGlimpse && selfGlimpse.expiresAt <= now) {
      stopSharing(true);
    }
  }, [selfGlimpse, now, stopSharing]);

  // Clean up watchPosition on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  // Center on focusUserId when jumping from a chat location card
  useEffect(() => {
    if (!focusUserId) return;
    const match = glimpses.find((g) => g.userId === focusUserId);
    if (match) {
      setSelectedUserId(match.userId);
      setCameraTarget({
        lat: match.lat,
        lng: match.lng,
        zoom: 15,
        seq: seqRef.current++,
      });
    } else {
      showToast('That live Glimpse has ended or expired.');
    }
    onClearFocus();
  }, [focusUserId, glimpses, onClearFocus, showToast]);

  // Fit bounds once when active glimpses appear
  useEffect(() => {
    if (!initialAutoFittedRef.current && glimpses.length > 0) {
      initialAutoFittedRef.current = true;
      setFitAllSeq((s) => s + 1);
    }
  }, [glimpses.length]);

  const startSharing = () => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('Your browser does not support live GPS geolocation.');
      return;
    }

    stopWatcherOnly();
    setIsStarting(true);
    startedShareRef.current = false;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy, speed, heading } = position.coords;
        if (!startedShareRef.current) {
          startedShareRef.current = true;
          setIsStarting(false);
          sendWs({
            type: 'glimpse:start',
            lat: latitude,
            lng: longitude,
            accuracy: Number.isFinite(accuracy) ? accuracy : undefined,
            speed: speed ?? null,
            heading: heading ?? null,
            durationMinutes,
            note: note.trim() || 'Sharing live location',
            channelId: activeChannelId,
          });
          setSelectedUserId(self.id);
          setCameraTarget({
            lat: latitude,
            lng: longitude,
            zoom: 15,
            seq: seqRef.current++,
          });
          showToast(`Live Glimpse shared to ${activeChannelLabel}.`);
        } else {
          sendWs({
            type: 'glimpse:update',
            lat: latitude,
            lng: longitude,
            accuracy: Number.isFinite(accuracy) ? accuracy : undefined,
            speed: speed ?? null,
            heading: heading ?? null,
          });
        }
      },
      (err) => {
        setIsStarting(false);
        startedShareRef.current = false;
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission was denied. Enable GPS access in your browser to share a Glimpse.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Your device could not determine a GPS position right now.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('GPS lookup timed out. Try moving near a window or checking location settings.');
        } else {
          setGeoError('Could not read your location.');
        }
        stopWatcherOnly();
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000,
      }
    );

    watchIdRef.current = watchId;
  };

  const focusSharer = (g: GlimpseShare) => {
    setSelectedUserId(g.userId);
    setCameraTarget({
      lat: g.lat,
      lng: g.lng,
      zoom: 15,
      seq: seqRef.current++,
    });
  };

  const selectedGlimpse = useMemo(
    () => glimpses.find((g) => g.userId === selectedUserId) || null,
    [glimpses, selectedUserId]
  );

  const initialCenter = useMemo(() => {
    if (glimpses.length > 0) {
      return { lat: glimpses[0].lat, lng: glimpses[0].lng };
    }
    return DEFAULT_CENTER;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#0E0F12] overflow-hidden">
      {/* Header */}
      <header className="min-h-[56px] pt-[env(safe-area-inset-top)] px-3 sm:px-4 border-b border-[#C9A44C]/22 bg-[#14161B] flex items-center justify-between gap-3 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open sidebar"
            className="min-w-[44px] min-h-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg text-[#E8C96D] hover:bg-[#1E2128] lg:hidden shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#E8C96D] truncate flex items-center gap-2">
              <Navigation className="w-4 h-4 text-[#D4AF37] shrink-0" />
              Live GPS Glimpse
            </h2>
            <p className="text-xs text-[#A8A399] truncate">
              <span className="tabular-nums">{glimpses.length}</span> active{' '}
              {glimpses.length === 1 ? 'share' : 'shares'} · Temporary, revocable live location
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {glimpses.length > 0 && (
            <button
              type="button"
              onClick={() => setFitAllSeq((s) => s + 1)}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#E8C96D] bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/35 rounded-lg transition-colors whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Fit All</span>
            </button>
          )}
          {selfGlimpse && (
            <button
              type="button"
              onClick={() => stopSharing(true)}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-600 rounded-lg transition-colors whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop Sharing
            </button>
          )}
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Control Rail */}
        <aside className="w-full lg:w-[320px] shrink-0 bg-[#14161B] border-b lg:border-b-0 lg:border-r border-[#C9A44C]/22 flex flex-col max-h-[44vh] lg:max-h-none overflow-hidden">
          <div className="p-4 border-b border-[#C9A44C]/18 space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8C96D] inline-flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[#D4AF37]" />
                {selfGlimpse ? 'Sharing Live Now' : 'Share Your Glimpse'}
              </span>
              {selfGlimpse && (
                <span className="text-xs font-mono-tabular font-semibold text-emerald-400">
                  {formatRemaining(selfGlimpse.expiresAt, now)} left
                </span>
              )}
            </div>

            {!selfGlimpse ? (
              <>
                <div>
                  <label
                    htmlFor="glimpse-note"
                    className="block text-[11px] font-medium text-[#A8A399] mb-1"
                  >
                    Status note (posts to {activeChannelLabel})
                  </label>
                  <input
                    id="glimpse-note"
                    type="text"
                    maxLength={80}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="On my way, coffee stop..."
                    className="w-full h-9 px-3 text-xs bg-[#0E0F12] border border-[#2C2D33] rounded-lg text-[#F3EFE6] placeholder:text-[#6B675E] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[#A8A399] mb-1.5 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#C9A44C]" />
                    Auto-expire timer
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DURATION_OPTIONS.map((opt) => {
                      const active = durationMinutes === opt.minutes;
                      return (
                        <button
                          key={opt.minutes}
                          type="button"
                          onClick={() => setDurationMinutes(opt.minutes)}
                          className={`h-8 text-xs font-medium rounded-lg border transition-colors tabular-nums ${
                            active
                              ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8C96D]'
                              : 'bg-[#0E0F12] border-[#26282F] text-[#A8A399] hover:text-[#F3EFE6] hover:border-[#C9A44C]/35'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isStarting}
                  onClick={startSharing}
                  className="w-full h-9 inline-flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#E0BE5D] disabled:opacity-60 text-[#111216] text-xs font-semibold rounded-lg transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  {isStarting ? 'Acquiring GPS Signal...' : 'Start Live Glimpse'}
                </button>
              </>
            ) : (
              <div className="space-y-2.5 bg-[#0E0F12] border border-[#C9A44C]/28 rounded-lg p-3">
                <div className="text-xs text-[#F3EFE6] font-medium truncate">
                  “{selfGlimpse.note}”
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular text-[#A8A399]">
                  <div className="flex items-center gap-1">
                    <Compass className="w-3 h-3 text-[#C9A44C]" />
                    <span>
                      {selfGlimpse.accuracy !== undefined
                        ? `±${Math.round(selfGlimpse.accuracy)}m`
                        : 'Active'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-[#C9A44C]" />
                    <span>{formatSpeedMph(selfGlimpse.speed) || 'Stationary'}</span>
                  </div>
                </div>
                <div className="text-[11px] font-mono-tabular text-[#7E7970]">
                  {selfGlimpse.lat.toFixed(5)}, {selfGlimpse.lng.toFixed(5)}
                </div>
                <button
                  type="button"
                  onClick={() => stopSharing(true)}
                  className="w-full h-8 inline-flex items-center justify-center gap-1.5 bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold rounded-lg transition-colors"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop Sharing Now
                </button>
              </div>
            )}

            {geoError && (
              <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/35 rounded-lg p-2.5 leading-relaxed">
                {geoError}
              </div>
            )}
          </div>

          {/* Active Sharers List */}
          <div className="flex-1 overflow-y-auto messenger-scroll p-3 space-y-2">
            <div className="px-1 text-[11px] font-semibold text-[#8C867A]">
              Live People ({glimpses.length})
            </div>

            {glimpses.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <MapPin className="w-5 h-5 text-[#C9A44C]/65 mx-auto mb-2" />
                <p className="text-xs font-medium text-[#D6D0C4]">No active Glimpses</p>
                <p className="text-[11px] text-[#8C867A] mt-1 leading-relaxed">
                  Start a live Glimpse above to share your real-time position with a countdown timer.
                </p>
              </div>
            ) : (
              glimpses.map((g) => {
                const selected = selectedUserId === g.userId;
                const speedLabel = formatSpeedMph(g.speed);
                return (
                  <button
                    key={g.userId}
                    type="button"
                    onClick={() => focusSharer(g)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors flex items-start gap-2.5 ${
                      selected
                        ? 'bg-[#D4AF37]/12 border-[#D4AF37]/60'
                        : 'bg-[#0E0F12] border-[#26282F] hover:border-[#C9A44C]/40'
                    }`}
                  >
                    <Avatar src={g.avatar} name={g.name} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F3EFE6] truncate">
                          {g.name}
                          {g.userId === self.id ? ' (you)' : ''}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-[#E8C96D] shrink-0">
                          {formatRemaining(g.expiresAt, now)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#C8C2B6] truncate mt-0.5">{g.note}</p>
                      <div className="text-[10px] font-mono-tabular text-[#8C867A] mt-1 flex items-center gap-2">
                        {speedLabel && <span>{speedLabel}</span>}
                        {g.accuracy !== undefined && <span>±{Math.round(g.accuracy)}m</span>}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Privacy & Terms Footer */}
          <div className="p-3 border-t border-[#C9A44C]/18 bg-[#111318] shrink-0">
            <div className="flex items-start gap-2 text-[10.5px] text-[#8C867A] leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C9A44C] shrink-0 mt-0.5" />
              <span>
                Locations stay in memory only, expire automatically, and stop the instant you press
                Stop or close your tab. Maps powered by{' '}
                <a
                  href="https://cloud.google.com/maps-platform/terms"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#E0BE5D] hover:underline"
                >
                  Google Maps Platform
                </a>
                .
              </span>
            </div>
          </div>
        </aside>

        {/* Google Map Canvas */}
        <div className="flex-1 min-w-0 h-full min-h-[360px] bg-[#0B0C10] relative">
          {!apiKey ? (
            <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center">
              <MapPin className="w-8 h-8 text-[#C9A44C] mb-3" />
              <h3 className="font-display text-base font-semibold text-[#F3EFE6]">
                Google Maps API key not configured
              </h3>
              <p className="text-xs text-[#A8A399] mt-1.5 max-w-sm leading-relaxed">
                Set <span className="font-mono text-[#E8C96D]">VITE_GOOGLE_MAPS_API_KEY</span> to
                display the live interactive map.
              </p>
            </div>
          ) : (
            <APIProvider apiKey={apiKey}>
              <GoogleMap
                defaultCenter={initialCenter}
                defaultZoom={glimpses.length > 0 ? 13 : 11}
                mapId="DEMO_MAP_ID"
                colorScheme="DARK"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                gestureHandling="greedy"
                disableDefaultUI={false}
                streetViewControl={false}
                mapTypeControl={false}
                className="w-full h-full"
              >
                <GlimpseTrailsLayer glimpses={glimpses} />
                <CameraController
                  target={cameraTarget}
                  fitAllSeq={fitAllSeq}
                  glimpses={glimpses}
                />

                {glimpses.map((g) => (
                  <AdvancedMarker
                    key={g.userId}
                    position={{ lat: g.lat, lng: g.lng }}
                    title={`${g.name}: ${g.note}`}
                    onClick={() => setSelectedUserId(g.userId)}
                  >
                    <div className="relative flex flex-col items-center cursor-pointer group">
                      <div className="mb-1 px-2 py-0.5 rounded-md bg-[#14161B]/95 border border-[#D4AF37]/70 text-[10px] font-semibold text-[#F3EFE6] whitespace-nowrap shadow-lg">
                        {g.name} ·{' '}
                        <span className="font-mono-tabular text-[#E8C96D]">
                          {formatRemaining(g.expiresAt, now)}
                        </span>
                      </div>
                      <div
                        className="w-10 h-10 rounded-full p-0.5 shadow-xl bg-[#14161B] border-2"
                        style={{ borderColor: g.color || '#D4AF37' }}
                      >
                        <img
                          src={g.avatar}
                          alt={g.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full rounded-full object-cover"
                        />
                      </div>
                      <div
                        className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[7px] border-l-transparent border-r-transparent -mt-px"
                        style={{ borderTopColor: g.color || '#D4AF37' }}
                      />
                    </div>
                  </AdvancedMarker>
                ))}

                {selectedGlimpse && (
                  <InfoWindow
                    position={{ lat: selectedGlimpse.lat, lng: selectedGlimpse.lng }}
                    pixelOffset={[0, -56]}
                    onCloseClick={() => setSelectedUserId(null)}
                  >
                    <div className="min-w-[180px] p-1 text-[#14161B]">
                      <div className="text-xs font-bold">{selectedGlimpse.name}</div>
                      <div className="text-[11px] text-[#3F424A] mt-0.5">
                        {selectedGlimpse.note}
                      </div>
                      <div className="text-[10.5px] font-mono text-[#525660] mt-1.5 space-y-0.5">
                        <div>Expires in {formatRemaining(selectedGlimpse.expiresAt, now)}</div>
                        {formatSpeedMph(selectedGlimpse.speed) && (
                          <div>Speed: {formatSpeedMph(selectedGlimpse.speed)}</div>
                        )}
                        {selectedGlimpse.accuracy !== undefined && (
                          <div>Accuracy: ±{Math.round(selectedGlimpse.accuracy)}m</div>
                        )}
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          )}
        </div>
      </div>
    </div>
  );
};
