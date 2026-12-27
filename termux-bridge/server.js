/**
 * NetPulse Termux Bridge Server (Data Asli Hotspot Android)
 * Jalankan di Termux (Android Root):
 *   pkg install nodejs tsu
 *   npm install express cors
 *   su -c "node server.js"
 */
const { exec } = require('child_process');
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const blockedMacs = new Set();
const deviceFirstSeen = new Map();
const dnsLogs = [];

function formatWib(date) {
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }) + ' WIB';
}

function classifyApp(domain) {
  const d = (domain || '').toLowerCase();
  if (d.includes('tiktok')) return 'TikTok';
  if (d.includes('googlevideo') || d.includes('youtube')) return 'YouTube';
  if (d.includes('whatsapp')) return 'WhatsApp';
  if (d.includes('instagram')) return 'Instagram';
  if (d.includes('mobilelegends') || d.includes('moonton')) return 'Mobile Legends';
  if (d.includes('shopee')) return 'Shopee';
  return 'Browser / Lainnya';
}

app.get('/api/status', (_req, res) => {
  exec('ip addr show ap0 2>/dev/null || ip addr show wlan1 2>/dev/null', (_err, stdout) => {
    const hotspotEnabled = Boolean(stdout && stdout.includes('UP'));
    res.json({
      hotspotEnabled,
      ssid: process.env.HOTSPOT_SSID || 'AndroidAP',
      gateway: '192.168.43.1',
    });
  });
});

app.get('/api/devices', (_req, res) => {
  exec('ip neigh show', (err, stdout) => {
    if (err) {
      return res.status(500).json({ error: err.message, devices: [] });
    }
    const now = Date.now();
    const lines = (stdout || '').trim().split('\n').filter(Boolean);
    const devices = lines
      .filter((l) => /REACHABLE|STALE|DELAY/.test(l))
      .map((line) => {
        const parts = line.split(/\s+/);
        const ip = parts[0];
        const mac = (parts[4] || '').toUpperCase();
        if (!deviceFirstSeen.has(mac)) {
          deviceFirstSeen.set(mac, now);
        }
        const firstSeen = deviceFirstSeen.get(mac);
        const latestLog = dnsLogs.find((item) => item.ip === ip);

        return {
          id: mac || ip,
          name: ip,
          type: 'android',
          ip,
          mac,
          connectedTimestamp: firstSeen,
          connectedAtText: formatWib(new Date(firstSeen)),
          blocked: blockedMacs.has(mac),
          currentApp: latestLog ? latestLog.app : 'Aktif',
          currentDesc: latestLog ? latestLog.desc : 'Terdeteksi pada tabel ARP hotspot',
          currentDomain: latestLog ? latestLog.domain : '-',
          currentDownMbps: 0,
          currentUpMbps: 0,
          totalDownMB: 0,
          totalUpMB: 0,
          history: dnsLogs
            .filter((item) => item.ip === ip)
            .slice(0, 15)
            .map((item) => ({
              time: item.timestamp,
              app: item.app,
              desc: item.desc,
              domain: item.domain,
            })),
        };
      });

    res.json({ devices });
  });
});

app.get('/api/logs', (_req, res) => {
  res.json({ logs: dnsLogs.slice(0, 40) });
});

app.post('/api/devices/:mac/block', (req, res) => {
  const mac = String(req.params.mac || '').toUpperCase();
  const { blocked } = req.body || {};
  if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) {
    return res.status(400).json({ error: 'Format MAC address tidak valid' });
  }

  const ruleAction = blocked ? '-I' : '-D';
  const cmd = `iptables ${ruleAction} FORWARD -m mac --mac-source ${mac} -j DROP`;
  exec(cmd, (err) => {
    if (err) {
      return res.status(500).json({ error: `Gagal menjalankan iptables: ${err.message}` });
    }
    if (blocked) blockedMacs.add(mac);
    else blockedMacs.delete(mac);
    res.json({ ok: true, mac, blocked: Boolean(blocked) });
  });
});

// Opsional: catat kueri DNS yang diposting oleh collector eksternal / tcpdump pipe
app.post('/api/dns-event', (req, res) => {
  const { ip, domain } = req.body || {};
  if (!ip || !domain) return res.status(400).json({ error: 'ip dan domain wajib diisi' });
  const entry = {
    id: `dns-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatWib(new Date()),
    ip: String(ip),
    deviceName: String(ip),
    app: classifyApp(domain),
    desc: 'Kueri DNS terdeteksi',
    domain: String(domain),
    speed: '-',
  };
  dnsLogs.unshift(entry);
  if (dnsLogs.length > 100) dnsLogs.pop();
  res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`NetPulse Termux Bridge aktif di http://0.0.0.0:${PORT}`);
});
