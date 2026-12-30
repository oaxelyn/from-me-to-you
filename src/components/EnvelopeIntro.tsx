import { useState } from 'react';
import { playEnvelopeSound } from '../lib/sound';
import type { AvatarKey } from '../types';
import { ProfileAvatar, StarAccent, WaxSealStamp } from './ScrapbookArt';

export function EnvelopeIntro({
  profileName,
  avatarKey,
  avatarUrl,
  onOpened,
}: {
  profileName: string;
  avatarKey: AvatarKey;
  avatarUrl?: string | null;
  onOpened: () => void;
}) {
  const [opening, setOpening] = useState(false);

  function handleOpen() {
    if (opening) return;
    playEnvelopeSound();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      onOpened();
      return;
    }
    setOpening(true);
    window.setTimeout(() => {
      onOpened();
    }, 780);
  }

  return (
    <main className="relative w-full max-w-2xl mx-auto px-4 sm:px-6 py-12 md:py-20 flex flex-col items-center text-center">
      <span className="ds-badge-yellow mb-3">Ada surat buat lu</span>
      <h1 className="flex flex-wrap items-center justify-center gap-2 mb-3">
        <span className="font-chunky font-extrabold text-4xl sm:text-5xl text-[#171717]">
          Hai,
        </span>
        <span className="mix-chip-lime font-serif-mix italic font-bold text-3xl sm:text-4xl -rotate-1">
          {profileName}!
        </span>
      </h1>
      <p className="font-body text-sm sm:text-base text-[#171717]/75 mb-10">
        klik segel di tengah buat buka amplopnya
      </p>

      <div
        className="relative w-full max-w-[460px] mx-auto mb-10"
        style={{ perspective: '1000px' }}
      >
        <StarAccent
          size={24}
          color="#C8F55A"
          className="hidden sm:block absolute -top-5 -right-5 ds-float pointer-events-none"
        />
        <div className="relative w-full aspect-[4/2.7] bg-[#F5F5F2] rounded-[24px] border-[1.5px] border-[#171717] shadow-[0_8px_24px_rgba(0,0,0,0.08)] overflow-hidden">
          <div
            className={`envelope-letter absolute inset-x-5 top-4 bottom-4 bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[16px] flex flex-col items-center justify-center px-6 text-center ${
              opening ? 'is-open' : ''
            }`}
          >
            <ProfileAvatar
              avatarKey={avatarKey}
              avatarUrl={avatarUrl}
              alt={`Foto profil ${profileName}`}
              size="sm"
              className="mb-2"
            />
            <p className="font-chunky font-bold text-lg text-[#171717]">
              Buat {profileName}
            </p>
            <p className="font-serif-mix italic text-xs text-[#A3A3A3] mt-0.5">
              bacanya pelan-pelan aja yak
            </p>
          </div>

          <svg
            viewBox="0 0 460 310"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            aria-hidden="true"
          >
            <polygon points="0,0 230,175 0,310" fill="#F5F5F2" />
            <polygon points="460,0 230,175 460,310" fill="#EDEDEA" />
            <polygon points="0,310 230,152 460,310" fill="#FFFFFF" />
            <line x1="0" y1="310" x2="230" y2="152" stroke="#171717" strokeWidth="1.5" />
            <line x1="460" y1="310" x2="230" y2="152" stroke="#171717" strokeWidth="1.5" />
          </svg>

          <div
            className={`envelope-flap absolute inset-x-0 top-0 h-[62%] z-20 pointer-events-none ${
              opening ? 'is-open' : ''
            }`}
          >
            <svg
              viewBox="0 0 460 192"
              preserveAspectRatio="none"
              className="w-full h-full"
              aria-hidden="true"
            >
              <polygon points="0,0 460,0 230,178" fill="#FFE75C" />
              <polyline
                points="0,0 230,178 460,0"
                fill="none"
                stroke="#171717"
                strokeWidth="1.8"
              />
            </svg>
          </div>

          <button
            type="button"
            onClick={handleOpen}
            disabled={opening}
            aria-label="Buka amplop surat"
            className={`absolute left-1/2 top-[53%] -translate-x-1/2 -translate-y-1/2 z-30 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717] focus-visible:ring-offset-4 transition-transform duration-200 cursor-pointer ${
              opening ? 'scale-90 opacity-0' : 'hover:scale-108 active:scale-95'
            }`}
          >
            <WaxSealStamp size={64} />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={handleOpen}
        disabled={opening}
        className="ds-btn-primary min-h-[50px] px-10 py-3 cursor-pointer"
      >
        {opening ? 'Lagi dibuka…' : 'Buka Amplop →'}
      </button>
    </main>
  );
}
