package com.netpulse.hotspot;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

/**
 * Menerima sinyal sistem Android saat Hotspot WiFi dinyalakan/dimatikan
 * (WIFI_AP_STATE_CHANGED) maupun saat HP selesai boot ulang.
 */
public class HotspotAutoStartReceiver extends BroadcastReceiver {
    private static final String TAG = "NetPulseAutoStart";
    public static final String ACTION_WIFI_AP_STATE_CHANGED = "android.net.wifi.WIFI_AP_STATE_CHANGED";
    private static final int WIFI_AP_STATE_DISABLED = 11;
    private static final int WIFI_AP_STATE_ENABLED = 13;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        if (ACTION_WIFI_AP_STATE_CHANGED.equals(action)) {
            int state = intent.getIntExtra("wifi_state", -1);
            Log.d(TAG, "WIFI_AP_STATE_CHANGED diterima, state=" + state);

            if (state == WIFI_AP_STATE_ENABLED) {
                // Hotspot aktif -> nyalakan layanan pemantau otomatis
                startMonitorService(context, "hotspot_enabled");
            } else if (state == WIFI_AP_STATE_DISABLED) {
                // Hotspot mati -> kirim sinyal jeda ke layanan pemantau
                Intent pauseIntent = new Intent(context, HotspotMonitorService.class);
                pauseIntent.setAction(HotspotMonitorService.ACTION_PAUSE_MONITORING);
                context.startService(pauseIntent);
            }
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            // Pastikan service pengawas siap kembali setelah restart / update APK
            startMonitorService(context, "boot_or_update");
        }
    }

    private void startMonitorService(Context context, String trigger) {
        Intent serviceIntent = new Intent(context, HotspotMonitorService.class);
        serviceIntent.setAction(HotspotMonitorService.ACTION_START_MONITORING);
        serviceIntent.putExtra("trigger", trigger);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent);
        } else {
            context.startService(serviceIntent);
        }

        // Opsional: bawa layar dashboard HOSTPOT+ ke depan saat hotspot menyala
        if ("hotspot_enabled".equals(trigger)) {
            Intent launchIntent = context.getPackageManager()
                    .getLaunchIntentForPackage(context.getPackageName());
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                context.startActivity(launchIntent);
            }
        }
    }
}
