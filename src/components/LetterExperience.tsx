import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Download, Edit3, FileText, Flower2, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import { formatTanggal } from '../lib/format';
import { renderBouquetPng, renderLetterPng, triggerBlobDownload } from '../lib/keepsakes';
import { playCelebrateChime, playTapSound } from '../lib/sound';
import type { AnswerItem, SectionConfig, SongSelection, VisitorContentResponse } from '../types';
import { BouquetIllustration } from './BouquetIntro';
import { PhotoboothKeepsake, type PhotoboothKeepsakeHandle } from './PhotoboothKeepsake';
import { ProfileAvatar, TornPaperEdge, WashiTape, WaxSealStamp } from './ScrapbookArt';
import { SongListDisplay, SongPicker } from './SongPicker';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const TAPE_SEQUENCE: Array<'rose' | 'kraft' | 'sage'> = ['rose', 'kraft', 'sage', 'rose', 'kraft'];
const CARD_OFFSETS = ['md:-rotate-[0.4deg]', 'md:rotate-[0.35deg]', 'md:-rotate-[0.25deg]', 'md:rotate-[0.4deg]', 'md:-rotate-[0.35deg]'];

function isSectionComplete(section: SectionConfig, answer: AnswerItem | undefined): boolean {
  if (!answer) return false;
  if (section.inputType === 'five_items') {
    return answer.selected.some((item) => item.trim().length > 0);
  }
  if (section.inputType === 'song_search') {
    return (answer.songs?.length ?? 0) > 0 || answer.answerText.trim().length > 0;
  }
  if (section.inputType === 'choice_with_reason') {
    return answer.selected.length > 0 && answer.answerText.trim().length > 0;
  }
  return answer.answerText.trim().length > 0;
}

function normalizeFiveItems(items: string[] | undefined): string[] {
  const next = Array.isArray(items) ? items.slice(0, 5) : [];
  while (next.length < 5) next.push('');
  return next;
}

