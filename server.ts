import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  ALLOWED_AVATARS,
  getDb,
  hashSecret,
  hashToken,
  normalizePasscode,
  pruneExpiredSessions,
  saveDb,
  timingSafeEqualString,
  verifyPasscodeAgainstHashes,
  verifySecret,
} from './server/store.ts';
import type { ScrapbookDatabase, StoredSession } from './server/store.ts';
import type {
  AvatarKey,
  SectionInputType,
  SongSelection,
  SubmissionStatus,
} from './src/types.ts';

dotenv.config();

if (!process.env.SESSION_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('[server] SESSION_SECRET wajib diset di production. Server berhenti.');
    process.exit(1);
  } else {
    process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
    console.warn('[server] SESSION_SECRET tidak diset, pakai random key sementara (dev only).');
  }
}

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'sk_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PASSCODE_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function getEnvOwnerPassword(): string {
  return (process.env.OWNER_PASSWORD || '').trim();
}

function getEnvOwnerUsername(): string {
  return (process.env.OWNER_USERNAME || '').trim() || 'owner';
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttps(req: Request): boolean {
  return (
    req.protocol === 'https' ||
    req.headers['x-forwarded-proto'] === 'https' ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https'
  );
}

function setSessionCookie(res: Response, token: string, req?: Request): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = req ? isHttps(req) : process.env.NODE_ENV === 'production';
  const sameSite = secure ? 'None; Partitioned' : 'Lax';
  const secureFlag = secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly${secureFlag}; SameSite=${sameSite}`
  );
}

function clearSessionCookie(res: Response, req?: Request): void {
  const secure = req ? isHttps(req) : process.env.NODE_ENV === 'production';
  const sameSite = secure ? 'None; Partitioned' : 'Lax';
  const secureFlag = secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly${secureFlag}; SameSite=${sameSite}`
  );
}

function getRequestIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 80);
}

function getSessionFromRequest(
  req: Request,
  db: ScrapbookDatabase
): { sessionKey: string; session: StoredSession } | null {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 32) return null;
  const tokenHash = hashToken(rawToken);
  const session = db.sessions[tokenHash];
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    delete db.sessions[tokenHash];
    saveDb(db);
    return null;
  }
  return { sessionKey: tokenHash, session };
}

function createFreshSession(
  db: ScrapbookDatabase,
  res: Response,
  oldSessionKey: string | null,
  payload: { role: 'visitor' | 'owner'; profileId?: number; ownerUsername?: string },
  req?: Request
): StoredSession {
  if (oldSessionKey && db.sessions[oldSessionKey]) {
    delete db.sessions[oldSessionKey];
  }
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const session: StoredSession = {
    tokenHash,
    role: payload.role,
    profileId: payload.profileId,
    ownerUsername: payload.ownerUsername,
    csrfToken,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  db.sessions[tokenHash] = session;
  saveDb(db);
  setSessionCookie(res, rawToken, req);
  return session;
}

function isOriginAllowed(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const host = String(req.headers.host || '').trim().toLowerCase();
  if (forwardedHost && originHost === forwardedHost) return true;
  if (host && originHost === host) return true;
  return false;
}

function verifyMutationHeaders(req: Request, res: Response, session: StoredSession | null): boolean {
  if (!isOriginAllowed(req)) {
    res.status(403).json({ error: 'Akses dari sini kaga dibolehin.' });
    return false;
  }
  if (session) {
    const providedCsrf = String(req.headers['x-csrf-token'] || '');
    if (!providedCsrf || !timingSafeEqualString(providedCsrf, session.csrfToken)) {
      res.status(403).json({ error: 'Sesinya udah kedaluwarsa nih. Coba refresh halaman terus ulangin yak.' });
      return false;
    }
    return true;
  }
  const requestedWith = String(req.headers['x-requested-with'] || '');
  if (requestedWith !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'Request-nya kaga valid nih.' });
    return false;
  }
  return true;
}

function getEffectiveLockState(
  db: ScrapbookDatabase,
  profileId: number,
  ip: string
): { isLocked: boolean; lockedUntil: number | null; remainingAttempts: number } {
  const now = Date.now();
  const profile = db.profiles.find((p) => p.id === profileId);
  const ipKey = `${ip}:${profileId}`;
  const ipAttempt = db.ipAttempts[ipKey];

  let changed = false;
  let profileFailed = profile?.failedAttempts ?? 0;
  let profileLockedUntil = profile?.lockedUntil ?? null;
  if (profile && profileLockedUntil && profileLockedUntil <= now) {
    profile.lockedUntil = null;
    profile.failedAttempts = 0;
    profileFailed = 0;
    profileLockedUntil = null;
    changed = true;
  }

  let ipFailed = ipAttempt?.failedAttempts ?? 0;
  let ipLockedUntil = ipAttempt?.lockedUntil ?? null;
  if (ipAttempt && ipLockedUntil && ipLockedUntil <= now) {
    delete db.ipAttempts[ipKey];
    ipFailed = 0;
    ipLockedUntil = null;
    changed = true;
  }

  if (changed) saveDb(db);

  const activeLockedUntil = Math.max(profileLockedUntil ?? 0, ipLockedUntil ?? 0) || null;
  if (activeLockedUntil && activeLockedUntil > now) {
    return { isLocked: true, lockedUntil: activeLockedUntil, remainingAttempts: 0 };
  }

  const maxFailed = Math.max(profileFailed, ipFailed);
  return {
    isLocked: false,
    lockedUntil: null,
    remainingAttempts: Math.max(0, MAX_PASSCODE_ATTEMPTS - maxFailed),
  };
}

