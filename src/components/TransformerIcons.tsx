import React from 'react';
import { NetPulseDeviceType } from '../data/netpulseData';

export type TransformerFaction = 'autobot' | 'decepticon';

interface IconProps {
  className?: string;
}

/**
 * Emblem geometris faksi Autobot (pelindung sudut tajam dengan visor & puncak helm).
 */
export const AutobotEmblem: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <path
      d="M32 4L56 16L52 44L32 60L12 44L8 16L32 4Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinejoin="miter"
    />
    {/* Puncak Mahkota */}
    <path d="M25 8L28 19H36L39 8" stroke="currentColor" strokeWidth="2.5" />
    {/* Pelat Pipi & Dahi */}
    <path d="M14 21L26 24L22 39L15 35L14 21Z" fill="currentColor" fillOpacity="0.88" />
    <path d="M50 21L38 24L42 39L49 35L50 21Z" fill="currentColor" fillOpacity="0.88" />
    {/* Batang Hidung / Matrix Tengah */}
    <path d="M29 19H35L34 45L32 51L30 45L29 19Z" fill="currentColor" />
    {/* Visor Mata */}
    <path d="M17 28L27 31L25 35L17 32V28Z" fill="#05070e" />
    <path d="M47 28L37 31L39 35L47 32V28Z" fill="#05070e" />
    {/* Masker Wajah / Dagu */}
    <path d="M21 41L30 46L32 53L34 46L43 41L41 49L32 56L23 49L21 41Z" fill="currentColor" />
  </svg>
);

/**
 * Emblem geometris faksi Decepticon (sayap tajam predator dengan optik miring).
 */
export const DecepticonEmblem: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <path
      d="M6 12L21 20L32 6L43 20L58 12L50 42L32 59L14 42L6 12Z"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinejoin="miter"
    />
    {/* Tanduk Mahkota */}
    <path d="M22 22L32 11L42 22L37 28H27L22 22Z" fill="currentColor" fillOpacity="0.92" />
    {/* Sayap Samping */}
    <path d="M11 17L24 27L20 40L14 34L11 17Z" fill="currentColor" fillOpacity="0.88" />
    <path d="M53 17L40 27L44 40L50 34L53 17Z" fill="currentColor" fillOpacity="0.88" />
    {/* Optik Predator */}
    <path d="M17 29L29 35L27 39L18 34L17 29Z" fill="#05070e" />
    <path d="M47 29L35 35L37 39L46 34L47 29Z" fill="#05070e" />
    {/* Rahang Bawah */}
    <path d="M23 41L32 45L41 41L37 51L32 55L27 51L23 41Z" fill="currentColor" />
    <path d="M30 29H34L32 43L30 29Z" fill="currentColor" />
  </svg>
);

export const FactionEmblem: React.FC<{ faction: TransformerFaction; className?: string }> = ({
  faction,
  className = 'w-6 h-6',
}) => (faction === 'decepticon' ? <DecepticonEmblem className={className} /> : <AutobotEmblem className={className} />);

/**
 * Ikon Inti Matrix / AllSpark (untuk kuota data & pusat energi).
 */
export const MatrixCoreIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M12 2L17 7L22 12L17 17L12 22L7 17L2 12L7 7L12 2Z" strokeLinejoin="miter" />
    <path d="M12 7L17 12L12 17L7 12L12 7Z" fill="currentColor" fillOpacity="0.28" />
    <path d="M2 12H7M17 12H22M12 2V7M12 17V22" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
  </svg>
);

/**
 * Ikon Perisai Cybertronian (Anti Force-Stop Guard & Keamanan).
 */
export const MechaShieldIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M12 2L20 5.5L18.5 15L12 22L5.5 15L4 5.5L12 2Z" fill="currentColor" fillOpacity="0.14" strokeLinejoin="miter" />
    <path d="M12 6.5L15.5 8.5L14.5 14L12 17L9.5 14L8.5 8.5L12 6.5Z" />
    <path d="M12 9.5V14.5" strokeWidth="2" />
  </svg>
);

/**
 * Ikon Kunci Energi Matrix.
 */
export const MechaLockIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M7.5 10V6.5L12 3.5L16.5 6.5V10" />
    <path d="M4.5 10H19.5L20.5 13V18.5L18 21H6L3.5 18.5V13L4.5 10Z" fill="currentColor" fillOpacity="0.16" />
    <path d="M12 13L14 15.2L12 17.8L10 15.2L12 13Z" fill="currentColor" />
  </svg>
);

/**
 * Ikon Kunci Passcode Angular.
 */
