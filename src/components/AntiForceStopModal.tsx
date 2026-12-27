import React, { useState } from 'react';
import { hasNativeBridge } from '../services/hotspotBridge';
import { MechaCloseIcon, MechaShieldIcon } from './TransformerIcons';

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

            // Cek apakah halaman App Info yang terbuka adalah milik HOSTPOT+
            List<AccessibilityNodeInfo> appTitle = root.findAccessibilityNodeInfosByText("HOSTPOT+");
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="tf-panel max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="tf-corner-line flex items-center justify-between px-5 py-4 bg-slate-950/75 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`tf-hex w-10 h-10 flex items-center justify-center border shrink-0 ${
                guardEnabled
                  ? 'tf-bg-secondary-soft text-[var(--tf-secondary)]'
                  : 'tf-bg-primary-soft text-[var(--tf-primary)]'
              }`}
            >
              <MechaShieldIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-white text-base truncate">
                AntiForceStopAccessibilityService
              </h3>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                com.netpulse.hotspot · BIND_ACCESSIBILITY_SERVICE
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tf-btn w-8 h-8 bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <MechaCloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-800/80 bg-slate-950/50 px-4 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('status')}
            className={`py-2.5 px-3 text-xs font-display font-semibold border-b-2 cursor-pointer transition-colors ${
              tab === 'status'
                ? 'border-[var(--tf-primary)] text-[var(--tf-primary)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Status Layanan Native
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`py-2.5 px-3 text-xs font-display font-semibold border-b-2 cursor-pointer transition-colors ${
              tab === 'code'
                ? 'border-[var(--tf-primary)] text-[var(--tf-primary)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Kode Java, XML &amp; Manifest
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {tab === 'status' ? (
            <div className="space-y-4">
              <div className="tf-panel-sm p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Lingkungan saat ini</span>
                  <span className="font-semibold text-white text-right">
                    {isNative ? 'Android APK (Native Bridge Aktif)' : 'Browser Web (Belum dibungkus APK)'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Status Accessibility Guard</span>
                  <span className={guardEnabled ? 'text-emerald-400 font-semibold' : 'text-[var(--tf-gold)] font-semibold'}>
                    {guardEnabled ? 'Aktif' : 'Menunggu aktivasi di Android'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Target paket</span>
                  <span className="font-mono text-[var(--tf-secondary)]">com.android.settings</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Tindakan otomatis</span>
                  <span className="font-mono text-slate-100">GLOBAL_ACTION_BACK</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenSettings}
                className="tf-btn w-full py-2.5 text-xs font-display font-bold tf-bg-primary-soft text-white border hover:brightness-125 cursor-pointer"
              >
                Buka Pengaturan Aksesibilitas Android
              </button>

              <p className="text-xs text-slate-400 leading-relaxed">
                File asli sudah tersimpan di{' '}
                <code className="font-mono text-slate-200">
                  android/app/src/main/java/com/netpulse/hotspot/AntiForceStopAccessibilityService.java
                </code>{' '}
                dan terdaftar di <code className="font-mono text-slate-200">AndroidManifest.xml</code>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[var(--tf-primary)]">
                    AntiForceStopAccessibilityService.java
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(JAVA_CODE, 'Kode Java')}
                    className="text-xs text-[var(--tf-secondary)] hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Salin
                  </button>
                </div>
                <pre className="tf-panel-sm p-3 font-mono text-[11px] text-slate-200 overflow-x-auto">
                  {JAVA_CODE}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[var(--tf-secondary)]">
                    accessibility_service_config.xml
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(XML_CONFIG_CODE, 'XML Config')}
                    className="text-xs text-[var(--tf-secondary)] hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Salin
                  </button>
                </div>
                <pre className="tf-panel-sm p-3 font-mono text-[11px] text-[var(--tf-secondary)] overflow-x-auto">
                  {XML_CONFIG_CODE}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-emerald-300">AndroidManifest.xml</span>
                  <button
                    type="button"
                    onClick={() => copyText(MANIFEST_SNIPPET, 'Manifest Snippet')}
                    className="text-xs text-[var(--tf-secondary)] hover:underline cursor-pointer shrink-0 ml-2"
                  >
                    Salin
                  </button>
                </div>
                <pre className="tf-panel-sm p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                  {MANIFEST_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800/80 bg-slate-950/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-primary)] text-white hover:brightness-110 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
