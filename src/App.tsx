import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NetPulseDevice,
  NetPulseDeviceType,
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

const STORAGE_PIN_KEY = 'netpulse_security_pin';
const STORAGE_AUTOLOCK_KEY = 'netpulse_autolock_enabled';
const STORAGE_AUTOSTART_KEY = 'netpulse_autostart_enabled';
const STORAGE_API_URL_KEY = 'netpulse_bridge_url';
const STORAGE_POLL_MS_KEY = 'netpulse_poll_interval_ms';
const MAX_DATA_POINTS = 26;

interface ToastItem {
  id: number;
  message: string;
  type: 'info' | 'success' | 'warning';
}

function getDeviceTypeSvg(type: NetPulseDeviceType) {
  if (type === 'laptop') {
    return (
      <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
        />
      </svg>
    );
  }
  if (type === 'iphone') {
    return (
      <svg className="w-5 h-5 text-slate-200" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
        />
      </svg>
    );
  }
  return (
    <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 18h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"
      />
    </svg>
  );
}

export default function App() {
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

  // Derived metrics
  const activeCount = useMemo(() => devices.filter((d) => !d.blocked).length, [devices]);
  const blockedCount = useMemo(() => devices.filter((d) => d.blocked).length, [devices]);
  const currentTotalDown = useMemo(
    () => +devices.reduce((acc, d) => acc + (d.blocked ? 0 : d.currentDownMbps), 0).toFixed(1),
    [devices]
  );
  const currentTotalUp = useMemo(
    () => +devices.reduce((acc, d) => acc + (d.blocked ? 0 : d.currentUpMbps), 0).toFixed(1),
    [devices]
  );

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
    <div className="min-h-screen bg-cyber-bg text-slate-200 font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-200 overflow-x-hidden">
      {/* 0. LAYAR KUNCI PASSCODE */}
      <LockScreen
        visible={isAppLocked}
        savedPin={savedPin}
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
              ? 'bg-slate-900 border-emerald-500/50 text-emerald-300'
              : toast.type === 'warning'
                ? 'bg-slate-900 border-rose-500/50 text-rose-300'
                : 'bg-slate-900 border-cyan-500/50 text-cyan-300';
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs sm:text-sm ${colorCls} transition-all duration-300`}
            >
              <span>{toast.message}</span>
            </div>
          );
        })}
      </div>

      {/* 1. HEADER / NAVBAR */}
      <header className="sticky top-0 z-30 bg-cyber-bg/90 backdrop-blur-md border-b border-cyber-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Logo & Status Hotspot + Guard */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 shrink-0">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                    />
                  </svg>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                      NetPulse <span className="text-cyan-400">Hotspot</span>
                    </h1>
                    <button
                      type="button"
                      onClick={() => setShowBridgeModal(true)}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                        bridgeConnected && hotspotEnabled
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                          : bridgeConnected
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      <span
                        className={`relative w-2 h-2 rounded-full ${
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
                              ? 'LIVE'
                              : 'DIJEDA'
                            : 'HOTSPOT OFF'
                          : 'TERPUTUS'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGuardModal(true)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                        guardEnabled
                          ? 'bg-purple-500/15 text-purple-300 border-purple-500/35'
                          : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                        />
                      </svg>
                      <span>{guardEnabled ? 'Guard Aktif' : 'Guard Siap'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAutoStartModal(true)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                        autoStartEnabled
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span>{autoStartEnabled ? 'Auto-Start ON' : 'Auto-Start OFF'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 font-mono mt-0.5">
                    SSID: <span className="text-slate-300">{ssid}</span> • Gateway:{' '}
                    <span className="text-slate-300">{gateway}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Kontrol Aksi Cepat */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => lockApplication(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 transition cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
                <span>Kunci</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPinSettings(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition cursor-pointer"
              >
                <svg className="w-3.5 h-3.5 text-amber-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
                  />
                </svg>
                <span>Ubah PIN</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMonitoring}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition cursor-pointer"
              >
                <span>{isMonitoring ? 'Pause' : 'Lanjut'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBridgeModal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition cursor-pointer"
              >
                <span>Koneksi Bridge</span>
              </button>

              <button
                type="button"
                onClick={() => setShowApkGuide(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600/30 to-cyan-600/30 text-cyan-200 border border-cyan-500/40 hover:border-cyan-400 transition cursor-pointer"
              >
                <span>Build APK &amp; Termux</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. MAIN DASHBOARD CONTAINER */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Banner jika belum terhubung ke Android Bridge / Termux Server */}
        {!bridgeConnected && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-amber-100 leading-relaxed">
              <strong className="text-amber-300">Menunggu sumber data hotspot asli.</strong> Seluruh simulasi telah dihapus. Hubungkan aplikasi ke{' '}
              <code className="font-mono text-amber-200">termux-bridge/server.js</code> atau kompilasi menjadi APK Android dengan <code className="font-mono text-amber-200">window.NetPulseNative</code>.
              {bridgeError && (
                <span className="block font-mono text-[11px] text-rose-300 mt-1">{bridgeError}</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowBridgeModal(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer whitespace-nowrap"
              >
                Atur Koneksi
              </button>
              <button
                type="button"
                onClick={() => setShowApkGuide(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer whitespace-nowrap"
              >
                Panduan Setup
              </button>
            </div>
          </div>
        )}

        {/* KARTU RINGKASAN METRIK (4 CARDS) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-cyber-card border border-cyber-border rounded-2xl p-4 sm:p-5 relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Perangkat Tertaut</p>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-mono text-white">{activeCount}</h2>
                  {blockedCount > 0 && (
                    <span className="text-xs text-rose-400 font-medium">({blockedCount} diblokir)</span>
                  )}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
                  />
                </svg>
              </div>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-3 flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${bridgeConnected ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              <span>{bridgeConnected ? 'Data ARP / DHCP Asli' : 'Menunggu Bridge'}</span>
            </p>
          </div>

          <div className="bg-cyber-card border border-cyber-border rounded-2xl p-4 sm:p-5 relative overflow-hidden glow-cyan">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Download Saat Ini</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-mono text-cyan-400">
                    {currentTotalDown.toFixed(1)}
                  </h2>
                  <span className="text-xs sm:text-sm font-mono text-slate-400">Mbps</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs">
              <span className="text-slate-500">
                Puncak: <span className="text-slate-300 font-mono">{peakDownload.toFixed(1)} Mbps</span>
              </span>
              <span className="text-cyan-400/80 font-mono">
                {(currentTotalDown / 8).toFixed(2)} MB/s
              </span>
            </div>
          </div>

          <div className="bg-cyber-card border border-cyber-border rounded-2xl p-4 sm:p-5 relative overflow-hidden glow-emerald">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Upload Saat Ini</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400">
                    {currentTotalUp.toFixed(1)}
                  </h2>
                  <span className="text-xs sm:text-sm font-mono text-slate-400">Mbps</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
                </svg>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs">
              <span className="text-slate-500">
                Puncak: <span className="text-slate-300 font-mono">{peakUpload.toFixed(1)} Mbps</span>
              </span>
              <span className="text-emerald-400/80 font-mono">
                {Math.round((currentTotalUp / 8) * 1024)} KB/s
              </span>
            </div>
          </div>

          <div className="bg-cyber-card border border-cyber-border rounded-2xl p-4 sm:p-5 relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs sm:text-sm font-medium text-slate-400">Total Kuota Hari Ini</p>
                <div className="flex items-baseline gap-1.5 mt-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold font-mono text-amber-400">
                    {totalQuotaMB >= 1024 ? (totalQuotaMB / 1024).toFixed(2) : totalQuotaMB.toFixed(0)}
                  </h2>
                  <span className="text-xs sm:text-sm font-mono text-slate-400">
                    {totalQuotaMB >= 1024 ? 'GB' : 'MB'}
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"
                  />
                </svg>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs text-slate-400 font-mono">
              <span>
                ↓ <span className="text-slate-200">{formatDataSize(totalDownloadMB)}</span>
              </span>
              <span>
                ↑ <span className="text-slate-200">{formatDataSize(totalUploadMB)}</span>
              </span>
            </div>
          </div>
        </section>

        {/* GRAFIK ARUS DATA INTERNET REAL-TIME */}
        <section className="bg-cyber-card border border-cyber-border rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
                <span>Monitor Arus Data Internet (Real-Time Traffic)</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Menampilkan arus data nyata dari Android Native Bridge atau Termux Server (Mbps)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-cyan-400 inline-block" />
                <span className="text-slate-300">Download (Mbps)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" />
                <span className="text-slate-300">Upload (Mbps)</span>
              </div>
            </div>
          </div>

          <NetPulseTrafficChart
            labels={chartLabels}
            downData={chartDownData}
            upData={chartUpData}
            maxDataPoints={MAX_DATA_POINTS}
          />
        </section>

        {/* DAFTAR PERANGKAT TERTAUT */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
                  />
                </svg>
                <span>Perangkat Tertaut &amp; Aplikasi yang Sedang Dibuka</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Data nyata dari tabel ARP/DHCP &amp; inspeksi DNS/SNI perangkat hotspot
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <svg
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama device / IP / app..."
                className="w-full bg-cyber-card border border-cyber-border rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredDevices.length === 0 ? (
              <div className="col-span-full bg-cyber-card border border-cyber-border rounded-2xl p-10 text-center space-y-2">
                <p className="text-slate-300 text-sm font-semibold">
                  {bridgeConnected
                    ? searchQuery
                      ? `Tidak ada perangkat yang cocok dengan "${searchQuery}".`
                      : 'Belum ada perangkat lain yang tertaut ke hotspot.'
                    : 'Belum ada perangkat terdeteksi — Bridge belum terhubung.'}
                </p>
                <p className="text-xs text-slate-500">
                  {bridgeConnected
                    ? 'Daftar akan terisi otomatis begitu ada HP/laptop yang menyambung ke hotspot Anda.'
                    : 'Klik "Koneksi Bridge" di atas untuk menghubungkan server Termux atau jalankan aplikasi sebagai APK Android.'}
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
                    className={`bg-cyber-card hover:bg-cyber-cardHover border ${
                      dev.blocked ? 'border-rose-500/40 opacity-75' : 'border-cyber-border'
                    } rounded-2xl p-4 sm:p-5 transition flex flex-col justify-between gap-4`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-slate-800/90 border border-slate-700 flex items-center justify-center shrink-0">
                            {getDeviceTypeSvg(dev.type)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-white text-sm sm:text-base leading-tight truncate">
                              {dev.name}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                              {dev.ip} • <span className="text-slate-500">{dev.mac}</span>
                            </p>
                          </div>
                        </div>

                        {dev.blocked ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 shrink-0">
                            Diblokir
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Aktif
                          </span>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                          Tertaut:{' '}
                          <strong className="text-slate-200 font-mono font-normal">
                            {dev.connectedAtText}
                          </strong>
                        </span>
                        <span className="font-mono bg-slate-800 px-2 py-0.5 rounded text-slate-300">
                          {duration}
                        </span>
                      </div>

                      <div
                        className={`mt-3 rounded-xl p-3 border ${
                          dev.blocked ? 'bg-slate-900/60 border-slate-800' : badgeBg
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                            Aplikasi Dibuka:
                          </span>
                          <span
                            className={`text-xs font-mono font-bold ${
                              dev.blocked ? 'text-slate-500' : 'text-cyan-300'
                            }`}
                          >
                            ↓ {dev.currentDownMbps.toFixed(1)} Mbps
                          </span>
                        </div>
                        {dev.blocked ? (
                          <>
                            <p className="text-xs font-semibold text-rose-400">Koneksi Internet Diputus</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Paket data dari perangkat ini diblokir oleh firewall hotspot.
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-bold text-white text-sm flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full bg-current ${textColor}`} />
                              <span>{dev.currentApp}</span>
                            </p>
                            <p className="text-xs text-slate-200 mt-1">{dev.currentDesc}</p>
                            <p className="text-[10px] font-mono text-slate-400 mt-1 truncate">
                              Host: {dev.currentDomain}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <div className="text-[11px] font-mono">
                        <span className="text-slate-500 block text-[10px] uppercase">Kuota Sesi</span>
                        <span className="text-cyan-400">↓ {formatDataSize(dev.totalDownMB)}</span>
                        <span className="text-slate-600 mx-1">|</span>
                        <span className="text-emerald-400">↑ {formatDataSize(dev.totalUpMB)}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDeviceId(dev.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                        >
                          Riwayat
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBlockDevice(dev)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                            dev.blocked
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25'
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
        <section className="bg-cyber-card border border-cyber-border rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
                  />
                </svg>
                <span>Log Aktivitas &amp; Riwayat Aplikasi (Live Packet / DNS Inspector)</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Catatan DNS/domain nyata yang diterima dari server Termux atau Android Native Bridge
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterLogDevice}
                onChange={(e) => setFilterLogDevice(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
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
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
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
                className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
              >
                Bersihkan
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4 font-semibold">Tanggal &amp; Waktu (WIB)</th>
                  <th className="py-3 px-4 font-semibold">Nama Perangkat</th>
                  <th className="py-3 px-4 font-semibold">Aplikasi</th>
                  <th className="py-3 px-4 font-semibold">Keterangan Aktivitas &amp; Domain</th>
                  <th className="py-3 px-4 font-semibold text-right">Arus Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 text-xs">
                      Belum ada log aktivitas DNS/aplikasi dari perangkat tertaut.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.slice(0, 30).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-4 font-semibold text-white whitespace-nowrap">
                        {log.deviceName}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 ${getAppTextColor(log.app)}`}
                        >
                          {log.app}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-200 text-xs font-medium">{log.desc}</div>
                        <div className="text-[11px] font-mono text-slate-500">{log.domain}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-cyan-400 whitespace-nowrap">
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
