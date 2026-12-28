import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NetPulseDevice,
  NetPulseLog,
  formatBytesExact,
  formatDataSize,
  formatDurasi,
  formatJamSaja,
  formatSpeedSmart,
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
  CustomDeviceLabel,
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
const STORAGE_FACTION_KEY = 'hostpot_tf_faction';
const STORAGE_DEVICE_LABELS_KEY = 'hostpot_device_labels';
const POLL_INTERVAL_MS = 3000;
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

  // Native Android Bridge State
  const isNative = hasNativeBridge();
  const [bridgeConnected, setBridgeConnected] = useState<boolean>(false);
  const [bridgeError, setBridgeError] = useState<string | undefined>(undefined);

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
  const [isScanning, setIsScanning] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [showPinSettings, setShowPinSettings] = useState(false);
  const [showApkGuide, setShowApkGuide] = useState(false);
  const [showGuardModal, setShowGuardModal] = useState(false);
  const [showAutoStartModal, setShowAutoStartModal] = useState(false);
  const [customLabels, setCustomLabels] = useState<Record<string, CustomDeviceLabel>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_DEVICE_LABELS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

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

  // Real native data polling function (zero mock/simulation fallback)
  const pollOnce = useCallback(async () => {
    const snap = await fetchBridgeSnapshot('');
    const now = new Date();
    setNowMs(now.getTime());

    setBridgeConnected(snap.connected);
    setBridgeError(snap.error);

    if (!snap.connected) {
      return;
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
        if (typeof snap.status.scanning === 'boolean') {
          setIsScanning(snap.status.scanning);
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
  }, []);

  // Pemantauan otomatis berjalan terus-menerus tanpa jeda selama hotspot aktif
  useEffect(() => {
    if (!isNative) return;

    pollOnce();
    const timer = setInterval(() => {
      pollOnce();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [isNative, pollOnce]);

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

  const getDeviceKey = (dev: NetPulseDevice) => (dev.mac && dev.mac !== '-' ? dev.mac : dev.ip);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return devices;
    return devices.filter((dev) => {
      const label = customLabels[getDeviceKey(dev)];
      return (
        dev.name.toLowerCase().includes(q) ||
        dev.ip.includes(q) ||
        dev.mac.toLowerCase().includes(q) ||
        (dev.brand || '').toLowerCase().includes(q) ||
        (dev.vendor || '').toLowerCase().includes(q) ||
        (dev.fingerprint || '').toLowerCase().includes(q) ||
        (label?.name || '').toLowerCase().includes(q) ||
        (label?.brand || '').toLowerCase().includes(q)
      );
    });
  }, [devices, searchQuery, customLabels]);

  const handleSaveCustomLabel = (deviceKey: string, label: CustomDeviceLabel | null) => {
    setCustomLabels((prev) => {
      const next = { ...prev };
      if (label) next[deviceKey] = label;
      else delete next[deviceKey];
      try {
        localStorage.setItem(STORAGE_DEVICE_LABELS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    showToast(label ? 'Nama & merek perangkat disimpan.' : 'Label perangkat direset.', 'success');
  };

  const filteredLogs = useMemo(
    () =>
      logs.filter((log) => filterLogDevice === 'ALL' || log.deviceName === filterLogDevice),
    [logs, filterLogDevice]
  );

  const handleManualScan = () => {
    if (window.NetPulseNative?.triggerScan) {
      setIsScanning(true);
      window.NetPulseNative.triggerScan();
      showToast('Memindai perangkat di jaringan hotspot...', 'info');
      setTimeout(() => pollOnce(), 2200);
      setTimeout(() => pollOnce(), 4800);
    } else {
      showToast('Fitur pindai langsung aktif saat dibuka dari APK Android.', 'warning');
    }
  };

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId]
  );

  const totalQuotaMB = totalDownloadMB + totalUploadMB;

  // Handlers
  const handleToggleBlockDevice = async (device: NetPulseDevice) => {
    const willBlock = !device.blocked;
    const result = await sendBlockDeviceCommand('', device, willBlock);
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
                  <div className="tf-hex w-11 h-11 bg-black border border-[var(--tf-primary-border)] flex items-center justify-center overflow-hidden glow-prime">
                    <img
                      src="/assets/app-icon.png"
                      alt="HOSTPOT+"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-display text-lg sm:text-xl font-bold tracking-wider text-white whitespace-nowrap">
                      HOSTPOT<span className="text-[var(--tf-secondary)]">+</span>
                    </h1>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                        bridgeConnected && hotspotEnabled
                          ? 'text-emerald-300'
                          : bridgeConnected
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      <span
                        className={`relative w-2 h-2 tf-diamond inline-block ${
                          bridgeConnected && hotspotEnabled
                            ? 'bg-emerald-400 live-dot'
                            : bridgeConnected
                              ? 'bg-amber-400'
                              : 'bg-slate-500'
                        }`}
                      />
                      <span>
                        {bridgeConnected
                          ? hotspotEnabled
                            ? 'Aktif'
                            : 'Hotspot Mati'
                          : 'Siaga'}
                      </span>
                    </span>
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
                <span>Panduan APK</span>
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
                  Menunggu perangkat Android.
                </strong>{' '}
                Pasang APK <strong className="text-white">HOSTPOT+</strong> langsung di HP Android Anda — berjalan otomatis tanpa Termux dan tanpa jeda setiap kali hotspot dinyalakan.
                {bridgeError && (
                  <span className="block font-mono text-xs text-rose-300 mt-1">{bridgeError}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowApkGuide(true)}
                className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-gold)] text-slate-950 hover:brightness-110 cursor-pointer whitespace-nowrap"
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
              {bridgeConnected
                ? isScanning
                  ? 'Memindai perangkat hotspot...'
                  : hotspotEnabled
                    ? 'Hotspot aktif · pemindai otomatis'
                    : 'Hotspot sedang nonaktif'
                : 'Menunggu bridge aktif'}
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
                <p className="text-xs sm:text-sm font-medium text-slate-400">Total Data Dipakai</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-white tabular-nums">
                    {formatDataSize(totalQuotaMB)}
                  </h2>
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
                  Perangkat Tertaut Hotspot
                </h2>
                <p className="text-xs text-slate-400">
                  Menampilkan waktu tertaut, durasi, dan pemakaian data (KB / MB / GB)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <MechaSearchIcon className="w-4 h-4 text-[var(--tf-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari perangkat / merek / IP..."
                  className="tf-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none transition"
                />
              </div>
              <button
                type="button"
                onClick={handleManualScan}
                className="tf-btn px-3.5 py-2 text-xs font-display font-semibold tf-bg-secondary-soft text-[var(--tf-secondary)] border hover:brightness-125 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isScanning ? 'Memindai...' : 'Pindai Ulang'}
              </button>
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
                        ? isScanning
                          ? 'Sedang memindai perangkat di jaringan hotspot...'
                          : 'Hotspot aktif — belum ada perangkat terdeteksi.'
                        : 'Hotspot belum aktif.'
                    : 'Belum ada perangkat terdeteksi — Bridge belum terhubung.'}
                </p>
                <p className="text-xs text-slate-400 max-w-md">
                  {bridgeConnected
                    ? hotspotEnabled
                      ? 'Pastikan layar perangkat yang menumpang hotspot menyala, lalu tekan Pindai Ulang. Sistem memindai seluruh IP hotspot secara otomatis.'
                      : 'Nyalakan hotspot HP Anda; daftar perangkat, merek, waktu tertaut, dan pemakaian data KB/MB/GB akan muncul otomatis.'
                    : 'Buka aplikasi HOSTPOT+ dari APK Android langsung di perangkat yang menyalakan hotspot (tanpa Termux).'}
                </p>
                {bridgeConnected && hotspotEnabled && (
                  <button
                    type="button"
                    onClick={handleManualScan}
                    className="tf-btn mt-1 px-4 py-2 text-xs font-display font-bold bg-[var(--tf-secondary)] text-slate-950 hover:brightness-110 cursor-pointer"
                  >
                    {isScanning ? 'Memindai...' : 'Pindai Sekarang'}
                  </button>
                )}
              </div>
            ) : (
              filteredDevices.map((dev) => {
                const duration = formatDurasi(dev.connectedTimestamp, nowMs);
                const devKey = getDeviceKey(dev);
                const customLabel = customLabels[devKey];
                const shownName = customLabel?.name || dev.name;
                const shownBrand =
                  customLabel?.brand || dev.brand || dev.fingerprint || dev.vendor || '';
                const downBytes = dev.totalDownBytes ?? Math.round(dev.totalDownMB * 1024 * 1024);
                const upBytes = dev.totalUpBytes ?? Math.round(dev.totalUpMB * 1024 * 1024);
                const totalBytes = downBytes + upBytes;
                const deviceTotalMB = dev.totalDownMB + dev.totalUpMB;
                const downPct = totalBytes > 0 ? Math.round((downBytes / totalBytes) * 100) : 0;
                const upPct = totalBytes > 0 ? 100 - downPct : 0;
                const sharePct =
                  totalQuotaMB > 0
                    ? Math.min(100, Math.round((deviceTotalMB / totalQuotaMB) * 100))
                    : 0;
                const avgKBps = dev.avgKBps ?? 0;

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
                              {shownName}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate tabular-nums">
                              {dev.ip}
                              {dev.mac && dev.mac !== '-' ? ` · ${dev.mac}` : ''}
                            </p>
                            <p className="text-[11px] text-[var(--tf-gold)] mt-0.5 truncate">
                              {shownBrand || 'Ketuk Detail untuk beri merek'}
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

                      <div className="tf-panel-sm mt-3.5 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <span className="text-[11px] text-slate-400 block">
                              Data dipakai
                            </span>
                            <span className="font-display text-xl font-bold text-[var(--tf-secondary)] tabular-nums">
                              {formatDataSize(deviceTotalMB)}
                            </span>
                            <span className="block text-[10px] font-mono text-slate-400 tabular-nums">
                              {formatBytesExact(totalBytes)} · {sharePct}% hotspot
                            </span>
                          </div>
                          <div className="text-right text-[11px] font-mono tabular-nums space-y-0.5">
                            <div className="text-slate-200">
                              ↓ {formatBytesExact(downBytes)}{' '}
                              <span className="text-slate-500">({downPct}%)</span>
                            </div>
                            <div className="text-[var(--tf-gold)]">
                              ↑ {formatBytesExact(upBytes)}{' '}
                              <span className="text-slate-500">({upPct}%)</span>
                            </div>
                          </div>
                        </div>

                        <div className="h-1 w-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[var(--tf-secondary)] transition-all duration-300"
                            style={{ width: `${sharePct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                          <span>Rata-rata: {avgKBps.toFixed(1)} KB/d</span>
                          <span>Puncak: {formatSpeedSmart(dev.peakDownMbps ?? dev.currentDownMbps)}</span>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-700/60 space-y-1 text-xs text-slate-400">
                        <div className="flex items-center justify-between gap-2">
                          <span>Tanggal &amp; waktu tertaut</span>
                          <span className="text-slate-100 font-mono text-[11px] tabular-nums">
                            {dev.connectedAtText}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>Durasi tersambung</span>
                          <span className="text-emerald-400 font-mono text-[11px] tabular-nums">
                            {duration}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-700/60 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {dev.blocked
                          ? 'Akses diputus'
                          : `↓ ${formatSpeedSmart(dev.currentDownMbps)}`}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDeviceId(dev.id)}
                          className="tf-btn px-3 py-1.5 text-xs font-semibold bg-slate-900/90 hover:bg-slate-800 text-slate-100 border border-slate-700 cursor-pointer"
                        >
                          Detail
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
                  Riwayat Koneksi Hotspot
                </h2>
                <p className="text-xs text-slate-400">
                  Catatan waktu perangkat tersambung, terputus, dan total pemakaian data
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
                  <th className="py-3 px-4 font-display font-semibold">Tanggal &amp; Waktu (WIB)</th>
                  <th className="py-3 px-4 font-display font-semibold">Perangkat</th>
                  <th className="py-3 px-4 font-display font-semibold">Status</th>
                  <th className="py-3 px-4 font-display font-semibold">Keterangan</th>
                  <th className="py-3 px-4 font-display font-semibold text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                      Belum ada riwayat koneksi perangkat hotspot.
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
                      <td
                        className={`py-3 px-4 font-semibold whitespace-nowrap ${
                          log.app.toLowerCase().includes('terputus')
                            ? 'text-rose-400'
                            : log.app.toLowerCase().includes('tersambung')
                              ? 'text-emerald-400'
                              : 'text-[var(--tf-secondary)]'
                        }`}
                      >
                        {log.app}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-100 text-xs font-medium">{log.desc}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[var(--tf-gold)] whitespace-nowrap tabular-nums">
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
      <DeviceDetailModal
        device={selectedDevice}
        totalHotspotMB={totalQuotaMB}
        customLabel={selectedDevice ? customLabels[getDeviceKey(selectedDevice)] : undefined}
        onSaveLabel={handleSaveCustomLabel}
        onClose={() => setSelectedDeviceId(null)}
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
