import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AvatarKey, SectionInputType, SongSelection } from '../src/types.ts';

export interface StoredOwner {
  id: number;
  username: string;
  passwordHash: string;
  createdAt: string;
}

export interface StoredProfile {
  id: number;
  name: string;
  avatarKey: AvatarKey;
  customAvatarUrl?: string | null;
  photoboothPhotos?: Array<string | null>;
  passcodeHint: string;
  passcodeHashes: string[];
  failedAttempts: number;
  lockedUntil: number | null;
  updatedAt: string;
  letterBody: string;
  hasPostcard?: boolean;
}

export interface StoredSection {
  id: number;
  profileId: number;
  position: number;
  title: string;
  question: string;
  inputType: SectionInputType;
  options: string[];
  required: boolean;
}

export interface StoredSubmission {
  id: number;
  profileId: number;
  status: 'draft' | 'submitted';
  openedAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

export interface StoredAnswer {
  id: number;
  submissionId: number;
  sectionId: number;
  answerText: string;
  selected: string[];
  songs?: SongSelection[];
}

export interface StoredAttempt {
  failedAttempts: number;
  lockedUntil: number | null;
}

export interface StoredSession {
  tokenHash: string;
  role: 'visitor' | 'owner';
  profileId?: number;
  ownerUsername?: string;
  csrfToken: string;
  createdAt: number;
  expiresAt: number;
}

export interface ScrapbookDatabase {
  version: number;
  nextIds: {
    owner: number;
    submission: number;
    answer: number;
    section: number;
  };
  owners: StoredOwner[];
  profiles: StoredProfile[];
  sections: StoredSection[];
  submissions: StoredSubmission[];
  answers: StoredAnswer[];
  ipAttempts: Record<string, StoredAttempt>;
  sessions: Record<string, StoredSession>;
}

const CURRENT_DB_VERSION = 7;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'scrapbook.json');

export const ALLOWED_AVATARS = new Set<AvatarKey>([
  'coffee',
  'camera',
  'vinyl',
  'book',
  'star',
  'flower',
  'letter',
  'moon',
]);

