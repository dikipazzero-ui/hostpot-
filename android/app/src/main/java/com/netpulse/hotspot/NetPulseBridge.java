package com.netpulse.hotspot;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.TrafficStats;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Log;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.InputStreamReader;
import java.lang.reflect.Method;
import java.net.ConnectException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import java.nio.charset.StandardCharsets;

/**
 * Jembatan native Android <-> WebView (window.NetPulseNative) untuk HOSTPOT+.
 * Fokus mendeteksi perangkat yang menempel ke hotspot (non-root & root),
 * waktu tertaut WIB, durasi, serta pemakaian data (KB / MB / GB).
 */
public class NetPulseBridge {
    private static final String TAG = "HostpotBridge";
    public static final String PREFS_NAME = "netpulse_prefs";
    public static final String KEY_AUTO_START = "auto_start_enabled";
    private static final Pattern MAC_PATTERN = Pattern.compile("^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$");
    private static final String[] HOTSPOT_IFACE_KEYWORDS = {
        "ap0", "ap1", "ap_br", "softap", "swlan", "wlan1", "wlan2", "wlan3",
        "rndis", "bt-pan", "p2p", "bridge", "tether", "usb0"
    };
    private static final String[] EXCLUDED_IFACE_PREFIXES = {
        "lo", "rmnet", "ccmni", "dummy", "tun", "ppp", "sit", "ip6", "v4-rmnet", "epdg", "clat"
    };
    // Port yang umum menjawab cepat (open atau ECONNREFUSED) sekaligus membantu identifikasi jenis perangkat
    private static final int[] PROBE_PORTS = {80, 443, 62078, 7000, 445, 8008, 5353};

    private final Context context;
    private final MainActivity activity;

    // Cache koneksi & pemakaian data real-time
    private static final Map<String, DeviceState> activeDevices = new ConcurrentHashMap<>();
    private static final Set<String> blockedMacs = Collections.synchronizedSet(new HashSet<>());
    private static final List<JSONObject> activityLogs = new CopyOnWriteArrayList<>();

    private static final AtomicBoolean scanInProgress = new AtomicBoolean(false);
    private static volatile long lastScanFinishedMs = 0L;
    private static volatile int lastDetectedClientCount = 0;

    private static long lastSampleTimeMs = 0L;
    private static long lastRxBytes = -1L;
    private static long lastTxBytes = -1L;
    private static long lastRxPackets = -1L;
    private static long lastTxPackets = -1L;
    private static long sessionStartRxBytes = -1L;
    private static long sessionStartTxBytes = -1L;
    private static double lastDownMbps = 0.0;
    private static double lastUpMbps = 0.0;
    private static boolean lastHotspotState = false;
    private static String lastIfaceName = "";
    private static Boolean cachedRootAvailable = null;

    public NetPulseBridge(MainActivity activity) {
        this.activity = activity;
        this.context = activity.getApplicationContext();
    }

    public static class HotspotInfo {
        public boolean enabled;
        public String iface = "";
        public String gateway = "";
        public String subnetPrefix = "";
        public String ssid = "Hotspot Android";
        public NetworkInterface netInterface = null;
    }

    public static class DeviceState {
        public String id;
        public String ip;
        public String mac;
        public String name;
        public String iface;
        public String type;
        public String vendor;
        public String brand;
        public String fingerprint;
        public String detectMethod;
        public long firstSeenMs;
        public long lastSeenMs;
        public long totalDownBytes;
        public long totalUpBytes;
        public long downPackets;
        public long upPackets;
        public double currentDownMbps;
        public double currentUpMbps;
        public double peakDownMbps;
        public double peakUpMbps;
        public int missedScans;
    }

    public static String formatWaktuWib(long timeMs) {
        SimpleDateFormat sdf = new SimpleDateFormat("dd MMM yyyy, HH:mm:ss", new Locale("id", "ID"));
        return sdf.format(new Date(timeMs)) + " WIB";
    }

    public static String formatDataSmart(long bytes) {
        double b = Math.max(0, bytes);
        if (b >= 1024.0 * 1024.0 * 1024.0) {
            return String.format(Locale.US, "%.2f GB", b / (1024.0 * 1024.0 * 1024.0));
        }
        if (b >= 1024.0 * 1024.0) {
            return String.format(Locale.US, "%.1f MB", b / (1024.0 * 1024.0));
        }
        return String.format(Locale.US, "%.0f KB", b / 1024.0);
    }