function formatRemainingMinutes(lockedUntil: number): number {
  return Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000));
}

function getProfileStatus(
  db: ScrapbookDatabase,
  profileId: number
): { status: SubmissionStatus; submission: ScrapbookDatabase['submissions'][number] | null } {
  const submission = db.submissions.find((s) => s.profileId === profileId) || null;
  if (!submission) return { status: 'unopened', submission: null };
  return { status: submission.status, submission };
}

function sanitizeAppleUrl(raw: unknown, allowedHosts: string[]): string {
  if (typeof raw !== 'string' || !raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    const ok = allowedHosts.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
    return ok ? parsed.toString().slice(0, 500) : '';
  } catch {
    return '';
  }
}

function sanitizeSongList(rawSongs: unknown): SongSelection[] {
  if (!Array.isArray(rawSongs)) return [];
  const seen = new Set<number>();
  const cleaned: SongSelection[] = [];
  for (const item of rawSongs) {
    if (!item || typeof item !== 'object') continue;
    const trackId = Number((item as Record<string, unknown>).trackId);
    if (!Number.isInteger(trackId) || trackId <= 0 || seen.has(trackId)) continue;
    const trackName =
      typeof (item as Record<string, unknown>).trackName === 'string'
        ? ((item as Record<string, unknown>).trackName as string).trim().slice(0, 160)
        : '';
    const artistName =
      typeof (item as Record<string, unknown>).artistName === 'string'
        ? ((item as Record<string, unknown>).artistName as string).trim().slice(0, 160)
        : '';
    if (!trackName || !artistName) continue;
    const collectionName =
      typeof (item as Record<string, unknown>).collectionName === 'string'
        ? ((item as Record<string, unknown>).collectionName as string).trim().slice(0, 160)
        : '';
    const artworkUrl = sanitizeAppleUrl((item as Record<string, unknown>).artworkUrl, [
      'mzstatic.com',
      'apple.com',
    ]);
    const previewUrl = sanitizeAppleUrl((item as Record<string, unknown>).previewUrl, [
      'mzstatic.com',
      'apple.com',
    ]);
    const trackViewUrl = sanitizeAppleUrl((item as Record<string, unknown>).trackViewUrl, [
      'music.apple.com',
      'itunes.apple.com',
    ]);

    seen.add(trackId);
    cleaned.push({
      trackId,
      trackName,
      artistName,
      collectionName,
      artworkUrl,
      previewUrl,
      trackViewUrl,
    });
    if (cleaned.length >= 10) break;
  }
  return cleaned;
}

function isAnswerFilled(
  section: { inputType: SectionInputType },
  answer: { answerText: string; selected: string[]; songs?: SongSelection[] } | undefined
): boolean {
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

function sanitizeIncomingAnswer(
  section: { id: number; inputType: SectionInputType; options: string[] },
  item: Record<string, unknown>
): { answerText: string; selected: string[]; songs: SongSelection[] } {
  const rawText = typeof item.answerText === 'string' ? item.answerText.slice(0, 6000) : '';

  if (section.inputType === 'five_items') {
    const items = Array.isArray(item.selected)
      ? item.selected
          .slice(0, 5)
          .map((v) => (typeof v === 'string' ? v.slice(0, 400) : ''))
      : [];
    while (items.length < 5) items.push('');
    return { answerText: rawText, selected: items, songs: [] };
  }

  if (section.inputType === 'song_search') {
    return {
      answerText: rawText,
      selected: [],
      songs: sanitizeSongList(item.songs),
    };
  }

  if (section.inputType === 'choice_with_reason') {
    const allowedOptions = new Set(section.options);
    const rawSelected = Array.isArray(item.selected)
      ? item.selected
          .filter((v): v is string => typeof v === 'string' && allowedOptions.has(v))
          .slice(0, 20)
      : [];
    return {
      answerText: rawText,
      selected: Array.from(new Set<string>(rawSelected)),
      songs: [],
    };
  }

  return { answerText: rawText, selected: [], songs: [] };
}

const CUSTOM_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_CUSTOM_AVATAR_LENGTH = 500_000;

function sanitizeCustomAvatarUrl(
  raw: unknown
): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Format foto profilnya kaga valid nih.' };
  }
  if (raw.length > MAX_CUSTOM_AVATAR_LENGTH) {
    return { ok: false, error: 'Fotonya kegedean nih. Pilih yg lebih kecilan yak.' };
  }
  if (!CUSTOM_AVATAR_DATA_URL_RE.test(raw)) {
    return { ok: false, error: 'Foto profilnya harus PNG, JPG, atau WebP yak.' };
  }
  return { ok: true, value: raw };
}

function sanitizePhotoboothPhotos(
  raw: unknown
): { ok: true; value: Array<string | null> | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Format foto photobooth-nya kaga valid nih.' };
  }
  const result: Array<string | null> = [null, null, null, null];
  for (let i = 0; i < 4; i++) {
    const slot = raw[i];
    if (slot === null || slot === undefined || slot === '') {
      result[i] = null;
      continue;
    }
    if (typeof slot !== 'string') {
      return { ok: false, error: `Format foto photobooth slot ${i + 1} kaga valid.` };
    }
    if (slot.length > 650_000) {
      return { ok: false, error: `Ukuran foto photobooth slot ${i + 1} kegedean nih.` };
    }
    if (!CUSTOM_AVATAR_DATA_URL_RE.test(slot)) {
      return { ok: false, error: `Foto photobooth slot ${i + 1} harus PNG, JPG, atau WebP yak.` };
    }
    result[i] = slot;
  }
  return { ok: true, value: result };
}

