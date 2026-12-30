import { useEffect, useState } from 'react';
import type { AvatarKey } from '../types';

const AVATAR_BACKDROPS: Record<AvatarKey, string> = {
  coffee: '#F5F5F2',
  camera: '#C8F55A',
  vinyl: '#FFE75C',
  book: '#F5F5F2',
  star: '#FFE75C',
  flower: '#C8F55A',
  letter: '#FFE75C',
  moon: '#F5F5F2',
};

/* --- Signature Sparkle Elements from the Design System --- */

export function StarAccent({
  size = 24,
  color = '#171717',
  className = '',
}: {
  size?: number;
  color?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M24 2C26.4 16.2 31.8 21.6 46 24C31.8 26.4 26.4 31.8 24 46C21.6 31.8 16.2 26.4 2 24C16.2 21.6 21.6 16.2 24 2Z"
        fill={color}
      />
    </svg>
  );
}

export function StarTrio({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`inline-flex items-center gap-1 ${className}`}>
      <StarAccent size={14} color="#C8F55A" />
      <StarAccent size={18} color="#FFE75C" />
      <StarAccent size={14} color="#171717" />
    </div>
  );
}

export function BinderRings({
  count = 4,
  orientation = 'vertical',
  className = '',
}: {
  count?: number;
  orientation?: 'vertical' | 'horizontal';
  className?: string;
}) {
  const items = Array.from({ length: count });
  if (orientation === 'horizontal') {
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center gap-6 sm:gap-10 pointer-events-none select-none ${className}`}
      >
        {items.map((_, i) => (
          <span
            key={i}
            className="w-3 h-3 rounded-full border-[1.5px] border-[#171717]"
            style={{ backgroundColor: i % 2 === 0 ? '#C8F55A' : '#FFE75C' }}
          />
        ))}
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`flex flex-col items-center justify-center gap-4 pointer-events-none select-none ${className}`}
    >
      {items.map((_, i) => (
        <span
          key={i}
          className="w-3 h-3 rounded-full border-[1.5px] border-[#171717]"
          style={{ backgroundColor: i % 2 === 0 ? '#C8F55A' : '#FFE75C' }}
        />
      ))}
    </div>
  );
}

export function ProfileAvatar({
  avatarKey,
  avatarUrl,
  alt = '',
  size = 'md',
  className = '',
}: {
  avatarKey: AvatarKey;
  avatarUrl?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const sizeClass =
    size === 'sm' ? 'w-11 h-11' : size === 'lg' ? 'w-24 h-24' : 'w-full aspect-square';
  const radiusClass = size === 'sm' ? 'rounded-[12px]' : 'rounded-[16px]';
  const bg = AVATAR_BACKDROPS[avatarKey] ?? '#F5F5F2';
  const showCustomPhoto = Boolean(avatarUrl && !imgFailed);

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center border-[1.5px] border-[#171717]/15 ${radiusClass} ${sizeClass} ${className}`}
      style={{ backgroundColor: bg }}
      aria-hidden={showCustomPhoto ? undefined : 'true'}
    >
      {showCustomPhoto ? (
        <img
          src={avatarUrl!}
          alt={alt || 'Foto profil'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {avatarKey === 'coffee' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M46 31C46 25 51 25 51 19" stroke="#171717" strokeWidth="2.4" />
              <path d="M60 29C60 23 65 23 65 17" stroke="#A3A3A3" strokeWidth="2.4" />
              <path d="M73 32C73 27 77 27 77 22" stroke="#171717" strokeWidth="2.4" />
              <ellipse cx="60" cy="88" rx="32" ry="6.5" fill="#C8F55A" />
              <path d="M37 46H81V68C81 79 71 86 59 86C47 86 37 79 37 68V46Z" fill="#FFFFFF" />
              <path d="M81 51H88C94 51 97 55 97 60C97 66 93 70 87 70H81" fill="none" />
              <ellipse cx="59" cy="46" rx="22" ry="5" fill="#171717" />
              <path d="M55 64C55 60 60 58 63 62C66 58 71 60 71 64C71 69 63 73 63 73C63 73 55 69 55 64Z" fill="#FFE75C" stroke="#171717" strokeWidth="1.6" />
            </g>
          )}

          {avatarKey === 'camera' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M45 38L50 30H70L75 38" fill="#FFE75C" />
              <rect x="24" y="38" width="72" height="48" rx="12" fill="#FFFFFF" />
              <rect x="24" y="50" width="72" height="24" fill="#171717" stroke="none" />
              <circle cx="60" cy="62" r="16.5" fill="#F5F5F2" />
              <circle cx="60" cy="62" r="10.5" fill="#171717" />
              <circle cx="56" cy="58" r="3" fill="#FFFFFF" stroke="none" />
              <circle cx="84" cy="45" r="3.6" fill="#FFE75C" stroke="#171717" strokeWidth="1.6" />
              <rect x="32" y="32" width="9" height="6" rx="2" fill="#171717" />
            </g>
          )}

          {avatarKey === 'vinyl' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="60" cy="60" r="34" fill="#171717" />
              <circle cx="60" cy="60" r="27" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.4" fill="none" />
              <circle cx="60" cy="60" r="21" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.4" fill="none" />
              <circle cx="60" cy="60" r="13.5" fill="#C8F55A" stroke="#FFFFFF" strokeWidth="1.8" />
              <circle cx="60" cy="60" r="3.2" fill="#171717" stroke="none" />
              <path d="M84 26L92 31L78 55" stroke="#171717" strokeWidth="3" fill="none" />
              <circle cx="87" cy="28" r="5" fill="#FFFFFF" />
            </g>
          )}

          {avatarKey === 'book' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M26 36C26 31 30 28 36 28H60V88H36C30 88 26 91 26 94V36Z" fill="#FFFFFF" />
              <path d="M94 36C94 31 90 28 84 28H60V88H84C90 88 94 91 94 94V36Z" fill="#F5F5F2" />
              <path d="M60 28V88" />
              <path d="M36 42H51M36 51H51M36 60H48" stroke="#A3A3A3" strokeWidth="2" />
              <path d="M69 42H84M69 51H84M69 60H80" stroke="#A3A3A3" strokeWidth="2" />
              <path d="M74 28V52L79 47L84 52V28" fill="#C8F55A" stroke="#171717" strokeWidth="1.8" />
              <path d="M24 91H96" stroke="#171717" strokeWidth="2.4" />
            </g>
          )}

          {avatarKey === 'star' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M60 18C63.6 39 71 46.4 92 50C71 53.6 63.6 61 60 82C56.4 61 49 53.6 28 50C49 46.4 56.4 39 60 18Z"
                fill="#171717"
              />
              <circle cx="88" cy="28" r="7" fill="#C8F55A" />
              <circle cx="30" cy="82" r="5" fill="#FFFFFF" />
            </g>
          )}

          {avatarKey === 'flower' && (
            <g stroke="#171717" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M60 94V53" stroke="#171717" strokeWidth="3" />
              <path d="M60 79C48 77 42 69 44 61C52 63 58 69 60 79Z" fill="#FFFFFF" />
              <path d="M60 72C72 70 78 62 76 54C68 56 62 62 60 72Z" fill="#FFFFFF" />
              <circle cx="60" cy="34" r="10" fill="#FFFFFF" />
              <circle cx="46" cy="44" r="10" fill="#FFFFFF" />
              <circle cx="74" cy="44" r="10" fill="#FFFFFF" />
              <circle cx="51" cy="58" r="10" fill="#F5F5F2" />
              <circle cx="69" cy="58" r="10" fill="#F5F5F2" />
              <circle cx="60" cy="48" r="9" fill="#FFE75C" />
            </g>
          )}

          {avatarKey === 'letter' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="24" y="38" width="72" height="48" rx="10" fill="#FFFFFF" />
              <path d="M24 41L60 66L96 41" fill="#F5F5F2" />
              <path d="M24 84L49 61M96 84L71 61" stroke="#A3A3A3" strokeWidth="1.8" />
              <circle cx="60" cy="64" r="10" fill="#C8F55A" />
            </g>
          )}

          {avatarKey === 'moon' && (
            <g stroke="#171717" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path
                d="M71 27C55 29 44 43 44 60C44 77 55 91 71 93C50 96 31 80 31 60C31 40 50 24 71 27Z"
                fill="#171717"
              />
              <path
                d="M78 34C79.4 41.2 82.8 44.6 90 46C82.8 47.4 79.4 50.8 78 58C76.6 50.8 73.2 47.4 66 46C73.2 44.6 76.6 41.2 78 34Z"
                fill="#FFE75C"
              />
              <circle cx="84" cy="70" r="4" fill="#C8F55A" />
            </g>
          )}
        </svg>
      )}
    </div>
  );
}

