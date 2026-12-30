import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { ApiError, apiRequest, setCsrfToken } from '../lib/api';
import { formatSisaWaktu } from '../lib/format';
import { playErrorThud, playSuccessChime, playTapSound } from '../lib/sound';
import type { PublicProfile } from '../types';
import { ProfileAvatar, StarAccent } from './ScrapbookArt';

export function PinEntry({
  profile,
  onBack,
  onSuccess,
  onOpenOwner,
}: {
  profile: PublicProfile;
  onBack: () => void;
  onSuccess: () => void;
  onOpenOwner: () => void;
}) {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(
    profile.isLocked ? profile.lockedUntil : null
  );
  const [nowTick, setNowTick] = useState(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile.hasPasscode && !lockedUntil) {
      inputRef.current?.focus();
    }
  }, [profile.hasPasscode, lockedUntil]);

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (lockedUntil <= now) {
        setLockedUntil(null);
        setError(null);
        setRemainingAttempts(5);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const isLocked = Boolean(lockedUntil && lockedUntil > nowTick);

  async function submitPasscode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = passcode.trim();
    if (submitting || isLocked || !cleaned) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiRequest<{ ok: boolean; csrfToken: string }>('/api/auth/pin', {
        method: 'POST',
        body: { profileId: profile.id, passcode: cleaned },
      });
      setCsrfToken(data.csrfToken);
      playSuccessChime();
      onSuccess();
    } catch (err) {
      playErrorThud();
      if (err instanceof ApiError) {
        setError(err.message);
        if (typeof err.data.remainingAttempts === 'number') {
          setRemainingAttempts(err.data.remainingAttempts);
        }
        if (typeof err.data.lockedUntil === 'number') {
          setLockedUntil(err.data.lockedUntil);
        }
      } else {
        setError('Koneksinya lagi putus nih. Coba kirim ulang bentar lagi yak.');
      }
      setPasscode('');
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative w-full max-w-lg mx-auto px-4 sm:px-6 py-10 md:py-16">
      <button
        type="button"
        onClick={() => {
          playTapSound();
          onBack();
        }}
        className="ds-btn-outline inline-flex items-center gap-2 min-h-[40px] px-4 mb-6 text-xs cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Pilih nama lain</span>
      </button>

      <div className="relative bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] p-6 sm:p-9 shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
        <StarAccent size={22} color="#C8F55A" className="absolute top-5 right-5" />

        <div className="flex flex-col items-center text-center mb-8">
          <div className="p-1.5 bg-[#F5F5F2] border-[1.5px] border-[#171717] rounded-[20px] mb-4">
            <ProfileAvatar
              avatarKey={profile.avatarKey}
              avatarUrl={profile.customAvatarUrl}
              alt={`Foto profil ${profile.name}`}
              size="lg"
            />
          </div>
          <span className="ds-badge-lime mb-2">Khusus buat</span>
          <h1 className="flex items-baseline justify-center gap-1.5 flex-wrap">
            <span className="font-chunky font-extrabold text-3xl sm:text-4xl text-[#171717]">
              {profile.name}
            </span>
          </h1>
        </div>

        {!profile.hasPasscode ? (
          <div className="text-center space-y-5">
            <p className="font-body text-sm leading-relaxed text-[#171717]/80">
              Pw buat <strong className="font-bold text-[#171717]">{profile.name}</strong> belum disetel sm Gege nih.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
              <button
                type="button"
                onClick={onOpenOwner}
                className="ds-btn-primary min-h-[46px] px-6 py-2.5 cursor-pointer"
              >
                Atur di Halaman Gege
              </button>
              <button
                type="button"
                onClick={onBack}
                className="ds-btn-outline min-h-[46px] px-6 py-2.5 cursor-pointer"
              >
                Balik
              </button>
            </div>
          </div>
        ) : isLocked ? (
          <div className="text-center py-4 space-y-3" role="alert" aria-live="polite">
            <div className="w-12 h-12 rounded-full bg-[#FFE75C] border-[1.5px] border-[#171717] text-[#171717] flex items-center justify-center mx-auto mb-2">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-chunky font-bold text-2xl text-[#171717]">
              Dikunci bentar yak
            </h2>
            <p className="font-body text-sm leading-relaxed text-[#171717]/80">
              Salahnya udah 5x nih bg. Tunggu{' '}
              <span className="font-bold text-[#171717] tabular-nums">
                {formatSisaWaktu(lockedUntil)}
              </span>{' '}
              baru bisa lu coba lagi yak.
            </p>
          </div>
        ) : (
          <form onSubmit={submitPasscode} className="space-y-5">
            <div className="bg-[#FFE75C]/65 border-[1.5px] border-[#171717] rounded-[16px] px-5 py-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#171717]/70 mb-1">
                Clue pw nya
              </p>
              <p className="font-serif-mix italic font-semibold text-xl sm:text-2xl text-[#171717]">
                {profile.passcodeHint}
              </p>
            </div>

            <div>
              <label
                htmlFor="profile-passcode-input"
                className="block text-sm font-bold text-[#171717] mb-2"
              >
                Jawaban lu
              </label>
              <div className="relative">
                <input
                  id="profile-passcode-input"
                  ref={inputRef}
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={submitting}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="tulis jawabannya di sini…"
                  className="w-full min-h-[48px] pl-4 pr-12 text-base text-[#171717] placeholder:text-[#A3A3A3] bg-[#F5F5F2] border-[1.5px] border-[#171717]/20 rounded-[12px] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Umpetin jawaban' : 'Liatin jawaban'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#A3A3A3] hover:text-[#171717] cursor-pointer"
                >
                  {showPasscode ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="px-4 py-3 bg-[#FFE75C]/45 text-[#171717] text-sm font-medium rounded-[12px] text-center leading-relaxed border-[1.5px] border-[#171717]"
              >
                {error}
              </div>
            )}

            {!error && remainingAttempts !== null && remainingAttempts < 5 && (
              <p className="text-center text-xs font-bold text-[#171717]/70">
                Sisa {remainingAttempts}x lagi
              </p>
            )}

            <button
              type="submit"
              disabled={!passcode.trim() || submitting}
              className="ds-btn-primary w-full min-h-[50px] cursor-pointer"
            >
              {submitting ? 'Bentar, dicek dulu…' : 'Buka Suratnya →'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