function normalizePhotoboothPhotos(raw: Array<string | null> | undefined): Array<string | null> {
  const out: Array<string | null> = [null, null, null, null];
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < 4; i++) {
    out[i] = typeof raw[i] === 'string' && raw[i] ? raw[i] : null;
  }
  return out;
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

getDb();

app.get('/api/session', (req: Request, res: Response) => {
  const db = getDb();
  if (pruneExpiredSessions(db)) saveDb(db);
  const found = getSessionFromRequest(req, db);
  if (!found) {
    res.json({ role: 'guest', csrfToken: null });
    return;
  }
  const { session } = found;
  if (session.role === 'owner') {
    res.json({
      role: 'owner',
      csrfToken: session.csrfToken,
      ownerUsername: session.ownerUsername || getEnvOwnerUsername(),
    });
    return;
  }
  const profile = db.profiles.find((p) => p.id === session.profileId);
  if (!profile) {
    delete db.sessions[found.sessionKey];
    saveDb(db);
    clearSessionCookie(res, req);
    res.json({ role: 'guest', csrfToken: null });
    return;
  }
  res.json({
    role: 'visitor',
    csrfToken: session.csrfToken,
    profileId: profile.id,
    profileName: profile.name,
  });
});

app.get('/api/profiles', (req: Request, res: Response) => {
  const db = getDb();
  const ip = getRequestIp(req);
  const items = db.profiles.map((p) => {
    const lock = getEffectiveLockState(db, p.id, ip);
    return {
      id: p.id,
      name: p.name,
      avatarKey: p.avatarKey,
      customAvatarUrl: p.customAvatarUrl ?? null,
      passcodeHint: p.passcodeHint,
      hasPasscode: p.passcodeHashes.length > 0,
      isLocked: lock.isLocked,
      lockedUntil: lock.lockedUntil,
    };
  });
  res.json({ profiles: items });
});

app.post('/api/auth/pin', (req: Request, res: Response) => {
  const db = getDb();
  const existing = getSessionFromRequest(req, db);
  if (!verifyMutationHeaders(req, res, null)) return;

  const profileId = Number(req.body?.profileId);
  const rawPasscode =
    typeof req.body?.passcode === 'string'
      ? req.body.passcode
      : typeof req.body?.pin === 'string'
      ? req.body.pin
      : '';
  const passcode = normalizePasscode(rawPasscode);

  if (!Number.isInteger(profileId) || profileId <= 0) {
    res.status(400).json({ error: 'Profilnya kaga valid nih.' });
    return;
  }

  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) {
    res.status(404).json({ error: 'Profil kaga ketemu.' });
    return;
  }

  if (profile.passcodeHashes.length === 0) {
    res.status(403).json({
      error: 'Pw buat profil ini belum disetel sm Gege.',
      passcodeNotConfigured: true,
    });
    return;
  }

  const ip = getRequestIp(req);
  const lockState = getEffectiveLockState(db, profile.id, ip);
  if (lockState.isLocked && lockState.lockedUntil) {
    const mins = formatRemainingMinutes(lockState.lockedUntil);
    res.status(429).json({
      error: `Udah keseringan salah pw nih. Dikunci bentar yak, coba lagi ${mins} menit lagi.`,
      remainingAttempts: 0,
      lockedUntil: lockState.lockedUntil,
    });
    return;
  }

  if (!passcode) {
    res.status(400).json({
      error: 'Isi dulu pw-nya bg, masa kosong.',
      remainingAttempts: lockState.remainingAttempts,
    });
    return;
  }

  const valid = verifyPasscodeAgainstHashes(passcode, profile.passcodeHashes);
  const ipKey = `${ip}:${profile.id}`;

  if (!valid) {
    const now = Date.now();
    profile.failedAttempts = (profile.failedAttempts || 0) + 1;
    const ipEntry = db.ipAttempts[ipKey] || { failedAttempts: 0, lockedUntil: null };
    ipEntry.failedAttempts += 1;

    let lockedUntil: number | null = null;
    if (profile.failedAttempts >= MAX_PASSCODE_ATTEMPTS) {
      profile.lockedUntil = now + LOCK_DURATION_MS;
      lockedUntil = profile.lockedUntil;
    }
    if (ipEntry.failedAttempts >= MAX_PASSCODE_ATTEMPTS) {
      ipEntry.lockedUntil = now + LOCK_DURATION_MS;
      lockedUntil = Math.max(lockedUntil ?? 0, ipEntry.lockedUntil);
    }
    db.ipAttempts[ipKey] = ipEntry;
    saveDb(db);

    if (lockedUntil) {
      res.status(429).json({
        error: 'Udah salah 5x berturut-turut nih bg. Dikunci 15 menit dulu yak.',
        remainingAttempts: 0,
        lockedUntil,
      });
      return;
    }

    const remaining = Math.max(
      0,
      MAX_PASSCODE_ATTEMPTS - Math.max(profile.failedAttempts, ipEntry.failedAttempts)
    );
    res.status(401).json({
      error: `Salah pw-nya nih bg, coba inget-inget lagi clue-nya. Sisa ${remaining}x lagi.`,
      remainingAttempts: remaining,
      lockedUntil: null,
    });
    return;
  }

  profile.failedAttempts = 0;
  profile.lockedUntil = null;
  delete db.ipAttempts[ipKey];

  let submission = db.submissions.find((s) => s.profileId === profile.id);
  const nowIso = new Date().toISOString();
  if (!submission) {
    submission = {
      id: db.nextIds.submission++,
      profileId: profile.id,
      status: 'draft',
      openedAt: nowIso,
      updatedAt: nowIso,
      submittedAt: null,
    };
    db.submissions.push(submission);
  }

  const session = createFreshSession(db, res, existing?.sessionKey ?? null, {
    role: 'visitor',
    profileId: profile.id,
  }, req);

  res.json({
    ok: true,
    csrfToken: session.csrfToken,
    profile: {
      id: profile.id,
      name: profile.name,
      avatarKey: profile.avatarKey,
      customAvatarUrl: profile.customAvatarUrl ?? null,
    },
  });
});