export function WashiTape({
  tone = 'rose',
  className = '',
}: {
  tone?: 'rose' | 'kraft' | 'sage';
  className?: string;
}) {
  const toneClass =
    tone === 'kraft' ? 'washi-kraft' : tone === 'sage' ? 'washi-sage' : 'washi-rose';
  return <div aria-hidden="true" className={`washi-tape ${toneClass} ${className}`} />;
}

export function VintageDivider({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`flex items-center justify-center gap-3 ${className}`}>
      <span className="h-[1.5px] w-14 sm:w-20 bg-[#171717]/20 rounded-full" />
      <StarTrio />
      <span className="h-[1.5px] w-14 sm:w-20 bg-[#171717]/20 rounded-full" />
    </div>
  );
}

export function VintageCornerFlourishes() {
  return (
    <>
      <StarAccent size={14} color="#C8F55A" className="pointer-events-none absolute top-3 left-3" />
      <StarAccent size={14} color="#FFE75C" className="pointer-events-none absolute bottom-3 right-3" />
    </>
  );
}

export function TornPaperEdge({
  color = '#F5F5F2',
  flip = false,
  className = '',
}: {
  color?: string;
  flip?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`w-full h-1.5 pointer-events-none select-none ${flip ? 'opacity-50' : ''} ${className}`}
      style={{ backgroundColor: color }}
    />
  );
}

export function WaxSealStamp({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`flex items-center justify-center bg-[#C8F55A] border-[1.5px] border-[#171717] rounded-full shadow-[3px_3px_0_#171717] ${className}`}
      aria-hidden="true"
    >
      <StarAccent size={Math.round(size * 0.54)} color="#171717" />
    </div>
  );
}
