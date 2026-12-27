import React, { useState } from 'react';
import { hasNativeBridge } from '../services/hotspotBridge';

const JAVA_CODE = `package com.netpulse.hotspot;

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
}`;

const XML_CONFIG_CODE = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagReportViewIds|flagRetrieveInteractiveWindows"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="100"
    android:packageNames="com.android.settings" />`;

const MANIFEST_SNIPPET = `<service
    android:name=".AntiForceStopAccessibilityService"
    android:exported="false"
    android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
    <intent-filter>
        <action android:name="android.accessibilityservice.AccessibilityService" />
    </intent-filter>
    <meta-data
        android:name="android.accessibilityservice"
        android:resource="@xml/accessibility_service_config" />
</service>`;

interface AntiForceStopModalProps {
  open: boolean;
  guardEnabled: boolean;
  onClose: () => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning') => void;
}

export const AntiForceStopModal: React.FC<AntiForceStopModalProps> = ({
  open,
  guardEnabled,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'status' | 'code'>('status');
  const isNative = hasNativeBridge();

  if (!open) return null;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} berhasil disalin!`, 'success');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      onNotify(`${label} berhasil disalin!`, 'success');
    }
  };

  const handleOpenSettings = () => {
    if (window.NetPulseNative?.openAccessibilitySettings) {
      window.NetPulseNative.openAccessibilitySettings();
      onNotify('Membuka pengaturan Aksesibilitas Android...', 'info');
    } else {
      onNotify('Tersedia saat aplikasi dijalankan sebagai APK Android.', 'warning');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-cyber-card border border-slate-700 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                guardEnabled
                  ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </div>
            <div>
              <h3 className="font-bold text-white text-base">AntiForceStopAccessibilityService</h3>
              <p className="text-[11px] font-mono text-slate-400">
                com.netpulse.hotspot • BIND_ACCESSIBILITY_SERVICE
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex border-b border-slate-800 bg-slate-900/40 px-4 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('status')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              tab === 'status'
                ? 'border-purple-400 text-purple-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Status Layanan Native
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              tab === 'code'
                ? 'border-purple-400 text-purple-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Kode Java, XML &amp; Manifest
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {tab === 'status' ? (
            <div className="space-y-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Lingkungan Saat Ini:</span>
                  <span className="font-semibold text-white">
                    {isNative ? 'Android APK (Native Bridge Aktif)' : 'Browser Web (Belum dibungkus APK)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Status Accessibility Guard:</span>
                  <span className={guardEnabled ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                    {guardEnabled ? 'Aktif' : 'Menunggu Aktivasi di Android'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Target Paket:</span>
                  <span className="font-mono text-purple-300">com.android.settings</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Tindakan Otomatis:</span>
                  <span className="font-mono text-slate-200">GLOBAL_ACTION_BACK</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenSettings}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-purple-600/25 hover:bg-purple-600/35 text-purple-200 border border-purple-500/40 transition cursor-pointer"
              >
                Buka Pengaturan Aksesibilitas Android
              </button>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                File asli sudah tersimpan di <code className="font-mono text-slate-200">android/app/src/main/java/com/netpulse/hotspot/AntiForceStopAccessibilityService.java</code> dan terdaftar di <code className="font-mono text-slate-200">AndroidManifest.xml</code>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-purple-300">
                    AntiForceStopAccessibilityService.java
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(JAVA_CODE, 'Kode Java')}
                    className="text-[11px] text-cyan-400 hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Salin
                  </button>
                </div>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-purple-300 overflow-x-auto">
                  {JAVA_CODE}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-cyan-300">
                    accessibility_service_config.xml
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(XML_CONFIG_CODE, 'XML Config')}
                    className="text-[11px] text-cyan-400 hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Salin
                  </button>
                </div>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-cyan-300 overflow-x-auto">
                  {XML_CONFIG_CODE}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-emerald-300">AndroidManifest.xml</span>
                  <button
                    type="button"
                    onClick={() => copyText(MANIFEST_SNIPPET, 'Manifest Snippet')}
                    className="text-[11px] text-cyan-400 hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Salin
                  </button>
                </div>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                  {MANIFEST_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-500 text-white hover:bg-purple-400 transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
