package com.netpulse.hotspot;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Database offline IEEE OUI (Organizationally Unique Identifier) global
 * untuk mengenali merek perangkat dari 3 byte pertama alamat MAC (XX:XX:XX),
 * serta mendeteksi MAC acak (Locally Administered Address) dan fingerprint port.
 */
public final class MacOuiDatabase {
    private static final Map<String, String> OUI_MAP = new HashMap<>(256);

    static {
        // Apple (iPhone, iPad, Mac, Watch, Apple TV)
        put("00:03:93", "Apple"); put("00:1C:B3", "Apple"); put("00:23:12", "Apple");
        put("28:6A:BA", "Apple"); put("3C:22:FB", "Apple"); put("40:6C:8F", "Apple");
        put("64:76:BA", "Apple"); put("AC:87:A3", "Apple"); put("A4:83:E7", "Apple");
        put("F0:18:98", "Apple"); put("DC:86:D8", "Apple");

        // Samsung Electronics (Galaxy, Tablet, Smart TV)
        put("00:00:F0", "Samsung"); put("00:07:AB", "Samsung"); put("00:12:47", "Samsung");
        put("00:12:FB", "Samsung"); put("00:16:32", "Samsung"); put("28:98:7B", "Samsung");
        put("48:BC:E1", "Samsung"); put("50:01:BB", "Samsung"); put("84:38:35", "Samsung");
        put("8C:79:F5", "Samsung"); put("CC:F9:E8", "Samsung"); put("D0:D0:03", "Samsung");

        // Xiaomi / Redmi / POCO
        put("00:9E:C8", "Xiaomi / Redmi"); put("00:EC:0A", "Xiaomi / Redmi");
        put("04:C8:07", "Xiaomi / Redmi"); put("34:80:B3", "Xiaomi / Redmi");
        put("50:4F:3B", "Xiaomi / Redmi"); put("5C:40:71", "Xiaomi / Redmi");
        put("64:09:80", "Xiaomi / Redmi"); put("68:DF:DD", "Xiaomi / Redmi");
        put("7C:1D:D9", "Xiaomi / Redmi"); put("A4:C3:BE", "Xiaomi / Redmi");
        put("EC:30:B3", "Xiaomi / Redmi"); put("F8:A4:5F", "Xiaomi / Redmi");

        // OPPO
        put("00:09:6B", "OPPO"); put("04:E6:76", "OPPO"); put("08:DD:03", "OPPO");
        put("18:D7:17", "OPPO"); put("60:AB:67", "OPPO"); put("AC:F1:08", "OPPO");
        put("C8:3A:6B", "OPPO"); put("DC:09:4C", "OPPO"); put("DC:B4:CA", "OPPO");
        put("E4:40:97", "OPPO");

        // vivo / iQOO
        put("00:60:57", "vivo"); put("00:9C:C0", "vivo"); put("20:34:FB", "vivo");
        put("64:EC:65", "vivo"); put("6C:AB:1B", "vivo"); put("88:79:7B", "vivo");
        put("B4:6E:10", "vivo"); put("C0:CC:B1", "vivo"); put("D4:98:B9", "vivo");
        put("F4:84:89", "vivo");

        // Realme
        put("0C:90:43", "Realme"); put("30:52:CB", "Realme"); put("5C:A0:6C", "Realme");
        put("64:A2:F8", "Realme"); put("64:CA:80", "Realme"); put("74:5C:8B", "Realme");
        put("C4:6D:E2", "Realme");

        // Huawei / Honor
        put("00:18:82", "Huawei"); put("00:25:9E", "Huawei"); put("00:E0:FC", "Huawei");
        put("10:71:00", "Huawei"); put("4C:1F:CC", "Huawei"); put("78:F7:BC", "Huawei");
        put("88:86:03", "Huawei"); put("E0:06:30", "Huawei");
        put("04:79:75", "Honor"); put("08:E0:21", "Honor"); put("0C:B9:83", "Honor");
        put("2C:B3:01", "Honor");

        // OnePlus
        put("2C:A7:EF", "OnePlus"); put("48:01:C5", "OnePlus"); put("5C:3C:27", "OnePlus");
        put("64:A2:F9", "OnePlus"); put("94:65:2D", "OnePlus"); put("98:28:A6", "OnePlus");
        put("C0:EE:FB", "OnePlus");

        // Transsion (Infinix, TECNO, itel)
        put("0C:01:DB", "Infinix"); put("28:D2:5A", "Infinix");
        put("3C:56:6E", "Infinix"); put("E8:C2:DD", "Infinix");
        put("04:01:BB", "TECNO"); put("04:94:6B", "TECNO");
        put("08:ED:9D", "TECNO"); put("4C:A3:A7", "TECNO");
        put("50:66:7C", "Transsion (Infinix/TECNO)"); put("9C:A5:B4", "Transsion (Infinix/TECNO)");
        put("CC:FA:00", "Transsion (Infinix/TECNO)");

        // Motorola & Nokia
        put("00:B8:B6", "Motorola"); put("00:FA:DE", "Motorola"); put("04:D3:95", "Motorola");
        put("50:16:F4", "Motorola"); put("D4:5E:89", "Motorola");
        put("00:02:EE", "Nokia"); put("28:6F:B9", "Nokia"); put("3C:25:D7", "Nokia");
        put("F4:F5:A5", "Nokia");

        // Google (Pixel, Nest, Chromecast)
        put("00:1A:11", "Google"); put("3C:5A:B4", "Google"); put("F4:F5:D8", "Google");
        put("F4:5C:89", "Google");

        // Sony (Xperia, PlayStation, Smart TV)
        put("00:04:1F", "Sony"); put("00:13:A9", "Sony PlayStation"); put("2C:CC:44", "Sony");
        put("70:9E:29", "Sony");

        // LG Electronics
        put("00:0E:C6", "LG"); put("38:8C:50", "LG"); put("64:BC:0C", "LG");
        put("AC:63:BE", "LG");

        // Intel (Laptop / PC Wi-Fi Card)
        put("00:13:E8", "Intel (PC/Laptop)"); put("00:1E:65", "Intel (PC/Laptop)");
        put("00:27:10", "Intel (PC/Laptop)"); put("48:51:B7", "Intel (PC/Laptop)");
        put("70:6F:6F", "Intel (PC/Laptop)"); put("80:86:F2", "Intel (PC/Laptop)");
        put("A4:C4:94", "Intel (PC/Laptop)");

        // Microsoft (Surface, Xbox, PC)
        put("00:17:FA", "Microsoft"); put("00:22:48", "Microsoft"); put("04:5D:4B", "Microsoft");
        put("28:18:78", "Microsoft"); put("7C:ED:8D", "Microsoft");

        // Dell
        put("00:14:22", "Dell"); put("00:1E:4F", "Dell"); put("00:21:70", "Dell");
        put("14:FE:B5", "Dell"); put("34:17:EB", "Dell"); put("B8:2A:72", "Dell");

        // HP
        put("00:11:0A", "HP"); put("00:1E:0B", "HP"); put("00:23:7D", "HP");
        put("3C:D9:2B", "HP"); put("68:B5:99", "HP"); put("74:40:BB", "HP");

        // Lenovo
        put("00:12:FE", "Lenovo"); put("00:23:C9", "Lenovo"); put("28:7F:CF", "Lenovo");
        put("54:EE:75", "Lenovo"); put("70:72:CF", "Lenovo"); put("AC:16:D8", "Lenovo");

        // ASUS
        put("00:11:D8", "ASUS"); put("04:92:26", "ASUS"); put("2C:4D:54", "ASUS");
        put("AC:9E:17", "ASUS");

        // Acer
        put("00:1B:38", "Acer"); put("28:37:37", "Acer"); put("B4:6D:83", "Acer");

        // Nintendo
        put("00:1A:E9", "Nintendo"); put("1C:45:86", "Nintendo"); put("A4:C0:E1", "Nintendo");
        put("E8:4E:06", "Nintendo");

        // Amazon (Fire TV, Echo, Kindle)
        put("68:37:E9", "Amazon"); put("74:C2:46", "Amazon"); put("FC:65:DE", "Amazon");

        // Networking & IoT
        put("00:0A:EB", "TP-Link"); put("50:C7:BF", "TP-Link"); put("C0:25:E9", "TP-Link");
        put("E8:CC:18", "TP-Link");
        put("18:FE:34", "Espressif IoT"); put("24:0A:C4", "Espressif IoT");
        put("30:AE:A4", "Espressif IoT"); put("48:E7:29", "Espressif IoT");

        // Chipset Wi-Fi / SoC Global
        put("00:03:7F", "Qualcomm Atheros"); put("00:1C:BF", "Qualcomm");
        put("28:6D:CD", "Qualcomm"); put("94:B8:6D", "Qualcomm");
        put("00:0C:E7", "MediaTek"); put("28:3A:4D", "MediaTek"); put("CC:32:E5", "MediaTek");
        put("00:E0:4C", "Realtek"); put("24:5E:BE", "Realtek");
        put("00:10:18", "Broadcom"); put("00:1A:6B", "Broadcom");
        put("B8:27:EB", "Raspberry Pi"); put("D8:3B:BF", "Broadcom");
    }

