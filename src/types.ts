export type AvatarKey = 'coffee' | 'camera' | 'vinyl' | 'book' | 'star' | 'flower' | 'letter' | 'moon';

export type SectionInputType =
  | 'long_text'
  | 'five_items'
  | 'song_search'
  | 'choice_with_reason';

export type SubmissionStatus = 'unopened' | 'draft' | 'submitted';

export interface SongSelection {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName: string;
  artworkUrl: string;
  previewUrl: string;
  trackViewUrl: string;
}

export interface PublicProfile {
  id: number;
  name: string;
  avatarKey: AvatarKey;
  customAvatarUrl: string | null;
  passcodeHint: string;
  hasPasscode: boolean;
  isLocked: boolean;
  lockedUntil: number | null;
}

export interface SectionConfig {
  id: number;
  profileId: number;
  position: number;
  title: string;
  question: string;
  inputType: SectionInputType;
  options: string[];
  required: boolean;
}

export interface AnswerItem {
  sectionId: number;
  answerText: string;
  selected: string[];
  songs?: SongSelection[];
}

export interface SubmissionRecord {
  id: number;
  profileId: number;
  status: 'draft' | 'submitted';
  openedAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

export interface VisitorContentResponse {
  profile: {
    id: number;
    name: string;
    avatarKey: AvatarKey;
    customAvatarUrl: string | null;
    photoboothPhotos: Array<string | null>;
    hasPostcard?: boolean;
  };
  letterBody: string;
  sections: SectionConfig[];
  submission: SubmissionRecord;
  answers: AnswerItem[];
}

export interface SessionInfo {
  role: 'guest' | 'visitor' | 'owner';
  csrfToken: string | null;
  profileId?: number;
  profileName?: string;
  ownerUsername?: string;
}

export interface OwnerStatusResponse {
  authenticated: boolean;
  needsSetup: boolean;
  configuredViaEnv: boolean;
  username?: string;
}

export interface OwnerProfileSummary {
  id: number;
  name: string;
  avatarKey: AvatarKey;
  customAvatarUrl: string | null;
  photoboothPhotos: Array<string | null>;
  passcodeHint: string;
  hasPasscode: boolean;
  isLocked: boolean;
  lockedUntil: number | null;
  failedAttempts: number;
  status: SubmissionStatus;
  submissionId: number | null;
  openedAt: string | null;
  updatedAt: string | null;
  submittedAt: string | null;
  answeredCount: number;
  totalSections: number;
  letterBody: string;
  sections: SectionConfig[];
  hasPostcard?: boolean;
}

export interface OwnerSubmissionDetail {
  profile: {
    id: number;
    name: string;
    avatarKey: AvatarKey;
    customAvatarUrl: string | null;
    photoboothPhotos: Array<string | null>;
    hasPostcard?: boolean;
  };
  status: SubmissionStatus;
  submission: SubmissionRecord | null;
  sections: SectionConfig[];
  answers: AnswerItem[] | null;
  message?: string;
}

export const AVATAR_OPTIONS: Array<{ key: AvatarKey; label: string }> = [
  { key: 'coffee', label: 'Cangkir Kopi' },
  { key: 'camera', label: 'Kamera Film' },
  { key: 'vinyl', label: 'Piringan Hitam' },
  { key: 'book', label: 'Buku Harian' },
  { key: 'star', label: 'Bintang Kecil' },
  { key: 'flower', label: 'Bunga Kering' },
  { key: 'letter', label: 'Amplop Surat' },
  { key: 'moon', label: 'Bulan Sabit' },
];
