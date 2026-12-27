import React, { useState } from 'react';
import { hasNativeBridge } from '../services/hotspotBridge';
import { MechaCloseIcon, MechaSparkIcon } from './TransformerIcons';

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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="tf-panel max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="tf-corner-line flex items-center justify-between px-5 py-4 bg-slate-950/75 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`tf-hex w-10 h-10 flex items-center justify-center border shrink-0 ${
                hotspotEnabled && bridgeConnected
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-[var(--tf-gold)]'
              }`}
            >
              <MechaSparkIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-white text-base truncate">
                Auto-Start Saat Hotspot Aktif
              </h3>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                HotspotAutoStartReceiver · WIFI_AP_STATE_CHANGED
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
                ? 'border-[var(--tf-gold)] text-[var(--tf-gold)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Status Auto-Start
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`py-2.5 px-3 text-xs font-display font-semibold border-b-2 cursor-pointer transition-colors ${
              tab === 'code'
                ? 'border-[var(--tf-gold)] text-[var(--tf-gold)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Kode Receiver Java
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {tab === 'status' ? (
            <div className="space-y-4">
              <div className="tf-panel-sm p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Sumber status hotspot</span>
                  <span className="font-semibold text-white text-right">
                    {isNative ? 'Android Native Bridge' : bridgeConnected ? 'Termux / HTTP Bridge' : 'Belum terhubung'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Status hotspot HP</span>
                  <span
                    className={
                      !bridgeConnected
                        ? 'text-slate-400 font-semibold'
                        : hotspotEnabled
                          ? 'text-emerald-400 font-semibold'
                          : 'text-[var(--tf-gold)] font-semibold'
                    }
                  >
                    {!bridgeConnected ? 'Menunggu bridge' : hotspotEnabled ? 'Aktif (State 13)' : 'Nonaktif (State 11)'}
                  </span>
                </div>
              </div>

              <div className="tf-panel-sm p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-display text-xs font-semibold text-white">
                    Aktifkan Auto-Start saat hotspot menyala
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Otomatis menjalankan <code className="font-mono">HotspotMonitorService</code> saat menerima broadcast <code className="font-mono">WIFI_AP_STATE_CHANGED</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAutoStart(!autoStartEnabled)}
                  className={`tf-btn px-3.5 py-1.5 text-xs font-display font-bold border cursor-pointer shrink-0 ${
                    autoStartEnabled
                      ? 'bg-amber-500/20 text-[var(--tf-gold)] border-amber-500/45'
                      : 'bg-slate-900 text-slate-400 border-slate-700'
                  }`}
                >
                  {autoStartEnabled ? 'Aktif' : 'Mati'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-[var(--tf-gold)]">HotspotAutoStartReceiver.java</span>
                <button
                  type="button"
                  onClick={() => copyText(RECEIVER_CODE, 'Kode Receiver')}
                  className="text-xs text-[var(--tf-secondary)] hover:underline cursor-pointer shrink-0 ml-2"
                >
                  Salin
                </button>
              </div>
              <pre className="tf-panel-sm p-3 font-mono text-[11px] text-[var(--tf-secondary)] overflow-x-auto">
                {RECEIVER_CODE}
              </pre>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800/80 bg-slate-950/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="tf-btn px-4 py-2 text-xs font-display font-bold bg-[var(--tf-gold)] text-slate-950 hover:brightness-110 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