    private MacOuiDatabase() {
    }

    private static void put(String prefix, String vendor) {
        OUI_MAP.put(prefix.toUpperCase(Locale.US), vendor);
    }

    /**
     * Mengecek bit Locally Administered Address (LAA) pada karakter hex ke-2 byte pertama MAC.
     * Jika 2, 6, A, atau E -> perangkat memakai MAC acak (Private Wi-Fi Address).
     */
    public static boolean isRandomizedMac(String mac) {
        if (mac == null || mac.length() < 2) return false;
        char c = Character.toUpperCase(mac.trim().charAt(1));
        return c == '2' || c == '6' || c == 'A' || c == 'E';
    }

    /**
     * Mencari nama pabrikan global dari 3 byte pertama MAC address.
     */
    public static String lookupVendor(String mac) {
        if (mac == null) return "";
        String clean = mac.trim().toUpperCase(Locale.US);
        if (clean.isEmpty() || "-".equals(clean) || "00:00:00:00:00:00".equals(clean)) {
            return "";
        }
        if (isRandomizedMac(clean)) {
            return "MAC Acak (Privasi)";
        }
        if (clean.length() >= 8) {
            String prefix = clean.substring(0, 8);
            String vendor = OUI_MAP.get(prefix);
            if (vendor != null) return vendor;
        }
        return "";
    }

