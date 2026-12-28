import {
  HotspotStatusPayload,
  NetPulseDevice,
  NetPulseLog,
  formatWaktuIndonesia,
} from '../data/netpulseData';
import { lookupMacVendor } from '../data/macOuiDb';

export interface NativeAndroidBridge {
  getStatus?: () => string;
  getDevices?: () => string;
  getLogs?: () => string;
  triggerScan?: () => void;
  setDeviceBlocked?: (mac: string, blocked: boolean) => boolean;
  setAutoStart?: (enabled: boolean) => void;
  openAccessibilitySettings?: () => void;
  isAccessibilityGuardEnabled?: () => boolean;
}

declare global {
  interface Window {
    NetPulseNative?: NativeAndroidBridge;
  }
}

export type BridgeSource = 'native' | 'http' | 'none';

export interface BridgeSnapshot {
  source: BridgeSource;
  connected: boolean;
  status: HotspotStatusPayload | null;
  devices: NetPulseDevice[];
  logs: NetPulseLog[];
  error?: string;
}

function normalizeDevice(raw: Record<string, unknown>, idx: number): NetPulseDevice {
  const connectedTs =
    typeof raw.connectedTimestamp === 'number'
      ? raw.connectedTimestamp
      : Date.now();
  const connectedAtText =
    typeof raw.connectedAtText === 'string' && raw.connectedAtText.length > 0
      ? raw.connectedAtText
      : formatWaktuIndonesia(new Date(connectedTs));

  return {
    id: String(raw.id ?? raw.mac ?? raw.ip ?? `dev-${idx}`),
    name: String(raw.name ?? raw.hostname ?? raw.ip ?? 'Perangkat Tidak Dikenal'),
    type:
      raw.type === 'laptop' || raw.type === 'iphone' || raw.type === 'tv'
        ? raw.type
        : 'android',
    ip: String(raw.ip ?? '-'),
    mac: String(raw.mac ?? '-').toUpperCase(),
    vendor:
      typeof raw.vendor === 'string' && raw.vendor.length > 0
        ? raw.vendor
        : lookupMacVendor(String(raw.mac ?? '')),
    brand:
      typeof raw.brand === 'string' && raw.brand.length > 0
        ? raw.brand
        : undefined,
    fingerprint:
      typeof raw.fingerprint === 'string' && raw.fingerprint.length > 0
        ? raw.fingerprint
        : undefined,
    connectedTimestamp: connectedTs,
    connectedAtText,
    blocked: Boolean(raw.blocked),
    currentApp: String(raw.currentApp ?? raw.app ?? 'Tidak diketahui'),
    currentDesc: String(raw.currentDesc ?? raw.desc ?? 'Menunggu pemindaian'),
    currentDomain: String(raw.currentDomain ?? raw.domain ?? '-'),
    currentDownMbps: Number(raw.currentDownMbps ?? 0),
    currentUpMbps: Number(raw.currentUpMbps ?? 0),
    peakDownMbps: typeof raw.peakDownMbps === 'number' ? raw.peakDownMbps : Number(raw.currentDownMbps ?? 0),
    peakUpMbps: typeof raw.peakUpMbps === 'number' ? raw.peakUpMbps : Number(raw.currentUpMbps ?? 0),
    totalDownBytes: typeof raw.totalDownBytes === 'number' ? raw.totalDownBytes : Math.round(Number(raw.totalDownMB ?? 0) * 1024 * 1024),
    totalUpBytes: typeof raw.totalUpBytes === 'number' ? raw.totalUpBytes : Math.round(Number(raw.totalUpMB ?? 0) * 1024 * 1024),
    downPackets: typeof raw.downPackets === 'number' ? raw.downPackets : 0,
    upPackets: typeof raw.upPackets === 'number' ? raw.upPackets : 0,
    avgKBps: typeof raw.avgKBps === 'number' ? raw.avgKBps : 0,
    totalDownMB: Number(raw.totalDownMB ?? 0),
    totalUpMB: Number(raw.totalUpMB ?? 0),
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

function normalizeLog(raw: Record<string, unknown>, idx: number): NetPulseLog {
  return {
    id: String(raw.id ?? `log-${idx}-${Date.now()}`),
    timestamp: String(raw.timestamp ?? formatWaktuIndonesia(new Date())),
    deviceName: String(raw.deviceName ?? raw.ip ?? '-'),
    app: String(raw.app ?? 'DNS'),
    desc: String(raw.desc ?? raw.query ?? '-'),
    domain: String(raw.domain ?? '-'),
    speed: String(raw.speed ?? '-'),
  };
}

export function hasNativeBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.NetPulseNative);
}

