import React, { useCallback, useEffect, useState } from 'react';

interface LockScreenProps {
  visible: boolean;
  savedPin: string;
  onUnlock: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ visible, savedPin, onUnlock }) => {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);

  // Cooldown timer display
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const interval = setInterval(() => {
      const remaining = Math.ceil((cooldownUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(interval);
        setFailedAttempts(0);
        setErrorMsg('');
      } else {
        setErrorMsg(`Terlalu banyak percobaan salah. Tunggu ${remaining} detik...`);
      }
    }, 300);
    return () => clearInterval(interval);
  }, [cooldownUntil]);

  // Reset input whenever lock screen opens
  useEffect(() => {
    if (visible) {
      setPinInput('');
      if (Date.now() >= cooldownUntil) {
        setErrorMsg('');
      }
    }
  }, [visible, cooldownUntil]);

  const verifyPin = useCallback(
    (candidate: string) => {
      if (candidate === savedPin) {
        setFailedAttempts(0);
        setPinInput('');
        setErrorMsg('');
        onUnlock();
      } else {
        const nextFailed = failedAttempts + 1;
        setFailedAttempts(nextFailed);
        setPinInput('');
        setShakeKey((k) => k + 1);

        if (nextFailed >= 3) {
          const until = Date.now() + 30 * 1000;
          setCooldownUntil(until);
          setErrorMsg('Terlalu banyak percobaan salah. Tunggu 30 detik...');
        } else {
          setErrorMsg(`Passcode salah! Sisa percobaan: ${3 - nextFailed}x`);
        }
      }
    },
    [savedPin, failedAttempts, onUnlock]
  );

  const pressDigit = useCallback(
    (digit: string) => {
      if (Date.now() < cooldownUntil) return;
      if (pinInput.length >= 6) return;

      const next = pinInput + digit;
      setPinInput(next);
      setErrorMsg('');

      if (next.length === 6) {
        setTimeout(() => verifyPin(next), 120);
      }
    },
    [cooldownUntil, pinInput, verifyPin]
  );

  const deleteDigit = useCallback(() => {
    if (Date.now() < cooldownUntil) return;
    setPinInput((p) => p.slice(0, -1));
  }, [cooldownUntil]);

  const clearInput = useCallback(() => {
    setPinInput('');
    if (Date.now() >= cooldownUntil) {
      setErrorMsg('');
    }
  }, [cooldownUntil]);

  // Keyboard support
  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        deleteDigit();
      } else if (e.key === 'Escape') {
        clearInput();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, pressDigit, deleteDigit, clearInput]);

  if (!visible) return null;

  return (
    <div
      id="lock-screen"
      className="fixed inset-0 z-50 bg-[#050811]/98 backdrop-blur-xl flex flex-col items-center justify-center p-5 transition-opacity duration-300"
    >
      <div className="max-w-sm w-full flex flex-col items-center text-center">
        {/* Ikon Perisai Kunci */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/40 flex items-center justify-center mb-4 shadow-lg shadow-cyan-500/10">
          <svg className="w-8 h-8 text-cyan-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>

        <h1 className="text-xl font-bold text-white tracking-tight">NetPulse Hotspot Terkunci</h1>
        <p className="text-xs text-slate-400 mt-1">Masukkan 6-digit Passcode untuk memantau jaringan</p>

        {/* Indikator 6 Titik PIN */}
        <div
          key={shakeKey}
          className={`flex items-center justify-center gap-3.5 my-6 ${shakeKey > 0 ? 'animate-shake' : ''}`}
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const filled = idx < pinInput.length;
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                  filled ? 'bg-cyan-400 border-cyan-400 scale-110' : 'border-slate-600'
                }`}
              />
            );
          })}
        </div>

        {/* Pesan Error / Cooldown Anti-Brute Force */}
        <div className="min-h-[20px] text-xs font-medium text-rose-400 mb-3">{errorMsg}</div>

        {/* Numpad 6-Digit Responsif */}
        <div className="grid grid-cols-3 gap-3.5 w-full max-w-[270px]">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => pressDigit(digit)}
              className="h-14 rounded-2xl bg-slate-900/90 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xl font-mono font-semibold text-white transition cursor-pointer"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={clearInput}
            className="h-14 rounded-2xl bg-slate-900/50 hover:bg-slate-800 active:scale-95 border border-slate-800/70 text-xs font-semibold text-slate-400 transition cursor-pointer"
          >
            RESET
          </button>
          <button
            type="button"
            onClick={() => pressDigit('0')}
            className="h-14 rounded-2xl bg-slate-900/90 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xl font-mono font-semibold text-white transition cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={deleteDigit}
            className="h-14 rounded-2xl bg-slate-900/50 hover:bg-slate-800 active:scale-95 border border-slate-800/70 flex items-center justify-center text-slate-300 transition cursor-pointer"
            aria-label="Hapus"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414 6.414a2 2 0 001.414.586H19a2 2 0 002-2V7a2 2 0 00-2-2h-8.172a2 2 0 00-1.414.586L3 12z"
              />
            </svg>
          </button>
        </div>

        {/* Petunjuk PIN Default & Info Auto-Lock */}
        <div className="mt-6 pt-4 border-t border-slate-800/80 w-full text-[11px] text-slate-500 space-y-1">
          <p>
            Passcode Default: <span className="font-mono text-cyan-400 font-semibold">123456</span> (dapat diubah di menu Pengaturan)
          </p>
          <p className="flex items-center justify-center gap-1.5 text-emerald-400/80">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>Auto-Lock Aktif (Terkunci otomatis saat keluar aplikasi)</span>
          </p>
        </div>
      </div>
    </div>
  );
};
