package com.netpulse.hotspot;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * Layanan Foreground aktif yang:
 * 1) Mendaftarkan receiver WIFI_AP_STATE_CHANGED secara dinamis (aman di Android 8–15)
 * 2) Memeriksa status hotspot & perangkat tertaut setiap 3 detik di background
 * 3) Memperbarui notifikasi real-time dan hidup kembali otomatis (START_STICKY)
 */
public class HotspotMonitorService extends Service {
    private static final String CHANNEL_ID = "HostpotGuardChannel";
    private static final int NOTIFICATION_ID = 101;
    private static final long POLL_INTERVAL_MS = 3000L;

    public static final String ACTION_START_MONITORING = "com.netpulse.hotspot.START_MONITORING";

    private boolean receiverRegistered = false;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private final BroadcastReceiver dynamicApReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || !HotspotAutoStartReceiver.ACTION_WIFI_AP_STATE_CHANGED.equals(intent.getAction())) {
                return;
            }
            int state = intent.getIntExtra("wifi_state", -1);
            if (state == 13) {
                pollNowAndUpdateNotification(true);
            } else if (state == 11) {
                updateNotification("Hotspot nonaktif — Siaga otomatis");
            }
        }
    };

    private final Runnable pollTask = new Runnable() {
        @Override
        public void run() {
            pollNowAndUpdateNotification(false);
            handler.postDelayed(this, POLL_INTERVAL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        startForegroundCompat(buildNotification("HOSTPOT+ siaga memantau hotspot..."));
        registerDynamicHotspotReceiver();
        handler.post(pollTask);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String trigger = intent != null ? intent.getStringExtra("trigger") : null;
        boolean forceNow = "hotspot_enabled".equals(trigger);
        pollNowAndUpdateNotification(forceNow);
        return START_STICKY;
    }

    private void pollNowAndUpdateNotification(boolean forceScan) {
        new Thread(() -> {
            try {
                NetPulseBridge.HotspotInfo info = NetPulseBridge.detectHotspotInfo(getApplicationContext());
                if (info.enabled) {
                    NetPulseBridge.triggerBackgroundScan(getApplicationContext(), forceScan);
                    int count = NetPulseBridge.getLastDetectedClientCount();
                    String label = count == 0
                        ? "Hotspot aktif — Memindai perangkat tertaut..."
                        : "Hotspot aktif — " + count + " perangkat tertaut";
                    updateNotification(label);
                } else {
                    updateNotification("Hotspot nonaktif — Menunggu hotspot dinyalakan");
                }
            } catch (Exception ignored) {
            }
        }).start();
    }

    private void registerDynamicHotspotReceiver() {
        if (receiverRegistered) return;
        try {
            IntentFilter filter = new IntentFilter(HotspotAutoStartReceiver.ACTION_WIFI_AP_STATE_CHANGED);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(dynamicApReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(dynamicApReceiver, filter);
            }
            receiverRegistered = true;
        } catch (Exception ignored) {
        }
    }

    private void startForegroundCompat(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "HOSTPOT+",
                NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification(String text) {
        Intent openIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentIntent = openIntent != null
            ? PendingIntent.getActivity(this, 0, openIntent, PendingIntent.FLAG_IMMUTABLE)
            : null;

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("HOSTPOT+")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .build();
    }

    private void updateNotification(String text) {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, buildNotification(text));
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (NetPulseBridge.isAutoStartEnabled(this)) {
            Intent restartIntent = new Intent(getApplicationContext(), this.getClass());
            restartIntent.setAction(ACTION_START_MONITORING);
            PendingIntent pendingIntent = PendingIntent.getService(
                this, 1, restartIntent, PendingIntent.FLAG_IMMUTABLE
            );
            AlarmManager alarm = (AlarmManager) getSystemService(ALARM_SERVICE);
            if (alarm != null) {
                alarm.set(
                    AlarmManager.ELAPSED_REALTIME,
                    SystemClock.elapsedRealtime() + 1000,
                    pendingIntent
                );
            }
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (receiverRegistered) {
            try {
                unregisterReceiver(dynamicApReceiver);
            } catch (Exception ignored) {
            }
            receiverRegistered = false;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