// Apple Music / iTunes search proxy for authenticated visitor or owner preview
app.get('/api/music/search', async (req: Request, res: Response) => {
  const db = getDb();
  const found = getSessionFromRequest(req, db);
  if (!found) {
    res.status(401).json({ error: 'Masuk ke profil dulu yak buat nyari lagu.' });
    return;
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 1 || q.length > 100) {
    res.json({ tracks: [] });
    return;
  }

  try {
    const params = new URLSearchParams({
      term: q,
      media: 'music',
      entity: 'song',
      limit: '8',
    });
    const upstream = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Pencarian lagu lagi rame nih, coba bentar lagi yak.' });
      return;
    }
    const payload = (await upstream.json()) as { results?: Array<Record<string, unknown>> };
    const results = Array.isArray(payload.results) ? payload.results : [];
    const tracks: SongSelection[] = [];
    const seen = new Set<number>();

    for (const r of results) {
      const trackId = Number(r.trackId);
      if (!Number.isInteger(trackId) || trackId <= 0 || seen.has(trackId)) continue;
      const trackName = typeof r.trackName === 'string' ? r.trackName.trim().slice(0, 160) : '';
      const artistName = typeof r.artistName === 'string' ? r.artistName.trim().slice(0, 160) : '';
      if (!trackName || !artistName) continue;
      const collectionName =
        typeof r.collectionName === 'string' ? r.collectionName.trim().slice(0, 160) : '';
      const rawArt = typeof r.artworkUrl100 === 'string' ? r.artworkUrl100 : '';
      const artworkUrl = sanitizeAppleUrl(rawArt, ['mzstatic.com', 'apple.com']);
      const previewUrl = sanitizeAppleUrl(r.previewUrl, ['mzstatic.com', 'apple.com']);
      const trackViewUrl = sanitizeAppleUrl(r.trackViewUrl, ['music.apple.com', 'itunes.apple.com']);

      seen.add(trackId);
      tracks.push({
        trackId,
        trackName,
        artistName,
        collectionName,
        artworkUrl,
        previewUrl,
        trackViewUrl,
      });
    }

    res.json({ tracks });
  } catch {
    res.status(502).json({ error: 'Lagi kaga bisa nyambung ke Apple Music nih, coba bentar lagi yak.' });
  }
});

app.get('/api/me/content', (req: Request, res: Response) => {
  const db = getDb();
  const found = getSessionFromRequest(req, db);
  if (!found || found.session.role !== 'visitor' || !found.session.profileId) {
    res.status(401).json({ error: 'Pilih profil terus masukin pw dulu yak.' });
    return;
  }
  const profileId = found.session.profileId;
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) {
    res.status(404).json({ error: 'Profil kaga ketemu.' });
    return;
  }

  const sections = db.sections
    .filter((s) => s.profileId === profile.id)
    .sort((a, b) => a.position - b.position);

  let submission = db.submissions.find((s) => s.profileId === profile.id);
  if (!submission) {
    const nowIso = new Date().toISOString();
    submission = {
      id: db.nextIds.submission++,
      profileId: profile.id,
      status: 'draft',
      openedAt: nowIso,
      updatedAt: nowIso,
      submittedAt: null,
    };
    db.submissions.push(submission);
    saveDb(db);
  }

  const answers = db.answers
    .filter((a) => a.submissionId === submission!.id)
    .map((a) => ({
      sectionId: a.sectionId,
      answerText: a.answerText,
      selected: a.selected,
      songs: a.songs ?? [],
    }));

  res.json({
    profile: {
      id: profile.id,
      name: profile.name,
      avatarKey: profile.avatarKey,
      customAvatarUrl: profile.customAvatarUrl ?? null,
      photoboothPhotos: normalizePhotoboothPhotos(profile.photoboothPhotos),
      hasPostcard: profile.hasPostcard !== false,
    },
    letterBody: profile.letterBody,
    sections,
    submission,
    answers,
  });
});

app.put('/api/me/avatar', (req: Request, res: Response) => {
  const db = getDb();
  const found = getSessionFromRequest(req, db);
  if (!found || found.session.role !== 'visitor' || !found.session.profileId) {
    res.status(401).json({ error: 'Sesinya abis nih. Masukin pw-nya lagi yak.' });
    return;
  }
  if (!verifyMutationHeaders(req, res, found.session)) return;
  res.status(403).json({ error: 'Foto profil sm photobooth cuma Gege yg bisa atur.' });
});