    /**
     * Mengenali merek perangkat dari hostname mDNS / DHCP / NetBIOS / banner HTTP/SSDP.
     */
    public static String extractBrandFromName(String text) {
        if (text == null || text.isEmpty()) return "";
        String s = text.toLowerCase(Locale.US);
        if (s.contains("iphone") || s.contains("ipad") || s.contains("ipod")
                || s.contains("macbook") || s.contains("imac") || s.contains("apple")
                || s.contains("airtunes") || s.contains("airplay")) return "Apple";
        if (s.contains("samsung") || s.contains("galaxy") || s.contains("sm-")) return "Samsung";
        if (s.contains("xiaomi") || s.contains("redmi") || s.contains("poco") || s.contains("mi-")) return "Xiaomi / Redmi";
        if (s.contains("oppo") || s.contains("reno") || s.contains("cph")) return "OPPO";
        if (s.contains("realme") || s.contains("rmx")) return "Realme";
        if (s.contains("vivo") || s.contains("iqoo")) return "vivo";
        if (s.contains("infinix")) return "Infinix";
        if (s.contains("tecno")) return "TECNO";
        if (s.contains("itel")) return "itel";
        if (s.contains("huawei")) return "Huawei";
        if (s.contains("honor")) return "Honor";
        if (s.contains("oneplus")) return "OnePlus";
        if (s.contains("pixel") || s.contains("chromecast") || s.contains("google")) return "Google";
        if (s.contains("motorola") || s.contains("moto-")) return "Motorola";
        if (s.contains("nokia")) return "Nokia";
        if (s.contains("asus") || s.contains("rog") || s.contains("zenfone")) return "ASUS";
        if (s.contains("acer")) return "Acer";
        if (s.contains("lenovo") || s.contains("thinkpad")) return "Lenovo";
        if (s.contains("dell")) return "Dell";
        if (s.contains("sony") || s.contains("xperia") || s.contains("bravia") || s.contains("playstation")) return "Sony";
        if (s.contains("webos") || s.contains("lg-") || s.contains("lge")) return "LG";
        if (s.contains("desktop-") || s.contains("laptop-") || s.contains("windows") || s.contains("win10") || s.contains("win11")) return "PC / Laptop Windows";
        if (s.contains("nintendo") || s.contains("switch")) return "Nintendo";
        if (s.contains("firetv") || s.contains("amazon") || s.contains("echo")) return "Amazon";
        if (s.contains("tp-link") || s.contains("tplink") || s.contains("tapo")) return "TP-Link";
        if (s.contains("esp32") || s.contains("esp8266") || s.contains("espressif")) return "Espressif IoT";
        return "";
    }

