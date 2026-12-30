import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Eye,
  Lock,
  LockOpen,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ApiError, apiRequest, setCsrfToken } from '../lib/api';
import { formatTanggal } from '../lib/format';
import { processImageFileToDataUrl } from '../lib/image';
import {
  AVATAR_OPTIONS,
  type AvatarKey,
  type OwnerProfileSummary,
  type OwnerStatusResponse,
  type OwnerSubmissionDetail,
  type SectionConfig,
  type SectionInputType,
  type SubmissionStatus,
  type VisitorContentResponse,
} from '../types';
import { LetterExperience } from './LetterExperience';
import { ProfileAvatar, WashiTape } from './ScrapbookArt';
import { SongListDisplay } from './SongPicker';

type OwnerTab = 'answers' | 'profile' | 'questions' | 'preview';

function statusLabel(status: SubmissionStatus): string {
  if (status === 'submitted') return 'Udah dikirim';
  if (status === 'draft') return 'Masih draft';
  return 'Belum dibuka';
}

export function OwnerDashboard({
  onBackToVisitors,
  onOwnerLoggedOut,
}: {
  onBackToVisitors: () => void;
  onOwnerLoggedOut: () => void;
}) {
  const [ownerStatus, setOwnerStatus] = useState<OwnerStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [profiles, setProfiles] = useState<OwnerProfileSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [tab, setTab] = useState<OwnerTab>('answers');
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [detail, setDetail] = useState<OwnerSubmissionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);

  const [draftName, setDraftName] = useState('');
  const [draftAvatar, setDraftAvatar] = useState<AvatarKey>('coffee');
  const [draftCustomAvatar, setDraftCustomAvatar] = useState<string | null>(null);
  const [draftPhotoboothPhotos, setDraftPhotoboothPhotos] = useState<Array<string | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [draftHint, setDraftHint] = useState('');
  const [draftLetter, setDraftLetter] = useState('');
  const [draftHasPostcard, setDraftHasPostcard] = useState(true);
  const [draftNewPasscode, setDraftNewPasscode] = useState('');
  const [draftSections, setDraftSections] = useState<SectionConfig[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const customAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const photoboothBatchInputRef = useRef<HTMLInputElement | null>(null);
  const photoboothSingleInputRef = useRef<HTMLInputElement | null>(null);
  const photoboothSlotTargetRef = useRef<number>(0);

  const loadOwnerStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const data = await apiRequest<OwnerStatusResponse>('/api/owner/status');
      setOwnerStatus(data);
    } catch {
      setOwnerStatus({ authenticated: false, needsSetup: false, configuredViaEnv: false });
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadProfiles = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const data = await apiRequest<{ profiles: OwnerProfileSummary[] }>('/api/owner/submissions');
      setProfiles(data.profiles);
      setSelectedId((prev) => {
        if (prev && data.profiles.some((p) => p.id === prev)) return prev;
        return data.profiles[0]?.id ?? null;
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setOwnerStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
        return;
      }
      setListError(err instanceof ApiError ? err.message : 'Gagal muat daftar profil nih.');
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (profileId: number) => {
    setDetailLoading(true);
    try {
      const data = await apiRequest<OwnerSubmissionDetail>(`/api/owner/submissions/${profileId}`);
      setDetail(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setOwnerStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
        return;
      }
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOwnerStatus();
  }, [loadOwnerStatus]);

  useEffect(() => {
    if (ownerStatus?.authenticated) {
      void loadProfiles();
    }
  }, [ownerStatus?.authenticated, loadProfiles]);

  const selectedProfile = profiles.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedProfile) return;
    setDraftName(selectedProfile.name);
    setDraftAvatar(selectedProfile.avatarKey);
    setDraftCustomAvatar(selectedProfile.customAvatarUrl ?? null);
    setDraftPhotoboothPhotos(
      Array.isArray(selectedProfile.photoboothPhotos) && selectedProfile.photoboothPhotos.length === 4
        ? [...selectedProfile.photoboothPhotos]
        : [null, null, null, null]
    );
    setDraftHint(selectedProfile.passcodeHint);
    setDraftLetter(selectedProfile.letterBody);
    setDraftHasPostcard(selectedProfile.hasPostcard !== false);
    setDraftNewPasscode('');
    setDraftSections(selectedProfile.sections.map((s) => ({ ...s, options: [...s.options] })));
    setSaveMessage(null);
    setSaveError(null);
    if (ownerStatus?.authenticated) {
      void loadDetail(selectedProfile.id);
    }
  }, [selectedProfile?.id, selectedProfile?.updatedAt, ownerStatus?.authenticated, loadDetail]);

  async function handleSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (authBusy) return;
    if (password !== confirmPassword) {
      setAuthError('Password sama konfirmasinya belum cocok nih.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ ok: boolean; csrfToken: string; username: string }>(
        '/api/owner/setup',
        {
          method: 'POST',
          body: { username: username.trim(), password },
        }
      );
      setCsrfToken(res.csrfToken);
      setOwnerStatus({
        authenticated: true,
        needsSetup: false,
        configuredViaEnv: false,
        username: res.username,
      });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Gagal bikin akun nih.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ ok: boolean; csrfToken: string; username: string }>(
        '/api/owner/login',
        {
          method: 'POST',
          body: { username: username.trim(), password },
        }
      );
      setCsrfToken(res.csrfToken);
      setOwnerStatus((prev) => ({
        authenticated: true,
        needsSetup: false,
        configuredViaEnv: prev?.configuredViaEnv ?? false,
        username: res.username,
      }));
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Belum bisa masuk nih, coba cek lagi.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setCsrfToken(null);
    onOwnerLoggedOut();
  }

  async function handleSaveProfile(extra: { unlock?: boolean } = {}) {
    if (!selectedProfile || saving) return;
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        passcodeUpdated: boolean;
        profile: {
          id: number;
          name: string;
          avatarKey: AvatarKey;
          customAvatarUrl: string | null;
          photoboothPhotos: Array<string | null>;
          passcodeHint: string;
          hasPasscode: boolean;
          letterBody: string;
          hasPostcard?: boolean;
          updatedAt: string;
        };
        sections: SectionConfig[];
      }>(`/api/owner/profiles/${selectedProfile.id}`, {
        method: 'PUT',
        body: {
          name: draftName.trim(),
          avatarKey: draftAvatar,
          customAvatarUrl: draftCustomAvatar,
          photoboothPhotos: draftPhotoboothPhotos,
          passcodeHint: draftHint.trim(),
          letterBody: draftLetter,
          hasPostcard: draftHasPostcard,
          newPasscode: draftNewPasscode.trim() || undefined,
          unlock: extra.unlock === true ? true : undefined,
          sections: draftSections,
        },
      });

      setProfiles((prev) =>
        prev.map((p) =>
          p.id === selectedProfile.id
            ? {
                ...p,
                name: res.profile.name,
                avatarKey: res.profile.avatarKey,
                customAvatarUrl: res.profile.customAvatarUrl ?? null,
                photoboothPhotos: res.profile.photoboothPhotos ?? [null, null, null, null],
                passcodeHint: res.profile.passcodeHint,
                hasPasscode: res.profile.hasPasscode,
                letterBody: res.profile.letterBody,
                hasPostcard: res.profile.hasPostcard !== false,
                sections: res.sections,
                isLocked: extra.unlock || res.passcodeUpdated ? false : p.isLocked,
                lockedUntil: extra.unlock || res.passcodeUpdated ? null : p.lockedUntil,
                failedAttempts: extra.unlock || res.passcodeUpdated ? 0 : p.failedAttempts,
                updatedAt: res.profile.updatedAt,
              }
            : p
        )
      );

      setDraftNewPasscode('');
      if (extra.unlock) {
        setSaveMessage('Kunci pw-nya udah dibuka lagi yak.');
      } else if (res.passcodeUpdated) {
        setSaveMessage('Profil, clue, sm pw baru udah kesimpan.');
      } else {
        setSaveMessage('Profil, surat, & pertanyaan udah kesimpan yak.');
      }
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Gagal nyimpen nih.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReopenSubmission() {
    if (!selectedProfile || reopening) return;
    setReopening(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await apiRequest(`/api/owner/submissions/${selectedProfile.id}/reopen`, {
        method: 'POST',
      });
      await loadProfiles();
      await loadDetail(selectedProfile.id);
      setSaveMessage(`Jawaban ${selectedProfile.name} dibukain lagi jadi draft biar bisa diedit.`);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Gagal buka kunci jawaban nih.');
    } finally {
      setReopening(false);
    }
  }

  async function handleDeleteSubmission() {
    if (!selectedProfile || deleting) return;
    if (!window.confirm(`Hapus semua jawaban & draft dari ${selectedProfile.name}?`)) return;
    setDeleting(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await apiRequest(`/api/owner/submissions/${selectedProfile.id}`, {
        method: 'DELETE',
      });
      await loadProfiles();
      await loadDetail(selectedProfile.id);
      setSaveMessage(`Jawaban ${selectedProfile.name} sudah dihapus bersih.`);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Gagal hapus jawaban nih.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleResetAllSubmissions() {
    if (resettingAll) return;
    if (!window.confirm('Yakin hapus SEMUA jawaban & draft dari semua profil? Profil, surat, foto, & password tetap aman.')) {
      return;
    }
    setResettingAll(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const res = await apiRequest<{ deletedSubmissions: number; deletedAnswers: number }>(
        '/api/owner/submissions',
        { method: 'DELETE' }
      );
      await loadProfiles();
      if (selectedProfile) await loadDetail(selectedProfile.id);
      setSaveMessage(
        `Berhasil reset: ${res.deletedSubmissions} submission & ${res.deletedAnswers} jawaban dihapus.`
      );
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Gagal reset semua jawaban nih.');
    } finally {
      setResettingAll(false);
    }
  }

  function updateSectionField<K extends keyof SectionConfig>(
    position: number,
    field: K,
    value: SectionConfig[K]
  ) {
    setDraftSections((prev) =>
      prev.map((sec) => (sec.position === position ? { ...sec, [field]: value } : sec))
    );
  }

  if (statusLoading) {
    return (
      <main className="w-full max-w-lg mx-auto px-4 py-16 text-center text-sm font-medium text-[#A3A3A3]">
        Lagi ngecek akses…
      </main>
    );
  }

  if (!ownerStatus?.authenticated) {
    const isSetup = ownerStatus?.needsSetup === true;
    return (
      <main className="w-full max-w-md mx-auto px-4 sm:px-6 py-10 md:py-16">
        <button
          type="button"
          onClick={onBackToVisitors}
          className="ds-btn-outline inline-flex items-center gap-2 min-h-[40px] px-4 mb-6 text-xs cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Balik</span>
        </button>

        <div className="relative bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] px-6 sm:px-9 py-9 shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
          <span className="ds-badge-lime mb-3">
            {isSetup ? 'Setelan Awal' : 'Khusus Gege'}
          </span>
          <h1 className="font-chunky font-extrabold text-3xl text-[#171717] mb-2">
            {isSetup ? 'Bikin Akun Gege' : 'Masuk Halaman Gege'}
          </h1>
          <p className="font-body text-sm leading-relaxed text-[#171717]/75 mb-6">
            {isSetup
              ? 'Bikin username & pw dulu buat ngatur profil, surat, pw mereka, sm baca jawaban yg masuk.'
              : 'Masuk dulu buat ngatur profil, edit surat & pertanyaan, atau baca jawaban yg udah dikirim.'}
          </p>

          <form
            onSubmit={isSetup ? handleSetupSubmit : handleLoginSubmit}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="owner-username"
                className="block text-sm font-bold text-[#171717] mb-1.5"
              >
                Username
              </label>
              <input
                id="owner-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="misalnya: gege"
                className="w-full min-h-[46px] px-4 text-base text-[#171717] bg-[#F5F5F2] border-[1.5px] border-[#171717]/15 rounded-[12px] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717]"
              />
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-sm font-bold text-[#171717] mb-1.5"
              >
                Password
              </label>
              <input
                id="owner-password"
                type="password"
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Minimal 8 karakter' : 'Ketik password'}
                className="w-full min-h-[46px] px-4 text-base text-[#171717] bg-[#F5F5F2] border-[1.5px] border-[#171717]/15 rounded-[12px] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717]"
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="owner-password-confirm"
                  className="block text-sm font-bold text-[#171717] mb-1.5"
                >
                  Ulangi Password
                </label>
                <input
                  id="owner-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password"
                  className="w-full min-h-[46px] px-4 text-base text-[#171717] bg-[#F5F5F2] border-[1.5px] border-[#171717]/15 rounded-[12px] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717]"
                />
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="px-4 py-3 bg-[#FFE75C]/65 border-[1.5px] border-[#171717] text-[#171717] text-sm rounded-[12px] leading-relaxed"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="ds-btn-primary w-full min-h-[48px] mt-2 cursor-pointer"
            >
              {authBusy
                ? 'Bentar yak…'
                : isSetup
                ? 'Simpen & Masuk →'
                : 'Masuk →'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const submittedCount = profiles.filter((p) => p.status === 'submitted').length;
  const draftCount = profiles.filter((p) => p.status === 'draft').length;
  const unopenedCount = profiles.filter((p) => p.status === 'unopened').length;

  const previewContent: VisitorContentResponse | null = selectedProfile
    ? {
        profile: {
          id: selectedProfile.id,
          name: draftName || selectedProfile.name,
          avatarKey: draftAvatar,
          customAvatarUrl: draftCustomAvatar,
          photoboothPhotos: draftPhotoboothPhotos,
          hasPostcard: draftHasPostcard,
        },
        letterBody: draftLetter,
        sections: draftSections,
        submission: {
          id: selectedProfile.submissionId ?? 0,
          profileId: selectedProfile.id,
          status: 'draft',
          openedAt: selectedProfile.openedAt ?? new Date().toISOString(),
          updatedAt: selectedProfile.updatedAt ?? new Date().toISOString(),
          submittedAt: null,
        },
        answers: [],
      }
    : null;

  return (
    <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-8 md:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-[#171717]/10">
        <div>
          <span className="ds-badge-lime mb-2">
            Halaman Gege · {ownerStatus.username}
          </span>
          <h1 className="font-chunky font-extrabold text-3xl sm:text-4xl text-[#171717]">
            Atur Surat &amp;{' '}
            <span className="font-serif-mix italic font-bold">Jawaban</span>
          </h1>
          <p className="text-xs font-medium text-[#A3A3A3] mt-2">
            {submittedCount} dikirim · {draftCount} draft · {unopenedCount} belum dibuka
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(submittedCount > 0 || draftCount > 0) && (
            <button
              type="button"
              disabled={resettingAll}
              onClick={() => void handleResetAllSubmissions()}
              className="ds-btn-outline inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{resettingAll ? 'Mereset…' : 'Reset Semua Jawaban'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToVisitors}
            className="ds-btn-outline min-h-[40px] px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Halaman Utama
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="min-h-[40px] px-3 py-2 text-xs font-bold text-[#A3A3A3] hover:text-[#171717] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </div>

      {listLoading && profiles.length === 0 ? (
        <p className="text-sm text-[#A3A3A3] py-12 text-center">Lagi ngambil daftar profil…</p>
      ) : listError ? (
        <div className="paper-sheet p-6 text-center">
          <p className="text-[#171717] mb-4">{listError}</p>
          <button
            type="button"
            onClick={() => void loadProfiles()}
            className="ds-btn-primary min-h-[42px] px-6 py-2 cursor-pointer"
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between px-1 mb-1">
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#171717]">
                Daftar Profil ({profiles.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadProfiles()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#A3A3A3] hover:text-[#171717] cursor-pointer min-h-[28px]"
                title="Muat ulang status"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
              {profiles.map((p) => {
                const active = p.id === selectedId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`min-w-[210px] lg:min-w-0 lg:w-full flex items-center gap-3.5 p-3 text-left rounded-[16px] border-[1.5px] transition-all cursor-pointer ${
                      active
                        ? 'bg-[#C8F55A] border-[#171717] shadow-[0_4px_16px_rgba(0,0,0,0.06)]'
                        : 'bg-[#F5F5F2] border-transparent hover:border-[#171717]'
                    }`}
                  >
                    <ProfileAvatar
                      avatarKey={p.avatarKey}
                      avatarUrl={p.customAvatarUrl}
                      alt={`Foto profil ${p.name}`}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-chunky font-bold text-base text-[#171717] truncate">
                          {p.name}
                        </span>
                        {p.isLocked && (
                          <Lock
                            className="w-3.5 h-3.5 text-[#171717] shrink-0"
                            aria-label="Profil terkunci sementara"
                          />
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-[#171717]/70 mt-0.5 truncate">
                        {statusLabel(p.status)} · {p.hasPasscode ? 'Pw udah diset' : 'Belum ada pw'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {selectedProfile && (
            <section className="lg:col-span-8 min-w-0">
              <div
                role="tablist"
                aria-label="Pengaturan profil"
                className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F5F5F2] rounded-full mb-6 border border-[#171717]/10"
              >
                {(
                  [
                    { key: 'answers', label: 'Jawaban' },
                    { key: 'profile', label: 'Profil & Surat' },
                    { key: 'questions', label: '5 Pertanyaan' },
                    { key: 'preview', label: 'Preview Surat' },
                  ] as Array<{ key: OwnerTab; label: string }>
                ).map((item) => {
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => {
                        setTab(item.key);
                        setSaveMessage(null);
                        setSaveError(null);
                      }}
                      className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#171717] text-[#FFFFFF]'
                          : 'bg-transparent text-[#171717] hover:bg-[#FFFFFF]'
                      }`}
                    >
                      {item.key === 'preview' && <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {saveMessage && (
                <div
                  role="status"
                  className="mb-5 px-4 py-3 bg-[#C8F55A]/45 border-[1.5px] border-[#171717] text-[#171717] text-xs font-bold rounded-[12px] flex items-center gap-2"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{saveMessage}</span>
                </div>
              )}
              {saveError && (
                <div
                  role="alert"
                  className="mb-5 px-4 py-3 bg-[#FFE75C]/65 border-[1.5px] border-[#171717] text-[#171717] text-xs font-bold rounded-[12px]"
                >
                  {saveError}
                </div>
              )}

              {tab === 'answers' && (
                <div className="space-y-5">
                  <div className="paper-sheet p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <span className={selectedProfile.status === 'submitted' ? 'ds-badge-lime' : selectedProfile.status === 'draft' ? 'ds-badge-yellow' : 'ds-badge-soft'}>
                        {statusLabel(selectedProfile.status)}
                      </span>
                      <h2 className="font-chunky font-bold text-2xl text-[#171717] mt-2">
                        Jawaban dari {selectedProfile.name}
                      </h2>
                      <p className="text-xs text-[#A3A3A3] mt-1 tabular-nums">
                        Dibuka: {formatTanggal(selectedProfile.openedAt)} · Update terakhir:{' '}
                        {formatTanggal(selectedProfile.updatedAt)}
                        {selectedProfile.submittedAt
                          ? ` · Dikirim: ${formatTanggal(selectedProfile.submittedAt)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {selectedProfile.status === 'submitted' && (
                        <button
                          type="button"
                          disabled={reopening}
                          onClick={() => void handleReopenSubmission()}
                          className="ds-btn-outline inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 text-xs cursor-pointer"
                        >
                          <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{reopening ? 'Lagi ngebuka…' : 'Bukain Lagi'}</span>
                        </button>
                      )}
                      {selectedProfile.status !== 'unopened' && (
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleDeleteSubmission()}
                          className="ds-btn-secondary inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 text-xs cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{deleting ? 'Menghapus…' : 'Hapus Jawaban'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {detailLoading ? (
                    <p className="text-sm text-[#A3A3A3] py-6">Lagi ngecek status jawaban…</p>
                  ) : !detail || detail.status !== 'submitted' || !detail.answers ? (
                    <div className="paper-sheet p-8 text-center">
                      <p className="font-chunky text-xl text-[#171717] font-bold mb-2">
                        {detail?.status === 'draft'
                          ? 'Masih lagi diisi (draft)'
                          : 'Belum ada jawaban nih'}
                      </p>
                      <p className="font-body text-sm text-[#A3A3A3] max-w-md mx-auto leading-relaxed">
                        {detail?.message ||
                          'Jawabannya baru bisa dibaca klo dia udah klik tombol kirim yak.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {detail.sections.map((sec, idx) => {
                        const ans = detail.answers?.find((a) => a.sectionId === sec.id);
                        return (
                          <article key={sec.id} className="paper-sheet p-6">
                            <span className={idx % 2 === 0 ? 'ds-badge-lime' : 'ds-badge-yellow'}>
                              0{sec.position}. {sec.title}
                            </span>
                            <h3 className="font-chunky font-bold text-xl text-[#171717] mt-2.5 mb-3">
                              {sec.question}
                            </h3>
                            {sec.inputType === 'five_items' ? (
                              (() => {
                                const filled = (ans?.selected ?? [])
                                  .map((item) => item.trim())
                                  .filter(Boolean);
                                return filled.length > 0 ? (
                                  <ol className="font-body space-y-2 text-base leading-[1.65] text-[#171717]">
                                    {filled.map((item, i) => (
                                      <li key={i} className="flex items-baseline gap-3">
                                        <span className="ds-badge-soft text-[11px] font-bold px-2 py-0.5 shrink-0">
                                          0{i + 1}
                                        </span>
                                        <span className="whitespace-pre-line">{item}</span>
                                      </li>
                                    ))}
                                  </ol>
                                ) : (
                                  <p className="font-body text-sm text-[#A3A3A3]">— (kosong)</p>
                                );
                              })()
                            ) : sec.inputType === 'song_search' ? (
                              <div className="space-y-3">
                                {ans?.songs && ans.songs.length > 0 ? (
                                  <SongListDisplay songs={ans.songs} />
                                ) : null}
                                {ans?.answerText.trim() ? (
                                  <p className="font-body text-base leading-[1.7] text-[#171717] whitespace-pre-line">
                                    {ans.answerText}
                                  </p>
                                ) : !ans?.songs || ans.songs.length === 0 ? (
                                  <p className="font-body text-sm text-[#A3A3A3]">— (kosong)</p>
                                ) : null}
                              </div>
                            ) : (
                              <>
                                {sec.inputType === 'choice_with_reason' && ans?.selected.length ? (
                                  <p className="text-xs font-bold text-[#171717]/75 mb-2">
                                    Kata pilihan: {ans.selected.join(' · ')}
                                  </p>
                                ) : null}
                                <p className="font-body text-base leading-[1.7] text-[#171717] whitespace-pre-line">
                                  {ans?.answerText.trim() ? ans.answerText : '— (kosong)'}
                                </p>
                              </>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'profile' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveProfile();
                  }}
                  className="paper-sheet rounded-[4px] p-6 sm:p-8 border border-[#C9B99F] space-y-6 font-ui"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="edit-profile-name"
                        className="block text-sm font-medium text-[#34271F] mb-1.5"
                      >
                        Nama profil
                      </label>
                      <input
                        id="edit-profile-name"
                        type="text"
                        required
                        maxLength={40}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 text-base text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="edit-profile-hint"
                        className="block text-sm font-medium text-[#34271F] mb-1.5"
                      >
                        Clue pw
                      </label>
                      <input
                        id="edit-profile-hint"
                        type="text"
                        required
                        maxLength={140}
                        value={draftHint}
                        onChange={(e) => setDraftHint(e.target.value)}
                        placeholder="Contoh: Gege's Bday"
                        className="w-full min-h-[46px] px-3.5 text-base text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-profile-passcode"
                      className="block text-sm font-medium text-[#34271F] mb-1.5"
                    >
                      {selectedProfile.hasPasscode
                        ? 'Ganti jawaban pw (opsional)'
                        : 'Setel jawaban pw (wajib)'}
                    </label>
                    <input
                      id="edit-profile-passcode"
                      type="text"
                      value={draftNewPasscode}
                      onChange={(e) => setDraftNewPasscode(e.target.value)}
                      placeholder={
                        selectedProfile.hasPasscode
                          ? 'Kosongin aja klo masih pake pw yg lama'
                          : 'Contoh: ungu, purple'
                      }
                      className="w-full min-h-[46px] px-3.5 text-base text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                    />
                    <p className="text-xs text-[#8A7F6B] mt-1.5">
                      Huruf gede/kecil bebas. Pisahin pake koma atau garis miring klo ada lebih dari satu jawaban yg bener.
                    </p>
                  </div>

                  {selectedProfile.isLocked && (
                    <div className="p-4 bg-[#E8DDC9] border border-[#C9B99F] rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-sm text-[#5F3C26]">
                        Profil ini lagi kekunci gara-gara salah masukin pw 5x.
                      </p>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSaveProfile({ unlock: true })}
                        className="min-h-[40px] px-4 bg-[#80664F] text-[#F8F8F8] text-sm font-medium rounded-[4px] shrink-0 cursor-pointer"
                      >
                        Buka Kunci Sekarang
                      </button>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-medium text-[#34271F] mb-2.5">
                        Foto profil custom (opsional)
                      </p>
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="polaroid-card p-1.5 shrink-0">
                          <ProfileAvatar
                            avatarKey={draftAvatar}
                            avatarUrl={draftCustomAvatar}
                            alt={`Preview foto ${draftName || selectedProfile.name}`}
                            size="lg"
                            className="w-20 h-20"
                          />
                        </div>
                        <div className="space-y-2">
                          <input
                            ref={customAvatarInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setSaveError(null);
                              try {
                                const dataUrl = await processImageFileToDataUrl(file, {
                                  maxDim: 360,
                                  squareCrop: true,
                                  quality: 0.85,
                                });
                                setDraftCustomAvatar(dataUrl);
                              } catch (err) {
                                setSaveError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Fotonya kaga kebaca nih.'
                                );
                              }
                            }}
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => customAvatarInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] hover:bg-[#E8DDC9]/70 transition-colors cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5 text-[#80664F]" aria-hidden="true" />
                              <span>{draftCustomAvatar ? 'Ganti Foto Custom' : 'Upload Foto Custom'}</span>
                            </button>
                            {draftCustomAvatar && (
                              <button
                                type="button"
                                onClick={() => setDraftCustomAvatar(null)}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-medium text-[#80664F] border border-[#80664F]/40 rounded-[4px] hover:bg-[#E8DDC9]/70 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Pake Stiker Aja</span>
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-[#8A7F6B]">
                            Otomatis kepotong kotak &amp; dikompres biar enteng. Jangan lupa klik Simpen di bawah yak.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-medium text-[#34271F] mb-2.5">
                        Atau pilih stiker avatar bawaan
                      </p>
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                        {AVATAR_OPTIONS.map((opt) => {
                          const active = !draftCustomAvatar && draftAvatar === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                setDraftAvatar(opt.key);
                                setDraftCustomAvatar(null);
                              }}
                              aria-label={opt.label}
                              aria-pressed={active}
                              className={`p-1.5 rounded-[4px] border transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#80664F] bg-[#E8DDC9] ring-1 ring-[#80664F]'
                                  : 'border-[#C9B99F]/70 bg-[#FBF8F2] hover:border-[#80664F]'
                              }`}
                            >
                              <ProfileAvatar
                                avatarKey={opt.key}
                                size="sm"
                                className="w-full h-auto aspect-square"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#C9B99F]/60">
                      <input
                        ref={photoboothBatchInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files ?? []).slice(0, 4);
                          e.target.value = '';
                          if (files.length === 0) return;
                          setSaveError(null);
                          try {
                            const urls = await Promise.all(
                              files.map((file) =>
                                processImageFileToDataUrl(file, {
                                  maxDim: 820,
                                  squareCrop: false,
                                  quality: 0.84,
                                })
                              )
                            );
                            setDraftPhotoboothPhotos((prev) => {
                              const next = [...prev];
                              urls.forEach((url, idx) => {
                                next[idx] = url;
                              });
                              return next;
                            });
                          } catch (err) {
                            setSaveError(
                              err instanceof Error
                                ? err.message
                                : 'Salah satu foto postcard gagal diproses.'
                            );
                          }
                        }}
                      />
                      <input
                        ref={photoboothSingleInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          const slotIdx = photoboothSlotTargetRef.current;
                          setSaveError(null);
                          try {
                            const url = await processImageFileToDataUrl(file, {
                              maxDim: 820,
                              squareCrop: false,
                              quality: 0.84,
                            });
                            setDraftPhotoboothPhotos((prev) => {
                              const next = [...prev];
                              next[slotIdx] = url;
                              return next;
                            });
                          } catch (err) {
                            setSaveError(
                              err instanceof Error ? err.message : 'Fotonya belum kebaca nih.'
                            );
                          }
                        }}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <p className="text-sm font-medium text-[#34271F]">
                            Foto Postcard buat {draftName || selectedProfile.name}
                          </p>
                          <p className="text-xs text-[#8A7F6B] mt-0.5">
                            Cuma lu yg bisa setor foto buat postcard di akhir surat (Foto 1 tampil utama, sisanya opsi pilihan).
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => photoboothBatchInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] hover:bg-[#E8DDC9]/70 transition-colors cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5 text-[#80664F]" aria-hidden="true" />
                            <span>Upload Foto</span>
                          </button>
                          {draftPhotoboothPhotos.some(Boolean) && (
                            <button
                              type="button"
                              onClick={() => setDraftPhotoboothPhotos([null, null, null, null])}
                              className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-[#80664F] hover:bg-[#E8DDC9]/70 rounded-[4px] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Kosongin</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {draftPhotoboothPhotos.map((photo, idx) => (
                          <div
                            key={idx}
                            className="bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] p-2 flex flex-col gap-2"
                          >
                            <div className="aspect-[4/3] bg-[#F5F0E6] rounded-[4px] overflow-hidden flex items-center justify-center border border-[#C9B99F]/70">
                              {photo ? (
                                <img
                                  src={photo}
                                  alt={`Foto postcard ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[11px] text-[#8A7F6B] text-center px-2">
                                  {idx === 0 ? 'Foto Utama' : `Opsi ${idx + 1}`}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  photoboothSlotTargetRef.current = idx;
                                  photoboothSingleInputRef.current?.click();
                                }}
                                className="flex-1 min-h-[34px] text-xs font-medium text-[#34271F] bg-[#E8DDC9] hover:bg-[#DFD0B5] rounded-[4px] transition-colors cursor-pointer"
                              >
                                {photo ? 'Ganti' : 'Pilih'}
                              </button>
                              {photo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftPhotoboothPhotos((prev) => {
                                      const next = [...prev];
                                      next[idx] = null;
                                      return next;
                                    })
                                  }
                                  aria-label={`Hapus foto postcard ${idx + 1}`}
                                  className="min-w-[34px] min-h-[34px] flex items-center justify-center text-[#80664F] hover:bg-[#E8DDC9] border border-[#C9B99F] rounded-[4px] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-letter-body"
                      className="block text-sm font-medium text-[#34271F] mb-1.5"
                    >
                      Isi surat pembuka buat {draftName || selectedProfile.name}
                    </label>
                    <textarea
                      id="edit-letter-body"
                      rows={10}
                      value={draftLetter}
                      onChange={(e) => setDraftLetter(e.target.value)}
                      className="font-body w-full px-4 py-3 text-base leading-[1.75] text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F] resize-y"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[46px] px-7 py-2.5 bg-[#80664F] text-[#F8F8F8] font-medium text-sm rounded-[4px] hover:bg-[#6A533F] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {saving ? 'Lagi nyimpen…' : 'Simpen Profil & Surat'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'questions' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveProfile();
                  }}
                  className="space-y-5 font-ui"
                >
                  {draftSections.map((sec) => (
                    <div
                      key={sec.id}
                      className="paper-sheet rounded-[4px] p-6 border border-[#C9B99F] space-y-4"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <h3 className="font-display font-semibold text-xl text-[#34271F]">
                          Bagian 0{sec.position}
                        </h3>
                        <label className="inline-flex items-center gap-2 text-sm text-[#5F5B52] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!sec.required}
                            onChange={(e) =>
                              updateSectionField(sec.position, 'required', !e.target.checked)
                            }
                            className="w-4 h-4 accent-[#80664F]"
                          />
                          <span>Opsional</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor={`sec-title-${sec.id}`}
                            className="block text-sm font-medium text-[#34271F] mb-1"
                          >
                            Judul bagian
                          </label>
                          <input
                            id={`sec-title-${sec.id}`}
                            type="text"
                            required
                            maxLength={80}
                            value={sec.title}
                            onChange={(e) =>
                              updateSectionField(sec.position, 'title', e.target.value)
                            }
                            className="w-full min-h-[44px] px-3 text-sm text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`sec-type-${sec.id}`}
                            className="block text-sm font-medium text-[#34271F] mb-1"
                          >
                            Jenis isian
                          </label>
                          <select
                            id={`sec-type-${sec.id}`}
                            value={sec.inputType}
                            onChange={(e) =>
                              updateSectionField(
                                sec.position,
                                'inputType',
                                e.target.value as SectionInputType
                              )
                            }
                            className="w-full min-h-[44px] px-3 text-sm text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                          >
                            <option value="five_items">5 Poin Daftar (1–5)</option>
                            <option value="song_search">Cari Lagu (Apple Music)</option>
                            <option value="long_text">Teks panjang</option>
                            <option value="choice_with_reason">Pilihan kata + alasan</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`sec-question-${sec.id}`}
                          className="block text-sm font-medium text-[#34271F] mb-1"
                        >
                          Pertanyaan
                        </label>
                        <textarea
                          id={`sec-question-${sec.id}`}
                          rows={2}
                          required
                          maxLength={500}
                          value={sec.question}
                          onChange={(e) =>
                            updateSectionField(sec.position, 'question', e.target.value)
                          }
                          className="font-body w-full px-3 py-2.5 text-sm leading-relaxed text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                        />
                      </div>

                      {sec.inputType === 'choice_with_reason' && (
                        <div>
                          <label
                            htmlFor={`sec-options-${sec.id}`}
                            className="block text-sm font-medium text-[#34271F] mb-1"
                          >
                            Daftar pilihan (pisahin pake koma)
                          </label>
                          <input
                            id={`sec-options-${sec.id}`}
                            type="text"
                            value={sec.options.join(', ')}
                            onChange={(e) =>
                              updateSectionField(
                                sec.position,
                                'options',
                                e.target.value
                                  .split(',')
                                  .map((item) => item.trim())
                                  .filter(Boolean)
                              )
                            }
                            placeholder="Hangat, Seru, Bikin Nyaman, Jujur"
                            className="w-full min-h-[44px] px-3 text-sm text-[#34271F] bg-[#FBF8F2] border border-[#C9B99F] rounded-[4px] focus:outline-none focus:border-[#80664F]"
                          />
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[46px] px-7 py-2.5 bg-[#80664F] text-[#F8F8F8] font-medium text-sm rounded-[4px] hover:bg-[#6A533F] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {saving ? 'Lagi nyimpen…' : 'Simpen Pertanyaan'}
                    </button>
                  </div>
                </form>
              )}

              {tab === 'preview' && previewContent && (
                <div className="space-y-4">
                  <p className="text-sm text-[#A3A3A3]">
                    Preview surat yg bakal diliat{' '}
                    <strong className="font-bold text-[#171717]">{previewContent.profile.name}</strong>{' '}
                    abis buka amplop.
                  </p>
                  <div className="p-4 sm:p-6 bg-[#F5F5F2] border border-[#171717]/15 rounded-[24px]">
                    <LetterExperience content={previewContent} previewMode />
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </main>
  );
}
