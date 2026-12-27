package com.netpulse.hotspot;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.util.List;

public class AntiForceStopAccessibilityService extends AccessibilityService {
    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event.getPackageName() == null) return;
        String pkg = event.getPackageName().toString();

        // Deteksi jika pengguna membuka Pengaturan Sistem (App Info)
        if (pkg.equals("com.android.settings")) {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return;

            // Cek apakah halaman App Info yang terbuka adalah milik NetPulse Hotspot
            List<AccessibilityNodeInfo> appTitle = root.findAccessibilityNodeInfosByText("NetPulse Hotspot");
            if (appTitle != null && !appTitle.isEmpty()) {
                // Otomatis tekan tombol BACK agar tombol Force Stop / Uninstall tidak bisa diklik!
                performGlobalAction(GLOBAL_ACTION_BACK);
            }
        }
    }

    @Override
    public void onInterrupt() {}
}
