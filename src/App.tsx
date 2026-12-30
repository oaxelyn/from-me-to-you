import { useCallback, useEffect, useState } from 'react';
import { LogOut, Volume2, VolumeX } from 'lucide-react';
import { BouquetIntro } from './components/BouquetIntro';
import { EnvelopeIntro } from './components/EnvelopeIntro';
import { LetterExperience } from './components/LetterExperience';
import { OwnerDashboard } from './components/OwnerDashboard';
import { PinEntry } from './components/PinEntry';
import { ProfilePicker } from './components/ProfilePicker';
import { ApiError, apiRequest, setCsrfToken } from './lib/api';
import { isSoundMuted, playTapSound, setSoundMuted, subscribeSoundMute } from './lib/sound';
import type { PublicProfile, SessionInfo, VisitorContentResponse } from './types';

type ViewState =
  | 'booting'
  | 'picker'
  | 'pin'
  | 'bouquet'
  | 'envelope'
  | 'letter'
  | 'owner';

function isOwnerPath(): boolean {
  return window.location.pathname.replace(/\/+$/, '') === '/owner';
}

export default function App() {
  const [view, setView] = useState<ViewState>('booting');
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState<string | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [visitorContent, setVisitorContent] = useState<VisitorContentResponse | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);
  const [soundMuted, setSoundMutedState] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    return subscribeSoundMute(setSoundMutedState);
  }, []);

  const navigatePath = useCallback((path: '/' | '/owner') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
  }, []);

  const fetchProfiles = useCallback(async () => {
    setProfilesLoading(true);
    setProfilesError(null);
    try {
      const data = await apiRequest<{ profiles: PublicProfile[] }>('/api/profiles');
      setProfiles(data.profiles);
    } catch (err) {
      setProfilesError(
        err instanceof ApiError
          ? err.message
          : 'Lagi susah ngambil daftar profil nih, coba refresh bentar yak.'
      );
    } finally {
      setProfilesLoading(false);
    }
  }, []);

  const loadVisitorContent = useCallback(async (showEnvelopeFirst: boolean) => {
    setContentError(null);
    try {
      const data = await apiRequest<VisitorContentResponse>('/api/me/content');
      setVisitorContent(data);
      if (showEnvelopeFirst && data.submission.status !== 'submitted') {
        setView('bouquet');
      } else {
        setView('letter');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      setVisitorContent(null);
      setContentError(
        err instanceof ApiError ? err.message : 'Gagal buka suratnya nih, coba lagi yak.'
      );
      await fetchProfiles();
      setView('picker');
    }
  }, [fetchProfiles]);

  const bootstrap = useCallback(async () => {
    try {
      const session = await apiRequest<SessionInfo>('/api/session');
      setCsrfToken(session.csrfToken);

      if (isOwnerPath()) {
        setView('owner');
        return;
      }

      if (session.role === 'visitor') {
        await loadVisitorContent(false);
        return;
      }

      await fetchProfiles();
      setView('picker');
    } catch {
      if (isOwnerPath()) {
        setView('owner');
      } else {
        await fetchProfiles();
        setView('picker');
      }
    }
  }, [fetchProfiles, loadVisitorContent]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    function handlePopState() {
      if (isOwnerPath()) {
        setView('owner');
      } else if (visitorContent) {
        setView('letter');
      } else {
        void fetchProfiles();
        setView('picker');
      }
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [fetchProfiles, visitorContent]);

  function openOwner() {
    navigatePath('/owner');
    setView('owner');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function backToPicker() {
    navigatePath('/');
    setSelectedProfile(null);
    setContentError(null);
    await fetchProfiles();
    setView('picker');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function handleLogoutVisitor() {
    try {
      await apiRequest('/api/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setCsrfToken(null);
    setVisitorContent(null);
    setSelectedProfile(null);
    await backToPicker();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 h-[68px] bg-[#FFFFFF]/90 backdrop-blur-md border-b border-[#171717]/10">
        <div className="w-full max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              if (view === 'letter' || view === 'envelope' || view === 'bouquet') {
                void handleLogoutVisitor();
              } else {
                void backToPicker();
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#FFFFFF] hover:bg-[#F5F5F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer group"
          >
            <span className="font-chunky font-extrabold text-base sm:text-lg tracking-tight text-[#171717]">
              From Gege
            </span>
            <span className="font-serif-mix italic font-semibold text-base sm:text-lg text-[#171717]">
              to You
            </span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
              className="shrink-0 transition-transform duration-300 group-hover:rotate-45"
            >
              <path
                d="M24 2C26.4 16.2 31.8 21.6 46 24C31.8 26.4 26.4 31.8 24 46C21.6 31.8 16.2 26.4 2 24C16.2 21.6 21.6 16.2 24 2Z"
                fill="#171717"
              />
            </svg>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMuted(next);
                if (!next) playTapSound();
              }}
              aria-pressed={!soundMuted}
              aria-label={soundMuted ? 'Nyalain suara' : 'Matiin suara'}
              title={soundMuted ? 'Nyalain suara' : 'Matiin suara'}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-bold text-[#171717] bg-[#F5F5F2] border border-[#171717]/15 hover:border-[#171717] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0 text-[#171717]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{soundMuted ? 'Bisu' : 'Suara'}</span>
            </button>

            {view === 'letter' || view === 'envelope' || view === 'bouquet' ? (
              <button
                type="button"
                onClick={() => void handleLogoutVisitor()}
                className="ds-btn-outline inline-flex items-center gap-1.5 min-h-[38px] px-4 text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ganti Orang</span>
              </button>
            ) : view === 'owner' ? (
              <button
                type="button"
                onClick={() => void backToPicker()}
                className="ds-btn-primary inline-flex items-center min-h-[38px] px-4 text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                Halaman Awal
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col">
        {view === 'booting' && (
          <div className="flex-1 flex items-center justify-center px-4 py-20">
            <p className="font-mono-index text-xs text-[#333333]">
              Bentar yak, lagi nyiapin amplopnya…
            </p>
          </div>
        )}

        {view === 'picker' && (
          <>
            {contentError && (
              <div className="max-w-lg mx-auto mt-6 px-4 w-full">
                <p
                  role="alert"
                  className="px-4 py-3 bg-[#F5F2EB] border-[1.5px] border-[#D97736] text-[#0A0A0A] text-sm rounded-none text-center"
                >
                  {contentError}
                </p>
              </div>
            )}
            <ProfilePicker
              profiles={profiles}
              loading={profilesLoading}
              error={profilesError}
              onSelectProfile={(profile) => {
                setSelectedProfile(profile);
                setView('pin');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              onRetry={() => void fetchProfiles()}
              onOpenOwner={openOwner}
            />
          </>
        )}

        {view === 'pin' && selectedProfile && (
          <PinEntry
            profile={selectedProfile}
            onBack={() => void backToPicker()}
            onSuccess={() => void loadVisitorContent(true)}
            onOpenOwner={openOwner}
          />
        )}

        {view === 'bouquet' && visitorContent && (
          <BouquetIntro
            profileId={visitorContent.profile.id}
            profileName={visitorContent.profile.name}
            onContinue={() => {
              setView('envelope');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
          />
        )}

        {view === 'envelope' && visitorContent && (
          <EnvelopeIntro
            profileName={visitorContent.profile.name}
            avatarKey={visitorContent.profile.avatarKey}
            avatarUrl={visitorContent.profile.customAvatarUrl}
            onOpened={() => {
              setView('letter');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
          />
        )}

        {view === 'letter' && visitorContent && (
          <LetterExperience
            content={visitorContent}
            onSubmitted={(updated) => setVisitorContent(updated)}
            onLogout={() => void handleLogoutVisitor()}
            onUnauthorized={() => {
              setVisitorContent(null);
              void backToPicker();
            }}
          />
        )}

        {view === 'owner' && (
          <OwnerDashboard
            onBackToVisitors={() => void backToPicker()}
            onOwnerLoggedOut={() => void backToPicker()}
          />
        )}
      </div>

      <footer className="border-t border-[#171717]/10 bg-[#FFFFFF] py-7 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-ui">
          <span className="font-bold text-[#171717]">
            From Gege to You · bikinan khusus buat kalian semua
          </span>
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 48 48" fill="none">
              <path d="M24 2C26.4 16.2 31.8 21.6 46 24C31.8 26.4 26.4 31.8 24 46C21.6 31.8 16.2 26.4 2 24C16.2 21.6 21.6 16.2 24 2Z" fill="#C8F55A" />
            </svg>
            <svg width="18" height="18" viewBox="0 0 48 48" fill="none">
              <path d="M24 2C26.4 16.2 31.8 21.6 46 24C31.8 26.4 26.4 31.8 24 46C21.6 31.8 16.2 26.4 2 24C16.2 21.6 21.6 16.2 24 2Z" fill="#FFE75C" />
            </svg>
            <svg width="14" height="14" viewBox="0 0 48 48" fill="none">
              <path d="M24 2C26.4 16.2 31.8 21.6 46 24C31.8 26.4 26.4 31.8 24 46C21.6 31.8 16.2 26.4 2 24C16.2 21.6 21.6 16.2 24 2Z" fill="#171717" />
            </svg>
          </span>
        </div>
      </footer>
    </div>
  );
}
