/**
 * Database offline IEEE OUI (Organizationally Unique Identifier) global
 * untuk mengenali pabrikan perangkat berdasarkan 3 byte pertama MAC address.
 * Catatan: perangkat Android/iOS/Windows modern memakai Private Wi-Fi Address (MAC Acak).
 */
export const MAC_OUI_DB: Record<string, string> = {
  // Apple
  '00:03:93': 'Apple',
  '00:1C:B3': 'Apple',
  '00:23:12': 'Apple',
  '28:6A:BA': 'Apple',
  '3C:22:FB': 'Apple',
  '40:6C:8F': 'Apple',
  '64:76:BA': 'Apple',
  'AC:87:A3': 'Apple',
  'A4:83:E7': 'Apple',
  'F0:18:98': 'Apple',
  'DC:86:D8': 'Apple',

  // Samsung
  '00:00:F0': 'Samsung',
  '00:07:AB': 'Samsung',
  '00:12:47': 'Samsung',
  '00:12:FB': 'Samsung',
  '00:16:32': 'Samsung',
  '28:98:7B': 'Samsung',
  '48:BC:E1': 'Samsung',
  '50:01:BB': 'Samsung',
  '84:38:35': 'Samsung',
  '8C:79:F5': 'Samsung',
  'CC:F9:E8': 'Samsung',
  'D0:D0:03': 'Samsung',

  // Xiaomi / Redmi / POCO
  '00:9E:C8': 'Xiaomi / Redmi',
  '00:EC:0A': 'Xiaomi / Redmi',
  '04:C8:07': 'Xiaomi / Redmi',
  '34:80:B3': 'Xiaomi / Redmi',
  '50:4F:3B': 'Xiaomi / Redmi',
  '5C:40:71': 'Xiaomi / Redmi',
  '64:09:80': 'Xiaomi / Redmi',
  '68:DF:DD': 'Xiaomi / Redmi',
  '7C:1D:D9': 'Xiaomi / Redmi',
  'A4:C3:BE': 'Xiaomi / Redmi',
  'EC:30:B3': 'Xiaomi / Redmi',
  'F8:A4:5F': 'Xiaomi / Redmi',

  // OPPO
  '00:09:6B': 'OPPO',
  '04:E6:76': 'OPPO',
  '08:DD:03': 'OPPO',
  '18:D7:17': 'OPPO',
  '60:AB:67': 'OPPO',
  'AC:F1:08': 'OPPO',
  'C8:3A:6B': 'OPPO',
  'DC:09:4C': 'OPPO',
  'DC:B4:CA': 'OPPO',
  'E4:40:97': 'OPPO',

  // vivo / iQOO
  '00:60:57': 'vivo',
  '00:9C:C0': 'vivo',
  '20:34:FB': 'vivo',
  '64:EC:65': 'vivo',
  '6C:AB:1B': 'vivo',
  '88:79:7B': 'vivo',
  'B4:6E:10': 'vivo',
  'C0:CC:B1': 'vivo',
  'D4:98:B9': 'vivo',
  'F4:84:89': 'vivo',

  // Realme
  '0C:90:43': 'Realme',
  '30:52:CB': 'Realme',
  '5C:A0:6C': 'Realme',
  '64:A2:F8': 'Realme',
  '64:CA:80': 'Realme',
  '74:5C:8B': 'Realme',
  'C4:6D:E2': 'Realme',

  // Huawei / Honor
  '00:18:82': 'Huawei',
  '00:25:9E': 'Huawei',
  '00:E0:FC': 'Huawei',
  '10:71:00': 'Huawei',
  '4C:1F:CC': 'Huawei',
  '78:F7:BC': 'Huawei',
  '88:86:03': 'Huawei',
  'E0:06:30': 'Huawei',
  '04:79:75': 'Honor',
  '08:E0:21': 'Honor',
  '0C:B9:83': 'Honor',
  '2C:B3:01': 'Honor',

  // OnePlus
  '2C:A7:EF': 'OnePlus',
  '48:01:C5': 'OnePlus',
  '5C:3C:27': 'OnePlus',
  '64:A2:F9': 'OnePlus',
  '94:65:2D': 'OnePlus',
  '98:28:A6': 'OnePlus',
  'C0:EE:FB': 'OnePlus',

  // Transsion (Infinix / TECNO / itel)
  '0C:01:DB': 'Infinix',
  '28:D2:5A': 'Infinix',
  '3C:56:6E': 'Infinix',
  'E8:C2:DD': 'Infinix',
  '04:01:BB': 'TECNO',
  '04:94:6B': 'TECNO',
  '08:ED:9D': 'TECNO',
  '4C:A3:A7': 'TECNO',
  '50:66:7C': 'Transsion (Infinix/TECNO)',
  '9C:A5:B4': 'Transsion (Infinix/TECNO)',
  'CC:FA:00': 'Transsion (Infinix/TECNO)',

  // Motorola & Nokia
  '00:B8:B6': 'Motorola',
  '00:FA:DE': 'Motorola',
  '04:D3:95': 'Motorola',
  '50:16:F4': 'Motorola',
  'D4:5E:89': 'Motorola',
  '00:02:EE': 'Nokia',
  '28:6F:B9': 'Nokia',
  '3C:25:D7': 'Nokia',
  'F4:F5:A5': 'Nokia',

  // Google
  '00:1A:11': 'Google',
  '3C:5A:B4': 'Google',
  'F4:F5:D8': 'Google',
  'F4:5C:89': 'Google',

  // Sony
  '00:04:1F': 'Sony',
  '00:13:A9': 'Sony PlayStation',
  '2C:CC:44': 'Sony',
  '70:9E:29': 'Sony',

  // LG
  '00:0E:C6': 'LG',
  '38:8C:50': 'LG',
  '64:BC:0C': 'LG',
  'AC:63:BE': 'LG',

  // Intel / PC
  '00:13:E8': 'Intel (PC/Laptop)',
  '00:1E:65': 'Intel (PC/Laptop)',
  '00:27:10': 'Intel (PC/Laptop)',
  '48:51:B7': 'Intel (PC/Laptop)',
  '70:6F:6F': 'Intel (PC/Laptop)',
  '80:86:F2': 'Intel (PC/Laptop)',
  'A4:C4:94': 'Intel (PC/Laptop)',

  // Microsoft
  '00:17:FA': 'Microsoft',
  '00:22:48': 'Microsoft',
  '04:5D:4B': 'Microsoft',
  '28:18:78': 'Microsoft',
  '7C:ED:8D': 'Microsoft',

  // Dell / HP / Lenovo / ASUS / Acer
  '00:14:22': 'Dell',
  '00:1E:4F': 'Dell',
  '00:21:70': 'Dell',
  '14:FE:B5': 'Dell',
  '34:17:EB': 'Dell',
  'B8:2A:72': 'Dell',
  '00:11:0A': 'HP',
  '00:1E:0B': 'HP',
  '00:23:7D': 'HP',
  '3C:D9:2B': 'HP',
  '68:B5:99': 'HP',
  '74:40:BB': 'HP',
  '00:12:FE': 'Lenovo',
  '00:23:C9': 'Lenovo',
  '28:7F:CF': 'Lenovo',
  '54:EE:75': 'Lenovo',
  '70:72:CF': 'Lenovo',
  'AC:16:D8': 'Lenovo',
  '00:11:D8': 'ASUS',
  '04:92:26': 'ASUS',
  '2C:4D:54': 'ASUS',
  'AC:9E:17': 'ASUS',
  '00:1B:38': 'Acer',
  '28:37:37': 'Acer',
  'B4:6D:83': 'Acer',

  // Nintendo / Amazon / Networking / IoT / Silicon
  '00:1A:E9': 'Nintendo',
  '1C:45:86': 'Nintendo',
  'A4:C0:E1': 'Nintendo',
  'E8:4E:06': 'Nintendo',
  '68:37:E9': 'Amazon',
  '74:C2:46': 'Amazon',
  'FC:65:DE': 'Amazon',
  '00:0A:EB': 'TP-Link',
  '50:C7:BF': 'TP-Link',
  'C0:25:E9': 'TP-Link',
  'E8:CC:18': 'TP-Link',
  '18:FE:34': 'Espressif IoT',
  '24:0A:C4': 'Espressif IoT',
  '30:AE:A4': 'Espressif IoT',
  '48:E7:29': 'Espressif IoT',
  '00:03:7F': 'Qualcomm Atheros',
  '00:1C:BF': 'Qualcomm',
  '28:6D:CD': 'Qualcomm',
  '94:B8:6D': 'Qualcomm',
  '00:0C:E7': 'MediaTek',
  '28:3A:4D': 'MediaTek',
  'CC:32:E5': 'MediaTek',
  '00:E0:4C': 'Realtek',
  '24:5E:BE': 'Realtek',
  '00:10:18': 'Broadcom',
  '00:1A:6B': 'Broadcom',
  'B8:27:EB': 'Raspberry Pi',
  'D8:3B:BF': 'Broadcom',
};

export const BRAND_PRESETS = [
  'Samsung',
  'Apple / iPhone',
  'Xiaomi / Redmi',
  'OPPO',
  'vivo',
  'Realme',
  'Infinix',
  'TECNO',
  'Huawei',
  'Honor',
  'OnePlus',
  'ASUS',
  'Laptop Windows',
  'Smart TV',
];

export function isRandomizedMac(mac: string): boolean {
  if (!mac || mac.length < 2) return false;
  const secondChar = mac.trim().charAt(1).toUpperCase();
  return secondChar === '2' || secondChar === '6' || secondChar === 'A' || secondChar === 'E';
}

export function lookupMacVendor(mac: string): string {
  const clean = (mac || '').trim().toUpperCase();
  if (!clean || clean === '-' || clean === '00:00:00:00:00:00') return '';
  if (isRandomizedMac(clean)) return 'MAC Acak (Privasi)';
  const prefix = clean.slice(0, 8);
  return MAC_OUI_DB[prefix] || '';
}
