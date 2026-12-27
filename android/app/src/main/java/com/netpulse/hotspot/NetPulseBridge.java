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
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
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
import java.util.regex.Pattern;

/**
 * Jembatan native Android <-> WebView (window.NetPulseNative) untuk HOSTPOT+.
 * Membaca status hotspot asli, arus data real-time (TrafficStats / sysfs interface),
 * perangkat tertaut (ARP / ip neigh / root fallback), serta kontrol guard & auto-start.
 */
public class NetPulseBridge {
    private static final String TAG = "HostpotBridge";
    public static final String PREFS_NAME = "netpulse_prefs";
    public static final String KEY_AUTO_START = "auto_start_enabled";
    private static final Pattern MAC_PATTERN = Pattern.compile("^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$");
    private static final String[] HOTSPOT_IFACE_PREFIXES = {
        "ap0", "ap1", "wlan1", "wlan2", "swlan", "softap", "rndis", "bt-pan"
    };

    private final Context context;
    private final MainActivity activity;

    // Cache koneksi & arus data
    private static final Map<String, Long> deviceFirstSeen = new ConcurrentHashMap<>();
    private static final Set<String> blockedMacs = Collections.synchronizedSet(new HashSet<>());
    private static final List<JSONObject> activityLogs = new CopyOnWriteArrayList<>();

    private static long lastSampleTimeMs = 0L;
    private static long lastRxBytes = -1L;
    private static long lastTxBytes = -1L;
    private static long sessionStartRxBytes = -1L;
    private static long sessionStartTxBytes = -1L;
    private static double lastDownMbps = 0.0;
    private static double lastUpMbps = 0.0;
    private static boolean lastHotspotState = false;
    private static Set<String> lastSeenMacs = Collections.synchronizedSet(new HashSet<>());
    private static Boolean cachedRootAvailable = null;

    public NetPulseBridge(MainActivity activity) {
        this.activity = activity;
        this.context = activity.getApplicationContext();
    }

    public static class HotspotInfo {
        public boolean enabled;
        public String iface = "";
        public String gateway = "192.168.43.1";
        public String ssid = "Hotspot Android";
    }

    public static class DeviceEntry {
        public String ip;
        public String mac;
        public String iface;
    }

    public static String formatWaktuWib(long timeMs) {
        SimpleDateFormat sdf = new SimpleDateFormat("dd MMM yyyy, HH:mm:ss", new Locale("id", "ID"));
        return sdf.format(new Date(timeMs)) + " WIB";
    }