    public static String inferDeviceType(String hostname, String vendor, Set<Integer> openPorts) {
        String h = hostname != null ? hostname.toLowerCase(Locale.US) : "";
        String v = vendor != null ? vendor.toLowerCase(Locale.US) : "";

        if (openPorts != null) {
            if (openPorts.contains(62078) || openPorts.contains(7000)) return "iphone";
            if (openPorts.contains(445) || openPorts.contains(139) || openPorts.contains(3389)) return "laptop";
            if (openPorts.contains(8008) || openPorts.contains(8009)) return "tv";
        }
        if (h.contains("iphone") || h.contains("ipad") || h.contains("ipod") || v.equals("apple")) {
            return "iphone";
        }
        if (h.contains("laptop") || h.contains("desktop") || h.contains("macbook") || h.contains("win")
                || h.contains("pc") || v.contains("intel") || v.contains("dell") || v.contains("hp")
                || v.contains("lenovo") || v.contains("acer") || v.contains("microsoft") || v.contains("windows")) {
            return "laptop";
        }
        if (h.contains("tv") || h.contains("bravia") || h.contains("chromecast") || h.contains("roku")
                || h.contains("firetv") || h.contains("webos") || h.contains("playstation")) {
            return "tv";
        }
        return "android";
    }

    public static String inferFingerprintLabel(String vendor, Set<Integer> openPorts, String ssdpInfo, String hostname) {
        StringBuilder sb = new StringBuilder();
        if (vendor != null && !vendor.isEmpty() && !vendor.startsWith("MAC Acak")) {
            sb.append(vendor);
        }

        if (openPorts != null && !openPorts.isEmpty()) {
            String hint = "";
            if (openPorts.contains(62078)) hint = "iPhone / iPad (iOS)";
            else if (openPorts.contains(7000)) hint = "Apple AirPlay / Mac";
            else if (openPorts.contains(445) || openPorts.contains(139) || openPorts.contains(3389)) hint = "PC / Laptop Windows";
            else if (openPorts.contains(8008) || openPorts.contains(8009)) hint = "Smart TV / Chromecast";
            else if (openPorts.contains(5555)) hint = "Android (ADB)";
            else if (openPorts.contains(22)) hint = "Linux / Mac / Router";

            if (!hint.isEmpty()) {
                if (sb.length() > 0) sb.append(" · ");
                sb.append(hint);
            }
        }

        if (sb.length() == 0 && ssdpInfo != null && !ssdpInfo.isEmpty()) {
            sb.append(ssdpInfo);
        }

        if (sb.length() == 0 && hostname != null && !hostname.startsWith("Perangkat #")) {
            sb.append("Nama Jaringan Terdeteksi");
        }

        if (sb.length() == 0 && vendor != null && vendor.startsWith("MAC Acak")) {
            return vendor;
        }

        return sb.length() > 0 ? sb.toString() : "Belum teridentifikasi (Non-Root)";
    }
}