export const MechaKeyIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M8 7L12 11L8 15L4 11L8 7Z" fill="currentColor" fillOpacity="0.2" />
    <path d="M12 11H21L19.5 14H17L16 12.5" />
    <circle cx="8" cy="11" r="1.2" fill="currentColor" />
  </svg>
);

/**
 * Ikon Petir Energon (Auto-Start saat hotspot aktif).
 */
export const MechaSparkIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M13 2L4.5 13.5H11L10 22L19.5 10.5H13L13 2Z" fill="currentColor" fillOpacity="0.2" strokeLinejoin="miter" />
  </svg>
);

/**
 * Ikon Chevron Energi Download / Upload.
 */
export const EnergonArrowDown: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className={className} aria-hidden="true">
    <path d="M12 3V17" />
    <path d="M6 12L12 18L18 12" />
    <path d="M5 20.5H19" strokeOpacity="0.7" />
  </svg>
);

export const EnergonArrowUp: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className={className} aria-hidden="true">
    <path d="M12 21V7" />
    <path d="M6 12L12 6L18 12" />
    <path d="M5 3.5H19" strokeOpacity="0.7" />
  </svg>
);

/**
 * Ikon Chip Prosesor Cybertron (APK & Termux).
 */
export const MechaChipIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M7 5H17L19 7V17L17 19H7L5 17V7L7 5Z" fill="currentColor" fillOpacity="0.14" />
    <path d="M10 9H14L15 10V14L14 15H10L9 14V10L10 9Z" fill="currentColor" fillOpacity="0.45" />
    <path d="M9 2V5M15 2V5M9 19V22M15 19V22M2 9H5M2 15H5M19 9H22M19 15H22" />
  </svg>
);

/**
 * Ikon Radar Optik (Jaringan Hotspot / Scan Perangkat).
 */
export const MechaRadarIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z" strokeOpacity="0.45" />
    <path d="M12 6.5L16 8.8V15.2L12 17.5L8 15.2V8.8L12 6.5Z" />
    <path d="M12 10L14 12L12 14L10 12L12 10Z" fill="currentColor" />
  </svg>
);

/**
 * Ikon Grafik Gelombang Energon.
 */
export const MechaGraphIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
    <path d="M3 18L8 12L12 15L17 7L21 9" />
    <path d="M17 7H21V11" />
    <path d="M3 20.5H21" strokeOpacity="0.45" />
  </svg>
);

/**
 * Ikon Holo-Plate Log Aktivitas.
 */
export const MechaLogIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
    <path d="M6 3H18L20 5V19L18 21H6L4 19V5L6 3Z" fill="currentColor" fillOpacity="0.12" />
    <path d="M8 8.5H16M8 12.5H14M8 16.5H12" />
  </svg>
);

/**
 * Ikon Unit Perangkat bergaya armor mecha (Android, iPhone, Laptop, TV).
 */
export const MechaUnitIcon: React.FC<{ type: NetPulseDeviceType; className?: string }> = ({
  type,
  className = 'w-5 h-5',
}) => {
  if (type === 'laptop') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
        <path d="M4 5H20L21 7V15H3V7L4 5Z" fill="currentColor" fillOpacity="0.16" />
        <path d="M1.5 18L3 15H21L22.5 18L21 19.5H3L1.5 18Z" />
        <path d="M9.5 10H14.5" strokeOpacity="0.85" />
      </svg>
    );
  }
  if (type === 'tv') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
        <path d="M3 5H21L22 7V16L21 18H3L2 16V7L3 5Z" fill="currentColor" fillOpacity="0.16" />
        <path d="M8 21H16M12 18V21" />
        <path d="M7 9.5H17M7 13.5H12" strokeOpacity="0.7" />
      </svg>
    );
  }
  if (type === 'iphone') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
        <path d="M7.5 2.5H16.5L18.5 4.5V19.5L16.5 21.5H7.5L5.5 19.5V4.5L7.5 2.5Z" fill="currentColor" fillOpacity="0.14" />
        <path d="M10 5.5H14" />
        <path d="M10.5 18.5H13.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className} aria-hidden="true">
      <path d="M7.5 2.5H16.5L18.5 4.5V19.5L16.5 21.5H7.5L5.5 19.5V4.5L7.5 2.5Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M9.5 10L12 12L14.5 10M9.5 14L12 16L14.5 14" strokeOpacity="0.75" />
    </svg>
  );
};

export const MechaSearchIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
    <path d="M10.5 3L17 6.8V14.2L10.5 18L4 14.2V6.8L10.5 3Z" />
    <path d="M16.5 16.5L21 21" />
  </svg>
);

export const MechaCloseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
    <path d="M6 6L18 18M18 6L6 18" />
  </svg>
);