export async function fetchBridgeSnapshot(apiBaseUrl: string): Promise<BridgeSnapshot> {
  // 1. Prioritas utama: Android Native WebView Bridge (saat dijalankan sebagai APK)
  if (typeof window !== 'undefined' && window.NetPulseNative) {
    const bridge = window.NetPulseNative;
    try {
      const statusRaw = bridge.getStatus ? JSON.parse(bridge.getStatus()) : null;
      const devicesRaw = bridge.getDevices ? JSON.parse(bridge.getDevices()) : [];
      const logsRaw = bridge.getLogs ? JSON.parse(bridge.getLogs()) : [];

      return {
        source: 'native',
        connected: true,
        status: statusRaw,
        devices: Array.isArray(devicesRaw)
          ? devicesRaw.map((d, i) => normalizeDevice(d, i))
          : [],
        logs: Array.isArray(logsRaw)
          ? logsRaw.map((l, i) => normalizeLog(l, i))
          : [],
      };
    } catch (err) {
      return {
        source: 'native',
        connected: false,
        status: null,
        devices: [],
        logs: [],
        error: err instanceof Error ? err.message : 'Gagal membaca Android Native Bridge',
      };
    }
  }

  // 2. HTTP Bridge (Termux Node.js server / backend lokal)
  const cleanUrl = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    return {
      source: 'none',
      connected: false,
      status: null,
      devices: [],
      logs: [],
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const [statusRes, devicesRes, logsRes] = await Promise.all([
      fetch(`${cleanUrl}/api/status`, { signal: controller.signal }).catch(() => null),
      fetch(`${cleanUrl}/api/devices`, { signal: controller.signal }),
      fetch(`${cleanUrl}/api/logs`, { signal: controller.signal }).catch(() => null),
    ]);

    clearTimeout(timeoutId);

    if (!devicesRes.ok) {
      throw new Error(`HTTP ${devicesRes.status} dari server bridge`);
    }

    const devicesJson = await devicesRes.json();
    const statusJson = statusRes && statusRes.ok ? await statusRes.json() : null;
    const logsJson = logsRes && logsRes.ok ? await logsRes.json() : { logs: [] };

    const rawDevices = Array.isArray(devicesJson)
      ? devicesJson
      : Array.isArray(devicesJson?.devices)
        ? devicesJson.devices
        : [];

    const rawLogs = Array.isArray(logsJson)
      ? logsJson
      : Array.isArray(logsJson?.logs)
        ? logsJson.logs
        : [];

    return {
      source: 'http',
      connected: true,
      status: statusJson,
      devices: rawDevices.map((d: Record<string, unknown>, i: number) => normalizeDevice(d, i)),
      logs: rawLogs.map((l: Record<string, unknown>, i: number) => normalizeLog(l, i)),
    };
  } catch (err) {
    return {
      source: 'http',
      connected: false,
      status: null,
      devices: [],
      logs: [],
      error:
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Waktu koneksi habis (timeout)'
            : err.message
          : 'Tidak dapat terhubung ke server bridge',
    };
  }
}

export async function sendBlockDeviceCommand(
  apiBaseUrl: string,
  device: NetPulseDevice,
  blocked: boolean
): Promise<{ ok: boolean; message: string }> {
  if (typeof window !== 'undefined' && window.NetPulseNative?.setDeviceBlocked) {
    const ok = window.NetPulseNative.setDeviceBlocked(device.mac, blocked);
    return {
      ok,
      message: ok
        ? blocked
          ? `Akses ${device.name} diblokir melalui Android Bridge.`
          : `Akses ${device.name} dipulihkan melalui Android Bridge.`
        : 'Gagal mengirim perintah blokir ke Android Bridge.',
    };
  }

  const cleanUrl = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    return {
      ok: false,
      message: 'Belum terhubung ke Android Bridge / server Termux.',
    };
  }

  try {
    const res = await fetch(`${cleanUrl}/api/devices/${encodeURIComponent(device.mac)}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip: device.ip, mac: device.mac, blocked }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return {
      ok: true,
      message: blocked
        ? `Perintah blokir firewall dikirim untuk ${device.name}.`
        : `Perintah buka blokir dikirim untuk ${device.name}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal menghubungi server bridge (${err instanceof Error ? err.message : 'error'}).`,
    };
  }
}
