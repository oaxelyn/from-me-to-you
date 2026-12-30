import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Music, Pause, Play, Search, X } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import { playTapSound } from '../lib/sound';
import type { SongSelection } from '../types';

function AlbumThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-11 h-11 rounded-[12px] bg-[#C8F55A] border border-[#171717] flex items-center justify-center shrink-0 text-[#171717]">
        <Music className="w-4 h-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-11 h-11 rounded-[12px] object-cover border border-[#171717]/15 shrink-0 bg-[#F5F5F2]"
    />
  );
}

export function SongListDisplay({ songs }: { songs: SongSelection[] }) {
  const [playingTrackId, setPlayingTrackId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  function togglePlay(song: SongSelection) {
    if (!song.previewUrl) return;
    if (playingTrackId === song.trackId) {
      audioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(song.previewUrl);
    audio.onended = () => setPlayingTrackId(null);
    audio.onerror = () => setPlayingTrackId(null);
    audioRef.current = audio;
    setPlayingTrackId(song.trackId);
    void audio.play().catch(() => setPlayingTrackId(null));
  }

  if (songs.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {songs.map((song) => {
        const isPlaying = playingTrackId === song.trackId;
        return (
          <div
            key={song.trackId}
            className="flex items-center gap-3 p-2.5 bg-[#F5F5F2] border border-[#171717]/15 rounded-[16px]"
          >
            <AlbumThumb src={song.artworkUrl} alt={`Sampul album ${song.trackName}`} />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm text-[#171717] truncate">
                {song.trackName}
              </p>
              <p className="text-xs text-[#A3A3A3] truncate">
                {song.artistName}
                {song.collectionName ? ` · ${song.collectionName}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {song.previewUrl && (
                <button
                  type="button"
                  onClick={() => togglePlay(song)}
                  aria-label={isPlaying ? `Pause ${song.trackName}` : `Putar cuplikan ${song.trackName}`}
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full text-[#171717] hover:bg-[#C8F55A] transition-colors cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
              {song.trackViewUrl && (
                <a
                  href={song.trackViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Buka ${song.trackName} di Apple Music`}
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full text-[#A3A3A3] hover:text-[#171717] hover:bg-[#FFFFFF] transition-colors"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SongPicker({
  inputId,
  selectedSongs,
  disabled = false,
  onChange,
}: {
  inputId: string;
  selectedSongs: SongSelection[];
  disabled?: boolean;
  onChange: (nextSongs: SongSelection[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SongSelection[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      setDropdownOpen(false);
      return;
    }

    setSearching(true);
    setSearchError(null);
    setDropdownOpen(true);

    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ tracks: SongSelection[] }>(
          `/api/music/search?q=${encodeURIComponent(trimmed)}`
        );
        setResults(res.tracks);
      } catch (err) {
        setSearchError(
          err instanceof ApiError
            ? err.message
            : 'Gagal nyari lagunya nih, coba bentar lagi yak.'
        );
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
  }, [query]);

  function togglePreview(track: SongSelection, e: React.MouseEvent) {
    e.stopPropagation();
    if (!track.previewUrl) return;
    if (playingTrackId === track.trackId) {
      audioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(track.previewUrl);
    audio.onended = () => setPlayingTrackId(null);
    audio.onerror = () => setPlayingTrackId(null);
    audioRef.current = audio;
    setPlayingTrackId(track.trackId);
    void audio.play().catch(() => setPlayingTrackId(null));
  }

  function handleSelectTrack(track: SongSelection) {
    if (disabled) return;
    if (selectedSongs.some((s) => s.trackId === track.trackId)) {
      setDropdownOpen(false);
      setQuery('');
      return;
    }
    if (selectedSongs.length >= 10) return;
    playTapSound();
    onChange([...selectedSongs, track]);
    setQuery('');
    setResults([]);
    setDropdownOpen(false);
  }

  function handleRemoveTrack(trackId: number) {
    if (disabled) return;
    playTapSound();
    if (playingTrackId === trackId) {
      audioRef.current?.pause();
      setPlayingTrackId(null);
    }
    onChange(selectedSongs.filter((s) => s.trackId !== trackId));
  }

  return (
    <div className="space-y-4">
      <div ref={containerRef} className="relative">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#A3A3A3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={dropdownOpen}
            aria-controls={`${inputId}-listbox`}
            aria-autocomplete="list"
            disabled={disabled}
            value={query}
            onFocus={() => {
              if (query.trim().length > 0) setDropdownOpen(true);
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik judul lagu atau penyanyinya…"
            className="w-full min-h-[48px] pl-10 pr-10 text-base text-[#171717] placeholder:text-[#A3A3A3] bg-[#F5F5F2] border-[1.5px] border-[#171717]/15 rounded-full focus:bg-[#FFFFFF] focus:outline-none focus:border-[#171717] transition-colors"
          />
          {query && !disabled && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setDropdownOpen(false);
              }}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[#A3A3A3] hover:text-[#171717] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {dropdownOpen && (
          <div
            id={`${inputId}-listbox`}
            role="listbox"
            className="absolute left-0 right-0 top-full mt-2 z-30 bg-[#FFFFFF] border-[1.5px] border-[#171717] rounded-[16px] shadow-[0_8px_24px_rgba(0,0,0,0.08)] max-h-80 overflow-y-auto divide-y divide-[#171717]/10"
          >
            {searching ? (
              <div className="px-4 py-4 text-xs font-medium text-[#A3A3A3]">
                Lagi nyari lagunya…
              </div>
            ) : searchError ? (
              <div className="px-4 py-4 text-sm text-[#171717] bg-[#FFE75C]/40">
                {searchError}
              </div>
            ) : results.length === 0 ? (
              <div className="px-4 py-4 text-sm text-[#A3A3A3]">
                Lagu &ldquo;{query.trim()}&rdquo; kaga ketemu nih, coba kata kunci lain.
              </div>
            ) : (
              results.map((track) => {
                const alreadyPicked = selectedSongs.some((s) => s.trackId === track.trackId);
                const isPlaying = playingTrackId === track.trackId;
                return (
                  <div
                    key={track.trackId}
                    role="option"
                    aria-selected={alreadyPicked}
                    className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                      alreadyPicked ? 'bg-[#C8F55A]/30' : 'hover:bg-[#F5F5F2]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTrack(track)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <AlbumThumb
                        src={track.artworkUrl}
                        alt={`Sampul ${track.trackName}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-[#171717] truncate">
                          {track.trackName}
                        </p>
                        <p className="text-xs text-[#A3A3A3] truncate">
                          {track.artistName}
                          {track.collectionName ? ` · ${track.collectionName}` : ''}
                        </p>
                      </div>
                      <span className={alreadyPicked ? 'ds-badge-lime shrink-0' : 'ds-badge-soft shrink-0'}>
                        {alreadyPicked ? 'Dipilih' : 'Pilih'}
                      </span>
                    </button>

                    {track.previewUrl && (
                      <button
                        type="button"
                        onClick={(e) => togglePreview(track, e)}
                        aria-label={
                          isPlaying
                            ? `Pause ${track.trackName}`
                            : `Putar cuplikan ${track.trackName}`
                        }
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[#171717] hover:bg-[#FFE75C] shrink-0 cursor-pointer"
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {selectedSongs.length > 0 ? (
        <div className="space-y-2.5">
          <p className="text-xs font-bold text-[#171717]">
            Lagu yg lu pilih ({selectedSongs.length}/10):
          </p>
          {selectedSongs.map((song) => {
            const isPlaying = playingTrackId === song.trackId;
            return (
              <div
                key={song.trackId}
                className="flex items-center gap-3 p-2.5 bg-[#C8F55A]/25 border-[1.5px] border-[#171717] rounded-[16px]"
              >
                <AlbumThumb src={song.artworkUrl} alt={`Sampul ${song.trackName}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm text-[#171717] truncate">
                    {song.trackName}
                  </p>
                  <p className="text-xs text-[#171717]/70 truncate">
                    {song.artistName}
                    {song.collectionName ? ` · ${song.collectionName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {song.previewUrl && (
                    <button
                      type="button"
                      onClick={(e) => togglePreview(song, e)}
                      aria-label={
                        isPlaying
                          ? `Pause ${song.trackName}`
                          : `Putar cuplikan ${song.trackName}`
                      }
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[#171717] hover:bg-[#FFFFFF] transition-colors cursor-pointer"
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Play className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTrack(song.trackId)}
                      aria-label={`Hapus ${song.trackName}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[#171717]/60 hover:text-[#171717] hover:bg-[#FFFFFF] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-[#A3A3A3]">
          Belum ada lagu yg dipilih nih. Cari di atas terus klik aja buat nambahin.
        </p>
      )}
    </div>
  );
}
