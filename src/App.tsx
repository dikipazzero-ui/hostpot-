import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NetPulseDevice,
  NetPulseLog,
  formatDataSize,
  formatDurasi,
  formatJamSaja,
  getAppBadgeBg,
  getAppTextColor,
} from './data/netpulseData';
import {
  fetchBridgeSnapshot,
  hasNativeBridge,
  sendBlockDeviceCommand,
} from './services/hotspotBridge';
import { NetPulseTrafficChart } from './components/NetPulseTrafficChart';
import { LockScreen } from './components/LockScreen';
import {
  ApkGuideModal,
  BridgeSettingsModal,
  DeviceDetailModal,
  PinSettingsModal,
} from './components/NetPulseModals';
import { AntiForceStopModal } from './components/AntiForceStopModal';
import { HotspotAutoStartModal } from './components/HotspotAutoStartModal';
import { ParticleField } from './components/ParticleField';
import {
  AutobotEmblem,
  DecepticonEmblem,
  EnergonArrowDown,
  EnergonArrowUp,
  FactionEmblem,
  MatrixCoreIcon,
  MechaChipIcon,
  MechaGraphIcon,
  MechaKeyIcon,
  MechaLockIcon,
  MechaLogIcon,
  MechaRadarIcon,
  MechaSearchIcon,
  MechaShieldIcon,
  MechaSparkIcon,
  MechaUnitIcon,
  TransformerFaction,
} from './components/TransformerIcons';

const STORAGE_PIN_KEY = 'netpulse_security_pin';
const STORAGE_AUTOLOCK_KEY = 'netpulse_autolock_enabled';
const STORAGE_AUTOSTART_KEY = 'netpulse_autostart_enabled';
const STORAGE_API_URL_KEY = 'netpulse_bridge_url';
const STORAGE_POLL_MS_KEY = 'netpulse_poll_interval_ms';
const STORAGE_FACTION_KEY = 'hostpot_tf_faction';
const MAX_DATA_POINTS = 26;

interface ToastItem {
  id: number;
  message: string;
  type: 'info' | 'success' | 'warning';
}