export function normalizePasscode(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(plain, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function verifyPasscodeAgainstHashes(input: string, hashes: string[]): boolean {
  const normalized = normalizePasscode(input);
  if (!normalized) return false;
  for (const hash of hashes) {
    if (verifySecret(normalized, hash)) {
      return true;
    }
  }
  return false;
}

export function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET || '';
  return crypto.createHash('sha256').update(`${secret}:${token}`).digest('hex');
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createDefaultSections(profileId: number, startSectionId: number): StoredSection[] {
  return [
    {
      id: startSectionId,
      profileId,
      position: 1,
      title: '5 things remind you of me',
      question: '5 hal yg bikin keinget soal gua.',
      inputType: 'five_items',
      options: [],
      required: true,
    },
    {
      id: startSectionId + 1,
      profileId,
      position: 2,
      title: '5 things you love about me',
      question: 'hal yg disuka dari gua',
      inputType: 'five_items',
      options: [],
      required: true,
    },
    {
      id: startSectionId + 2,
      profileId,
      position: 3,
      title: '5 things you hate about me',
      question: 'isi dah kaga ngisi jg gpp si.',
      inputType: 'five_items',
      options: [],
      required: false,
    },
    {
      id: startSectionId + 3,
      profileId,
      position: 4,
      title: 'Songs for me',
      question: 'lagu yg cocok buat gw atau yg gw banget pokoknya.',
      inputType: 'song_search',
      options: [],
      required: true,
    },
    {
      id: startSectionId + 4,
      profileId,
      position: 5,
      title: 'Letter for me',
      question: 'apa yg mau lu sampein bg.',
      inputType: 'long_text',
      options: [],
      required: true,
    },
  ];
}

const LETTER_BODIES_BY_PROFILE_ID: Record<number, string> = {
  1: [
    'Dear, Marco',
    '',
    'Hey happy new year yaa, semoga di tahun ini semua yang kamu mau tercapai, satu satu juga gapapa yg penting nyampe. Semoga kerjaan atau apapun yg lagi kamu usahain dilancarin, rejekinya banyak, dan semoga segera beli rumah snediri juga. Aku doain kamu sehat terus, jangan lupa makan sama istirahat yg bener yaa.',
    '',
    'Even tho were really that singkat but i never regret the times we spend together. Walaupun cuma sebentar, buat aku itu tetep berarti, and im glad i got to know you. Makasih udah pernah ada, udah nemenin, dan udah bikin aku seneng. Im happy with you, ndra, beneran.',
    '',
    'Apapun yg terjadi nanti, aku harap kamu selalu ketemu sama hal hal baik dan orang orang yg sayang sama kamu. Kalo lagi capek gapapa berhenti dulu, jangan dipaksain terus. Bahagia selalu yaaaa.',
    '',
    'Always wishing you well, Gege.',
  ].join('\n'),
  2: [
    'dear miya,',
    '',
    'miyamiiii selamat tahun baru okeee. Makasih banyak udah temenan sama aku yaa, udah mau nemenin aku yg kadang gajelas ini wkwkk. Semoga di tahun baru ini kamu makin bahagia, makin sehat, semua yg kamu pengenin kesampean, dan semoga sauth makin cinta sama kamu, awas aja kalo engga.',
    '',
    'Maaf yaa kalo main mole akunya beban bgt ajg wakwakwak, tahun depan aku usahain jago dikit (dikit aja jangan berharap banyak). Tetep ajak aku main tapi yaa, jangan kapok.',
    '',
    'Thank you for all the kind words you laways say to me and selalu menjadi good listener wkwkkw. Kamu tuh mau dengerin aku, and it means a lot to me fr. Kalo kamu lagi pengen cerita juga cerita aja yaa, gantian aku yg dengerin. pokoknya selamat tahun baru, love youuu',
    '',
    'lots of love, gege',
  ].join('\n'),
  3: [
    'reebeeeel happy new year yaaa adikkk, cie 2027 TKA AWOAKWOKAOWKAOKOWKOKWOWA. Semangat lu belajarnya, jangan sks mulu, tp jangan stress jg yak. Gw doain soalnya gampang, otak lu lancar, hasilnya bagus, abis itu bisa masuk ke tempat yg lu mau.',
    '',
    'Semoga tahun ini berkesan buat lu ya rebel, banyak senengnya drpd pusingnya. Makasih udah jadi bagian dari 2026 nya guaa, seru jg punya adik modelan lu wkwk.',
    '',
    'Semoga aset lu laku ketika lu jual, laku mahal klo bisa biar gw kecipratan. Semoga woonhak ke indo, trs lu dapet tiketnya jg, percuma dia dateng klo lu cuma liat dari hp AWKAWKAWK. Pokoknya yg baik baik deh buat lu ajg wkkwkw',
    '',
    'dari kakak lu yg paling kece, Gege.',
  ].join('\n'),
  4: [
    'Heyy mikii selamat tahun baru yaa, aku tau aku sama kamu belum terlalu kenal tp aku berterima kasih karena udah jadi bagian dari 2026 aku. Seneng bisa kenal kamu, semoga tahun depan kita bisa lebih sering ngobrol dan ga canggung canggung lagi hehe.',
    '',
    'Semoga ega ttp cinta sm lu ya mik, langgeng terus kalian, klo ada berantem berantem dikit cepet baikan. Semoga di tahun baru ini all the wishes come true, yg udah kamu omongin maupun yg masih kamu simpen sendiri. Sehat sehat yaa, semoga urusan kamu dilancarin semuaa dan banyak hal yg bikin kamu senyum.',
    '',
    'Cheers to 2027, Gege',
  ].join('\n'),
  5: [
    'yah ajg ada saut cok bete gw...... ut moga tahun baru makin sukes, duit lu makin banyak, sehat terus, trs apa yg lu kejar dapet dah semuanya. moga ntar biru dah kt gw awokawok',
    '',
    'Ut gw memohon jangan sakitin miya lagi ya ut. Gw gamau liat miya kaya kemaren kemaren ut sumpah, kasian gw liatnya. Klo ada masalah diomongin baik baik, jangan bikin dia sedih mulu. Dia sayang bgt sm lu, jagain dia buat gw ya ut, awas lu klo engga.',
    '',
    'Makasih udah jadi konselor gw di tahun 2026 ut, udah mau dengerin gw ngoceh sama ngasih saran walaupun gw nya kadang batu wkwk. Tahun depan masih buka praktek kan? Cesib gw semoga king persib menang acl, biar tahun baru lu makin hepi dan gw ikut ditraktir.',
    '',
    'dari pasien tetap lu, Gege',
  ].join('\n'),
  6: [
    'Hey, kakak. Happy new year yaa, im really grateful to know you this year, beneran deh. Makasih udah baik sama aku, udah mau dengerin, and udah sabar ngadepin aku yg kadang suka gajelas ini.',
    '',
    'Aku minta maaf yaa kalau nyebelin and not being a good sister enough. Kalo ada omongan atau kelakuan aku yg bikin kakak kesel, i really didnt mean it. Tahun depan aku coba lebih baik lagi, tp kalo masih nyebelin dikit dikit maklumin aja yaa hehe.',
    '',
    'I hope youre doing great now kakak, and i hope 2027 treats you so well. Jangan lupa istirahat, jaga kesehatan, trs kalo lagi ada apa apa jangan disimpen sendiri terus. Semoga semua yg kakak usahain dilancarin yaaa.',
    '',
    'love, your little sister, Gege',
  ].join('\n'),
  7: [
    'Hey dey, happy new year. I know our story is kinda messed up but still im glad weve crossed our path together, karena gimana pun endingnya, ada waktu dimana aku beneran seneng sama kamu.',
    '',
    'For a while i still blame myself and my situation that makes you leave me. Aku sempet mikir terus, coba aja waktu itu keadaannya beda, coba aja aku ga kaya gitu. But someone said that "dia pelajaran buat kamu" and i think after i had a conversation with you, i know what that mean is. Sekarang aku udah lebih ngerti, and now im okay with everything.',
    '',
    'Sorry for being kasar dari kmarin kemarin yaa, aku tau ga seharusnya aku ngomong kaya gitu ke kamu. Be happy selalu yaa dey, semoga kamu dapet semua hal baik yg kamu cari. I never regret the times we spend together.',
    '',
    'take care always, Gege.',
  ].join('\n'),
  8: [
    'kakakkk happy new year yaaa. youre always be my bestfriends and i dont know how youre doing now but, i hope youre doing great with youre gf too yaa. Semoga kalian langgeng, saling jaga, and semoga dia bisa bikin kakak happy terus.',
    '',
    'Sorry for always upset over all things, aku tau aku suka ngambekan and kadang hal kecil aja aku permasalahin. Makasih udah tahan sama aku wkwk, padahal pasti capek kan ngadepinnya.',
    '',
    'Kalo kakak sempet, kabar kabarin aku yaa, i wanna know how you been. Semoga tahun ini kakak sehat, rejekinya lancar, dan apa yg kakak pengen bisa kecapai satu satu. Aku masih disini kok kalo kakak butuh temen cerita.',
    '',
    'your bestie forever, Gege',
  ].join('\n'),
};

const EXTRA_STARTER_PROFILES: Array<{
  id: number;
  name: string;
  avatarKey: AvatarKey;
  passcodeHint: string;
  passcodes: string[];
  letterBody: string;
  hasPostcard: boolean;
}> = [
  {
    id: 6,
    name: 'Kaleo',
    avatarKey: 'book',
    passcodeHint: "gege's favorite game",
    passcodes: ['roblox'],
    letterBody: LETTER_BODIES_BY_PROFILE_ID[6],
    hasPostcard: false,
  },
  {
    id: 7,
    name: 'Sebas / Dey',
    avatarKey: 'moon',
    passcodeHint: 'hebat pemikiran p*****',
    passcodes: ['polban'],
    letterBody: LETTER_BODIES_BY_PROFILE_ID[7],
    hasPostcard: false,
  },
  {
    id: 8,
    name: 'Sandiego',
    avatarKey: 'letter',
    passcodeHint: "gege's bf",
    passcodes: ['sunghoon'],
    letterBody: LETTER_BODIES_BY_PROFILE_ID[8],
    hasPostcard: false,
  },
];

function buildInitialProfilesAndSections(): {
  profiles: StoredProfile[];
  sections: StoredSection[];
  nextSectionId: number;
} {
  const now = new Date().toISOString();
  const starterProfiles: Array<{
    id: number;
    name: string;
    avatarKey: AvatarKey;
    passcodeHint: string;
    passcodes: string[];
    letterBody: string;
    hasPostcard?: boolean;
  }> = [
    {
      id: 1,
      name: 'Marco',
      avatarKey: 'coffee',
      passcodeHint: "Gege's Bday (DAY-MONTH)",
      passcodes: ['03-02', '03/02'],
      letterBody: LETTER_BODIES_BY_PROFILE_ID[1],
      hasPostcard: true,
    },
    {
      id: 2,
      name: 'Miya',
      avatarKey: 'flower',
      passcodeHint: "Gege's favorite color",
      passcodes: ['ungu', 'purple'],
      letterBody: LETTER_BODIES_BY_PROFILE_ID[2],
      hasPostcard: true,
    },
    {
      id: 3,
      name: 'Rebel',
      avatarKey: 'vinyl',
      passcodeHint: "Gege's bias in IVE",
      passcodes: ['wonyoung', 'jang wonyoung'],
      letterBody: LETTER_BODIES_BY_PROFILE_ID[3],
      hasPostcard: true,
    },
    {
      id: 4,
      name: 'Miki',
      avatarKey: 'star',
      passcodeHint: 'Tanggal pengumuman Heeseung keluar dari ENHYPEN',
      passcodes: ['10-03', '10/03'],
      letterBody: LETTER_BODIES_BY_PROFILE_ID[4],
      hasPostcard: true,
    },
    {
      id: 5,
      name: 'Sauth',
      avatarKey: 'camera',
      passcodeHint: 'Tempat makan kesukaan Gege',
      passcodes: ['winglok', 'wing lok'],
      letterBody: LETTER_BODIES_BY_PROFILE_ID[5],
      hasPostcard: true,
    },
    ...EXTRA_STARTER_PROFILES,
  ];

  const profiles: StoredProfile[] = starterProfiles.map((p) => ({
    id: p.id,
    name: p.name,
    avatarKey: p.avatarKey,
    passcodeHint: p.passcodeHint,
    passcodeHashes: p.passcodes.map((code) => hashSecret(normalizePasscode(code))),
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now,
    letterBody: p.letterBody,
    hasPostcard: p.hasPostcard !== false,
  }));

  let nextSectionId = 1;
  const sections: StoredSection[] = [];
  for (const p of profiles) {
    sections.push(...createDefaultSections(p.id, nextSectionId));
    nextSectionId += 5;
  }

  return { profiles, sections, nextSectionId };
}

function buildInitialDatabase(existingOwners: StoredOwner[] = []): ScrapbookDatabase {
  const { profiles, sections, nextSectionId } = buildInitialProfilesAndSections();
  return {
    version: CURRENT_DB_VERSION,
    nextIds: {
      owner: existingOwners.length > 0 ? Math.max(...existingOwners.map((o) => o.id)) + 1 : 1,
      submission: 1,
      answer: 1,
      section: nextSectionId,
    },
    owners: existingOwners,
    profiles,
    sections,
    submissions: [],
    answers: [],
    ipAttempts: {},
    sessions: {},
  };
}

let cachedDb: ScrapbookDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

export function getDb(): ScrapbookDatabase {
  if (cachedDb) return cachedDb;
  ensureDataDir();
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as ScrapbookDatabase;
      if (parsed && parsed.version === CURRENT_DB_VERSION && Array.isArray(parsed.profiles)) {
        cachedDb = parsed;
        return cachedDb;
      }
      if (parsed && Array.isArray(parsed.owners)) {
        // Migrate v6 -> v7: append profiles 6 (Kaleo), 7 (Sebas / Dey), 8 (Sandiego) without postcard
        if (parsed.version === 6 && Array.isArray(parsed.profiles) && Array.isArray(parsed.sections)) {
          const now = new Date().toISOString();
          const existingIds = new Set(parsed.profiles.map((p) => p.id));
          const updatedProfiles: StoredProfile[] = parsed.profiles.map((p) => ({
            ...p,
            hasPostcard: p.hasPostcard !== false,
          }));
          const updatedSections: StoredSection[] = [...parsed.sections];
          let nextSectionId = Math.max(
            parsed.nextIds?.section ?? 1,
            updatedSections.reduce((max, s) => Math.max(max, s.id), 0) + 1
          );
          for (const extra of EXTRA_STARTER_PROFILES) {
            if (!existingIds.has(extra.id)) {
              updatedProfiles.push({
                id: extra.id,
                name: extra.name,
                avatarKey: extra.avatarKey,
                passcodeHint: extra.passcodeHint,
                passcodeHashes: extra.passcodes.map((code) =>
                  hashSecret(normalizePasscode(code))
                ),
                failedAttempts: 0,
                lockedUntil: null,
                updatedAt: now,
                letterBody: extra.letterBody,
                hasPostcard: extra.hasPostcard,
              });
              updatedSections.push(...createDefaultSections(extra.id, nextSectionId));
              nextSectionId += 5;
            }
          }
          const upgraded: ScrapbookDatabase = {
            ...parsed,
            version: CURRENT_DB_VERSION,
            nextIds: {
              ...parsed.nextIds,
              section: nextSectionId,
            },
            profiles: updatedProfiles,
            sections: updatedSections,
          };
          saveDb(upgraded);
          return upgraded;
        }
        const migrated = buildInitialDatabase(parsed.owners);
        saveDb(migrated);
        return migrated;
      }
    } catch {
      // Fall through to rebuild if corrupted
    }
  }
  const fresh = buildInitialDatabase();
  saveDb(fresh);
  return fresh;
}

export function saveDb(db: ScrapbookDatabase): void {
  ensureDataDir();
  cachedDb = db;
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, DB_PATH);
}

export function pruneExpiredSessions(db: ScrapbookDatabase): boolean {
  const now = Date.now();
  let changed = false;
  for (const [key, session] of Object.entries(db.sessions)) {
    if (session.expiresAt <= now) {
      delete db.sessions[key];
      changed = true;
    }
  }
  return changed;
}