    public static synchronized void pushEventLog(String deviceName, String eventType, String desc, String ref, String dataText) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("id", "evt-" + System.currentTimeMillis() + "-" + (int) (Math.random() * 1000));
            obj.put("timestamp", formatWaktuWib(System.currentTimeMillis()));
            obj.put("deviceName", deviceName);
            obj.put("app", eventType);
            obj.put("desc", desc);
            obj.put("domain", ref);
            obj.put("speed", dataText);
            activityLogs.add(0, obj);
            while (activityLogs.size() > 80) {
                activityLogs.remove(activityLogs.size() - 1);
            }
        } catch (Exception ignored) {
        }
    }

    private static boolean isExcludedIface(String lowerName) {
        for (String prefix : EXCLUDED_IFACE_PREFIXES) {
            if (lowerName.startsWith(prefix)) return true;
        }
        return false;
    }

    private static boolean isLikelyHotspotIface(String lowerName) {
        for (String kw : HOTSPOT_IFACE_KEYWORDS) {
            if (lowerName.contains(kw)) return true;
        }
        return false;
    }

    private static boolean isPrivateIpv4(String ip) {
        return ip.startsWith("192.168.") || ip.startsWith("10.")
            || ip.matches("^172\\.(1[6-9]|2[0-9]|3[0-1])\\..*");
    }

    private static String extractSubnetPrefix(String ip) {
        int lastDot = ip != null ? ip.lastIndexOf('.') : -1;
        return lastDot > 0 ? ip.substring(0, lastDot + 1) : "";
    }

    private static String extractIpv4(NetworkInterface nif) {
        Enumeration<InetAddress> addrs = nif.getInetAddresses();
        while (addrs != null && addrs.hasMoreElements()) {
            InetAddress addr = addrs.nextElement();
            if (!addr.isLoopbackAddress() && addr instanceof Inet4Address) {
                String host = addr.getHostAddress();
                if (host != null && isPrivateIpv4(host)) return host;
            }
        }
        return "";
    }

    public static HotspotInfo detectHotspotInfo(Context ctx) {
        HotspotInfo info = new HotspotInfo();
        boolean reflectionSaysEnabled = false;

        // 1. Cek reflection WifiManager (cepat & membantu membaca status + SSID)
        try {
            WifiManager wifi = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                try {
                    Method isApEnabled = wifi.getClass().getDeclaredMethod("isWifiApEnabled");
                    isApEnabled.setAccessible(true);
                    Object result = isApEnabled.invoke(wifi);
                    if (result instanceof Boolean && (Boolean) result) {
                        reflectionSaysEnabled = true;
                    }
                } catch (Exception ignored) {
                }
                if (!reflectionSaysEnabled) {
                    try {
                        Method getApState = wifi.getClass().getDeclaredMethod("getWifiApState");
                        getApState.setAccessible(true);
                        Object stateObj = getApState.invoke(wifi);
                        if (stateObj instanceof Integer && (Integer) stateObj == 13) {
                            reflectionSaysEnabled = true;
                        }
                    } catch (Exception ignored) {
                    }
                }
                try {
                    Method getConfig = wifi.getClass().getDeclaredMethod("getWifiApConfiguration");
                    getConfig.setAccessible(true);
                    Object cfgObj = getConfig.invoke(wifi);
                    if (cfgObj instanceof WifiConfiguration) {
                        WifiConfiguration cfg = (WifiConfiguration) cfgObj;
                        if (cfg.SSID != null && !cfg.SSID.trim().isEmpty()) {
                            info.ssid = cfg.SSID.replace("\"", "");
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        } catch (Exception ignored) {
        }

        // 2. Cari interface jaringan hotspot aktif (menangani nama acak Android 11–15 / ColorOS / MIUI / OneUI)
        HotspotInfo fallbackNonWlan0 = null;
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface nif = interfaces.nextElement();
                String name = nif.getName() != null ? nif.getName().toLowerCase(Locale.US) : "";
                if (name.isEmpty() || isExcludedIface(name) || !nif.isUp()) continue;

                String ipv4 = extractIpv4(nif);
                if (ipv4.isEmpty()) continue;

                if (isLikelyHotspotIface(name)) {
                    info.enabled = true;
                    info.iface = name;
                    info.gateway = ipv4;
                    info.subnetPrefix = extractSubnetPrefix(ipv4);
                    info.netInterface = nif;
                    break;
                }

                // Simpan kandidat selain wlan0 (atau wlan0 jika reflection AP aktif)
                if (!"wlan0".equals(name) || reflectionSaysEnabled) {
                    if (fallbackNonWlan0 == null || !"wlan0".equals(name)) {
                        fallbackNonWlan0 = new HotspotInfo();
                        fallbackNonWlan0.enabled = true;
                        fallbackNonWlan0.iface = name;
                        fallbackNonWlan0.gateway = ipv4;
                        fallbackNonWlan0.subnetPrefix = extractSubnetPrefix(ipv4);
                        fallbackNonWlan0.ssid = info.ssid;
                        fallbackNonWlan0.netInterface = nif;
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Gagal cek NetworkInterface: " + e.getMessage());
        }

        if (!info.enabled && fallbackNonWlan0 != null) {
            info = fallbackNonWlan0;
        }

        if (reflectionSaysEnabled) {
            info.enabled = true;
        }

        // 3. Fallback root (ip addr)
        if (!info.enabled && isRootAvailable()) {
            String out = runShell("ip -4 addr show 2>/dev/null", true);
            for (String block : out.split("\\n(?=\\d+:)")) {
                String lower = block.toLowerCase(Locale.US);
                if (!lower.contains("state up") && !lower.contains(",up")) continue;
                for (String kw : HOTSPOT_IFACE_KEYWORDS) {
                    if (lower.contains(kw)) {
                        String[] tokens = block.split("\\s+");
                        for (int i = 0; i < tokens.length - 1; i++) {
                            if ("inet".equals(tokens[i])) {
                                String ip = tokens[i + 1].split("/")[0];
                                if (isPrivateIpv4(ip)) {
                                    info.enabled = true;
                                    info.gateway = ip;
                                    info.subnetPrefix = extractSubnetPrefix(ip);
                                    info.iface = tokens.length > 1 ? tokens[1].replace(":", "") : kw;
                                    break;
                                }
                            }
                        }
                        if (info.enabled) break;
                    }
                }
                if (info.enabled) break;
            }
        }

        if (info.enabled && info.gateway.isEmpty()) {
            info.gateway = "192.168.43.1";
            info.subnetPrefix = "192.168.43.";
        }

        // Catat perubahan status hotspot
        if (info.enabled != lastHotspotState) {
            lastHotspotState = info.enabled;
            if (!info.enabled) {
                activeDevices.clear();
                lastDetectedClientCount = 0;
            }
            pushEventLog(
                "Hotspot Perangkat",
                "Status Hotspot",
                info.enabled
                    ? "Hotspot dinyalakan" + (info.iface.isEmpty() ? "" : " (" + info.iface + ")")
                    : "Hotspot dimatikan",
                info.gateway.isEmpty() ? "-" : info.gateway,
                "-"
            );
        }

        lastIfaceName = info.iface;
        return info;
    }

    private static boolean isRootAvailable() {
        if (cachedRootAvailable != null) return cachedRootAvailable;
        String[] paths = {
            "/system/bin/su", "/system/xbin/su", "/sbin/su",
            "/system/sd/xbin/su", "/data/local/su", "/data/local/bin/su"
        };
        for (String p : paths) {
            if (new File(p).exists()) {
                cachedRootAvailable = true;
                return true;
            }
        }
        cachedRootAvailable = false;
        return false;
    }

    private static String runShell(String command, boolean asRoot) {
        StringBuilder sb = new StringBuilder();
        Process proc = null;
        try {
            String[] cmd = asRoot ? new String[]{"su", "-c", command} : new String[]{"sh", "-c", command};
            proc = Runtime.getRuntime().exec(cmd);
            BufferedReader reader = new BufferedReader(new InputStreamReader(proc.getInputStream()));
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line).append('\n');
            }
            reader.close();
            proc.waitFor();
        } catch (Exception ignored) {
        } finally {
            if (proc != null) proc.destroy();
        }
        return sb.toString();
    }

    private static long readLongFromFile(String path) {
        try (BufferedReader br = new BufferedReader(new FileReader(path))) {
            String line = br.readLine();
            if (line != null) return Long.parseLong(line.trim());
        } catch (Exception ignored) {
        }
        return -1L;
    }

    private static long[] readTrafficBytes(String hotspotIface) {
        if (hotspotIface != null && !hotspotIface.isEmpty()) {
            long ifaceRx = readLongFromFile("/sys/class/net/" + hotspotIface + "/statistics/rx_bytes");
            long ifaceTx = readLongFromFile("/sys/class/net/" + hotspotIface + "/statistics/tx_bytes");
            if (ifaceRx >= 0 && ifaceTx >= 0) {
                // Dari sudut pandang HP host: TX di interface AP = data Download klien, RX = data Upload klien
                return new long[]{ifaceTx, ifaceRx};
            }
        }
        long totalRx = TrafficStats.getTotalRxBytes();
        long totalTx = TrafficStats.getTotalTxBytes();
        if (totalRx >= 0 && totalTx >= 0) {
            return new long[]{totalRx, totalTx};
        }
        return new long[]{0L, 0L};
    }

    private static long[] readPacketCounts(String hotspotIface) {
        if (hotspotIface != null && !hotspotIface.isEmpty()) {
            long ifaceRx = readLongFromFile("/sys/class/net/" + hotspotIface + "/statistics/rx_packets");
            long ifaceTx = readLongFromFile("/sys/class/net/" + hotspotIface + "/statistics/tx_packets");
            if (ifaceRx >= 0 && ifaceTx >= 0) {
                return new long[]{ifaceTx, ifaceRx};
            }
        }
        return new long[]{-1L, -1L};
    }

    private static synchronized double[] sampleTrafficAndDistribute(String hotspotIface) {
        long now = System.currentTimeMillis();
        long[] bytes = readTrafficBytes(hotspotIface);
        long[] pkts = readPacketCounts(hotspotIface);
        long rx = bytes[0];
        long tx = bytes[1];
        long rxP = pkts[0];
        long txP = pkts[1];

        if (sessionStartRxBytes < 0 || rx < sessionStartRxBytes) sessionStartRxBytes = rx;
        if (sessionStartTxBytes < 0 || tx < sessionStartTxBytes) sessionStartTxBytes = tx;

        if (lastSampleTimeMs > 0 && lastRxBytes >= 0 && lastTxBytes >= 0) {
            double dtSec = (now - lastSampleTimeMs) / 1000.0;
            if (dtSec >= 0.4) {
                long dRx = Math.max(0L, rx - lastRxBytes);
                long dTx = Math.max(0L, tx - lastTxBytes);
                long dRxP = (rxP >= 0 && lastRxPackets >= 0) ? Math.max(0L, rxP - lastRxPackets) : 0L;
                long dTxP = (txP >= 0 && lastTxPackets >= 0) ? Math.max(0L, txP - lastTxPackets) : 0L;
                lastDownMbps = (dRx * 8.0) / (dtSec * 1_000_000.0);
                lastUpMbps = (dTx * 8.0) / (dtSec * 1_000_000.0);

                // Bagikan delta pemakaian data hotspot ke perangkat tertaut yang aktif
                List<DeviceState> activeUnblocked = new ArrayList<>();
                for (DeviceState d : activeDevices.values()) {
                    if (!blockedMacs.contains(d.mac) && !blockedMacs.contains(d.ip)) {
                        activeUnblocked.add(d);
                    }
                }
                int count = activeUnblocked.size();
                if (count > 0) {
                    long perDown = dRx / count;
                    long perUp = dTx / count;
                    long perDownP = dRxP / count;
                    long perUpP = dTxP / count;
                    double perDownMbps = lastDownMbps / count;
                    double perUpMbps = lastUpMbps / count;
                    for (DeviceState d : activeUnblocked) {
                        d.totalDownBytes += perDown;
                        d.totalUpBytes += perUp;
                        d.downPackets += perDownP;
                        d.upPackets += perUpP;
                        d.currentDownMbps = round2(perDownMbps);
                        d.currentUpMbps = round2(perUpMbps);
                        if (d.currentDownMbps > d.peakDownMbps) d.peakDownMbps = d.currentDownMbps;
                        if (d.currentUpMbps > d.peakUpMbps) d.peakUpMbps = d.currentUpMbps;
                    }
                }

                lastSampleTimeMs = now;
                lastRxBytes = rx;
                lastTxBytes = tx;
                lastRxPackets = rxP;
                lastTxPackets = txP;
            }
        } else {
            lastSampleTimeMs = now;
            lastRxBytes = rx;
            lastTxBytes = tx;
            lastRxPackets = rxP;
            lastTxPackets = txP;
        }

        double totalDownMB = Math.max(0.0, (rx - sessionStartRxBytes) / (1024.0 * 1024.0));
        double totalUpMB = Math.max(0.0, (tx - sessionStartTxBytes) / (1024.0 * 1024.0));

        return new double[]{
            round1(lastDownMbps),
            round1(lastUpMbps),
            totalDownMB,
            totalUpMB
        };
    }

    private static double round1(double val) {
        return Math.round(val * 10.0) / 10.0;
    }

    private static double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }

    /**
     * Memicu pemindaian klien hotspot di thread latar belakang tanpa memblokir WebView.
     */
    public static void triggerBackgroundScan(Context ctx, boolean force) {
        long now = System.currentTimeMillis();
        if (!force && (now - lastScanFinishedMs) < 3500L) return;
        if (!scanInProgress.compareAndSet(false, true)) return;

        new Thread(() -> {
            try {
                HotspotInfo info = detectHotspotInfo(ctx.getApplicationContext());
                if (info.enabled) {
                    scanAndUpdateClients(info);
                } else {
                    activeDevices.clear();
                    lastDetectedClientCount = 0;
                }
            } catch (Exception e) {
                Log.w(TAG, "Scan error: " + e.getMessage());
            } finally {
                lastScanFinishedMs = System.currentTimeMillis();
                scanInProgress.set(false);
            }
        }, "HostpotScanner").start();
    }

    private static class DiscoveredClient {
        String ip;
        String mac;
        String iface;
        String method;
        String hostname = "";
        String ssdpInfo = "";
        final Set<Integer> openPorts = Collections.synchronizedSet(new HashSet<>());
    }

    private static void scanAndUpdateClients(HotspotInfo info) {
        Map<String, DiscoveredClient> foundByIp = new ConcurrentHashMap<>();
        Map<String, String> dhcpNames = new ConcurrentHashMap<>();

        // Metode 0: Baca DHCP leases jika tersedia (root / ROM tertentu -> nama HP & MAC asli!)
        readDhcpLeases(info, foundByIp, dhcpNames);

        // Metode 1: /proc/net/arp (Android <= 9 & beberapa ROM)
        readProcNetArp(info, foundByIp);

        // Metode 2: ip neigh show (non-root)
        parseIpNeigh(runShell("ip neigh show 2>/dev/null", false), info, foundByIp, "Neighbor");

        // Metode 3: su -c ip neigh show (root)
        if (isRootAvailable()) {
            parseIpNeigh(runShell("ip neigh show 2>/dev/null", true), info, foundByIp, "Root Neighbor");
        }

        // Metode 4: Pemindaian aktif subnet /24 (bekerja NON-ROOT di Android 10–15!)
        // Mengirim TCP connect cepat, ICMP, mDNS DNS-SD, SSDP, & NetBIOS
        if (info.subnetPrefix != null && !info.subnetPrefix.isEmpty()) {
            wakeSubnetWithMdns(info);
            probeSubnetActive(info, foundByIp);
            discoverMdnsNames(info, foundByIp);
            discoverSsdpDevices(info, foundByIp);

            // Panen ulang ARP & neighbor setelah probe agar perangkat yang diam/firewall tetap tertangkap
            readProcNetArp(info, foundByIp);
            parseIpNeigh(runShell("ip neigh show 2>/dev/null", false), info, foundByIp, "Neighbor");
            if (isRootAvailable()) {
                parseIpNeigh(runShell("ip neigh show 2>/dev/null", true), info, foundByIp, "Root Neighbor");
                readDhcpLeases(info, foundByIp, dhcpNames);
            }
        }

        // Perkaya identitas perangkat aktif via DHCP, NetBIOS (Windows PC), & banner Cast/HTTP
        for (DiscoveredClient c : foundByIp.values()) {
            String dhcpName = dhcpNames.get(c.ip);
            if ((c.hostname == null || c.hostname.isEmpty()) && dhcpName != null && !dhcpName.isEmpty()) {
                c.hostname = dhcpName;
            }
            if (c.hostname == null || c.hostname.isEmpty()) {
                String nbName = queryNetBiosName(c.ip, info);
                if (!nbName.isEmpty()) c.hostname = nbName;
            }
            if (!c.openPorts.isEmpty()) {
                String banner = grabDeviceBanner(c.ip, c.openPorts, info);
                if (!banner.isEmpty()) {
                    if (c.ssdpInfo == null || c.ssdpInfo.isEmpty()) c.ssdpInfo = banner;
                    if ((c.hostname == null || c.hostname.isEmpty()) && !banner.toLowerCase(Locale.US).contains("/")) {
                        c.hostname = banner;
                    }
                }
            }
        }

        long now = System.currentTimeMillis();
        Set<String> seenKeys = new HashSet<>();

        for (DiscoveredClient c : foundByIp.values()) {
            // Gunakan MAC sebagai kunci jika tersedia, jika non-root pakai IP
            String key = (c.mac != null && !c.mac.equals("-") && isValidMac(c.mac)) ? c.mac : c.ip;
            seenKeys.add(key);

            String rawName = (c.hostname != null && !c.hostname.isEmpty())
                ? c.hostname
                : resolveDeviceName(c.ip);
            String vendor = MacOuiDatabase.lookupVendor(c.mac);
            String brandFromName = MacOuiDatabase.extractBrandFromName(rawName);
            if (brandFromName.isEmpty()) brandFromName = MacOuiDatabase.extractBrandFromName(c.ssdpInfo);
            String brand = !brandFromName.isEmpty()
                ? brandFromName
                : (!vendor.isEmpty() && !vendor.startsWith("MAC Acak") ? vendor : "");

            // Jika belum ketemu merek tapi port khas terbuka, beri label merek/tipe yang jelas
            if (brand.isEmpty()) {
                if (c.openPorts.contains(62078) || c.openPorts.contains(7000)) brand = "Apple / iPhone";
                else if (c.openPorts.contains(445) || c.openPorts.contains(139) || c.openPorts.contains(3389)) brand = "PC / Laptop Windows";
                else if (c.openPorts.contains(8008) || c.openPorts.contains(8009)) brand = "Smart TV / Chromecast";
            }

            // Susun nama tampil yang deskriptif (hindari hanya angka jika merek terdeteksi)
            String suffix = c.ip.contains(".") ? c.ip.substring(c.ip.lastIndexOf('.') + 1) : c.ip;
            String displayName = rawName;
            if (rawName.startsWith("Perangkat #")) {
                displayName = !brand.isEmpty()
                    ? brand + " (." + suffix + ")"
                    : "HP / Perangkat (." + suffix + ")";
            } else if (!brand.isEmpty() && !rawName.toLowerCase(Locale.US).contains(brand.toLowerCase(Locale.US))) {
                displayName = brand + " · " + rawName;
            }

            String inferredType = MacOuiDatabase.inferDeviceType(displayName, brand.isEmpty() ? vendor : brand, c.openPorts);
            String fingerprint = MacOuiDatabase.inferFingerprintLabel(brand.isEmpty() ? vendor : brand, c.openPorts, c.ssdpInfo, displayName);

            DeviceState existing = activeDevices.get(key);
            if (existing == null) {
                // Cek apakah sebelumnya ada entry dengan IP yang sama (misal baru dapat MAC)
                for (DeviceState old : activeDevices.values()) {
                    if (old.ip.equals(c.ip)) {
                        existing = old;
                        break;
                    }
                }
            }

            if (existing == null) {
                DeviceState state = new DeviceState();
                state.id = key;
                state.ip = c.ip;
                state.mac = (c.mac != null && isValidMac(c.mac)) ? c.mac : "-";
                state.iface = c.iface != null ? c.iface : info.iface;
                state.detectMethod = c.method;
                state.firstSeenMs = now;
                state.lastSeenMs = now;
                state.missedScans = 0;
                state.name = displayName;
                state.vendor = vendor;
                state.brand = brand;
                state.fingerprint = fingerprint;
                state.type = inferredType;
                activeDevices.put(key, state);

                pushEventLog(
                    state.name,
                    "Tersambung",
                    "Perangkat tertaut ke hotspot (" + c.ip
                        + (state.mac.equals("-") ? "" : " · " + state.mac)
                        + (!brand.isEmpty() ? " · " + brand : "") + ")",
                    c.method,
                    formatDataSmart(0)
                );
            } else {
                existing.ip = c.ip;
                if (c.mac != null && isValidMac(c.mac)) {
                    existing.mac = c.mac;
                }
                if ((existing.name.startsWith("Perangkat #") || existing.name.startsWith("HP / Perangkat"))
                        && !displayName.startsWith("HP / Perangkat")) {
                    existing.name = displayName;
                }
                if (!vendor.isEmpty()) {
                    existing.vendor = vendor;
                }
                if (!brand.isEmpty()) {
                    existing.brand = brand;
                }
                if (!fingerprint.startsWith("Belum ") || existing.fingerprint == null || existing.fingerprint.isEmpty()) {
                    existing.fingerprint = fingerprint;
                }
                if (!"android".equals(inferredType) || "android".equals(existing.type)) {
                    existing.type = inferredType;
                }
                existing.lastSeenMs = now;
                existing.missedScans = 0;
                existing.detectMethod = c.method;
            }
        }

        // Hapus perangkat yang sudah tidak merespons selama 3 siklus scan berturut-turut
        for (Map.Entry<String, DeviceState> entry : new ArrayList<>(activeDevices.entrySet())) {
            DeviceState d = entry.getValue();
            if (!seenKeys.contains(entry.getKey()) && !foundByIp.containsKey(d.ip)) {
                d.missedScans += 1;
                if (d.missedScans >= 3) {
                    activeDevices.remove(entry.getKey());
                    pushEventLog(
                        d.name,
                        "Terputus",
                        "Perangkat keluar dari hotspot (" + d.ip + ")",
                        "Total pakai",
                        formatDataSmart(d.totalDownBytes + d.totalUpBytes)
                    );
                }
            }
        }

        lastDetectedClientCount = activeDevices.size();
    }

    private static void readProcNetArp(HotspotInfo info, Map<String, DiscoveredClient> foundByIp) {
        try (BufferedReader br = new BufferedReader(new FileReader("/proc/net/arp"))) {
            String line;
            boolean header = true;
            while ((line = br.readLine()) != null) {
                if (header) {
                    header = false;
                    continue;
                }
                String[] parts = line.trim().split("\\s+");
                if (parts.length >= 6) {
                    String ip = parts[0];
                    String flags = parts[2];
                    String mac = parts[3].toUpperCase(Locale.US);
                    String iface = parts[5];
                    if (isValidIp(ip, info) && isValidMac(mac) && !"0x0".equals(flags)) {
                        putClient(foundByIp, ip, mac, iface, "ARP");
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static void wakeSubnetWithMdns(HotspotInfo info) {
        DatagramSocket socket = null;
        try {
            if (info.gateway != null && !info.gateway.isEmpty()) {
                socket = new DatagramSocket(new InetSocketAddress(InetAddress.getByName(info.gateway), 0));
            } else {
                socket = new DatagramSocket();
            }
            socket.setBroadcast(true);
            byte[] empty = new byte[]{0};
            // Kirim sinyal kecil ke broadcast subnet agar perangkat dalam mode hemat daya bangun
            InetAddress bcast = InetAddress.getByName(info.subnetPrefix + "255");
            socket.send(new DatagramPacket(empty, empty.length, bcast, 5353));
        } catch (Exception ignored) {
        } finally {
            if (socket != null) socket.close();
        }
    }

    private static void probeSubnetActive(HotspotInfo info, Map<String, DiscoveredClient> foundByIp) {
        final String prefix = info.subnetPrefix;
        final String localIp = info.gateway;
        final NetworkInterface hotspotNif = info.netInterface;
        InetAddress tmpBind = null;
        try {
            if (localIp != null && !localIp.isEmpty()) {
                tmpBind = InetAddress.getByName(localIp);
            }
        } catch (Exception ignored) {
        }
        final InetAddress bindAddr = tmpBind;

        // 56 thread agar seluruh rentang .1–.254 selalu selesai dipindai (~2–3 detik)
        ExecutorService pool = Executors.newFixedThreadPool(56);
        for (int i = 1; i <= 254; i++) {
            final String candidateIp = prefix + i;
            if (candidateIp.equals(localIp)) continue;

            pool.execute(() -> {
                if (foundByIp.containsKey(candidateIp)) return;
                Set<Integer> openPorts = new HashSet<>();
                if (isHostAlive(candidateIp, bindAddr, hotspotNif, openPorts)) {
                    putClient(foundByIp, candidateIp, "-", info.iface, "Scan Jaringan");
                    DiscoveredClient client = foundByIp.get(candidateIp);
                    if (client != null && !openPorts.isEmpty()) {
                        client.openPorts.addAll(openPorts);
                    }
                }
            });
        }
        pool.shutdown();
        try {
            pool.awaitTermination(6500, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {
            pool.shutdownNow();
        }
    }

    private static boolean isHostAlive(String ip, InetAddress bindAddr, NetworkInterface hotspotNif, Set<Integer> openPortsOut) {
        boolean alive = false;
        // 1. Cek ICMP/reachability langsung melalui interface hotspot
        try {
            InetAddress addr = InetAddress.getByName(ip);
            if (addr.isReachable(hotspotNif, 0, 90)) {
                alive = true;
            }
        } catch (Exception ignored) {
        }

        // 2. TCP Connect Probe: koneksi diterima (port OPEN -> catat untuk fingerprint merek/tipe!)
        //    ATAU ditolak cepat (ECONNREFUSED) -> perangkat HIDUP!
        for (int port : PROBE_PORTS) {
            Socket socket = null;
            try {
                socket = new Socket();
                if (bindAddr != null) {
                    try {
                        socket.bind(new InetSocketAddress(bindAddr, 0));
                    } catch (Exception ignored) {
                    }
                }
                socket.connect(new InetSocketAddress(ip, port), 65);
                alive = true;
                if (openPortsOut != null) openPortsOut.add(port);
            } catch (ConnectException ce) {
                String msg = ce.getMessage() != null ? ce.getMessage().toLowerCase(Locale.US) : "";
                if (msg.contains("refused") || msg.contains("econnrefused")) {
                    alive = true;
                }
            } catch (Exception ignored) {
                // timeout / unreachable
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        return alive;
    }

    private static void readDhcpLeases(HotspotInfo info, Map<String, DiscoveredClient> foundByIp, Map<String, String> dhcpNames) {
        String[] paths = {
            "/data/misc/dhcp/dnsmasq.leases",
            "/data/misc/apexdata/com.android.tethering/misc/dhcp/dnsmasq.leases"
        };
        for (String path : paths) {
            String content = "";
            try {
                File f = new File(path);
                if (f.exists() && f.canRead()) {
                    try (BufferedReader br = new BufferedReader(new FileReader(f))) {
                        StringBuilder sb = new StringBuilder();
                        String line;
                        while ((line = br.readLine()) != null) sb.append(line).append('\n');
                        content = sb.toString();
                    }
                }
            } catch (Exception ignored) {
            }
            if (content.isEmpty() && isRootAvailable()) {
                content = runShell("cat " + path + " 2>/dev/null", true);
            }
            if (content.isEmpty()) continue;
            for (String line : content.split("\n")) {
                String[] parts = line.trim().split("\\s+");
                if (parts.length >= 4) {
                    String mac = parts[1].toUpperCase(Locale.US);
                    String ip = parts[2];
                    String host = parts[3];
                    if (isValidIp(ip, info) && isValidMac(mac)) {
                        putClient(foundByIp, ip, mac, info.iface, "DHCP");
                        if (host != null && !host.equals("*") && !host.isEmpty()) {
                            dhcpNames.put(ip, host);
                        }
                    }
                }
            }
        }
    }

    private static String queryNetBiosName(String ip, HotspotInfo info) {
        DatagramSocket socket = null;
        try {
            if (info.gateway != null && !info.gateway.isEmpty()) {
                socket = new DatagramSocket(new InetSocketAddress(InetAddress.getByName(info.gateway), 0));
            } else {
                socket = new DatagramSocket();
            }
            socket.setSoTimeout(180);
            // NetBIOS Node Status Request (NBSTAT *)
            byte[] query = new byte[] {
                (byte) 0x80, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
                0x20, 'C', 'K', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A',
                'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A',
                'A', 0x00, 0x00, 0x21, 0x00, 0x01
            };
            InetAddress target = InetAddress.getByName(ip);
            socket.send(new DatagramPacket(query, query.length, target, 137));
            byte[] buf = new byte[512];
            DatagramPacket resp = new DatagramPacket(buf, buf.length);
            socket.receive(resp);
            int len = resp.getLength();
            if (len > 57) {
                int numNames = buf[56] & 0xFF;
                if (numNames > 0 && len >= 57 + 18) {
                    String name = new String(buf, 57, 15, StandardCharsets.US_ASCII).trim();
                    if (!name.isEmpty()) return name;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (socket != null) socket.close();
        }
        return "";
    }

    private static void discoverSsdpDevices(HotspotInfo info, Map<String, DiscoveredClient> foundByIp) {
        DatagramSocket socket = null;
        try {
            if (info.gateway != null && !info.gateway.isEmpty()) {
                socket = new DatagramSocket(new InetSocketAddress(InetAddress.getByName(info.gateway), 0));
            } else {
                socket = new DatagramSocket();
            }
            socket.setSoTimeout(350);
            String msearch = "M-SEARCH * HTTP/1.1\r\n"
                + "HOST: 239.255.255.250:1900\r\n"
                + "MAN: \"ssdp:discover\"\r\n"
                + "MX: 1\r\n"
                + "ST: ssdp:all\r\n\r\n";
            byte[] data = msearch.getBytes(StandardCharsets.UTF_8);
            socket.send(new DatagramPacket(data, data.length, InetAddress.getByName("239.255.255.250"), 1900));

            long end = System.currentTimeMillis() + 550;
            byte[] buf = new byte[1024];
            while (System.currentTimeMillis() < end) {
                DatagramPacket resp = new DatagramPacket(buf, buf.length);
                socket.receive(resp);
                String senderIp = resp.getAddress() != null ? resp.getAddress().getHostAddress() : "";
                if (!isValidIp(senderIp, info)) continue;
                String text = new String(buf, 0, resp.getLength(), StandardCharsets.UTF_8);
                String serverHint = "";
                for (String line : text.split("\r?\n")) {
                    if (line.toUpperCase(Locale.US).startsWith("SERVER:")) {
                        serverHint = line.substring(7).trim();
                        break;
                    }
                }
                putClient(foundByIp, senderIp, "-", info.iface, "SSDP");
                DiscoveredClient client = foundByIp.get(senderIp);
                if (client != null && !serverHint.isEmpty()) {
                    client.ssdpInfo = serverHint.length() > 48 ? serverHint.substring(0, 48) : serverHint;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (socket != null) socket.close();
        }
    }

    /**
     * Mengirim kueri mDNS DNS-SD (UDP 5353) ke broadcast subnet agar perangkat seperti
     * iPhone, Mac, Samsung/Android TV, Chromecast, & PC membalas nama asli perangkatnya (non-root).
     */
    private static void discoverMdnsNames(HotspotInfo info, Map<String, DiscoveredClient> foundByIp) {
        DatagramSocket socket = null;
        try {
            if (info.gateway != null && !info.gateway.isEmpty()) {
                socket = new DatagramSocket(new InetSocketAddress(InetAddress.getByName(info.gateway), 0));
            } else {
                socket = new DatagramSocket();
            }
            socket.setSoTimeout(300);
            String[] services = {
                "_device-info._tcp.local",
                "_googlecast._tcp.local",
                "_airplay._tcp.local",
                "_companion-link._tcp.local"
            };
            InetAddress mdnsAddr = InetAddress.getByName("224.0.0.251");
            for (String svc : services) {
                byte[] pkt = buildMdnsPtrQuery(svc);
                socket.send(new DatagramPacket(pkt, pkt.length, mdnsAddr, 5353));
            }
            long end = System.currentTimeMillis() + 600;
            byte[] buf = new byte[1024];
            while (System.currentTimeMillis() < end) {
                DatagramPacket resp = new DatagramPacket(buf, buf.length);
                socket.receive(resp);
                String senderIp = resp.getAddress() != null ? resp.getAddress().getHostAddress() : "";
                if (!isValidIp(senderIp, info)) continue;
                String extracted = extractReadableNameFromDns(buf, resp.getLength());
                putClient(foundByIp, senderIp, "-", info.iface, "mDNS");
                DiscoveredClient client = foundByIp.get(senderIp);
                if (client != null && !extracted.isEmpty() && (client.hostname == null || client.hostname.isEmpty())) {
                    client.hostname = extracted;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (socket != null) socket.close();
        }
    }

    private static byte[] buildMdnsPtrQuery(String serviceName) {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        // Header DNS standar: ID=0, Flags=0, QDCOUNT=1, AN/NS/AR=0
        out.write(0); out.write(0); out.write(0); out.write(0);
        out.write(0); out.write(1); out.write(0); out.write(0);
        out.write(0); out.write(0); out.write(0); out.write(0);
        for (String label : serviceName.split("\\.")) {
            byte[] b = label.getBytes(StandardCharsets.UTF_8);
            out.write(b.length);
            out.write(b, 0, b.length);
        }
        out.write(0); // terminator
        out.write(0); out.write(12); // QTYPE = PTR
        out.write(0); out.write(1);  // QCLASS = IN
        return out.toByteArray();
    }

    private static String extractReadableNameFromDns(byte[] buf, int len) {
        StringBuilder best = new StringBuilder();
        int i = 12;
        while (i < len - 1) {
            int segLen = buf[i] & 0xFF;
            if (segLen >= 3 && segLen <= 40 && i + segLen < len) {
                boolean printable = true;
                StringBuilder tok = new StringBuilder();
                for (int j = 1; j <= segLen; j++) {
                    char ch = (char) (buf[i + j] & 0xFF);
                    if (ch >= 32 && ch <= 126) tok.append(ch);
                    else { printable = false; break; }
                }
                if (printable) {
                    String s = tok.toString().trim();
                    String lower = s.toLowerCase(Locale.US);
                    if (!lower.equals("local") && !lower.startsWith("_") && !lower.equals("tcp") && !lower.equals("udp")) {
                        if (!MacOuiDatabase.extractBrandFromName(s).isEmpty() || (s.length() > best.length() && s.matches(".*[A-Za-z]{3,}.*"))) {
                            best.setLength(0);
                            best.append(s);
                            if (!MacOuiDatabase.extractBrandFromName(s).isEmpty()) return s;
                        }
                    }
                }
            }
            i++;
        }
        return best.toString();
    }

    private static String grabDeviceBanner(String ip, Set<Integer> openPorts, HotspotInfo info) {
        InetAddress bindAddr = null;
        try {
            if (info.gateway != null && !info.gateway.isEmpty()) bindAddr = InetAddress.getByName(info.gateway);
        } catch (Exception ignored) {
        }
        // 1. Jika port Chromecast / Google TV (8008) terbuka, baca nama perangkat
        if (openPorts.contains(8008)) {
            Socket sock = null;
            try {
                sock = new Socket();
                if (bindAddr != null) try { sock.bind(new InetSocketAddress(bindAddr, 0)); } catch (Exception ignored) {}
                sock.connect(new InetSocketAddress(ip, 8008), 250);
                sock.setSoTimeout(300);
                sock.getOutputStream().write(("GET /setup/eureka_info HTTP/1.0\r\nHost: " + ip + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                BufferedReader br = new BufferedReader(new InputStreamReader(sock.getInputStream()));
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null && body.length() < 1500) body.append(line);
                java.util.regex.Matcher m = Pattern.compile("\"name\"\\s*:\\s*\"([^\"]{2,40})\"").matcher(body.toString());
                if (m.find()) return m.group(1);
            } catch (Exception ignored) {
            } finally {
                if (sock != null) try { sock.close(); } catch (Exception ignored) {}
            }
        }
        // 2. Cek header HTTP Server pada port 80 atau 7000 (AirPlay)
        int[] httpPorts = {7000, 80};
        for (int p : httpPorts) {
            if (!openPorts.contains(p)) continue;
            Socket sock = null;
            try {
                sock = new Socket();
                if (bindAddr != null) try { sock.bind(new InetSocketAddress(bindAddr, 0)); } catch (Exception ignored) {}
                sock.connect(new InetSocketAddress(ip, p), 220);
                sock.setSoTimeout(260);
                sock.getOutputStream().write(("HEAD / HTTP/1.0\r\nHost: " + ip + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                BufferedReader br = new BufferedReader(new InputStreamReader(sock.getInputStream()));
                String line;
                while ((line = br.readLine()) != null) {
                    if (line.toLowerCase(Locale.US).startsWith("server:")) {
                        String val = line.substring(7).trim();
                        if (!val.isEmpty()) return val.length() > 40 ? val.substring(0, 40) : val;
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (sock != null) try { sock.close(); } catch (Exception ignored) {}
            }
        }
        return "";
    }

    private static void parseIpNeigh(String output, HotspotInfo info, Map<String, DiscoveredClient> out, String method) {
        if (output == null || output.isEmpty()) return;
        String[] lines = output.split("\n");
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) continue;
            if (!(trimmed.contains("REACHABLE") || trimmed.contains("STALE")
                    || trimmed.contains("DELAY") || trimmed.contains("PERMANENT"))) {
                continue;
            }
            String[] parts = trimmed.split("\\s+");
            if (parts.length < 5) continue;
            String ip = parts[0];
            if (ip.contains(":")) continue;
            String iface = "";
            String mac = "";
            for (int i = 0; i < parts.length - 1; i++) {
                if ("dev".equals(parts[i])) iface = parts[i + 1];
                if ("lladdr".equals(parts[i])) mac = parts[i + 1].toUpperCase(Locale.US);
            }
            if (isValidIp(ip, info) && isValidMac(mac)) {
                putClient(out, ip, mac, iface, method);
            }
        }
    }

    private static void putClient(Map<String, DiscoveredClient> map, String ip, String mac, String iface, String method) {
        DiscoveredClient existing = map.get(ip);
        if (existing != null) {
            if ((existing.mac == null || existing.mac.equals("-")) && mac != null && isValidMac(mac)) {
                existing.mac = mac;
                existing.method = method;
            }
            return;
        }
        DiscoveredClient c = new DiscoveredClient();
        c.ip = ip;
        c.mac = (mac != null && isValidMac(mac)) ? mac : "-";
        c.iface = iface != null ? iface : "";
        c.method = method;
        map.put(ip, c);
    }

    private static boolean isValidMac(String mac) {
        if (mac == null) return false;
        return MAC_PATTERN.matcher(mac).matches() && !"00:00:00:00:00:00".equals(mac);
    }

    private static boolean isValidIp(String ip, HotspotInfo info) {
        if (ip == null || ip.isEmpty()) return false;
        if (ip.startsWith("127.") || ip.equals(info.gateway)) return false;
        if (ip.endsWith(".255") || ip.endsWith(".0")) return false;
        if (info.subnetPrefix != null && !info.subnetPrefix.isEmpty()) {
            return ip.startsWith(info.subnetPrefix);
        }
        return isPrivateIpv4(ip);
    }

    private static String resolveDeviceName(String ip) {
        try {
            InetAddress addr = InetAddress.getByName(ip);
            String host = addr.getCanonicalHostName();
            if (host != null && !host.isEmpty() && !host.equals(ip)) {
                return host.replace(".local", "").replace(".lan", "");
            }
        } catch (Exception ignored) {
        }
        int lastDot = ip.lastIndexOf('.');
        String suffix = lastDot >= 0 ? ip.substring(lastDot + 1) : ip;
        return "Perangkat #" + suffix;
    }

    private static String guessDeviceType(String name) {
        String lower = name != null ? name.toLowerCase(Locale.US) : "";
        if (lower.contains("iphone") || lower.contains("ipad") || lower.contains("apple")) return "iphone";
        if (lower.contains("laptop") || lower.contains("desktop") || lower.contains("win") || lower.contains("macbook") || lower.contains("pc")) return "laptop";
        if (lower.contains("tv") || lower.contains("bravia") || lower.contains("roku")) return "tv";
        return "android";
    }

    public static boolean isAutoStartEnabled(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_AUTO_START, true);
    }

    public static boolean isAccessibilityEnabled(Context ctx) {
        try {
            String enabledServices = Settings.Secure.getString(
                ctx.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (TextUtils.isEmpty(enabledServices)) return false;
            return enabledServices.toLowerCase(Locale.US).contains("antiforcestop")
                || enabledServices.contains(AntiForceStopAccessibilityService.class.getSimpleName())
                || enabledServices.contains(ctx.getPackageName() + "/.");
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------------------------------------------------------------------- */
    /* METHOD JAVASCRIPT: window.NetPulseNative.*                             */
    /* ---------------------------------------------------------------------- */

    @JavascriptInterface
    public String getStatus() {
        try {
            HotspotInfo info = detectHotspotInfo(context);
            double[] traffic = sampleTrafficAndDistribute(info.iface);
            triggerBackgroundScan(context, false);

            JSONObject obj = new JSONObject();
            obj.put("hotspotEnabled", info.enabled);
            obj.put("ssid", info.ssid);
            obj.put("gateway", info.gateway.isEmpty() ? "-" : info.gateway);
            obj.put("iface", info.iface.isEmpty() ? "-" : info.iface);
            obj.put("downMbps", traffic[0]);
            obj.put("upMbps", traffic[1]);
            obj.put("totalDownMB", traffic[2]);
            obj.put("totalUpMB", traffic[3]);
            obj.put("scanning", scanInProgress.get());
            obj.put("guardEnabled", isAccessibilityEnabled(context));
            obj.put("autoStartEnabled", isAutoStartEnabled(context));
            return obj.toString();
        } catch (Exception e) {
            return "{\"hotspotEnabled\":false}";
        }
    }

    @JavascriptInterface
    public String getDevices() {
        JSONArray arr = new JSONArray();
        try {
            triggerBackgroundScan(context, false);
            for (DeviceState d : activeDevices.values()) {
                JSONObject obj = new JSONObject();
                obj.put("id", d.id);
                obj.put("name", d.name);
                obj.put("type", d.type);
                obj.put("ip", d.ip);
                obj.put("mac", d.mac);
                obj.put("vendor", d.vendor != null ? d.vendor : "");
                obj.put("brand", d.brand != null ? d.brand : "");
                obj.put("fingerprint", d.fingerprint != null ? d.fingerprint : "");
                obj.put("connectedTimestamp", d.firstSeenMs);
                obj.put("connectedAtText", formatWaktuWib(d.firstSeenMs));
                obj.put("blocked", blockedMacs.contains(d.mac) || blockedMacs.contains(d.ip));
                obj.put("currentApp", d.detectMethod != null ? d.detectMethod : "Tersambung");
                obj.put("currentDesc", "Terhubung ke hotspot");
                obj.put("currentDomain", d.iface != null && !d.iface.isEmpty() ? d.iface : lastIfaceName);
                obj.put("currentDownMbps", round2(d.currentDownMbps));
                obj.put("currentUpMbps", round2(d.currentUpMbps));
                obj.put("peakDownMbps", round2(d.peakDownMbps));
                obj.put("peakUpMbps", round2(d.peakUpMbps));
                obj.put("totalDownBytes", d.totalDownBytes);
                obj.put("totalUpBytes", d.totalUpBytes);
                obj.put("downPackets", d.downPackets);
                obj.put("upPackets", d.upPackets);
                obj.put("totalDownMB", d.totalDownBytes / (1024.0 * 1024.0));
                obj.put("totalUpMB", d.totalUpBytes / (1024.0 * 1024.0));
                long durSec = Math.max(1L, (System.currentTimeMillis() - d.firstSeenMs) / 1000L);
                obj.put("avgKBps", round1(((d.totalDownBytes + d.totalUpBytes) / 1024.0) / durSec));
                obj.put("history", new JSONArray());
                arr.put(obj);
            }
        } catch (Exception e) {
            Log.e(TAG, "Gagal menyusun daftar perangkat: " + e.getMessage());
        }
        return arr.toString();
    }

    @JavascriptInterface
    public void triggerScan() {
        triggerBackgroundScan(context, true);
    }

    @JavascriptInterface
    public String getLogs() {
        JSONArray arr = new JSONArray();
        for (JSONObject item : activityLogs) {
            arr.put(item);
        }
        return arr.toString();
    }

    @JavascriptInterface
    public boolean setDeviceBlocked(String mac, boolean blocked) {
        if (mac == null) return false;
        String cleanMac = mac.trim().toUpperCase(Locale.US);
        if (!MAC_PATTERN.matcher(cleanMac).matches()) return false;
        if (!isRootAvailable()) {
            pushEventLog(
                cleanMac,
                "Blokir",
                "Pemblokiran iptables memerlukan akses root",
                "NON-ROOT",
                "-"
            );
            return false;
        }
        String action = blocked ? "-I" : "-D";
        runShell("iptables " + action + " FORWARD -m mac --mac-source " + cleanMac + " -j DROP", true);
        if (blocked) blockedMacs.add(cleanMac);
        else blockedMacs.remove(cleanMac);
        pushEventLog(
            cleanMac,
            "Blokir",
            blocked ? "Akses perangkat diblokir" : "Blokir perangkat dibuka",
            "iptables",
            "-"
        );
        return true;
    }

    @JavascriptInterface
    public void setAutoStart(boolean enabled) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_AUTO_START, enabled).apply();

        Intent serviceIntent = new Intent(context, HotspotMonitorService.class);
        serviceIntent.setAction(HotspotMonitorService.ACTION_START_MONITORING);
        serviceIntent.putExtra("trigger", enabled ? "auto_start_enabled" : "standby");
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public void openAccessibilitySettings() {
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception e) {
                Log.e(TAG, "Gagal membuka pengaturan aksesibilitas: " + e.getMessage());
            }
        });
    }

    @JavascriptInterface
    public boolean isAccessibilityGuardEnabled() {
        return isAccessibilityEnabled(context);
    }

    public static int getLastDetectedClientCount() {
        return lastDetectedClientCount;
    }
}