    public static synchronized void pushEventLog(String deviceName, String app, String desc, String domain, String speed) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("id", "evt-" + System.currentTimeMillis() + "-" + (int) (Math.random() * 1000));
            obj.put("timestamp", formatWaktuWib(System.currentTimeMillis()));
            obj.put("deviceName", deviceName);
            obj.put("app", app);
            obj.put("desc", desc);
            obj.put("domain", domain);
            obj.put("speed", speed);
            activityLogs.add(0, obj);
            while (activityLogs.size() > 60) {
                activityLogs.remove(activityLogs.size() - 1);
            }
        } catch (Exception ignored) {
        }
    }

    public static HotspotInfo detectHotspotInfo(Context ctx) {
        HotspotInfo info = new HotspotInfo();

        // 1. Cek interface jaringan tethering aktif (berfungsi non-root di Android 10–15)
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface nif = interfaces.nextElement();
                String name = nif.getName() != null ? nif.getName().toLowerCase(Locale.US) : "";
                if (!isHotspotInterfaceName(name)) continue;

                if (nif.isUp()) {
                    String ipv4 = extractIpv4(nif);
                    if (!ipv4.isEmpty()) {
                        info.enabled = true;
                        info.iface = name;
                        info.gateway = ipv4;
                        break;
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Gagal cek NetworkInterface: " + e.getMessage());
        }

        // 2. Reflection WifiManager (bekerja pada banyak ROM Android)
        try {
            WifiManager wifi = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                if (!info.enabled) {
                    try {
                        Method isApEnabled = wifi.getClass().getDeclaredMethod("isWifiApEnabled");
                        isApEnabled.setAccessible(true);
                        Object result = isApEnabled.invoke(wifi);
                        if (result instanceof Boolean && (Boolean) result) {
                            info.enabled = true;
                        }
                    } catch (Exception ignored) {
                    }
                }
                if (!info.enabled) {
                    try {
                        Method getApState = wifi.getClass().getDeclaredMethod("getWifiApState");
                        getApState.setAccessible(true);
                        Object stateObj = getApState.invoke(wifi);
                        if (stateObj instanceof Integer) {
                            int state = (Integer) stateObj;
                            // WIFI_AP_STATE_ENABLED = 13
                            if (state == 13) info.enabled = true;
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

        // 3. Fallback root (ip addr show) bila masih belum terdeteksi
        if (!info.enabled && isRootAvailable()) {
            String out = runShell("ip addr show ap0 2>/dev/null || ip addr show wlan1 2>/dev/null || ip addr show swlan0 2>/dev/null", true);
            if (out.contains("state UP") || out.contains("<BROADCAST,MULTICAST,UP")) {
                info.enabled = true;
            }
        }

        if (info.enabled != lastHotspotState) {
            lastHotspotState = info.enabled;
            pushEventLog(
                "Hotspot Perangkat",
                "Sistem Hotspot",
                info.enabled
                    ? "Hotspot aktif" + (info.iface.isEmpty() ? "" : " pada interface " + info.iface)
                    : "Hotspot dinonaktifkan",
                info.gateway,
                "-"
            );
        }

        return info;
    }

    private static boolean isHotspotInterfaceName(String lowerName) {
        for (String prefix : HOTSPOT_IFACE_PREFIXES) {
            if (lowerName.startsWith(prefix)) return true;
        }
        return false;
    }

    private static String extractIpv4(NetworkInterface nif) {
        Enumeration<InetAddress> addrs = nif.getInetAddresses();
        while (addrs != null && addrs.hasMoreElements()) {
            InetAddress addr = addrs.nextElement();
            if (!addr.isLoopbackAddress() && addr instanceof Inet4Address) {
                return addr.getHostAddress();
            }
        }
        return "";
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
        // Prioritas 1: baca counter byte khusus interface hotspot bila diizinkan kernel
        if (hotspotIface != null && !hotspotIface.isEmpty()) {
            long ifaceRx = readLongFromFile("/sys/class/net/" + hotspotIface + "/statistics/rx_bytes");
            long ifaceTx = readLongFromFile("/sys/class/net/" + hotspotIface + "/statistics/tx_bytes");
            if (ifaceRx >= 0 && ifaceTx >= 0) {
                // Dari sudut pandang HP host: tx pada ap0 = download ke klien, rx pada ap0 = upload dari klien
                return new long[]{ifaceTx, ifaceRx};
            }
        }
        // Prioritas 2: TrafficStats total (100% tersedia non-root di semua Android)
        long totalRx = TrafficStats.getTotalRxBytes();
        long totalTx = TrafficStats.getTotalTxBytes();
        if (totalRx >= 0 && totalTx >= 0) {
            return new long[]{totalRx, totalTx};
        }
        return new long[]{0L, 0L};
    }

    private static synchronized double[] sampleTraffic(String hotspotIface) {
        long now = System.currentTimeMillis();
        long[] bytes = readTrafficBytes(hotspotIface);
        long rx = bytes[0];
        long tx = bytes[1];

        if (sessionStartRxBytes < 0 || rx < sessionStartRxBytes) sessionStartRxBytes = rx;
        if (sessionStartTxBytes < 0 || tx < sessionStartTxBytes) sessionStartTxBytes = tx;

        if (lastSampleTimeMs > 0 && lastRxBytes >= 0 && lastTxBytes >= 0) {
            double dtSec = (now - lastSampleTimeMs) / 1000.0;
            if (dtSec >= 0.4) {
                long dRx = Math.max(0L, rx - lastRxBytes);
                long dTx = Math.max(0L, tx - lastTxBytes);
                lastDownMbps = (dRx * 8.0) / (dtSec * 1_000_000.0);
                lastUpMbps = (dTx * 8.0) / (dtSec * 1_000_000.0);
                lastSampleTimeMs = now;
                lastRxBytes = rx;
                lastTxBytes = tx;
            }
        } else {
            lastSampleTimeMs = now;
            lastRxBytes = rx;
            lastTxBytes = tx;
        }

        double totalDownMB = Math.max(0.0, (rx - sessionStartRxBytes) / (1024.0 * 1024.0));
        double totalUpMB = Math.max(0.0, (tx - sessionStartTxBytes) / (1024.0 * 1024.0));

        return new double[]{
            round1(lastDownMbps),
            round1(lastUpMbps),
            round1(totalDownMB),
            round1(totalUpMB)
        };
    }

    private static double round1(double val) {
        return Math.round(val * 10.0) / 10.0;
    }

    public static List<DeviceEntry> readConnectedClients(HotspotInfo info) {
        Map<String, DeviceEntry> map = new ConcurrentHashMap<>();

        // 1. Baca /proc/net/arp (bekerja non-root di Android <= 9 & beberapa ROM)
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
                    if (isValidClient(ip, mac, flags, info)) {
                        DeviceEntry e = new DeviceEntry();
                        e.ip = ip;
                        e.mac = mac;
                        e.iface = iface;
                        map.put(mac, e);
                    }
                }
            }
        } catch (Exception ignored) {
        }

        // 2. Fallback non-root: ip neigh show
        if (map.isEmpty()) {
            parseIpNeigh(runShell("ip neigh show 2>/dev/null", false), info, map);
        }

        // 3. Fallback root: su -c "ip neigh show" (Android 10–15 dengan SELinux ketat)
        if (map.isEmpty() && isRootAvailable()) {
            parseIpNeigh(runShell("ip neigh show 2>/dev/null", true), info, map);
        }

        return new ArrayList<>(map.values());
    }

    private static void parseIpNeigh(String output, HotspotInfo info, Map<String, DeviceEntry> out) {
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
            if (ip.contains(":")) continue; // fokus IPv4
            String iface = "";
            String mac = "";
            for (int i = 0; i < parts.length - 1; i++) {
                if ("dev".equals(parts[i])) iface = parts[i + 1];
                if ("lladdr".equals(parts[i])) mac = parts[i + 1].toUpperCase(Locale.US);
            }
            if (isValidClient(ip, mac, "0x2", info)) {
                DeviceEntry e = new DeviceEntry();
                e.ip = ip;
                e.mac = mac;
                e.iface = iface;
                out.put(mac, e);
            }
        }
    }

    private static boolean isValidClient(String ip, String mac, String flags, HotspotInfo info) {
        if (ip == null || mac == null) return false;
        if (!MAC_PATTERN.matcher(mac).matches()) return false;
        if ("00:00:00:00:00:00".equals(mac)) return false;
        if ("0x0".equals(flags)) return false;
        if (ip.startsWith("127.") || ip.equals(info.gateway)) return false;
        if (!info.iface.isEmpty() && !info.gateway.isEmpty()) {
            // Jika gateway diketahui, izinkan perangkat satu subnet /24 atau semua private RFC1918
            return ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172.");
        }
        return ip.startsWith("192.168.") || ip.startsWith("10.");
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
            return enabledServices.toLowerCase(Locale.US)
                .contains("antiforcestop")
                || enabledServices.contains(AntiForceStopAccessibilityService.class.getSimpleName())
                || enabledServices.contains(ctx.getPackageName() + "/.");
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------------------------------------------------------------------- */
    /* METHOD YANG DIPANGGIL OLEH JAVASCRIPT: window.NetPulseNative.*         */
    /* ---------------------------------------------------------------------- */

    @JavascriptInterface
    public String getStatus() {
        try {
            HotspotInfo info = detectHotspotInfo(context);
            double[] traffic = sampleTraffic(info.iface);

            JSONObject obj = new JSONObject();
            obj.put("hotspotEnabled", info.enabled);
            obj.put("ssid", info.ssid);
            obj.put("gateway", info.gateway);
            obj.put("downMbps", traffic[0]);
            obj.put("upMbps", traffic[1]);
            obj.put("totalDownMB", traffic[2]);
            obj.put("totalUpMB", traffic[3]);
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
            HotspotInfo info = detectHotspotInfo(context);
            List<DeviceEntry> clients = readConnectedClients(info);
            long now = System.currentTimeMillis();
            Set<String> currentMacs = new HashSet<>();

            for (DeviceEntry c : clients) {
                currentMacs.add(c.mac);
                Long firstSeen = deviceFirstSeen.get(c.mac);
                if (firstSeen == null) {
                    firstSeen = now;
                    deviceFirstSeen.put(c.mac, firstSeen);
                    pushEventLog(
                        c.ip,
                        "Hotspot Client",
                        "Perangkat tersambung ke hotspot (" + c.mac + ")",
                        c.iface.isEmpty() ? info.gateway : c.iface,
                        "-"
                    );
                }

                JSONObject dev = new JSONObject();
                dev.put("id", c.mac);
                dev.put("name", "Perangkat " + c.ip);
                dev.put("type", "android");
                dev.put("ip", c.ip);
                dev.put("mac", c.mac);
                dev.put("connectedTimestamp", firstSeen);
                dev.put("connectedAtText", formatWaktuWib(firstSeen));
                dev.put("blocked", blockedMacs.contains(c.mac));
                dev.put("currentApp", "Aktif di Hotspot");
                dev.put("currentDesc", "Terdeteksi di tabel ARP/neighbor hotspot");
                dev.put("currentDomain", c.iface.isEmpty() ? info.gateway : c.iface);
                dev.put("currentDownMbps", clients.size() == 1 ? round1(lastDownMbps) : 0);
                dev.put("currentUpMbps", clients.size() == 1 ? round1(lastUpMbps) : 0);
                dev.put("totalDownMB", 0);
                dev.put("totalUpMB", 0);
                dev.put("history", new JSONArray());
                arr.put(dev);
            }

            // Deteksi perangkat terputus
            for (String prevMac : new ArrayList<>(lastSeenMacs)) {
                if (!currentMacs.contains(prevMac)) {
                    pushEventLog(
                        prevMac,
                        "Hotspot Client",
                        "Perangkat terputus dari hotspot",
                        info.gateway,
                        "-"
                    );
                }
            }
            lastSeenMacs.clear();
            lastSeenMacs.addAll(currentMacs);
        } catch (Exception e) {
            Log.e(TAG, "Gagal membaca perangkat hotspot: " + e.getMessage());
        }
        return arr.toString();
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
                "Firewall Hotspot",
                "Pemblokiran iptables memerlukan akses root atau Termux Bridge",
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
            "Firewall Hotspot",
            blocked ? "Akses internet perangkat diblokir" : "Blokir perangkat dibuka kembali",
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
        serviceIntent.setAction(enabled
            ? HotspotMonitorService.ACTION_START_MONITORING
            : HotspotMonitorService.ACTION_PAUSE_MONITORING);
        if (enabled) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
        } else {
            context.startService(serviceIntent);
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
}