function AnswerSummaryDisplay({
  section,
  answer,
}: {
  section: SectionConfig;
  answer: AnswerItem | undefined;
}) {
  if (section.inputType === 'five_items') {
    const filled = (answer?.selected ?? []).map((s) => s.trim()).filter(Boolean);
    if (filled.length === 0) {
      return (
        <p className="font-body text-sm text-[#A3A3A3] italic">
          {section.required ? 'Belum diisi.' : 'Dikosongin (opsional)'}
        </p>
      );
    }
    return (
      <ol className="font-body space-y-2 text-base leading-[1.65] text-[#171717]">
        {filled.map((item, idx) => (
          <li key={idx} className="flex items-baseline gap-3">
            <span className="ds-badge-lime shrink-0 text-[11px] py-0.5 px-2">
              {String(idx + 1).padStart(2, '0')}
            </span>
            <span className="whitespace-pre-line">{item}</span>
          </li>
        ))}
      </ol>
    );
  }

  if (section.inputType === 'song_search') {
    const songs = answer?.songs ?? [];
    const note = answer?.answerText.trim() ?? '';
    if (songs.length === 0 && !note) {
      return (
        <p className="font-body text-sm text-[#A3A3A3] italic">
          {section.required ? 'Belum ada lagu yg dipilih.' : 'Dikosongin (opsional)'}
        </p>
      );
    }
    return (
      <div className="space-y-3">
        <SongListDisplay songs={songs} />
        {note && (
          <p className="font-body text-base leading-[1.65] text-[#171717] whitespace-pre-line pt-1">
            {note}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {section.inputType === 'choice_with_reason' && answer?.selected.length ? (
        <p className="text-xs font-bold text-[#171717]/75 mb-2">
          Pilihan lu: {answer.selected.join(' · ')}
        </p>
      ) : null}
      {answer?.answerText.trim() ? (
        <p className="font-body text-base leading-[1.7] text-[#171717] whitespace-pre-line">
          {answer.answerText}
        </p>
      ) : (
        <p className="font-body text-sm text-[#A3A3A3] italic">
          {section.required ? 'Belum diisi.' : 'Dikosongin (opsional)'}
        </p>
      )}
    </>
  );
}

export function LetterExperience({
  content,
  previewMode = false,
  onSubmitted,
  onLogout,
  onUnauthorized,
}: {
  content: VisitorContentResponse;
  previewMode?: boolean;
  onSubmitted?: (updated: VisitorContentResponse) => void;
  onLogout?: () => void;
  onUnauthorized?: () => void;
}) {
  const initialMap = useMemo(() => {
    const map: Record<number, AnswerItem> = {};
    for (const sec of content.sections) {
      const found = content.answers.find((a) => a.sectionId === sec.id);
      map[sec.id] = {
        sectionId: sec.id,
        answerText: found?.answerText ?? '',
        selected:
          sec.inputType === 'five_items'
            ? normalizeFiveItems(found?.selected)
            : found?.selected
            ? [...found.selected]
            : [],
        songs: found?.songs ? [...found.songs] : [],
      };
    }
    return map;
  }, [content.sections, content.answers]);

  const [answersMap, setAnswersMap] = useState<Record<number, AnswerItem>>(initialMap);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(content.submission.updatedAt);
  const [mode, setMode] = useState<'form' | 'review' | 'done'>(
    !previewMode && content.submission.status === 'submitted' ? 'done' : 'form'
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [downloadingKeepsake, setDownloadingKeepsake] = useState<
    'letter' | 'bouquet' | 'postcard' | 'all' | null
  >(null);
  const [keepsakeSuccess, setKeepsakeSuccess] = useState<string | null>(null);
  const [keepsakeError, setKeepsakeError] = useState<string | null>(null);
  const [visibleSections, setVisibleSections] = useState<Record<number, boolean>>({});
  const debounceTimerRef = useRef<number | null>(null);
  const photoboothRef = useRef<PhotoboothKeepsakeHandle | null>(null);
  const bouquetExportSvgRef = useRef<SVGSVGElement | null>(null);
  const isDirtyRef = useRef(false);
  const latestAnswersRef = useRef(answersMap);

  useEffect(() => {
    setAnswersMap(initialMap);
    latestAnswersRef.current = initialMap;
    setLastSavedAt(content.submission.updatedAt);
    if (!previewMode && content.submission.status === 'submitted') {
      setMode('done');
    } else if (previewMode) {
      setMode('form');
    }
  }, [initialMap, content.submission.status, content.submission.updatedAt, previewMode]);

  useEffect(() => {
    latestAnswersRef.current = answersMap;
  }, [answersMap]);

  useEffect(() => {
    if (previewMode) {
      const allVisible: Record<number, boolean> = {};
      content.sections.forEach((s) => {
        allVisible[s.id] = true;
      });
      setVisibleSections(allVisible);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      const allVisible: Record<number, boolean> = {};
      content.sections.forEach((s) => {
        allVisible[s.id] = true;
      });
      setVisibleSections(allVisible);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        setVisibleSections((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const idAttr = Number((entry.target as HTMLElement).dataset.sectionId);
              if (idAttr && !next[idAttr]) {
                next[idAttr] = true;
                changed = true;
              }
            }
          }
          return changed ? next : prev;
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );

    const nodes = document.querySelectorAll('[data-section-id]');
    nodes.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [content.sections, mode, previewMode]);

  const flushDraftSave = useCallback(async () => {
    if (previewMode || content.submission.status === 'submitted') return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSaveState('saving');
    try {
      const payload = Object.values(latestAnswersRef.current);
      const res = await apiRequest<{ ok: boolean; updatedAt: string }>('/api/me/draft', {
        method: 'PUT',
        body: { answers: payload },
      });
      isDirtyRef.current = false;
      setSaveState('saved');
      setLastSavedAt(res.updatedAt);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized?.();
        return;
      }
      setSaveState('error');
    }
  }, [previewMode, content.submission.status, onUnauthorized]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  function scheduleAutosave() {
    if (previewMode || content.submission.status === 'submitted') return;
    isDirtyRef.current = true;
    setSaveState('saving');
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void flushDraftSave();
    }, 750);
  }

  function updateAnswerText(sectionId: number, value: string) {
    if (previewMode || content.submission.status === 'submitted') return;
    setSubmitError(null);
    setAnswersMap((prev) => {
      const current = prev[sectionId] ?? { sectionId, answerText: '', selected: [], songs: [] };
      const next = { ...prev, [sectionId]: { ...current, answerText: value } };
      latestAnswersRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  function updateFiveItem(sectionId: number, index: number, value: string) {
    if (previewMode || content.submission.status === 'submitted') return;
    setSubmitError(null);
    setAnswersMap((prev) => {
      const current = prev[sectionId] ?? {
        sectionId,
        answerText: '',
        selected: ['', '', '', '', ''],
        songs: [],
      };
      const nextItems = normalizeFiveItems(current.selected);
      nextItems[index] = value;
      const next = { ...prev, [sectionId]: { ...current, selected: nextItems } };
      latestAnswersRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  function updateSongs(sectionId: number, nextSongs: SongSelection[]) {
    if (previewMode || content.submission.status === 'submitted') return;
    setSubmitError(null);
    setAnswersMap((prev) => {
      const current = prev[sectionId] ?? { sectionId, answerText: '', selected: [], songs: [] };
      const next = { ...prev, [sectionId]: { ...current, songs: nextSongs } };
      latestAnswersRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  function toggleChoice(sectionId: number, option: string) {
    if (previewMode || content.submission.status === 'submitted') return;
    playTapSound();
    setSubmitError(null);
    setAnswersMap((prev) => {
      const current = prev[sectionId] ?? { sectionId, answerText: '', selected: [], songs: [] };
      const exists = current.selected.includes(option);
      const nextSelected = exists
        ? current.selected.filter((item) => item !== option)
        : [...current.selected, option];
      const next = { ...prev, [sectionId]: { ...current, selected: nextSelected } };
      latestAnswersRef.current = next;
      return next;
    });
    scheduleAutosave();
  }

  const completedCount = content.sections.filter((sec) =>
    isSectionComplete(sec, answersMap[sec.id])
  ).length;
  const totalCount = content.sections.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const missingRequired = content.sections.filter(
    (sec) => sec.required && !isSectionComplete(sec, answersMap[sec.id])
  );

  function jumpToSection(sectionId: number) {
    setMode('form');
    window.setTimeout(() => {
      const el = document.getElementById(`scrapbook-section-${sectionId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  }

  async function handleOpenReview() {
    playTapSound();
    if (isDirtyRef.current) {
      await flushDraftSave();
    }
    setSubmitError(null);
    setMode('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleFinalSubmit() {
    if (submitting || previewMode) return;
    if (missingRequired.length > 0) {
      setSubmitError(
        `Masih ada yg wajib diisi nih: ${missingRequired.map((m) => m.title).join(', ')}.`
      );
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = Object.values(latestAnswersRef.current);
      const res = await apiRequest<{
        ok: boolean;
        alreadySubmitted: boolean;
        submission: VisitorContentResponse['submission'];
        answers: AnswerItem[];
      }>('/api/me/submit', {
        method: 'POST',
        body: { answers: payload },
      });
      playCelebrateChime();
      setMode('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onSubmitted?.({
        ...content,
        submission: res.submission,
        answers: res.answers,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized?.();
        return;
      }
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'Gagal ngirim jawabannya nih. Cek sinyal lu dulu terus coba lagi yak.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadKeepsake(kind: 'letter' | 'bouquet' | 'postcard' | 'all') {
    if (downloadingKeepsake) return;
    setDownloadingKeepsake(kind);
    setKeepsakeError(null);
    setKeepsakeSuccess(null);

    try {
      if (kind === 'letter') {
        playTapSound();
        const file = await renderLetterPng({
          profileName: content.profile.name,
          letterBody: content.letterBody,
          submittedAt: content.submission.submittedAt,
          avatarUrl: content.profile.customAvatarUrl,
        });
        triggerBlobDownload(file.blob, file.filename);
        setKeepsakeSuccess('Surat sm jawaban lu udah kedownload yak.');
        return;
      }

      if (kind === 'bouquet') {
        playTapSound();
        if (!bouquetExportSvgRef.current) {
          throw new Error('Gambar buketnya belum siap nih. Bentar yak coba lagi.');
        }
        const file = await renderBouquetPng({
          profileId: content.profile.id,
          profileName: content.profile.name,
          svgElement: bouquetExportSvgRef.current,
        });
        triggerBlobDownload(file.blob, file.filename);
        setKeepsakeSuccess('Buket lu udah kedownload yak.');
        return;
      }

      if (kind === 'postcard') {
        playTapSound();
        if (!photoboothRef.current) {
          throw new Error('Postcard-nya belum siap nih. Bentar yak coba lagi.');
        }
        const file = await photoboothRef.current.buildPng();
        triggerBlobDownload(file.blob, file.filename);
        setKeepsakeSuccess('Postcard lu udah kedownload yak.');
        return;
      }

      const showPostcard = content.profile.hasPostcard !== false;
      if (!bouquetExportSvgRef.current || (showPostcard && !photoboothRef.current)) {
        throw new Error('File kenangannya belum siap semua nih. Bentar yak coba lagi.');
      }

      const letterPromise = renderLetterPng({
        profileName: content.profile.name,
        letterBody: content.letterBody,
        submittedAt: content.submission.submittedAt,
        avatarUrl: content.profile.customAvatarUrl,
      });
      const bouquetPromise = renderBouquetPng({
        profileId: content.profile.id,
        profileName: content.profile.name,
        svgElement: bouquetExportSvgRef.current,
      });

      if (showPostcard && photoboothRef.current) {
        const [letterFile, bouquetFile, postcardFile] = await Promise.all([
          letterPromise,
          bouquetPromise,
          photoboothRef.current.buildPng(),
        ]);
        triggerBlobDownload(letterFile.blob, letterFile.filename);
        await new Promise((resolve) => window.setTimeout(resolve, 200));
        triggerBlobDownload(bouquetFile.blob, bouquetFile.filename);
        await new Promise((resolve) => window.setTimeout(resolve, 200));
        triggerBlobDownload(postcardFile.blob, postcardFile.filename);
        playCelebrateChime();
        setKeepsakeSuccess('Surat, buket, sm postcard udah kedownload semua yak.');
      } else {
        const [letterFile, bouquetFile] = await Promise.all([letterPromise, bouquetPromise]);
        triggerBlobDownload(letterFile.blob, letterFile.filename);
        await new Promise((resolve) => window.setTimeout(resolve, 200));
        triggerBlobDownload(bouquetFile.blob, bouquetFile.filename);
        playCelebrateChime();
        setKeepsakeSuccess('Surat sm buket lu udah kedownload semua yak.');
      }
    } catch (err) {
      setKeepsakeError(
        err instanceof Error ? err.message : 'Gagal download nih bg. Coba lagi yak.'
      );
    } finally {
      setDownloadingKeepsake(null);
    }
  }

  const isLockedSubmitted = !previewMode && content.submission.status === 'submitted';

  if (mode === 'done' && !previewMode) {
    const hasPostcard = content.profile.hasPostcard !== false;
    const remindSection = content.sections.find((s) => s.position === 1);
    const loveSection = content.sections.find((s) => s.position === 2);
    const songSection = content.sections.find((s) => s.inputType === 'song_search');

    const remindItems = remindSection ? answersMap[remindSection.id]?.selected ?? [] : [];
    const loveItems = loveSection ? answersMap[loveSection.id]?.selected ?? [] : [];
    const chosenSongs = songSection ? answersMap[songSection.id]?.songs ?? [] : [];

    return (
      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-10 md:py-16">
        <div className="fixed -left-[9999px] top-0 pointer-events-none opacity-0" aria-hidden="true">
          <BouquetIllustration
            profileId={content.profile.id}
            profileName={content.profile.name}
            animate={false}
            svgRef={bouquetExportSvgRef}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start mb-14">
          <div className="lg:col-span-6 relative bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] px-6 sm:px-9 py-10 text-center lg:text-left shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
            <WaxSealStamp size={54} className="mx-auto lg:mx-0 mb-5" />
            <span className="ds-badge-yellow mb-3">
              Terkirim · {formatTanggal(content.submission.submittedAt)}
            </span>
            <h1 className="font-chunky font-extrabold text-3xl sm:text-4xl text-[#171717] mb-3 leading-tight">
              Makasih udah ngisi yak,{' '}
              <span className="font-serif-mix italic font-bold">{content.profile.name}!</span>
            </h1>
            <p className="font-body text-base leading-[1.7] text-[#171717]/80 mb-3">
              Jawaban lu udah masuk &amp; aman di gw. Pasti gw baca satu-satu kok.
            </p>
            <p className="font-body text-sm leading-[1.6] text-[#A3A3A3] mb-6">
              {hasPostcard
                ? 'Postcard dari gw baru aja keluar tuh di samping. Sebelum cabut, pilih aja mana yg mau lu simpen.'
                : 'Surat dari gw juga gw taruh lagi di samping buat lu simpen & baca kapan aja.'}
            </p>

            <div className="text-left border-[1.5px] border-[#171717]/15 bg-[#F5F5F2] rounded-[16px] p-4 sm:p-5 mb-6 space-y-3">
              <div>
                <p className="text-xs font-bold text-[#171717]">
                  Simpen Kenangan Lu (PNG)
                </p>
                <p className="text-xs text-[#A3A3A3] mt-0.5">
                  {hasPostcard
                    ? 'Pilih satu-satu atau angkut ketiganya langsung juga gpp.'
                    : 'Pilih satu-satu atau download surat & buketnya sekaligus.'}
                </p>
              </div>

              <div className={`grid grid-cols-1 ${hasPostcard ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
                <button
                  type="button"
                  disabled={downloadingKeepsake !== null}
                  onClick={() => void handleDownloadKeepsake('letter')}
                  className="ds-btn-outline inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 text-xs cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{downloadingKeepsake === 'letter' ? 'Nyiapin…' : 'Surat'}</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingKeepsake !== null}
                  onClick={() => void handleDownloadKeepsake('bouquet')}
                  className="ds-btn-outline inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 text-xs cursor-pointer"
                >
                  <Flower2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{downloadingKeepsake === 'bouquet' ? 'Nyiapin…' : 'Buket'}</span>
                </button>
                {hasPostcard && (
                  <button
                    type="button"
                    disabled={downloadingKeepsake !== null}
                    onClick={() => void handleDownloadKeepsake('postcard')}
                    className="ds-btn-outline inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 text-xs cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{downloadingKeepsake === 'postcard' ? 'Nyiapin…' : 'Postcard'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={downloadingKeepsake !== null}
                onClick={() => void handleDownloadKeepsake('all')}
                className="ds-btn-primary w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {downloadingKeepsake === 'all'
                    ? hasPostcard
                      ? 'Lagi nyiapin 3 PNG…'
                      : 'Lagi nyiapin 2 PNG…'
                    : hasPostcard
                    ? 'Download Semuanya (3 PNG)'
                    : 'Download Surat & Buket (2 PNG)'}
                </span>
              </button>

              {keepsakeSuccess && (
                <p
                  role="status"
                  className="text-xs font-medium text-[#171717] bg-[#C8F55A]/45 border border-[#171717] px-3.5 py-2 rounded-[12px]"
                >
                  {keepsakeSuccess}
                </p>
              )}
              {keepsakeError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#171717] bg-[#FFE75C]/65 border border-[#171717] px-3.5 py-2 rounded-[12px]"
                >
                  {keepsakeError}
                </p>
              )}
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="ds-btn-secondary min-h-[44px] px-7 py-2.5 cursor-pointer"
              >
                Selesai &amp; Cabut
              </button>
            )}
          </div>

          <div className="lg:col-span-6 flex justify-center w-full">
            {hasPostcard ? (
              <PhotoboothKeepsake
                ref={photoboothRef}
                profileId={content.profile.id}
                profileName={content.profile.name}
                avatarKey={content.profile.avatarKey}
                avatarUrl={content.profile.customAvatarUrl}
                photos={content.profile.photoboothPhotos}
                submittedAt={content.submission.submittedAt}
                letterBody={content.letterBody}
                remindItems={remindItems}
                loveItems={loveItems}
                songs={chosenSongs}
              />
            ) : (
              <article className="w-full bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] p-6 sm:p-8 shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
                <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-[#171717]/10">
                  <div>
                    <span className="ds-badge-lime mb-2">Surat dari Gege</span>
                    <h2 className="font-chunky font-extrabold text-2xl sm:text-3xl text-[#171717]">
                      Buat{' '}
                      <span className="font-serif-mix italic font-bold">
                        {content.profile.name}
                      </span>
                    </h2>
                  </div>
                  <ProfileAvatar
                    avatarKey={content.profile.avatarKey}
                    avatarUrl={content.profile.customAvatarUrl}
                    alt={`Foto profil ${content.profile.name}`}
                    size="sm"
                    className="shrink-0"
                  />
                </div>
                <div className="font-body text-sm sm:text-[15px] leading-[1.8] text-[#171717] whitespace-pre-line">
                  {content.letterBody}
                </div>
              </article>
            )}
          </div>
        </div>

      </main>
    );
  }

  return (
    <div className={previewMode ? '' : 'pb-16'}>
      {!previewMode && mode === 'form' && (
        <div className="sticky top-[68px] z-20 bg-[#FFFFFF]/90 backdrop-blur-md border-b border-[#171717]/10">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4 text-xs">
            <span className="ds-badge-lime tabular-nums whitespace-nowrap shrink-0">
              {completedCount}/{totalCount} beres
            </span>
            <div className="flex-1 max-w-[200px] h-2 bg-[#F5F5F2] border border-[#171717]/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#C8F55A] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center gap-2 whitespace-nowrap shrink-0 font-semibold">
              {saveState === 'saving' && (
                <span className="text-[#A3A3A3]">Menyimpan…</span>
              )}
              {saveState === 'saved' && (
                <span className="inline-flex items-center gap-1 text-[#171717]">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tersimpan</span>
                </span>
              )}
              {saveState === 'error' && (
                <button
                  type="button"
                  onClick={() => void flushDraftSave()}
                  className="inline-flex items-center gap-1 font-bold text-[#171717] underline underline-offset-2 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Coba lagi</span>
                </button>
              )}
              {saveState === 'idle' && (
                <span className="text-[#A3A3A3] hidden sm:inline">
                  {lastSavedAt ? 'Draft aman' : 'Siap diisi'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <main className={`w-full ${previewMode ? '' : 'max-w-3xl mx-auto px-4 sm:px-6 pt-8 md:pt-12'}`}>
        {mode === 'review' ? (
          <section className="space-y-5">
            <div className="text-center mb-8">
              <span className="ds-badge-yellow mb-3">Cek lagi dulu</span>
              <h1 className="font-chunky font-extrabold text-3xl sm:text-4xl text-[#171717] mb-2">
                Baca ulang bentar{' '}
                <span className="font-serif-mix italic font-bold">sebelum kirim</span>
              </h1>
              <p className="font-body text-sm sm:text-base text-[#171717]/75 max-w-xl mx-auto">
                Klo udah pas semua, tinggal kirim aja. Abis dikirim nanti langsung gw kunci yak.
              </p>
            </div>

            {content.sections.map((section) => {
              const ans = answersMap[section.id];
              const complete = isSectionComplete(section, ans);
              const needsAttention = section.required && !complete;
              return (
                <article key={section.id} className="paper-sheet p-6 sm:p-7">
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div>
                      <span className="ds-badge-soft mb-2">
                        0{section.position}. {section.title}
                        {!section.required ? ' · opsional' : ''}
                      </span>
                      <h2 className="font-chunky font-bold text-xl text-[#171717]">
                        {section.question}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpToSection(section.id)}
                      className="ds-btn-outline inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {needsAttention ? (
                    <p className="text-sm font-semibold text-[#171717] bg-[#FFE75C]/50 px-3.5 py-2 rounded-[12px]">
                      Yg ini masih kosong nih bg, isi minimal satu dulu yak.
                    </p>
                  ) : (
                    <AnswerSummaryDisplay section={section} answer={ans} />
                  )}
                </article>
              );
            })}

            {submitError && (
              <div
                role="alert"
                className="px-4 py-3.5 bg-[#FFE75C]/65 border-[1.5px] border-[#171717] rounded-[12px] text-[#171717] text-sm font-medium"
              >
                {submitError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4">
              <button
                type="button"
                onClick={() => setMode('form')}
                className="ds-btn-outline min-h-[48px] px-6 py-3 cursor-pointer"
              >
                ← Balik Edit
              </button>
              <button
                type="button"
                disabled={submitting || missingRequired.length > 0}
                onClick={() => void handleFinalSubmit()}
                className="ds-btn-primary min-h-[48px] px-8 py-3 cursor-pointer"
              >
                {submitting ? 'Lagi ngirim…' : 'Kirim ke Gw →'}
              </button>
            </div>
          </section>
        ) : (
          <>
            <article className="relative mb-10">
              <div className="bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[24px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] overflow-hidden">
                <div className="px-6 sm:px-10 md:px-12 pt-9 pb-8 md:pt-11 md:pb-10">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-7 border-b border-[#171717]/10">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="p-1 bg-[#F5F5F2] border-[1.5px] border-[#171717] rounded-[14px] shrink-0">
                        <ProfileAvatar
                          avatarKey={content.profile.avatarKey}
                          avatarUrl={content.profile.customAvatarUrl}
                          alt={`Foto profil ${content.profile.name}`}
                          size="sm"
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="ds-badge-lime mb-1.5">Dari Gege buat lu</span>
                        <h1 className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-chunky font-extrabold text-3xl sm:text-4xl text-[#171717]">
                            Hey,
                          </span>
                          <span className="font-serif-mix italic font-bold text-3xl sm:text-4xl text-[#171717] truncate">
                            {content.profile.name}
                          </span>
                        </h1>
                      </div>
                    </div>
                  </div>

                  <div className="font-body max-w-[65ch] text-base sm:text-[17px] leading-[1.85] text-[#171717] whitespace-pre-line">
                    {content.letterBody}
                  </div>
                </div>
                <TornPaperEdge color="#C8F55A" />
              </div>

              {!previewMode && (
                <div className="flex justify-center mt-6">
                  <a
                    href={`#scrapbook-section-${content.sections[0]?.id ?? 0}`}
                    className="ds-btn-outline inline-flex items-center gap-1.5 min-h-[40px] px-5 text-xs"
                  >
                    <span>Lanjut isi di bawah yak</span>
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              )}
            </article>

            <div className="text-center max-w-xl mx-auto mb-8">
              <span className="mix-bubble">
                tenang aja, yg lu tulis cuma gw yg bisa baca
              </span>
            </div>

            <div className="space-y-6 md:space-y-7">
              {content.sections.map((section, idx) => {
                const ans = answersMap[section.id] ?? {
                  sectionId: section.id,
                  answerText: '',
                  selected: section.inputType === 'five_items' ? ['', '', '', '', ''] : [],
                  songs: [],
                };
                const isVisible = previewMode || visibleSections[section.id] !== false;
                const labelId = `section-input-${section.id}`;
                const badgeCls = idx % 2 === 0 ? 'ds-badge-lime' : 'ds-badge-yellow';

                return (
                  <section
                    key={section.id}
                    id={`scrapbook-section-${section.id}`}
                    data-section-id={section.id}
                    className={`fade-section ${isVisible ? 'is-visible' : ''} relative`}
                  >
                    <div className="paper-sheet p-6 sm:p-8">
                      <div className="flex items-center justify-between gap-4 mb-3">
                        <span className={badgeCls}>
                          0{section.position}. {section.title}
                        </span>
                        <span className="text-xs font-medium text-[#A3A3A3] shrink-0">
                          {section.required ? 'Wajib diisi' : 'Opsional'}
                        </span>
                      </div>

                      <h2 className="font-chunky font-bold text-xl sm:text-2xl leading-snug text-[#171717] mb-5">
                        {section.question}
                      </h2>

                      {section.inputType === 'five_items' && (
                        <div className="space-y-3">
                          {normalizeFiveItems(ans.selected).map((val, itemIdx) => {
                            const itemId = `${labelId}-item-${itemIdx}`;
                            return (
                              <div key={itemIdx} className="flex items-center gap-3">
                                <label
                                  htmlFor={itemId}
                                  className="ds-badge-soft font-bold text-[11px] w-9 justify-center shrink-0"
                                >
                                  0{itemIdx + 1}
                                </label>
                                <input
                                  id={itemId}
                                  type="text"
                                  readOnly={previewMode}
                                  maxLength={400}
                                  value={val}
                                  onChange={(e) => updateFiveItem(section.id, itemIdx, e.target.value)}
                                  placeholder={`Poin ke-${itemIdx + 1}…`}
                                  className="font-body flex-1 min-w-0 min-h-[46px] px-4 text-base text-[#171717] placeholder:text-[#A3A3A3] bg-[#F5F5F2] border-[1.5px] border-transparent rounded-[12px] focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717] transition-colors"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {section.inputType === 'song_search' && (
                        <div className="space-y-5">
                          <div>
                            <label
                              htmlFor={labelId}
                              className="block text-sm font-medium text-[#171717]/80 mb-2"
                            >
                              Cari lagu di Apple Music (klik lagunya buat milih):
                            </label>
                            <SongPicker
                              inputId={labelId}
                              selectedSongs={ans.songs ?? []}
                              disabled={previewMode}
                              onChange={(nextSongs) => updateSongs(section.id, nextSongs)}
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`${labelId}-note`}
                              className="block text-sm font-medium text-[#171717]/80 mb-2"
                            >
                              Mau tambahin alasan knp pilih lagu ini? (kaga wajib)
                            </label>
                            <textarea
                              id={`${labelId}-note`}
                              rows={3}
                              readOnly={previewMode}
                              value={ans.answerText}
                              onChange={(e) => updateAnswerText(section.id, e.target.value)}
                              placeholder="Misalnya: tiap denger lagu ini langsung keinget lu bg…"
                              className="font-body w-full min-h-[96px] px-4 py-3 text-base text-[#171717] placeholder:text-[#A3A3A3] border-[1.5px] border-[#171717]/15 rounded-[12px] ruled-textarea focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717] resize-y"
                            />
                          </div>
                        </div>
                      )}

                      {section.inputType === 'choice_with_reason' && (
                        <>
                          <div className="mb-5">
                            <p className="text-sm font-medium text-[#171717]/80 mb-3">
                              Pilih satu atau beberapa:
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {section.options.map((opt) => {
                                const selected = ans.selected.includes(opt);
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={previewMode}
                                    aria-pressed={selected}
                                    onClick={() => toggleChoice(section.id, opt)}
                                    className={`min-h-[42px] px-4 py-2 text-sm font-bold rounded-full border-[1.5px] transition-colors cursor-pointer disabled:cursor-default ${
                                      selected
                                        ? 'bg-[#C8F55A] border-[#171717] text-[#171717]'
                                        : 'bg-[#F5F5F2] border-transparent text-[#171717] hover:border-[#171717]'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <label
                            htmlFor={labelId}
                            className="block text-sm font-medium text-[#171717]/80 mb-2"
                          >
                            Ceritain dikit alasannya dong:
                          </label>
                          <textarea
                            id={labelId}
                            rows={5}
                            readOnly={previewMode}
                            value={ans.answerText}
                            onChange={(e) => updateAnswerText(section.id, e.target.value)}
                            placeholder="Ketik alasannya di sini…"
                            className="font-body w-full min-h-[144px] px-4 py-3 text-base text-[#171717] placeholder:text-[#A3A3A3] border-[1.5px] border-[#171717]/15 rounded-[12px] ruled-textarea focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717] resize-y"
                          />
                        </>
                      )}

                      {section.inputType === 'long_text' && (
                        <>
                          <label htmlFor={labelId} className="sr-only">
                            {section.question}
                          </label>
                          <textarea
                            id={labelId}
                            rows={section.position === 5 ? 6 : 5}
                            readOnly={previewMode}
                            value={ans.answerText}
                            onChange={(e) => updateAnswerText(section.id, e.target.value)}
                            placeholder="Tulis apa aja yg mau lu sampein ke gw di sini…"
                            className="font-body w-full min-h-[160px] px-4 py-3 text-base text-[#171717] placeholder:text-[#A3A3A3] border-[1.5px] border-[#171717]/15 rounded-[12px] ruled-textarea focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717] resize-y"
                          />
                        </>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            {!previewMode && (
              <div className="mt-10 p-5 bg-[#F5F5F2] border-[1.5px] border-[#171717]/15 rounded-[20px] flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-sm font-medium text-[#171717] text-center sm:text-left">
                  {missingRequired.length > 0
                    ? `Masih ada ${missingRequired.length} bagian wajib yg kosong nih.`
                    : 'Semua yg wajib udah keisi nih.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleOpenReview()}
                  className="ds-btn-primary w-full sm:w-auto min-h-[48px] px-8 py-3 cursor-pointer"
                >
                  Cek Ulang Sebelum Kirim →
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
