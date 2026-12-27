package com.netpulse.hotspot;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;

/**
 * Layanan Foreground persisten yang otomatis aktif saat hotspot menyala
 * untuk memantau perangkat tertaut dan arus data secara real-time.
 */
public class HotspotMonitorService extends Service {
    private static final String CHANNEL_ID = "NetPulseGuardChannel";
    private static final int NOTIFICATION_ID = 101;

    public static final String ACTION_START_MONITORING = "com.netpulse.hotspot.START_MONITORING";
    public static final String ACTION_PAUSE_MONITORING = "com.netpulse.hotspot.PAUSE_MONITORING";

    private boolean isMonitoring = false;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        startForeground(NOTIFICATION_ID, buildNotification("Menunggu hotspot aktif..."));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START_MONITORING;

        if (ACTION_PAUSE_MONITORING.equals(action)) {
            isMonitoring = false;
            updateNotification("Hotspot nonaktif — Pemantauan siaga");
        } else {
            isMonitoring = true;
            updateNotification("Hotspot aktif — Memantau perangkat & aplikasi...");
        }

        // START_STICKY memastikan Android menghidupkan ulang service bila dihentikan sistem
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "NetPulse Hotspot Monitor",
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
                .setContentTitle("NetPulse Hotspot Monitor")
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
        if (isMonitoring) {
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
    public IBinder onBind(Intent intent) {
        return null;
    }
}
