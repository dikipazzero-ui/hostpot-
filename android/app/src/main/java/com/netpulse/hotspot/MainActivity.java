package com.netpulse.hotspot;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

/**
 * MainActivity kustom untuk HOSTPOT+.
 * Mendaftarkan NetPulseBridge ke WebView Capacitor sebagai window.NetPulseNative,
 * meminta izin notifikasi Android 13+, dan menyalakan HotspotMonitorService.
 */
public class MainActivity extends BridgeActivity {
    private static final int REQ_NOTIFICATIONS = 1001;
    private boolean bridgeAttached = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        attachNativeBridge();
        requestNotificationPermissionIfNeeded();
        ensureMonitorServiceRunning();
    }

    @Override
    public void onStart() {
        super.onStart();
        attachNativeBridge();
    }

    private void attachNativeBridge() {
        if (bridgeAttached || this.bridge == null) return;
        WebView webView = this.bridge.getWebView();
        if (webView == null) return;
        webView.addJavascriptInterface(new NetPulseBridge(this), "NetPulseNative");
        bridgeAttached = true;
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_NOTIFICATIONS
                );
            }
        }
    }

    private void ensureMonitorServiceRunning() {
        if (!NetPulseBridge.isAutoStartEnabled(this)) return;
        try {
            Intent serviceIntent = new Intent(this, HotspotMonitorService.class);
            serviceIntent.setAction(HotspotMonitorService.ACTION_START_MONITORING);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
        } catch (Exception ignored) {
        }
    }
}