app.put('/api/me/draft', (req: Request, res: Response) => {
  const db = getDb();
  const found = getSessionFromRequest(req, db);
  if (!found || found.session.role !== 'visitor' || !found.session.profileId) {
    res.status(401).json({ error: 'Sesinya abis nih. Masukin pw-nya lagi yak.' });
    return;
  }
  if (!verifyMutationHeaders(req, res, found.session)) return;

  const profileId = found.session.profileId;
  const submission = db.submissions.find((s) => s.profileId === profileId);
  if (!submission) {
    res.status(404).json({ error: 'Data suratnya kaga ketemu.' });
    return;
  }
  if (submission.status === 'submitted') {
    res.status(409).json({
      error: 'Jawabannya udah dikirim & dikunci nih.',
      status: 'submitted',
    });
    return;
  }

  const incoming = Array.isArray(req.body?.answers) ? req.body.answers : null;
  if (!incoming) {
    res.status(400).json({ error: 'Format jawabannya kaga valid.' });
    return;
  }

  const profileSections = db.sections.filter((s) => s.profileId === profileId);
  const sectionMap = new Map(profileSections.map((s) => [s.id, s]));

  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    const sectionId = Number((item as Record<string, unknown>).sectionId);
    const section = sectionMap.get(sectionId);
    if (!section) continue;

    const clean = sanitizeIncomingAnswer(section, item as Record<string, unknown>);
    const existingAnswer = db.answers.find(
      (a) => a.submissionId === submission.id && a.sectionId === sectionId
    );
    if (existingAnswer) {
      existingAnswer.answerText = clean.answerText;
      existingAnswer.selected = clean.selected;
      existingAnswer.songs = clean.songs;
    } else {
      db.answers.push({
        id: db.nextIds.answer++,
        submissionId: submission.id,
        sectionId,
        answerText: clean.answerText,
        selected: clean.selected,
        songs: clean.songs,
      });
    }
  }

  submission.updatedAt = new Date().toISOString();
  saveDb(db);

  res.json({
    ok: true,
    updatedAt: submission.updatedAt,
    status: submission.status,
  });
});

app.post('/api/me/submit', (req: Request, res: Response) => {
  const db = getDb();
  const found = getSessionFromRequest(req, db);
  if (!found || found.session.role !== 'visitor' || !found.session.profileId) {
    res.status(401).json({ error: 'Sesinya abis nih. Masukin pw-nya lagi yak.' });
    return;
  }
  if (!verifyMutationHeaders(req, res, found.session)) return;

  const profileId = found.session.profileId;
  const submission = db.submissions.find((s) => s.profileId === profileId);
  if (!submission) {
    res.status(404).json({ error: 'Data suratnya kaga ketemu.' });
    return;
  }

  const profileSections = db.sections
    .filter((s) => s.profileId === profileId)
    .sort((a, b) => a.position - b.position);

  if (submission.status === 'submitted') {
    const existingAnswers = db.answers
      .filter((a) => a.submissionId === submission.id)
      .map((a) => ({
        sectionId: a.sectionId,
        answerText: a.answerText,
        selected: a.selected,
        songs: a.songs ?? [],
      }));
    res.json({
      ok: true,
      alreadySubmitted: true,
      submission,
      answers: existingAnswers,
    });
    return;
  }

  if (Array.isArray(req.body?.answers)) {
    const sectionMap = new Map(profileSections.map((s) => [s.id, s]));
    for (const item of req.body.answers) {
      if (!item || typeof item !== 'object') continue;
      const sectionId = Number((item as Record<string, unknown>).sectionId);
      const section = sectionMap.get(sectionId);
      if (!section) continue;

      const clean = sanitizeIncomingAnswer(section, item as Record<string, unknown>);
      const existingAnswer = db.answers.find(
        (a) => a.submissionId === submission.id && a.sectionId === sectionId
      );
      if (existingAnswer) {
        existingAnswer.answerText = clean.answerText;
        existingAnswer.selected = clean.selected;
        existingAnswer.songs = clean.songs;
      } else {
        db.answers.push({
          id: db.nextIds.answer++,
          submissionId: submission.id,
          sectionId,
          answerText: clean.answerText,
          selected: clean.selected,
          songs: clean.songs,
        });
      }
    }
  }

  const missing: Array<{ sectionId: number; position: number; title: string }> = [];
  for (const section of profileSections) {
    if (!section.required) continue;
    const answer = db.answers.find(
      (a) => a.submissionId === submission.id && a.sectionId === section.id
    );
    if (!isAnswerFilled(section, answer)) {
      missing.push({ sectionId: section.id, position: section.position, title: section.title });
    }
  }

  if (missing.length > 0) {
    res.status(400).json({
      error: `Masih ada bagian wajib yg kosong nih: ${missing.map((m) => m.title).join(', ')}.`,
      missing,
    });
    return;
  }

  const nowIso = new Date().toISOString();
  submission.status = 'submitted';
  submission.updatedAt = nowIso;
  submission.submittedAt = nowIso;
  saveDb(db);

  const finalAnswers = db.answers
    .filter((a) => a.submissionId === submission.id)
    .map((a) => ({
      sectionId: a.sectionId,
      answerText: a.answerText,
      selected: a.selected,
      songs: a.songs ?? [],
    }));

  res.json({
    ok: true,
    alreadySubmitted: false,
    submission,
    answers: finalAnswers,
  });
});

