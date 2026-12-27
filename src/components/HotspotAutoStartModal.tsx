import React, { useState } from 'react';
import { hasNativeBridge } from '../services/hotspotBridge';

const RECEIVER_CODE = `package com.netpulse.hotspot;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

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
            if (state == WIFI_AP_STATE_ENABLED) {
                startMonitorService(context, "hotspot_enabled");
            } else if (state == WIFI_AP_STATE_DISABLED) {
                Intent pauseIntent = new Intent(context, HotspotMonitorService.class);
                pauseIntent.setAction(HotspotMonitorService.ACTION_PAUSE_MONITORING);
                context.startService(pauseIntent);
            }
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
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
    }
}`;

interface HotspotAutoStartModalProps {
  open: boolean;
  hotspotEnabled: boolean;
  autoStartEnabled: boolean;
  bridgeConnected: boolean;
  onClose: () => void;
  onToggleAutoStart: (enabled: boolean) => void;
  onNotify: (msg: string, type?: 'info' | 'success' | 'warning') => void;
}

export const HotspotAutoStartModal: React.FC<HotspotAutoStartModalProps> = ({
  open,
  hotspotEnabled,
  autoStartEnabled,
  bridgeConnected,
  onClose,
  onToggleAutoStart,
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

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-cyber-card border border-slate-700 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                hotspotEnabled && bridgeConnected
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                />
              </svg>
            </div>
            <div>
              <h3 className="font-bold text-white text-base">Auto-Start Saat Hotspot Aktif</h3>
              <p className="text-[11px] font-mono text-slate-400">
                HotspotAutoStartReceiver • WIFI_AP_STATE_CHANGED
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
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Status Auto-Start
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              tab === 'code'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Kode Receiver Java
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {tab === 'status' ? (
            <div className="space-y-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Sumber Status Hotspot:</span>
                  <span className="font-semibold text-white">
                    {isNative ? 'Android Native Bridge' : bridgeConnected ? 'Termux / HTTP Bridge' : 'Belum terhubung'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Status Hotspot HP:</span>
                  <span
                    className={
                      !bridgeConnected
                        ? 'text-slate-400 font-semibold'
                        : hotspotEnabled
                          ? 'text-emerald-400 font-semibold'
                          : 'text-amber-400 font-semibold'
                    }
                  >
                    {!bridgeConnected ? 'Menunggu Bridge' : hotspotEnabled ? 'Aktif (State 13)' : 'Nonaktif (State 11)'}
                  </span>
                </div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-white">Aktifkan Auto-Start Saat Hotspot Menyala</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Otomatis menjalankan <code className="font-mono">HotspotMonitorService</code> saat menerima broadcast <code className="font-mono">WIFI_AP_STATE_CHANGED</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAutoStart(!autoStartEnabled)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer shrink-0 transition ${
                    autoStartEnabled
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {autoStartEnabled ? 'AKTIF' : 'MATI'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-cyan-300">HotspotAutoStartReceiver.java</span>
                <button
                  type="button"
                  onClick={() => copyText(RECEIVER_CODE, 'Kode Receiver')}
                  className="text-[11px] text-cyan-400 hover:underline cursor-pointer shrink-0 ml-2"
                >
                  Salin
                </button>
              </div>
              <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-cyan-300 overflow-x-auto">
                {RECEIVER_CODE}
              </pre>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
