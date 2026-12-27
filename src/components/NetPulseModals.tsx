import React, { useEffect, useState } from 'react';
import {
  NetPulseDevice,
  formatDataSize,
  formatDurasi,
} from '../data/netpulseData';
import {
  MechaChipIcon,
  MechaCloseIcon,
  MechaKeyIcon,
  MechaRadarIcon,
  MechaUnitIcon,
} from './TransformerIcons';

/* -------------------------------------------------------------------------- */
/* MODAL 1: DETAIL PERANGKAT & RIWAYAT KHUSUS PERANGKAT                       */
/* -------------------------------------------------------------------------- */
interface DeviceDetailModalProps {
  device: NetPulseDevice | null;
  onClose: () => void;
}

export const DeviceDetailModal: React.FC<DeviceDetailModalProps> = ({ device, onClose }) => {
  if (!device) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="tf-panel max-w-lg w-full overflow-hidden shadow-2xl">
        <div className="tf-corner-line flex items-center justify-between px-5 py-4 bg-slate-950/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="tf-hex w-10 h-10 tf-bg-secondary-soft border flex items-center justify-center text-[var(--tf-secondary)] shrink-0">
              <MechaUnitIcon type={device.type} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-white text-base truncate">{device.name}</h3>
              <p className="text-xs font-mono text-slate-400 truncate tabular-nums">
                {device.ip} · {device.mac}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tf-btn w-8 h-8 bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <MechaCloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="tf-panel-sm grid grid-cols-2 gap-3 p-3.5 text-xs">
            <div>
              <span className="text-slate-400 block">Waktu tertaut</span>
              <span className="text-slate-100 font-mono font-medium mt-0.5 block tabular-nums">
                {device.connectedAtText}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Durasi tersambung</span>
              <span className="text-emerald-400 font-mono font-medium mt-0.5 block tabular-nums">
                {formatDurasi(device.connectedTimestamp)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Total download</span>
              <span className="text-[var(--tf-secondary)] font-mono font-semibold mt-0.5 block tabular-nums">
                {formatDataSize(device.totalDownMB)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Total upload</span>
              <span className="text-[var(--tf-gold)] font-mono font-semibold mt-0.5 block tabular-nums">
                {formatDataSize(device.totalUpMB)}
              </span>
            </div>
          </div>

          <div className="tf-panel-sm p-3.5 tf-bg-secondary-soft border">
            <span className="text-xs font-display font-semibold text-[var(--tf-secondary)] block mb-1">
              Aplikasi aktif saat ini
            </span>
            <p className="text-sm font-display font-bold text-white">
              {device.blocked
                ? 'Diblokir — Tidak ada lalu lintas data'
                : `${device.currentApp} — ${device.currentDesc}`}
            </p>
            <p className="text-xs font-mono text-slate-300 mt-1">
              {device.blocked
                ? 'Firewall rule: DROP ALL'
                : `Domain tujuan: ${device.currentDomain}`}
            </p>
          </div>

          <div>
            <h4 className="font-display text-xs font-semibold text-slate-300 mb-2">
              Riwayat aplikasi dibuka perangkat ini
            </h4>
            {device.history.length === 0 ? (
              <p className="tf-panel-sm text-xs text-slate-400 p-3 text-center">
                Belum ada riwayat aplikasi yang tercatat dari bridge.
              </p>
            ) : (
              <div className="space-y-2">
                {device.history.map((item, idx) => (
                  <div
                    key={`${item.time}-${idx}`}
                    className="tf-panel-sm p-3 flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-display font-bold text-white">
                        {item.app} <span className="font-sans font-normal text-slate-300">— {item.desc}</span>
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">{item.domain}</p>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--tf-secondary)] shrink-0 tabular-nums">
                      {item.time.split(', ')[1] ?? item.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800/80 bg-slate-950/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="tf-btn px-4 py-2 text-xs font-display font-semibold bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MODAL 2: PENGATURAN KONEKSI BRIDGE API (TERMUX / BACKEND NYATA)            */
/* -------------------------------------------------------------------------- */
interface BridgeSettingsModalProps {
  open: boolean;
  apiUrl: string;
  pollIntervalMs: number;
  connected: boolean;
  hasNative: boolean;
  lastError?: string;
  onClose: () => void;
  onSave: (apiUrl: string, pollIntervalMs: number) => void;
  onTestNow: (apiUrl: string) => void;
}

export const BridgeSettingsModal: React.FC<BridgeSettingsModalProps> = ({
  open,
  apiUrl,
  pollIntervalMs,
  connected,
  hasNative,
  lastError,
  onClose,
  onSave,
  onTestNow,
}) => {
  const [urlInput, setUrlInput] = useState(apiUrl);
  const [intervalInput, setIntervalInput] = useState(pollIntervalMs);

  useEffect(() => {
    if (open) {
      setUrlInput(apiUrl);
      setIntervalInput(pollIntervalMs);
    }
  }, [open, apiUrl, pollIntervalMs]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(urlInput.trim(), intervalInput);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="tf-panel max-w-md w-full overflow-hidden shadow-2xl">
        <div className="tf-corner-line flex items-center justify-between px-5 py-4 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="tf-hex w-9 h-9 tf-bg-secondary-soft border flex items-center justify-center text-[var(--tf-secondary)] shrink-0">
              <MechaRadarIcon className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-white text-base">
              Koneksi Data Asli (Bridge API)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tf-btn w-8 h-8 bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Tutup"
          >
            <MechaCloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="tf-panel-sm p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Mode saat ini</span>
              <span className="font-semibold text-white">
                {hasNative ? 'Android Native WebView Bridge' : 'HTTP API (Termux / Server)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Status koneksi</span>
              <span className={connected ? 'text-emerald-400 font-semibold' : 'text-[var(--tf-gold)] font-semibold'}>
                {connected ? 'Terhubung' : 'Belum terhubung'}
              </span>
            </div>
            {lastError && !connected && (
              <p className="text-[11px] font-mono text-rose-400 pt-1 break-words">{lastError}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5">
              URL Server Bridge (Termux Node.js)
            </label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="http://127.0.0.1:3000"
              className="tf-input w-full px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              Jalankan file <code className="text-[var(--tf-secondary)] font-mono">termux-bridge/server.js</code> di HP Android Anda, lalu masukkan alamat URL servernya di sini.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5">
              Interval pembaruan data
            </label>
            <select
              value={intervalInput}
              onChange={(e) => setIntervalInput(Number(e.target.value))}
              className="tf-input w-full px-3.5 py-2.5 text-sm text-white focus:outline-none"
            >
              <option value={2000}>Setiap 2 detik</option>
              <option value={3000}>Setiap 3 detik</option>
              <option value={5000}>Setiap 5 detik</option>
              <option value={10000}>Setiap 10 detik</option>
            </select>
          </div>

          <div className="pt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onTestNow(urlInput.trim())}
              className="tf-btn px-3.5 py-2 text-xs font-semibold tf-bg-secondary-soft text-[var(--tf-secondary)] border hover:brightness-125 cursor-pointer"
            >
              Uji Koneksi
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="tf-btn px-4 py-2 text-xs font-semibold bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-secondary)] hover:brightness-110 text-slate-950 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MODAL 3: PENGATURAN KEAMANAN & UBAH PIN PASSCODE                           */
/* -------------------------------------------------------------------------- */
interface PinSettingsModalProps {
  open: boolean;
  savedPin: string;
  autoLockEnabled: boolean;
  onClose: () => void;
  onChangePin: (newPin: string) => void;
  onToggleAutoLock: (enabled: boolean) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning') => void;
}

export const PinSettingsModal: React.FC<PinSettingsModalProps> = ({
  open,
  savedPin,
  autoLockEnabled,
  onClose,
  onChangePin,
  onToggleAutoLock,
  onNotify,
}) => {
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  useEffect(() => {
    if (open) {
      setOldPin('');
      setNewPin('');
      setConfirmPin('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (oldPin.trim() !== savedPin) {
      onNotify('Passcode lama tidak sesuai!', 'warning');
      return;
    }
    if (!/^\d{6}$/.test(newPin.trim())) {
      onNotify('Passcode baru harus tepat 6 digit angka!', 'warning');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      onNotify('Konfirmasi passcode baru tidak cocok!', 'warning');
      return;
    }
    onChangePin(newPin.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="tf-panel max-w-md w-full overflow-hidden shadow-2xl">
        <div className="tf-corner-line flex items-center justify-between px-5 py-4 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="tf-hex w-9 h-9 bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-[var(--tf-gold)] shrink-0">
              <MechaKeyIcon className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-white text-base">
              Passcode &amp; Auto-Lock
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tf-btn w-8 h-8 bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Tutup"
          >
            <MechaCloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5">
              Passcode lama (6 digit angka)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              pattern="\d{6}"
              required
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value)}
              placeholder="Masukkan PIN saat ini"
              className="tf-input w-full px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5">
              Passcode baru (6 digit angka)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              pattern="\d{6}"
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Contoh: 654321"
              className="tf-input w-full px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5">
              Konfirmasi passcode baru
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              pattern="\d{6}"
              required
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="Ulangi PIN baru"
              className="tf-input w-full px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:outline-none"
            />
          </div>

          <div className="tf-panel-sm flex items-center justify-between p-3 gap-3">
            <div>
              <span className="text-xs font-display font-semibold text-white block">
                Kunci otomatis saat keluar aplikasi
              </span>
              <span className="text-[11px] text-slate-400">
                Wajibkan PIN setiap kali aplikasi dibuka kembali
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoLockEnabled}
              onChange={(e) => onToggleAutoLock(e.target.checked)}
              className="w-4 h-4 accent-[var(--tf-secondary)] cursor-pointer shrink-0"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="tf-btn px-4 py-2 text-xs font-semibold bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-gold)] hover:brightness-110 text-slate-950 cursor-pointer"
            >
              Simpan Passcode
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MODAL 4: PANDUAN BUILD APK & JALANKAN TERMUX BRIDGE                        */
/* -------------------------------------------------------------------------- */
const CODE_CAPACITOR = `npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "HOSTPOT+" "com.netpulse.hotspot" --web-dir dist
npx cap add android
npx cap sync android
# File native sudah tersedia di android/app/src/main/
# Build APK via Gradle:
cd android && ./gradlew assembleDebug`;

const CODE_TERMUX_RUN = `pkg install nodejs tsu
cd termux-bridge
npm init -y && npm install express cors
su -c "node server.js"
# Server berjalan di http://127.0.0.1:3000
# Masukkan URL tersebut pada tombol "Koneksi Bridge" di HOSTPOT+`;

interface ApkGuideModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning') => void;
}

export const ApkGuideModal: React.FC<ApkGuideModalProps> = ({ open, onClose, onNotify }) => {
  const [activeTab, setActiveTab] = useState<'apk' | 'termux'>('apk');

  if (!open) return null;

  const copyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Perintah berhasil disalin!', 'success');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      onNotify('Perintah berhasil disalin!', 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="tf-panel max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="tf-corner-line flex items-center justify-between px-5 py-4 bg-slate-950/75 shrink-0">
          <div className="flex items-center gap-3">
            <div className="tf-hex w-9 h-9 tf-bg-secondary-soft border flex items-center justify-center text-[var(--tf-secondary)] shrink-0">
              <MechaChipIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-white text-base">
                Panduan Menjalankan di Android
              </h3>
              <p className="text-xs text-slate-400">
                Kompilasi APK dengan Capacitor &amp; hubungkan ke Termux Bridge / Native WebView
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tf-btn w-8 h-8 bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Tutup"
          >
            <MechaCloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-800/80 bg-slate-950/50 px-4 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('apk')}
            className={`py-2.5 px-3 text-xs font-display font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === 'apk'
                ? 'border-[var(--tf-secondary)] text-[var(--tf-secondary)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            1. Build APK Android
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('termux')}
            className={`py-2.5 px-3 text-xs font-display font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === 'termux'
                ? 'border-[var(--tf-secondary)] text-[var(--tf-secondary)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            2. Termux Bridge (Data Asli)
          </button>
        </div>

        <div className="p-5 overflow-y-auto text-xs sm:text-sm text-slate-200 space-y-4">
          {activeTab === 'apk' ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                Seluruh file Android native sudah siap di folder{' '}
                <code className="text-[var(--tf-secondary)] font-mono">android/app/src/main/</code>:
              </p>
              <ul className="text-xs font-mono text-slate-300 space-y-1 list-disc pl-5">
                <li>AndroidManifest.xml</li>
                <li>java/com/netpulse/hotspot/HotspotAutoStartReceiver.java</li>
                <li>java/com/netpulse/hotspot/HotspotMonitorService.java</li>
                <li>java/com/netpulse/hotspot/AntiForceStopAccessibilityService.java</li>
                <li>res/xml/accessibility_service_config.xml</li>
              </ul>
              <div className="flex items-center justify-between pt-2">
                <span className="font-display font-semibold text-white text-xs">
                  Perintah Build APK (Capacitor)
                </span>
                <button
                  type="button"
                  onClick={() => copyCode(CODE_CAPACITOR)}
                  className="text-xs text-[var(--tf-secondary)] hover:underline cursor-pointer"
                >
                  Salin Perintah
                </button>
              </div>
              <pre className="tf-panel-sm p-3 font-mono text-[11px] text-[var(--tf-secondary)] overflow-x-auto">
                {CODE_CAPACITOR}
              </pre>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                File server backend siap pakai tersedia di{' '}
                <code className="text-emerald-300 font-mono">termux-bridge/server.js</code> untuk membaca perangkat tertaut asli (<code className="font-mono">ip neigh show</code>), pemblokiran (<code className="font-mono">iptables</code>), dan status hotspot.
              </p>
              <div className="flex items-center justify-between">
                <span className="font-display font-semibold text-white text-xs">
                  Jalankan di Termux (Android Root)
                </span>
                <button
                  type="button"
                  onClick={() => copyCode(CODE_TERMUX_RUN)}
                  className="text-xs text-[var(--tf-secondary)] hover:underline cursor-pointer"
                >
                  Salin Perintah
                </button>
              </div>
              <pre className="tf-panel-sm p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                {CODE_TERMUX_RUN}
              </pre>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800/80 bg-slate-950/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-secondary)] text-slate-950 hover:brightness-110 cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