app.post('/api/logout', (req: Request, res: Response) => {
  const db = getDb();
  const found = getSessionFromRequest(req, db);
  if (!isOriginAllowed(req)) {
    res.status(403).json({ error: 'Akses dari sini kaga dibolehin.' });
    return;
  }
  if (found) {
    if (!verifyMutationHeaders(req, res, found.session)) return;
    delete db.sessions[found.sessionKey];
    saveDb(db);
  } else {
    const requestedWith = String(req.headers['x-requested-with'] || '');
    if (requestedWith !== 'XMLHttpRequest') {
      res.status(403).json({ error: 'Request-nya kaga valid nih.' });
      return;
    }
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

app.get('/api/owner/status', (req: Request, res: Response) => {
  const db = getDb();
  const envConfigured = Boolean(getEnvOwnerPassword());
  const needsSetup = !envConfigured && db.owners.length === 0;
  const found = getSessionFromRequest(req, db);
  const authenticated = Boolean(found && found.session.role === 'owner');
  res.json({
    authenticated,
    needsSetup,
    configuredViaEnv: envConfigured,
    username: authenticated ? found?.session.ownerUsername : undefined,
  });
});

app.post('/api/owner/setup', (req: Request, res: Response) => {
  const db = getDb();
  if (!verifyMutationHeaders(req, res, null)) return;

  if (getEnvOwnerPassword()) {
    res.status(409).json({
      error: 'Akun Gege udah disetel lewat environment server.',
    });
    return;
  }
  if (db.owners.length > 0) {
    res.status(409).json({
      error: 'Akun Gege udah dibuat sebelumnya nih. Masuk aja pake username sm pw lu.',
    });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username.length < 3 || username.length > 40 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
    res.status(400).json({
      error: 'Username harus 3–40 karakter (huruf, angka, titik, garis bawah, atau strip).',
    });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password minimal 8 karakter.' });
    return;
  }

  db.owners.push({
    id: db.nextIds.owner++,
    username,
    passwordHash: hashSecret(password),
    createdAt: new Date().toISOString(),
  });

  const existing = getSessionFromRequest(req, db);
  const session = createFreshSession(db, res, existing?.sessionKey ?? null, {
    role: 'owner',
    ownerUsername: username,
  }, req);

  res.status(201).json({
    ok: true,
    csrfToken: session.csrfToken,
    username,
  });
});

app.post('/api/owner/login', (req: Request, res: Response) => {
  const db = getDb();
  if (!verifyMutationHeaders(req, res, null)) return;

  const ip = getRequestIp(req);
  const lockKey = `owner:${ip}`;
  const now = Date.now();
  const attempt = db.ipAttempts[lockKey];
  if (attempt && attempt.lockedUntil && attempt.lockedUntil > now) {
    const mins = formatRemainingMinutes(attempt.lockedUntil);
    res.status(429).json({
      error: `Udah keseringan gagal login nih. Coba lagi ${mins} menit lagi yak.`,
    });
    return;
  }
  if (attempt && attempt.lockedUntil && attempt.lockedUntil <= now) {
    delete db.ipAttempts[lockKey];
    saveDb(db);
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const envPassword = getEnvOwnerPassword();
  const envUsername = getEnvOwnerUsername();
  let matched = false;
  let resolvedUsername = username;

  if (envPassword) {
    const userOk = timingSafeEqualString(username.toLowerCase(), envUsername.toLowerCase());
    const passOk = timingSafeEqualString(password, envPassword);
    matched = userOk && passOk;
    resolvedUsername = envUsername;
  } else {
    const owner = db.owners.find((o) => o.username.toLowerCase() === username.toLowerCase());
    if (owner && verifySecret(password, owner.passwordHash)) {
      matched = true;
      resolvedUsername = owner.username;
    }
  }

  if (!matched) {
    const entry = db.ipAttempts[lockKey] || { failedAttempts: 0, lockedUntil: null };
    entry.failedAttempts += 1;
    if (entry.failedAttempts >= MAX_PASSCODE_ATTEMPTS) {
      entry.lockedUntil = now + LOCK_DURATION_MS;
    }
    db.ipAttempts[lockKey] = entry;
    saveDb(db);
    res.status(401).json({ error: 'Username atau password salah nih.' });
    return;
  }

  delete db.ipAttempts[lockKey];
  const existing = getSessionFromRequest(req, db);
  const session = createFreshSession(db, res, existing?.sessionKey ?? null, {
    role: 'owner',
    ownerUsername: resolvedUsername,
  }, req);

  res.json({
    ok: true,
    csrfToken: session.csrfToken,
    username: resolvedUsername,
  });
});

function requireOwner(req: Request, res: Response, db: ScrapbookDatabase): StoredSession | null {
  const found = getSessionFromRequest(req, db);
  if (!found || found.session.role !== 'owner') {
    res.status(401).json({ error: 'Masuk ke Halaman Gege dulu yak.' });
    return null;
  }
  return found.session;
}

app.get('/api/owner/submissions', (req: Request, res: Response) => {
  const db = getDb();
  if (!requireOwner(req, res, db)) return;

  const now = Date.now();
  const items = db.profiles.map((p) => {
    const { status, submission } = getProfileStatus(db, p.id);
    const sections = db.sections
      .filter((s) => s.profileId === p.id)
      .sort((a, b) => a.position - b.position);

    let answeredCount = 0;
    if (submission) {
      for (const sec of sections) {
        const ans = db.answers.find((a) => a.submissionId === submission.id && a.sectionId === sec.id);
        if (isAnswerFilled(sec, ans)) answeredCount += 1;
      }
    }

    const isLocked = Boolean(p.lockedUntil && p.lockedUntil > now);
    return {
      id: p.id,
      name: p.name,
      avatarKey: p.avatarKey,
      customAvatarUrl: p.customAvatarUrl ?? null,
      photoboothPhotos: normalizePhotoboothPhotos(p.photoboothPhotos),
      passcodeHint: p.passcodeHint,
      hasPasscode: p.passcodeHashes.length > 0,
      isLocked,
      lockedUntil: isLocked ? p.lockedUntil : null,
      failedAttempts: p.failedAttempts,
      status,
      submissionId: submission?.id ?? null,
      openedAt: submission?.openedAt ?? null,
      updatedAt: submission?.updatedAt ?? null,
      submittedAt: submission?.submittedAt ?? null,
      answeredCount: status === 'submitted' ? answeredCount : 0,
      totalSections: sections.length,
      letterBody: p.letterBody,
      sections,
      hasPostcard: p.hasPostcard !== false,
    };
  });

  res.json({ profiles: items });
});

app.get('/api/owner/submissions/:id', (req: Request, res: Response) => {
  const db = getDb();
  if (!requireOwner(req, res, db)) return;

  const profileId = Number(req.params.id);
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) {
    res.status(404).json({ error: 'Profil tidak ditemukan.' });
    return;
  }

  const sections = db.sections
    .filter((s) => s.profileId === profile.id)
    .sort((a, b) => a.position - b.position);
  const { status, submission } = getProfileStatus(db, profile.id);

  if (status !== 'submitted' || !submission) {
    res.json({
      profile: {
        id: profile.id,
        name: profile.name,
        avatarKey: profile.avatarKey,
        customAvatarUrl: profile.customAvatarUrl ?? null,
        photoboothPhotos: normalizePhotoboothPhotos(profile.photoboothPhotos),
      },
      status,
      submission,
      sections,
      answers: null,
      message:
        status === 'draft'
          ? 'Jawabannya masih draft nih, baru kebaca klo udah diklik kirim.'
          : 'Suratnya belum dibuka sm dia.',
    });
    return;
  }

  const answers = db.answers
    .filter((a) => a.submissionId === submission.id)
    .map((a) => ({
      sectionId: a.sectionId,
      answerText: a.answerText,
      selected: a.selected,
      songs: a.songs ?? [],
    }));

  res.json({
    profile: {
      id: profile.id,
      name: profile.name,
      avatarKey: profile.avatarKey,
      customAvatarUrl: profile.customAvatarUrl ?? null,
      photoboothPhotos: normalizePhotoboothPhotos(profile.photoboothPhotos),
      hasPostcard: profile.hasPostcard !== false,
    },
    status,
    submission,
    sections,
    answers,
  });
});

app.put('/api/owner/profiles/:id', (req: Request, res: Response) => {
  const db = getDb();
  const session = requireOwner(req, res, db);
  if (!session) return;
  if (!verifyMutationHeaders(req, res, session)) return;

  const profileId = Number(req.params.id);
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) {
    res.status(404).json({ error: 'Profil tidak ditemukan.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : profile.name;
  if (name.length < 1 || name.length > 40) {
    res.status(400).json({ error: 'Nama profil harus 1–40 karakter.' });
    return;
  }

  const avatarKey = (
    typeof req.body?.avatarKey === 'string' ? req.body.avatarKey : profile.avatarKey
  ) as AvatarKey;
  if (!ALLOWED_AVATARS.has(avatarKey)) {
    res.status(400).json({ error: 'Pilihan avatar tidak valid.' });
    return;
  }

  const customAvatarCheck = sanitizeCustomAvatarUrl(req.body?.customAvatarUrl);
  if (!customAvatarCheck.ok) {
    res.status(400).json({ error: customAvatarCheck.error });
    return;
  }

  const photoboothCheck = sanitizePhotoboothPhotos(req.body?.photoboothPhotos);
  if (!photoboothCheck.ok) {
    res.status(400).json({ error: photoboothCheck.error });
    return;
  }

  const passcodeHint =
    typeof req.body?.passcodeHint === 'string'
      ? req.body.passcodeHint.trim().slice(0, 140)
      : profile.passcodeHint;
  if (!passcodeHint) {
    res.status(400).json({ error: 'Clue pw-nya jangan dikosongin yak.' });
    return;
  }

  const letterBody =
    typeof req.body?.letterBody === 'string' ? req.body.letterBody.slice(0, 12000) : profile.letterBody;

  if (typeof req.body?.hasPostcard === 'boolean') {
    profile.hasPostcard = req.body.hasPostcard;
  }

  let passcodeUpdated = false;
  const rawNewPasscode =
    typeof req.body?.newPasscode === 'string'
      ? req.body.newPasscode
      : typeof req.body?.newPin === 'string'
      ? req.body.newPin
      : '';

  if (rawNewPasscode.trim().length > 0) {
    const variants = rawNewPasscode
      .split(/[,/;|]+/)
      .map((item: string) => normalizePasscode(item))
      .filter(Boolean);
    const uniqueVariants = Array.from(new Set<string>(variants)).slice(0, 8);
    if (uniqueVariants.length === 0) {
      res.status(400).json({ error: 'Jawaban pw barunya kaga valid nih.' });
      return;
    }
    profile.passcodeHashes = uniqueVariants.map((v) => hashSecret(v));
    profile.failedAttempts = 0;
    profile.lockedUntil = null;
    for (const key of Object.keys(db.ipAttempts)) {
      if (key.endsWith(`:${profile.id}`)) {
        delete db.ipAttempts[key];
      }
    }
    passcodeUpdated = true;
  }

  if (req.body?.unlock === true) {
    profile.failedAttempts = 0;
    profile.lockedUntil = null;
    for (const key of Object.keys(db.ipAttempts)) {
      if (key.endsWith(`:${profile.id}`)) {
        delete db.ipAttempts[key];
      }
    }
  }

  if (Array.isArray(req.body?.sections)) {
    const profileSections = db.sections.filter((s) => s.profileId === profile.id);
    for (const incoming of req.body.sections) {
      const target = profileSections.find(
        (s) => s.id === Number(incoming?.id) || s.position === Number(incoming?.position)
      );
      if (!target) continue;
      if (typeof incoming?.title === 'string' && incoming.title.trim().length > 0) {
        target.title = incoming.title.trim().slice(0, 80);
      }
      if (typeof incoming?.question === 'string' && incoming.question.trim().length > 0) {
        target.question = incoming.question.trim().slice(0, 500);
      }
      if (
        incoming?.inputType === 'long_text' ||
        incoming?.inputType === 'five_items' ||
        incoming?.inputType === 'song_search' ||
        incoming?.inputType === 'choice_with_reason'
      ) {
        target.inputType = incoming.inputType as SectionInputType;
      }
      if (typeof incoming?.required === 'boolean') {
        target.required = incoming.required;
      }
      if (Array.isArray(incoming?.options)) {
        target.options = Array.from(
          new Set<string>(
            incoming.options
              .map((o: unknown) => (typeof o === 'string' ? o.trim().slice(0, 48) : ''))
              .filter(Boolean)
          )
        ).slice(0, 14);
      }
    }
  }

  profile.name = name;
  profile.avatarKey = avatarKey;
  if (customAvatarCheck.value !== undefined) {
    profile.customAvatarUrl = customAvatarCheck.value;
  }
  if (photoboothCheck.value !== undefined) {
    profile.photoboothPhotos = photoboothCheck.value;
  }
  profile.passcodeHint = passcodeHint;
  profile.letterBody = letterBody;
  profile.updatedAt = new Date().toISOString();
  saveDb(db);

  res.json({
    ok: true,
    passcodeUpdated,
    profile: {
      id: profile.id,
      name: profile.name,
      avatarKey: profile.avatarKey,
      customAvatarUrl: profile.customAvatarUrl ?? null,
      photoboothPhotos: normalizePhotoboothPhotos(profile.photoboothPhotos),
      passcodeHint: profile.passcodeHint,
      hasPasscode: profile.passcodeHashes.length > 0,
      letterBody: profile.letterBody,
      hasPostcard: profile.hasPostcard !== false,
      updatedAt: profile.updatedAt,
    },
    sections: db.sections
      .filter((s) => s.profileId === profile.id)
      .sort((a, b) => a.position - b.position),
  });
});

app.post('/api/owner/submissions/:id/reopen', (req: Request, res: Response) => {
  const db = getDb();
  const session = requireOwner(req, res, db);
  if (!session) return;
  if (!verifyMutationHeaders(req, res, session)) return;

  const profileId = Number(req.params.id);
  const submission = db.submissions.find((s) => s.profileId === profileId);
  if (!submission) {
    res.status(404).json({ error: 'Belum ada jawaban yg masuk buat profil ini.' });
    return;
  }

  submission.status = 'draft';
  submission.submittedAt = null;
  submission.updatedAt = new Date().toISOString();
  saveDb(db);

  res.json({
    ok: true,
    status: submission.status,
    updatedAt: submission.updatedAt,
  });
});

app.delete('/api/owner/submissions/:id', (req: Request, res: Response) => {
  const db = getDb();
  const session = requireOwner(req, res, db);
  if (!session) return;
  if (!verifyMutationHeaders(req, res, session)) return;

  const profileId = Number(req.params.id);
  const targetSubs = db.submissions.filter((s) => s.profileId === profileId);
  if (targetSubs.length === 0) {
    res.json({ ok: true, deletedSubmissions: 0, deletedAnswers: 0 });
    return;
  }
  const subIds = new Set(targetSubs.map((s) => s.id));
  const beforeAns = db.answers.length;
  db.answers = db.answers.filter((a) => !subIds.has(a.submissionId));
  db.submissions = db.submissions.filter((s) => s.profileId !== profileId);
  saveDb(db);

  res.json({
    ok: true,
    deletedSubmissions: targetSubs.length,
    deletedAnswers: beforeAns - db.answers.length,
  });
});

app.delete('/api/owner/submissions', (req: Request, res: Response) => {
  const db = getDb();
  const session = requireOwner(req, res, db);
  if (!session) return;
  if (!verifyMutationHeaders(req, res, session)) return;

  const deletedSubmissions = db.submissions.length;
  const deletedAnswers = db.answers.length;
  db.submissions = [];
  db.answers = [];
  db.nextIds.submission = 1;
  db.nextIds.answer = 1;
  for (const p of db.profiles) {
    p.failedAttempts = 0;
    p.lockedUntil = null;
  }
  db.ipAttempts = {};
  saveDb(db);

  res.json({
    ok: true,
    deletedSubmissions,
    deletedAnswers,
  });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssetsDir = path.resolve(process.cwd(), 'src/assets');
    // If dist doesn't exist, fall back to Vite dev middleware
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      console.warn('[server] dist/index.html not found, falling back to Vite dev middleware');
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      if (fs.existsSync(srcAssetsDir)) {
        app.use('/src/assets', express.static(srcAssetsDir));
      }
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`From Gege to You server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
