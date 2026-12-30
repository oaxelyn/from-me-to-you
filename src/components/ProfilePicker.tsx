import { ArrowRight, Lock } from 'lucide-react';
import { playTapSound } from '../lib/sound';
import type { PublicProfile } from '../types';
import { ScrapbookArcade } from './ScrapbookArcade';
import { ProfileAvatar, StarAccent, StarTrio } from './ScrapbookArt';

const BADGE_VARIANTS = ['ds-badge-lime', 'ds-badge-yellow', 'ds-badge-soft'];

export function ProfilePicker({
  profiles,
  loading,
  error,
  onSelectProfile,
  onRetry,
  onOpenOwner,
}: {
  profiles: PublicProfile[];
  loading: boolean;
  error: string | null;
  onSelectProfile: (profile: PublicProfile) => void;
  onRetry: () => void;
  onOpenOwner: () => void;
}) {
  return (
    <main className="relative w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-8 md:py-12 overflow-x-clip">
      {/* Playful Mixed-Font Hero */}
      <section className="relative text-center max-w-3xl mx-auto mb-10 md:mb-12 pt-2">
        <StarAccent
          size={30}
          color="#C8F55A"
          className="hidden sm:block pointer-events-none absolute -top-1 left-10 ds-float"
        />
        <StarAccent
          size={26}
          color="#FFE75C"
          className="hidden sm:block pointer-events-none absolute top-14 right-8 ds-float"
        />

        <div className="inline-flex items-center gap-2 mb-4">
          <span className="mix-bubble -rotate-2">
            happy new year guys!
          </span>
        </div>

        {/* Expressive Mixed Fonts Headline inspired by collage reference */}
        <h1 className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 leading-[1.06] mb-5 select-none">
          <span className="mix-letter-lime text-5xl sm:text-6xl lg:text-[4.5rem] -rotate-2 inline-block">
            Who&apos;s
          </span>
          <span className="mix-letter-yellow text-5xl sm:text-6xl lg:text-[4.75rem] rotate-2 inline-block">
            Reading
          </span>
          <span className="mix-chip-lime font-chunky font-extrabold text-3xl sm:text-4xl lg:text-5xl -rotate-3">
            ?
          </span>
        </h1>

        <p className="font-body text-base sm:text-lg text-[#171717]/80 max-w-lg mx-auto mb-3">
          Choose sesuai nama lu ya — kalau kaga tau pw nya parah btl ajg
        </p>
        <div className="flex justify-center">
          <StarTrio />
        </div>
      </section>

      {/* Section 01: Aquarium */}
      <section className="mb-12 md:mb-16">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="flex items-baseline gap-2 flex-wrap">
            <span className="ds-badge-lime">01</span>
            <span className="font-chunky font-extrabold text-2xl sm:text-[28px] text-[#171717]">
              Akuarium
            </span>
            <span className="font-serif-mix italic font-semibold text-xl sm:text-2xl text-[#171717]/75">
              kecil
            </span>
          </h2>
          <span className="hidden sm:inline-flex ds-badge-soft">
            klik ikan buat nyapa
          </span>
        </div>
        <ScrapbookArcade profiles={profiles} />
      </section>

      {/* Section 02: Profile Cards */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="flex items-baseline gap-2 flex-wrap">
            <span className="ds-badge-yellow">02</span>
            <span className="font-chunky font-extrabold text-2xl sm:text-[28px] text-[#171717]">
              Pilih
            </span>
            <span className="font-serif-mix italic font-semibold text-2xl sm:text-[28px] text-[#171717]">
              Nama Lu
            </span>
          </h2>
          <span className="ds-badge-soft tabular-nums">
            {profiles.length} profil
          </span>
        </div>

        {loading && (
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5"
            aria-busy="true"
            aria-label="Lagi memuat daftar profil"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="polaroid-card p-3.5 animate-pulse">
                <div className="w-full aspect-square bg-white rounded-[16px] mb-3" />
                <div className="h-4 w-20 bg-[#A3A3A3]/30 rounded-full" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="max-w-md mx-auto paper-sheet p-8 text-center">
            <p className="text-sm text-[#171717] mb-5">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="ds-btn-primary min-h-[44px] px-7 py-2 cursor-pointer"
            >
              Refresh
            </button>
          </div>
        )}

        {!loading && !error && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
            {profiles.map((profile, idx) => {
              const badgeCls = BADGE_VARIANTS[idx % BADGE_VARIANTS.length];
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onSelectProfile(profile);
                  }}
                  className="group relative polaroid-card p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717] focus-visible:ring-offset-2 cursor-pointer min-h-[44px] hover:-translate-y-1 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className={badgeCls}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white border border-[#171717]/15 group-hover:bg-[#C8F55A] group-hover:border-[#171717] transition-colors">
                      {profile.isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-[#171717]" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-[#171717] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      )}
                    </span>
                  </div>

                  <ProfileAvatar
                    avatarKey={profile.avatarKey}
                    avatarUrl={profile.customAvatarUrl}
                    alt={`Foto profil ${profile.name}`}
                    size="md"
                    className="mb-3 transition-transform duration-200 group-hover:scale-[1.02]"
                  />

                  <div className="mt-auto">
                    <span className="block font-chunky font-bold text-lg sm:text-xl leading-tight text-[#171717] truncate">
                      {profile.name}
                    </span>
                    <span className="font-ui mt-0.5 block text-xs text-[#A3A3A3] group-hover:text-[#171717] transition-colors">
                      {profile.isLocked
                        ? 'Dikunci bentar'
                        : !profile.hasPasscode
                        ? 'Belum ada pw'
                        : 'Buka surat →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {!loading && !error && profiles.some((p) => !p.hasPasscode) && (
        <div className="max-w-lg mx-auto mt-12 px-6 py-4 bg-[#FFE75C]/65 border-[1.5px] border-[#171717] rounded-[16px] text-center">
          <p className="font-body text-sm text-[#171717] leading-relaxed">
            Ada profil yg pw-nya belum disetel nih. Atur di{' '}
            <button
              type="button"
              onClick={onOpenOwner}
              className="font-bold underline underline-offset-4 hover:opacity-75 cursor-pointer"
            >
              Halaman Gege
            </button>{' '}
            yak.
          </p>
        </div>
      )}
    </main>
  );
}
