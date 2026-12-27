import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}`);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.CHANGE_WIFI_STATE',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
];

for (const perm of permissions) {
  if (!xml.includes(`android:name="${perm}"`)) {
    xml = xml.replace(
      '</manifest>',
      `    <uses-permission android:name="${perm}" />\n</manifest>`
    );
  }
}

if (!xml.includes('android:usesCleartextTraffic=')) {
  xml = xml.replace(
    '<application',
    '<application\n        android:usesCleartextTraffic="true"'
  );
}

const components = `
        <!-- Auto-start monitoring saat hotspot menyala atau HP selesai boot -->
        <receiver
            android:name=".HotspotAutoStartReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.net.wifi.WIFI_AP_STATE_CHANGED" />
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>

        <!-- Foreground service pemantau hotspot (START_STICKY) -->
        <service
            android:name=".HotspotMonitorService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Pemantauan perangkat dan status hotspot WiFi milik pengguna secara aktif" />
        </service>

        <!-- Proteksi Anti Force-Stop & Uninstall via AccessibilityService -->
        <service
            android:name=".AntiForceStopAccessibilityService"
            android:exported="false"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>
`;

if (!xml.includes('.HotspotAutoStartReceiver')) {
  xml = xml.replace('</application>', `${components}    </application>`);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Successfully merged HOSTPOT+ permissions and services into AndroidManifest.xml');
