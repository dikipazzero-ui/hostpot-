import React, { useCallback, useEffect, useState } from 'react';
import { MechaCloseIcon, TransformerFaction } from './TransformerIcons';

interface LockScreenProps {
  visible: boolean;
  savedPin: string;
  faction: TransformerFaction;
  onUnlock: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ visible, savedPin, faction, onUnlock }) => {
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
      data-faction={faction}
      className="fixed inset-0 z-50 bg-[var(--tf-bg)]/88 backdrop-blur-md flex flex-col items-center justify-center p-5 tf-hex-backdrop"
    >
      <div className="tf-panel tf-scan-bar max-w-sm w-full px-6 py-7 flex flex-col items-center text-center">
        {/* Emblem Faksi Transformers dengan cincin energi berputar */}
        <div className="relative w-24 h-24 flex items-center justify-center mb-4">
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full tf-ring-spin text-[var(--tf-secondary)] opacity-60"
            aria-hidden="true"
          >
            <polygon
              points="50,4 90,27 90,73 50,96 10,73 10,27"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeDasharray="10 6"
            />
          </svg>
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-2.5 w-[calc(100%-20px)] h-[calc(100%-20px)] tf-ring-spin-rev text-[var(--tf-primary)] opacity-75"
            aria-hidden="true"
          >
            <polygon
              points="50,6 88,28 88,72 50,94 12,72 12,28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeDasharray="24 10"
            />
          </svg>
          <div className="tf-hex w-16 h-16 bg-black border border-[var(--tf-primary-border)] flex items-center justify-center overflow-hidden tf-emblem-float shadow-lg">
            <img
              src="/assets/app-icon.png"
              alt="HOSTPOT+"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <h1 className="font-display text-2xl font-bold text-white tracking-wider">
          HOSTPOT<span className="text-[var(--tf-secondary)]">+</span>
        </h1>
        <p className="text-xs text-slate-300 mt-1">
          Masukkan Passcode 6-digit untuk membuka panel pemantauan
        </p>

        {/* Indikator 6 Inti Energon Diamond */}
        <div
          key={shakeKey}
          className={`flex items-center justify-center gap-3 my-6 ${shakeKey > 0 ? 'animate-shake' : ''}`}
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const filled = idx < pinInput.length;
            return (
              <span
                key={idx}
                className={`tf-diamond w-4 h-4 transition-all duration-150 ${
                  filled
                    ? 'bg-[var(--tf-secondary)] scale-110 shadow-[0_0_12px_var(--tf-secondary)]'
                    : 'bg-slate-800/90 border border-slate-600/80'
                }`}
              />
            );
          })}
        </div>

        {/* Pesan Error / Cooldown */}
        <div className="min-h-[20px] text-xs font-semibold text-rose-400 mb-3">{errorMsg}</div>

        {/* Numpad Cybertronian 6-Digit */}
        <div className="grid grid-cols-3 gap-2.5 w-full max-w-[268px]">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => pressDigit(digit)}
              className="tf-btn h-13 bg-slate-900/90 hover:bg-[var(--tf-secondary-soft)] border border-slate-700/80 hover:border-[var(--tf-secondary-border)] text-xl font-display font-bold text-white cursor-pointer tabular-nums"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={clearInput}
            className="tf-btn h-13 bg-slate-900/60 hover:bg-[var(--tf-primary-soft)] border border-slate-800 hover:border-[var(--tf-primary-border)] text-xs font-display font-semibold text-slate-300 cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => pressDigit('0')}
            className="tf-btn h-13 bg-slate-900/90 hover:bg-[var(--tf-secondary-soft)] border border-slate-700/80 hover:border-[var(--tf-secondary-border)] text-xl font-display font-bold text-white cursor-pointer tabular-nums"
          >
            0
          </button>
          <button
            type="button"
            onClick={deleteDigit}
            className="tf-btn h-13 bg-slate-900/60 hover:bg-[var(--tf-primary-soft)] border border-slate-800 hover:border-[var(--tf-primary-border)] flex items-center justify-center text-slate-300 cursor-pointer"
            aria-label="Hapus digit"
          >
            <MechaCloseIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Info Passcode Default & Auto-Lock */}
        <div className="mt-6 pt-4 border-t border-slate-700/60 w-full text-xs text-slate-400 space-y-1">
          <p>
            Passcode awal:{' '}
            <span className="font-mono text-[var(--tf-secondary)] font-semibold tabular-nums">123456</span>
            {' · '}dapat diubah di pengaturan
          </p>
          <p className="text-[11px] text-[var(--tf-gold)] font-medium">
            Auto-Lock aktif saat keluar aplikasi
          </p>
        </div>
      </div>
    </div>
  );
};
