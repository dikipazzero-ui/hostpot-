import React, { useEffect, useState } from 'react';
import {
  NetPulseDevice,
  formatDataSize,
  formatDurasi,
} from '../data/netpulseData';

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-cyber-card border border-slate-700 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/60">
          <div>
            <h3 className="font-bold text-white text-base">{device.name}</h3>
            <p className="text-xs font-mono text-slate-400">
              {device.ip} • {device.mac}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 bg-slate-900/70 p-3.5 rounded-xl border border-slate-800 text-xs">
            <div>
              <span className="text-slate-400 block">Tanggal &amp; Waktu Tertaut:</span>
              <span className="text-slate-200 font-mono font-medium mt-0.5 block">
                {device.connectedAtText}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Durasi Tersambung:</span>
              <span className="text-emerald-400 font-mono font-medium mt-0.5 block">
                {formatDurasi(device.connectedTimestamp)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Total Download:</span>
              <span className="text-cyan-400 font-mono font-semibold mt-0.5 block">
                {formatDataSize(device.totalDownMB)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Total Upload:</span>
              <span className="text-emerald-400 font-mono font-semibold mt-0.5 block">
                {formatDataSize(device.totalUpMB)}
              </span>
            </div>
          </div>

          <div className="bg-cyan-500/10 border border-cyan-500/20 rounded-xl p-3.5">
            <span className="text-[11px] uppercase tracking-wider text-cyan-400 font-semibold block mb-1">
              Aplikasi Aktif Saat Ini
            </span>
            <p className="text-sm font-bold text-white">
              {device.blocked
                ? 'DIBLOKIR — Tidak ada lalu lintas data'
                : `${device.currentApp} — ${device.currentDesc}`}
            </p>
            <p className="text-xs font-mono text-slate-400 mt-1">
              {device.blocked
                ? 'Firewall Rule: DROP ALL'
                : `Domain tujuan: ${device.currentDomain}`}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Riwayat Aplikasi Dibuka Perangkat Ini
            </h4>
            {device.history.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
                Belum ada riwayat aplikasi yang tercatat dari bridge.
              </p>
            ) : (
              <div className="space-y-2">
                {device.history.map((item, idx) => (
                  <div
                    key={`${item.time}-${idx}`}
                    className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-white">
                        {item.app} <span className="font-normal text-slate-400">— {item.desc}</span>
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 mt-0.5">{item.domain}</p>
                    </div>
                    <span className="text-[10px] font-mono text-cyan-400 shrink-0">
                      {item.time.split(', ')[1] ?? item.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white transition cursor-pointer"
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-cyber-card border border-slate-700 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/60">
          <h3 className="font-bold text-white text-base">Koneksi Data Asli (Bridge API)</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Mode Saat Ini:</span>
              <span className="font-semibold text-white">
                {hasNative ? 'Android Native WebView Bridge' : 'HTTP API (Termux / Server)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Status Koneksi:</span>
              <span className={connected ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {connected ? 'Terhubung' : 'Belum terhubung'}
              </span>
            </div>
            {lastError && !connected && (
              <p className="text-[11px] font-mono text-rose-400 pt-1 break-words">{lastError}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              URL Server Bridge (Termux Node.js)
            </label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="http://127.0.0.1:3000"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-cyan-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Jalankan file <code className="text-slate-300">termux-bridge/server.js</code> di HP Android Anda, lalu masukkan alamat URL servernya di sini.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Interval Pembaruan Data
            </label>
            <select
              value={intervalInput}
              onChange={(e) => setIntervalInput(Number(e.target.value))}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500"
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
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-800 text-cyan-300 border border-cyan-500/30 hover:bg-slate-700 cursor-pointer"
            >
              Uji Koneksi
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer"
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-cyber-card border border-slate-700 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/60">
          <h3 className="font-bold text-white text-base">Pengaturan Passcode &amp; Auto-Lock</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Passcode Lama (6 Digit Angka)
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
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Passcode Baru (6 Digit Angka)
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
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Konfirmasi Passcode Baru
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
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center justify-between bg-slate-900/80 p-3 rounded-xl border border-slate-800">
            <div>
              <span className="text-xs font-semibold text-white block">
                Kunci Otomatis saat Minimize / Keluar
              </span>
              <span className="text-[11px] text-slate-400">
                Wajibkan PIN setiap kali aplikasi dibuka kembali
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoLockEnabled}
              onChange={(e) => onToggleAutoLock(e.target.checked)}
              className="w-4 h-4 accent-cyan-500 cursor-pointer"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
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
npx cap init "NetPulse Hotspot" "com.netpulse.hotspot" --web-dir dist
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
# Masukkan URL tersebut pada tombol "Koneksi Bridge" di NetPulse`;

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-cyber-card border border-slate-700 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/80 shrink-0">
          <div>
            <h3 className="font-bold text-white text-base">
              Panduan Menjalankan di Android (Tanpa Simulasi)
            </h3>
            <p className="text-xs text-slate-400">
              Kompilasi APK dengan Capacitor &amp; hubungkan ke Termux Bridge / Native WebView
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex border-b border-slate-800 bg-slate-900/40 px-4 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('apk')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === 'apk'
                ? 'border-cyan-400 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            1. Build APK Android
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('termux')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              activeTab === 'termux'
                ? 'border-cyan-400 text-cyan-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            2. Jalankan Termux Bridge (Data Asli)
          </button>
        </div>

        <div className="p-5 overflow-y-auto text-xs sm:text-sm text-slate-300 space-y-4">
          {activeTab === 'apk' ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                Seluruh file Android native sudah siap di folder <code className="text-cyan-300 font-mono">android/app/src/main/</code>:
              </p>
              <ul className="text-xs font-mono text-slate-300 space-y-1 list-disc pl-5">
                <li>AndroidManifest.xml</li>
                <li>java/com/netpulse/hotspot/HotspotAutoStartReceiver.java</li>
                <li>java/com/netpulse/hotspot/HotspotMonitorService.java</li>
                <li>java/com/netpulse/hotspot/AntiForceStopAccessibilityService.java</li>
                <li>res/xml/accessibility_service_config.xml</li>
              </ul>
              <div className="flex items-center justify-between pt-2">
                <span className="font-semibold text-white text-xs">Perintah Build APK (Capacitor):</span>
                <button
                  type="button"
                  onClick={() => copyCode(CODE_CAPACITOR)}
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                >
                  Salin Perintah
                </button>
              </div>
              <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-cyan-300 overflow-x-auto">
                {CODE_CAPACITOR}
              </pre>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                File server backend siap pakai tersedia di <code className="text-emerald-300 font-mono">termux-bridge/server.js</code> untuk membaca perangkat tertaut asli (<code className="font-mono">ip neigh show</code>), pemblokiran (<code className="font-mono">iptables</code>), dan status hotspot.
              </p>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white text-xs">Jalankan di Termux (Android Root):</span>
                <button
                  type="button"
                  onClick={() => copyCode(CODE_TERMUX_RUN)}
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
                >
                  Salin Perintah
                </button>
              </div>
              <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                {CODE_TERMUX_RUN}
              </pre>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