export default function App() {
  // Transformers Faction Theme State (Autobot / Decepticon)
  const [faction, setFaction] = useState<TransformerFaction>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FACTION_KEY);
      return saved === 'decepticon' ? 'decepticon' : 'autobot';
    } catch {
      return 'autobot';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-faction', faction);
  }, [faction]);

  // Security Passcode State
  const [savedPin, setSavedPin] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_PIN_KEY) || '123456';
    } catch {
      return '123456';
    }
  });
  const [autoLockEnabled, setAutoLockEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_AUTOLOCK_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [isAppLocked, setIsAppLocked] = useState<boolean>(true);

  // Real Bridge Connection State
  const isNative = hasNativeBridge();
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_API_URL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_POLL_MS_KEY));
      return saved >= 1000 ? saved : 3000;
    } catch {
      return 3000;
    }
  });
  const [bridgeConnected, setBridgeConnected] = useState<boolean>(false);
  const [bridgeError, setBridgeError] = useState<string | undefined>(undefined);
  const [isMonitoring, setIsMonitoring] = useState<boolean>(true);

  // Live Real Telemetry (starts cleanly at 0 / empty)
  const [hotspotEnabled, setHotspotEnabled] = useState<boolean>(false);
  const [ssid, setSsid] = useState<string>('-');
  const [gateway, setGateway] = useState<string>('192.168.43.1');
  const [guardEnabled, setGuardEnabled] = useState<boolean>(() =>
    Boolean(window.NetPulseNative?.isAccessibilityGuardEnabled?.())
  );
  const [autoStartEnabled, setAutoStartEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_AUTOSTART_KEY) !== 'false';
    } catch {
      return true;
    }
  });

  const [devices, setDevices] = useState<NetPulseDevice[]>([]);
  const [logs, setLogs] = useState<NetPulseLog[]>([]);
  const [liveDownMbps, setLiveDownMbps] = useState<number>(0);
  const [liveUpMbps, setLiveUpMbps] = useState<number>(0);
  const [peakDownload, setPeakDownload] = useState<number>(0);
  const [peakUpload, setPeakUpload] = useState<number>(0);
  const [totalDownloadMB, setTotalDownloadMB] = useState<number>(0);
  const [totalUploadMB, setTotalUploadMB] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Chart Series (zeroed baseline until real traffic arrives)
  const [chartLabels, setChartLabels] = useState<string[]>(() =>
    Array.from({ length: MAX_DATA_POINTS }, (_, i) =>
      formatJamSaja(new Date(Date.now() - (MAX_DATA_POINTS - 1 - i) * 2000))
    )
  );
  const [chartDownData, setChartDownData] = useState<number[]>(() =>
    Array.from({ length: MAX_DATA_POINTS }, () => 0)
  );
  const [chartUpData, setChartUpData] = useState<number[]>(() =>
    Array.from({ length: MAX_DATA_POINTS }, () => 0)
  );

  // Filters & Modals
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLogDevice, setFilterLogDevice] = useState('ALL');
  const [filterLogApp, setFilterLogApp] = useState('ALL');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [showBridgeModal, setShowBridgeModal] = useState(false);
  const [showPinSettings, setShowPinSettings] = useState(false);
  const [showApkGuide, setShowApkGuide] = useState(false);
  const [showGuardModal, setShowGuardModal] = useState(false);
  const [showAutoStartModal, setShowAutoStartModal] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(0);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'warning' = 'info') => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const handleToggleFaction = () => {
    const next: TransformerFaction = faction === 'autobot' ? 'decepticon' : 'autobot';
    setFaction(next);
    try {
      localStorage.setItem(STORAGE_FACTION_KEY, next);
    } catch {
      // ignore
    }
    showToast(
      next === 'autobot' ? 'Tema beralih ke Autobot.' : 'Tema beralih ke Decepticon.',
      'info'
    );
  };

  const lockApplication = useCallback(
    (manual = false) => {
      setIsAppLocked((prev) => {
        if (prev && !manual) return prev;
        return true;
      });
      if (manual) {
        showToast('Aplikasi dikunci dengan Passcode.', 'info');
      }
    },
    [showToast]
  );

  // Auto-Lock saat aplikasi diminimize / pindah tab
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && autoLockEnabled) {
        lockApplication(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [autoLockEnabled, lockApplication]);

  // Real data polling function (zero mock/simulation fallback)
  const pollOnce = useCallback(
    async (overrideUrl?: string, showFeedback = false) => {
      const targetUrl = overrideUrl !== undefined ? overrideUrl : apiBaseUrl;
      const snap = await fetchBridgeSnapshot(targetUrl);
      const now = new Date();
      setNowMs(now.getTime());

      setBridgeConnected(snap.connected);
      setBridgeError(snap.error);

      if (!snap.connected) {
        if (showFeedback) {
          showToast(
            snap.error
              ? `Gagal terhubung: ${snap.error}`
              : 'Isi URL Termux Bridge / server backend terlebih dahulu.',
            'warning'
          );
        }
        return;
      }

      if (showFeedback) {
        showToast(
          `Terhubung ke ${snap.source === 'native' ? 'Android Native Bridge' : 'Server Bridge'}!`,
          'success'
        );
      }

      setDevices(snap.devices);
      setLogs(snap.logs);

      if (snap.status) {
        setHotspotEnabled(Boolean(snap.status.hotspotEnabled));
        if (snap.status.ssid) setSsid(snap.status.ssid);
        if (snap.status.gateway) setGateway(snap.status.gateway);
        if (typeof snap.status.guardEnabled === 'boolean') {
          setGuardEnabled(snap.status.guardEnabled);
        }
        if (typeof snap.status.autoStartEnabled === 'boolean') {
          setAutoStartEnabled(snap.status.autoStartEnabled);
        }
      } else {
        setHotspotEnabled(snap.devices.length > 0);
      }

      const downSum =
        typeof snap.status?.downMbps === 'number'
          ? snap.status.downMbps
          : snap.devices.reduce((acc, d) => acc + (d.blocked ? 0 : d.currentDownMbps), 0);
      const upSum =
        typeof snap.status?.upMbps === 'number'
          ? snap.status.upMbps
          : snap.devices.reduce((acc, d) => acc + (d.blocked ? 0 : d.currentUpMbps), 0);

      setLiveDownMbps(+downSum.toFixed(1));
      setLiveUpMbps(+upSum.toFixed(1));

      const totalDown =
        typeof snap.status?.totalDownMB === 'number'
          ? snap.status.totalDownMB
          : snap.devices.reduce((acc, d) => acc + d.totalDownMB, 0);
      const totalUp =
        typeof snap.status?.totalUpMB === 'number'
          ? snap.status.totalUpMB
          : snap.devices.reduce((acc, d) => acc + d.totalUpMB, 0);

      setPeakDownload((p) => (downSum > p ? +downSum.toFixed(1) : p));
      setPeakUpload((p) => (upSum > p ? +upSum.toFixed(1) : p));
      setTotalDownloadMB(totalDown);
      setTotalUploadMB(totalUp);

      setChartLabels((prev) => [...prev.slice(-(MAX_DATA_POINTS - 1)), formatJamSaja(now)]);
      setChartDownData((prev) => [...prev.slice(-(MAX_DATA_POINTS - 1)), +downSum.toFixed(1)]);
      setChartUpData((prev) => [...prev.slice(-(MAX_DATA_POINTS - 1)), +upSum.toFixed(1)]);
    },
    [apiBaseUrl, showToast]
  );

  // Periodic polling only when monitoring is active & a real bridge is configured
  useEffect(() => {
    if (!isMonitoring) return;
    if (!isNative && !apiBaseUrl.trim()) return;

    pollOnce();
    const timer = setInterval(() => {
      pollOnce();
    }, pollIntervalMs);

    return () => clearInterval(timer);
  }, [isMonitoring, isNative, apiBaseUrl, pollIntervalMs, pollOnce]);

  // Derived metrics (uses real status payload speed when available)
  const activeCount = useMemo(() => devices.filter((d) => !d.blocked).length, [devices]);
  const blockedCount = useMemo(() => devices.filter((d) => d.blocked).length, [devices]);
  const currentTotalDown = useMemo(() => {
    if (liveDownMbps > 0 || devices.length === 0) return liveDownMbps;
    return +devices.reduce((acc, d) => acc + (d.blocked ? 0 : d.currentDownMbps), 0).toFixed(1);
  }, [devices, liveDownMbps]);
  const currentTotalUp = useMemo(() => {
    if (liveUpMbps > 0 || devices.length === 0) return liveUpMbps;
    return +devices.reduce((acc, d) => acc + (d.blocked ? 0 : d.currentUpMbps), 0).toFixed(1);
  }, [devices, liveUpMbps]);

  const uniqueApps = useMemo(
    () => Array.from(new Set(logs.map((l) => l.app))).filter(Boolean),
    [logs]
  );

  const filteredDevices = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return devices;
    return devices.filter(
      (dev) =>
        dev.name.toLowerCase().includes(q) ||
        dev.ip.includes(q) ||
        dev.mac.toLowerCase().includes(q) ||
        dev.currentApp.toLowerCase().includes(q)
    );
  }, [devices, searchQuery]);

  const filteredLogs = useMemo(
    () =>
      logs.filter((log) => {
        const matchDev = filterLogDevice === 'ALL' || log.deviceName === filterLogDevice;
        const matchApp = filterLogApp === 'ALL' || log.app === filterLogApp;
        return matchDev && matchApp;
      }),
    [logs, filterLogDevice, filterLogApp]
  );

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId]
  );

  const totalQuotaMB = totalDownloadMB + totalUploadMB;

  // Handlers
  const handleToggleMonitoring = () => {
    setIsMonitoring((prev) => {
      const next = !prev;
      showToast(
        next ? 'Polling pemantauan dilanjutkan.' : 'Polling pemantauan dijeda.',
        next ? 'success' : 'info'
      );
      return next;
    });
  };

  const handleToggleBlockDevice = async (device: NetPulseDevice) => {
    const willBlock = !device.blocked;
    const result = await sendBlockDeviceCommand(apiBaseUrl, device, willBlock);
    if (result.ok) {
      setDevices((prev) =>
        prev.map((d) =>
          d.id === device.id
            ? {
                ...d,
                blocked: willBlock,
                currentDownMbps: willBlock ? 0 : d.currentDownMbps,
                currentUpMbps: willBlock ? 0 : d.currentUpMbps,
              }
            : d
        )
      );
      showToast(result.message, willBlock ? 'warning' : 'success');
    } else {
      showToast(result.message, 'warning');
    }
  };

  const handleSaveBridge = (nextUrl: string, nextInterval: number) => {
    setApiBaseUrl(nextUrl);
    setPollIntervalMs(nextInterval);
    try {
      localStorage.setItem(STORAGE_API_URL_KEY, nextUrl);
      localStorage.setItem(STORAGE_POLL_MS_KEY, String(nextInterval));
    } catch {
      // ignore
    }
    if (nextUrl) {
      pollOnce(nextUrl, true);
    } else {
      setBridgeConnected(false);
      setBridgeError(undefined);
      setDevices([]);
      setLogs([]);
      setHotspotEnabled(false);
      showToast('URL Bridge dihapus.', 'info');
    }
  };

  const handleChangePin = (newPin: string) => {
    setSavedPin(newPin);
    try {
      localStorage.setItem(STORAGE_PIN_KEY, newPin);
    } catch {
      // ignore
    }
    showToast('Passcode baru berhasil disimpan!', 'success');
  };

  const handleToggleAutoLock = (enabled: boolean) => {
    setAutoLockEnabled(enabled);
    try {
      localStorage.setItem(STORAGE_AUTOLOCK_KEY, String(enabled));
    } catch {
      // ignore
    }
    showToast(enabled ? 'Auto-Lock diaktifkan.' : 'Auto-Lock dinonaktifkan.', 'info');
  };

  const handleToggleAutoStart = (enabled: boolean) => {
    setAutoStartEnabled(enabled);
    window.NetPulseNative?.setAutoStart?.(enabled);
    try {
      localStorage.setItem(STORAGE_AUTOSTART_KEY, String(enabled));
    } catch {
      // ignore
    }
    showToast(
      enabled
        ? 'Auto-Start diaktifkan untuk layanan Android.'
        : 'Auto-Start dinonaktifkan.',
      enabled ? 'success' : 'info'
    );
  };

  const handleClearLogs = () => {
    setLogs([]);
    showToast('Tampilan log dibersihkan.', 'info');
  };

  return (
    <div
      data-faction={faction}
      className="min-h-screen bg-[var(--tf-bg)] tf-hex-backdrop text-slate-100 font-sans antialiased selection:bg-cyan-500/30 selection:text-white overflow-x-hidden relative"
    >
      {/* PARTIKEL ENERGON CYBERTRONIAN DI SELURUH AKAR APLIKASI */}
      <ParticleField faction={faction} enabled />

      {/* 0. LAYAR KUNCI PASSCODE */}
      <LockScreen
        visible={isAppLocked}
        savedPin={savedPin}
        faction={faction}
        onUnlock={() => {
          setIsAppLocked(false);
          showToast('Akses dibuka.', 'success');
        }}
      />

      {/* Toast Notification Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => {
          const colorCls =
            toast.type === 'success'
              ? 'border-emerald-400/60 text-emerald-200'
              : toast.type === 'warning'
                ? 'border-rose-400/60 text-rose-200'
                : 'border-[var(--tf-secondary-border)] text-slate-100';
          return (
            <div
              key={toast.id}
              className={`tf-panel-sm pointer-events-auto flex items-center gap-2.5 px-4 py-3 text-xs sm:text-sm font-medium shadow-2xl ${colorCls}`}
            >
              <FactionEmblem faction={faction} className="w-4 h-4 text-[var(--tf-primary)] shrink-0" />
              <span>{toast.message}</span>
            </div>
          );
        })}
      </div>

      {/* 1. HEADER / NAVBAR */}
      <header className="sticky top-0 z-30 bg-[var(--tf-bg)]/85 backdrop-blur-lg tf-corner-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Logo Transformers & Info Hotspot */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
                  <div className="tf-hex w-11 h-11 tf-bg-primary-soft border border-[var(--tf-primary-border)] flex items-center justify-center glow-prime">
                    <FactionEmblem faction={faction} className="w-7 h-7 text-[var(--tf-primary)]" />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-display text-lg sm:text-xl font-bold tracking-wider text-white whitespace-nowrap">
                      HOSTPOT<span className="text-[var(--tf-secondary)]">+</span>
                    </h1>
                    <button
                      type="button"
                      onClick={() => setShowBridgeModal(true)}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition whitespace-nowrap ${
                        bridgeConnected && hotspotEnabled
                          ? 'text-emerald-300'
                          : bridgeConnected
                            ? 'text-amber-300'
                            : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span
                        className={`relative w-2 h-2 tf-diamond inline-block ${
                          bridgeConnected && hotspotEnabled && isMonitoring
                            ? 'bg-emerald-400 live-dot'
                            : bridgeConnected
                              ? 'bg-amber-400'
                              : 'bg-slate-500'
                        }`}
                      />
                      <span>
                        {bridgeConnected
                          ? hotspotEnabled
                            ? isMonitoring
                              ? 'Aktif'
                              : 'Dijeda'
                            : 'Hotspot Mati'
                          : 'Terputus'}
                      </span>
                    </button>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 font-mono mt-0.5 truncate tabular-nums">
                    SSID: <span className="text-slate-200">{ssid}</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    Gateway: <span className="text-slate-200">{gateway}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Kontrol Aksi Cepat */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFaction}
                className="tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-display font-semibold tf-bg-primary-soft text-white border border-[var(--tf-primary-border)] hover:brightness-125 cursor-pointer whitespace-nowrap"
                title="Ganti faksi tema Transformers"
              >
                {faction === 'autobot' ? (
                  <>
                    <AutobotEmblem className="w-4 h-4 text-[var(--tf-primary)]" />
                    <span>Autobot</span>
                  </>
                ) : (
                  <>
                    <DecepticonEmblem className="w-4 h-4 text-[var(--tf-primary)]" />
                    <span>Decepticon</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowGuardModal(true)}
                className={`tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                  guardEnabled
                    ? 'tf-bg-secondary-soft text-[var(--tf-secondary)]'
                    : 'bg-slate-900/80 text-slate-200 border-slate-700/80 hover:border-[var(--tf-secondary-border)]'
                }`}
              >
                <MechaShieldIcon className="w-3.5 h-3.5" />
                <span>{guardEnabled ? 'Guard Aktif' : 'Anti Force-Stop'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAutoStartModal(true)}
                className={`tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                  autoStartEnabled
                    ? 'bg-amber-500/15 text-[var(--tf-gold)] border-amber-500/40'
                    : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:border-slate-500'
                }`}
              >
                <MechaSparkIcon className="w-3.5 h-3.5" />
                <span>{autoStartEnabled ? 'Auto-Start ON' : 'Auto-Start OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPinSettings(true)}
                className="tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900/80 text-slate-200 border border-slate-700/80 hover:border-[var(--tf-secondary-border)] cursor-pointer whitespace-nowrap"
              >
                <MechaKeyIcon className="w-3.5 h-3.5 text-[var(--tf-gold)]" />
                <span>Ubah PIN</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMonitoring}
                className="tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer whitespace-nowrap"
              >
                <span>{isMonitoring ? 'Jeda' : 'Lanjut'}</span>
              </button>

              <button
                type="button"
                onClick={() => lockApplication(true)}
                className="tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/35 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
              >
                <MechaLockIcon className="w-3.5 h-3.5" />
                <span>Kunci</span>
              </button>

              <button
                type="button"
                onClick={() => setShowApkGuide(true)}
                className="tf-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-display font-semibold tf-bg-secondary-soft text-[var(--tf-secondary)] border hover:brightness-125 cursor-pointer whitespace-nowrap"
              >
                <MechaChipIcon className="w-3.5 h-3.5" />
                <span>Build APK &amp; Termux</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. MAIN DASHBOARD CONTAINER */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Banner jika belum terhubung ke Android Bridge / Termux Server */}
        {!bridgeConnected && (
          <div className="tf-panel tf-scan-bar p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="tf-hex w-10 h-10 bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
                <MechaRadarIcon className="w-5 h-5 text-[var(--tf-gold)]" />
              </div>
              <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                <strong className="font-display text-[var(--tf-gold)]">
                  Menunggu sumber data hotspot asli.
                </strong>{' '}
                Hubungkan aplikasi ke{' '}
                <code className="font-mono text-[var(--tf-secondary)]">termux-bridge/server.js</code>{' '}
                atau jalankan sebagai APK Android dengan{' '}
                <code className="font-mono text-[var(--tf-secondary)]">window.NetPulseNative</code>.
                {bridgeError && (
                  <span className="block font-mono text-xs text-rose-300 mt-1">{bridgeError}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowBridgeModal(true)}
                className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-gold)] text-slate-950 hover:brightness-110 cursor-pointer whitespace-nowrap"
              >
                Atur Koneksi
              </button>
              <button
                type="button"
                onClick={() => setShowApkGuide(true)}
                className="tf-btn px-4 py-2 text-xs font-semibold bg-slate-900/90 hover:bg-slate-800 text-slate-100 border border-slate-700 cursor-pointer whitespace-nowrap"
              >
                Panduan Setup
              </button>
            </div>
          </div>
        )}

        {/* KARTU RINGKASAN METRIK (4 PARTISI ARMOR) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="tf-panel tf-panel-hover p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Perangkat Tertaut</p>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-white tabular-nums">
                    {activeCount}
                  </h2>
                  {blockedCount > 0 && (
                    <span className="text-xs text-rose-400 font-medium tabular-nums">
                      ({blockedCount} diblokir)
                    </span>
                  )}
                </div>
              </div>
              <div className="tf-hex w-11 h-11 tf-bg-primary-soft border flex items-center justify-center text-[var(--tf-primary)] shrink-0">
                <MechaRadarIcon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-3">
              {bridgeConnected ? 'Data ARP / DHCP asli' : 'Menunggu bridge aktif'}
            </p>
          </div>

          <div className="tf-panel tf-panel-hover p-4 sm:p-5 glow-cyan">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Download Saat Ini</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-[var(--tf-secondary)] tabular-nums">
                    {currentTotalDown.toFixed(1)}
                  </h2>
                  <span className="text-xs sm:text-sm font-mono text-slate-400">Mbps</span>
                </div>
              </div>
              <div className="tf-hex w-11 h-11 tf-bg-secondary-soft border flex items-center justify-center text-[var(--tf-secondary)] shrink-0">
                <EnergonArrowDown className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs tabular-nums">
              <span className="text-slate-400">
                Puncak: <span className="text-slate-200 font-mono">{peakDownload.toFixed(1)}M</span>
              </span>
              <span className="text-[var(--tf-secondary)] font-mono">
                {(currentTotalDown / 8).toFixed(2)} MB/s
              </span>
            </div>
          </div>

          <div className="tf-panel tf-panel-hover p-4 sm:p-5 glow-emerald">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Upload Saat Ini</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-[var(--tf-gold)] tabular-nums">
                    {currentTotalUp.toFixed(1)}
                  </h2>
                  <span className="text-xs sm:text-sm font-mono text-slate-400">Mbps</span>
                </div>
              </div>
              <div className="tf-hex w-11 h-11 bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-[var(--tf-gold)] shrink-0">
                <EnergonArrowUp className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs tabular-nums">
              <span className="text-slate-400">
                Puncak: <span className="text-slate-200 font-mono">{peakUpload.toFixed(1)}M</span>
              </span>
              <span className="text-[var(--tf-gold)] font-mono">
                {Math.round((currentTotalUp / 8) * 1024)} KB/s
              </span>
            </div>
          </div>

          <div className="tf-panel tf-panel-hover p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Total Kuota Hari Ini</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-white tabular-nums">
                    {totalQuotaMB >= 1024 ? (totalQuotaMB / 1024).toFixed(2) : totalQuotaMB.toFixed(0)}
                  </h2>
                  <span className="text-xs sm:text-sm font-mono text-slate-400">
                    {totalQuotaMB >= 1024 ? 'GB' : 'MB'}
                  </span>
                </div>
              </div>
              <div className="tf-hex w-11 h-11 tf-bg-primary-soft border flex items-center justify-center text-[var(--tf-primary)] shrink-0">
                <MatrixCoreIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs text-slate-300 font-mono tabular-nums">
              <span>↓ {formatDataSize(totalDownloadMB)}</span>
              <span>↑ {formatDataSize(totalUploadMB)}</span>
            </div>
          </div>
        </section>

        {/* GRAFIK ARUS DATA INTERNET REAL-TIME */}
        <section className="tf-panel p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-3">
              <div className="tf-hex w-9 h-9 tf-bg-secondary-soft border flex items-center justify-center text-[var(--tf-secondary)] shrink-0">
                <MechaGraphIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Monitor Arus Data Internet
                </h2>
                <p className="text-xs text-slate-400">
                  Arus data nyata dari Android Native Bridge atau Termux Server (Mbps)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <div className="flex items-center gap-1.5">
                <span className="tf-diamond w-2.5 h-2.5 bg-[var(--tf-chart-down)] inline-block" />
                <span className="text-slate-200">Download (Mbps)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="tf-diamond w-2.5 h-2.5 bg-[var(--tf-chart-up)] inline-block" />
                <span className="text-slate-200">Upload (Mbps)</span>
              </div>
            </div>
          </div>

          <NetPulseTrafficChart
            labels={chartLabels}
            downData={chartDownData}
            upData={chartUpData}
            faction={faction}
            maxDataPoints={MAX_DATA_POINTS}
          />
        </section>

        {/* DAFTAR PERANGKAT TERTAUT */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="tf-hex w-9 h-9 tf-bg-primary-soft border flex items-center justify-center text-[var(--tf-primary)] shrink-0">
                <FactionEmblem faction={faction} className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Perangkat Tertaut &amp; Aplikasi Aktif
                </h2>
                <p className="text-xs text-slate-400">
                  Data nyata dari tabel ARP/DHCP &amp; inspeksi DNS/SNI perangkat hotspot
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-64">
              <MechaSearchIcon className="w-4 h-4 text-[var(--tf-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari perangkat, IP, atau aplikasi..."
                className="tf-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredDevices.length === 0 ? (
              <div className="col-span-full tf-panel p-10 text-center flex flex-col items-center gap-3">
                <div className="tf-hex w-14 h-14 tf-bg-primary-soft border flex items-center justify-center opacity-85">
                  <FactionEmblem faction={faction} className="w-8 h-8 text-[var(--tf-primary)]" />
                </div>
                <p className="font-display text-slate-100 text-sm sm:text-base font-semibold">
                  {bridgeConnected
                    ? searchQuery
                      ? `Tidak ada perangkat yang cocok dengan "${searchQuery}".`
                      : hotspotEnabled
                        ? 'Hotspot aktif — belum ada klien terbaca dari tabel ARP.'
                        : 'Belum ada perangkat lain yang tertaut ke hotspot.'
                    : 'Belum ada perangkat terdeteksi — Bridge belum terhubung.'}
                </p>
                <p className="text-xs text-slate-400 max-w-md">
                  {bridgeConnected
                    ? hotspotEnabled
                      ? 'Pada Android 10–15 non-root, sistem membatasi pembacaan IP/MAC & DNS klien hotspot. Arus data & status hotspot tetap terpantau real-time di atas. Untuk daftar klien & aplikasi lengkap, hubungkan Termux Bridge (root).'
                      : 'Daftar akan terisi otomatis begitu ada HP atau laptop yang menyambung ke hotspot Anda.'
                    : 'Klik Atur Koneksi untuk menghubungkan server Termux atau jalankan aplikasi sebagai APK Android.'}
                </p>
              </div>
            ) : (
              filteredDevices.map((dev) => {
                const duration = formatDurasi(dev.connectedTimestamp, nowMs);
                const textColor = getAppTextColor(dev.currentApp);
                const badgeBg = getAppBadgeBg(dev.currentApp);

                return (
                  <div
                    key={dev.id}
                    className={`tf-panel tf-panel-hover p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                      dev.blocked ? 'opacity-75 border-rose-500/40' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="tf-hex w-11 h-11 bg-slate-900/90 border border-[var(--tf-secondary-border)] flex items-center justify-center text-[var(--tf-secondary)] shrink-0">
                            <MechaUnitIcon type={dev.type} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display font-bold text-white text-sm sm:text-base leading-tight truncate">
                              {dev.name}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate tabular-nums">
                              {dev.ip} · {dev.mac}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            dev.blocked ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {dev.blocked ? 'Diblokir' : 'Aktif'}
                        </span>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                        <span>
                          Tertaut:{' '}
                          <span className="text-slate-200 font-mono tabular-nums">
                            {dev.connectedAtText}
                          </span>
                        </span>
                        <span className="font-mono text-[var(--tf-secondary)] tabular-nums">
                          {duration}
                        </span>
                      </div>

                      <div
                        className={`tf-panel-sm mt-3 p-3 ${
                          dev.blocked ? 'border-rose-500/30' : badgeBg
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-medium text-slate-300">
                            Aplikasi dibuka
                          </span>
                          <span
                            className={`text-xs font-mono font-bold tabular-nums ${
                              dev.blocked ? 'text-slate-500' : 'text-[var(--tf-secondary)]'
                            }`}
                          >
                            ↓ {dev.currentDownMbps.toFixed(1)} Mbps
                          </span>
                        </div>
                        {dev.blocked ? (
                          <>
                            <p className="text-xs font-semibold text-rose-400">
                              Koneksi internet diputus
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Paket data diblokir oleh firewall hotspot.
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-display font-bold text-white text-sm flex items-center gap-2">
                              <span className={`tf-diamond w-2 h-2 bg-current ${textColor}`} />
                              <span>{dev.currentApp}</span>
                            </p>
                            <p className="text-xs text-slate-200 mt-1">{dev.currentDesc}</p>
                            <p className="text-[11px] font-mono text-slate-400 mt-1 truncate">
                              Host: {dev.currentDomain}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-700/60 flex items-center justify-between gap-2">
                      <div className="text-[11px] font-mono tabular-nums">
                        <span className="text-slate-400 block">Kuota sesi</span>
                        <span className="text-[var(--tf-secondary)]">
                          ↓ {formatDataSize(dev.totalDownMB)}
                        </span>
                        <span className="text-slate-600 mx-1.5">/</span>
                        <span className="text-[var(--tf-gold)]">
                          ↑ {formatDataSize(dev.totalUpMB)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDeviceId(dev.id)}
                          className="tf-btn px-3 py-1.5 text-xs font-semibold bg-slate-900/90 hover:bg-slate-800 text-slate-100 border border-slate-700 cursor-pointer"
                        >
                          Riwayat
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBlockDevice(dev)}
                          className={`tf-btn px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                            dev.blocked
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/40 hover:bg-rose-500/25'
                          }`}
                        >
                          {dev.blocked ? 'Buka' : 'Blokir'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* LOG AKTIVITAS & RIWAYAT APLIKASI */}
        <section className="tf-panel p-4 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="tf-hex w-9 h-9 bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-[var(--tf-gold)] shrink-0">
                <MechaLogIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Log Aktivitas &amp; Riwayat Aplikasi
                </h2>
                <p className="text-xs text-slate-400">
                  Catatan DNS dan domain nyata yang diterima dari Termux atau Android Native Bridge
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterLogDevice}
                onChange={(e) => setFilterLogDevice(e.target.value)}
                className="tf-input px-3 py-2 text-xs text-slate-100 focus:outline-none"
              >
                <option value="ALL">Semua Perangkat ({devices.length})</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={filterLogApp}
                onChange={(e) => setFilterLogApp(e.target.value)}
                className="tf-input px-3 py-2 text-xs text-slate-100 focus:outline-none"
              >
                <option value="ALL">Semua Aplikasi</option>
                {uniqueApps.map((app) => (
                  <option key={app} value={app}>
                    {app}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleClearLogs}
                className="tf-btn px-3 py-2 text-xs font-semibold bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer"
              >
                Bersihkan
              </button>
            </div>
          </div>

          <div className="tf-panel-sm overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-700/70 text-xs text-slate-300 bg-slate-950/60">
                  <th className="py-3 px-4 font-display font-semibold">Waktu (WIB)</th>
                  <th className="py-3 px-4 font-display font-semibold">Perangkat</th>
                  <th className="py-3 px-4 font-display font-semibold">Aplikasi</th>
                  <th className="py-3 px-4 font-display font-semibold">Aktivitas &amp; Domain</th>
                  <th className="py-3 px-4 font-display font-semibold text-right">Arus Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                      Belum ada log aktivitas DNS/aplikasi dari perangkat tertaut.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.slice(0, 30).map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.03] transition">
                      <td className="py-3 px-4 font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-4 font-display font-semibold text-white whitespace-nowrap">
                        {log.deviceName}
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${getAppTextColor(log.app)}`}>
                        {log.app}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-100 text-xs font-medium">{log.desc}</div>
                        <div className="text-[11px] font-mono text-slate-400">{log.domain}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[var(--tf-secondary)] whitespace-nowrap tabular-nums">
                        {log.speed}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* MODALS */}
      <DeviceDetailModal device={selectedDevice} onClose={() => setSelectedDeviceId(null)} />

      <BridgeSettingsModal
        open={showBridgeModal}
        apiUrl={apiBaseUrl}
        pollIntervalMs={pollIntervalMs}
        connected={bridgeConnected}
        hasNative={isNative}
        lastError={bridgeError}
        onClose={() => setShowBridgeModal(false)}
        onSave={handleSaveBridge}
        onTestNow={(url) => pollOnce(url, true)}
      />

      <PinSettingsModal
        open={showPinSettings}
        savedPin={savedPin}
        autoLockEnabled={autoLockEnabled}
        onClose={() => setShowPinSettings(false)}
        onChangePin={handleChangePin}
        onToggleAutoLock={handleToggleAutoLock}
        onNotify={showToast}
      />

      <ApkGuideModal
        open={showApkGuide}
        onClose={() => setShowApkGuide(false)}
        onNotify={showToast}
      />

      <AntiForceStopModal
        open={showGuardModal}
        guardEnabled={guardEnabled}
        onClose={() => setShowGuardModal(false)}
        onNotify={showToast}
      />

      <HotspotAutoStartModal
        open={showAutoStartModal}
        hotspotEnabled={hotspotEnabled}
        autoStartEnabled={autoStartEnabled}
        bridgeConnected={bridgeConnected}
        onClose={() => setShowAutoStartModal(false)}
        onToggleAutoStart={handleToggleAutoStart}
        onNotify={showToast}
      />
    </div>
  );
}
