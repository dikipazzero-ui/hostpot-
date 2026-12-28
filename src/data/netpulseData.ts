export type NetPulseDeviceType = 'android' | 'iphone' | 'laptop' | 'tv';

export interface DeviceHistoryItem {
  time: string;
  app: string;
  desc: string;
  domain: string;
}

export interface NetPulseDevice {
  id: string;
  name: string;
  type: NetPulseDeviceType;
  ip: string;
  mac: string;
  vendor?: string;
  fingerprint?: string;
  connectedTimestamp: number;
  connectedAtText: string;
  blocked: boolean;
  currentApp: string;
  currentDesc: string;
  currentDomain: string;
  currentDownMbps: number;
  currentUpMbps: number;
  totalDownMB: number;
  totalUpMB: number;
  history: DeviceHistoryItem[];
}

export interface NetPulseLog {
  id: string;
  timestamp: string;
  deviceName: string;
  app: string;
  desc: string;
  domain: string;
  speed: string;
}

export interface HotspotStatusPayload {
  hotspotEnabled: boolean;
  ssid?: string;
  gateway?: string;
  iface?: string;
  scanning?: boolean;
  downMbps?: number;
  upMbps?: number;
  totalDownMB?: number;
  totalUpMB?: number;
  guardEnabled?: boolean;
  autoStartEnabled?: boolean;
}

export function formatWaktuIndonesia(dateObj: Date): string {
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = String(dateObj.getDate()).padStart(2, '0');
  const bln = bulan[dateObj.getMonth()];
  const thn = dateObj.getFullYear();
  const jam = String(dateObj.getHours()).padStart(2, '0');
  const mnt = String(dateObj.getMinutes()).padStart(2, '0');
  const dtk = String(dateObj.getSeconds()).padStart(2, '0');
  return `${tgl} ${bln} ${thn}, ${jam}:${mnt}:${dtk} WIB`;
}

export function formatJamSaja(dateObj: Date): string {
  return `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}:${String(dateObj.getSeconds()).padStart(2, '0')}`;
}

export function formatDurasi(startTimeMs: number, nowMs: number = Date.now()): string {
  if (!startTimeMs || startTimeMs <= 0) return '-';
  const diffSec = Math.max(0, Math.floor((nowMs - startTimeMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (h > 0) return `${h}j ${m}m ${s}d`;
  if (m > 0) return `${m}m ${s}d`;
  return `${s} detik`;
}

export function formatDataSize(mb: number): string {
  const safeMb = Math.max(0, Number.isFinite(mb) ? mb : 0);
  if (safeMb >= 1024) return `${(safeMb / 1024).toFixed(2)} GB`;
  if (safeMb >= 1) return `${safeMb.toFixed(1)} MB`;
  return `${Math.round(safeMb * 1024)} KB`;
}

export function getAppTextColor(appName: string): string {
  const lower = appName.toLowerCase();
  if (lower.includes('tiktok')) return 'text-pink-400';
  if (lower.includes('youtube')) return 'text-red-400';
  if (lower.includes('mobile legends') || lower.includes('game')) return 'text-amber-400';
  if (lower.includes('whatsapp')) return 'text-emerald-400';
  if (lower.includes('instagram')) return 'text-purple-400';
  if (lower.includes('shopee')) return 'text-orange-400';
  return 'text-cyan-400';
}

export function getAppBadgeBg(appName: string): string {
  const lower = appName.toLowerCase();
  if (lower.includes('tiktok')) return 'bg-pink-500/15 border-pink-500/30';
  if (lower.includes('youtube')) return 'bg-red-500/15 border-red-500/30';
  if (lower.includes('mobile legends') || lower.includes('game')) return 'bg-amber-500/15 border-amber-500/30';
  if (lower.includes('whatsapp')) return 'bg-emerald-500/15 border-emerald-500/30';
  if (lower.includes('instagram')) return 'bg-purple-500/15 border-purple-500/30';
  if (lower.includes('shopee')) return 'bg-orange-500/15 border-orange-500/30';
  return 'bg-cyan-500/15 border-cyan-500/30';
}
