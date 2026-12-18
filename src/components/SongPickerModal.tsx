import {
  FileAudio,
  Music,
  Pause,
  Play,
  Search,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { ONLINE_MUSIC_LIBRARY, type MusicTrack } from '../lib/musicLibrary';

interface SongPickerModalProps {
  onSelectTrack: (track: {
    title: string;
    artist: string;
    audioUrl: string;
    coverUrl?: string;
  }) => void;
  onClose: () => void;
}

export function SongPickerModal({ onSelectTrack, onClose }: SongPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const localAudioInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'trending' | 'local'>('trending');
  const [localTitle, setLocalTitle] = useState('');
  const [localArtist, setLocalArtist] = useState('');
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [localAudioFileName, setLocalAudioFileName] = useState<string | null>(null);

  const filteredTracks = ONLINE_MUSIC_LIBRARY.filter(
    (t) =>
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.artist.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.genre.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const togglePreview = (track: MusicTrack) => {
    if (playingTrackId === track.id) {
      audioPreviewRef.current?.pause();
      setPlayingTrackId(null);
    } else {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
        audioPreviewRef.current.src = track.audioUrl;
        audioPreviewRef.current.volume = 1.0;
        audioPreviewRef.current.play().catch(() => {});
      }
      setPlayingTrackId(track.id);
    }
  };

  const handleLocalAudioPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    setLocalAudioUrl(url);
    setLocalAudioFileName(file.name);
    // Auto-detect clean title from filename
    const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
    setLocalTitle(cleanName);
    setLocalArtist('My Audio');

    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.src = url;
      audioPreviewRef.current.volume = 1.0;
      audioPreviewRef.current.play().catch(() => {});
      setPlayingTrackId('local');
    }
  };

  const handleConfirmLocal = () => {
    if (!localAudioUrl) return;
    onSelectTrack({
      title: localTitle.trim() || 'Custom Audio',
      artist: localArtist.trim() || 'Original Sound',
      audioUrl: localAudioUrl,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add music to post"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <audio
        ref={audioPreviewRef}
        onEnded={() => setPlayingTrackId(null)}
        playsInline
      />
      <input
        ref={localAudioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
        onChange={handleLocalAudioPick}
        className="hidden"
      />

      <div className="flex max-h-[85dvh] w-full max-w-[440px] flex-col rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#111118] dark:text-[#F5F5FA] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-gradient text-white">
              <Music size={16} />
            </span>
            <h2 className="font-display text-base font-bold">Add Music to Post</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              audioPreviewRef.current?.pause();
              onClose();
            }}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Selector: Trending Online vs Local Audio */}
        <div className="grid grid-cols-2 p-2 gap-1.5 border-b border-black/6 dark:border-white/8 bg-black/[0.02] dark:bg-black/20">
          <button
            type="button"
            onClick={() => {
              setActiveTab('trending');
              if (playingTrackId === 'local') audioPreviewRef.current?.pause();
            }}
            className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'trending'
                ? 'bg-brand-gradient text-white shadow-brand-glow'
                : 'text-[#76768C] dark:text-[#9898B0]'
            }`}
          >
            Trending Songs 🎵
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('local');
              if (playingTrackId && playingTrackId !== 'local') audioPreviewRef.current?.pause();
            }}
            className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'local'
                ? 'bg-brand-gradient text-white shadow-brand-glow'
                : 'text-[#76768C] dark:text-[#9898B0]'
            }`}
          >
            Upload from Phone 📁
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {activeTab === 'trending' ? (
            <>
              {/* Search input */}
              <div className="relative flex items-center rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 focus-within:border-[#EC4899]">
                <Search size={16} className="text-[#76768C] shrink-0" />
                <input
                  type="search"
                  placeholder="Search Kenyan & Afrobeats songs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-[42px] bg-transparent px-2.5 text-xs text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
                />
              </div>

              {/* Tracks List */}
              <div className="space-y-2">
                {filteredTracks.map((track) => {
                  const isPlayingThis = playingTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-2.5 transition-colors hover:border-[#EC4899]/40"
                    >
                      <button
                        type="button"
                        onClick={() => togglePreview(track)}
                        aria-label={isPlayingThis ? 'Pause preview' : 'Play preview'}
                        className="relative h-12 w-12 shrink-0 rounded-xl overflow-hidden group cursor-pointer"
                      >
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity">
                          {isPlayingThis ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
                        </div>
                      </button>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{track.title}</p>
                        <p className="truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
                          {track.artist} · <span className="text-[#EC4899] font-medium">{track.genre}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          audioPreviewRef.current?.pause();
                          onSelectTrack({
                            title: track.title,
                            artist: track.artist,
                            audioUrl: track.audioUrl,
                            coverUrl: track.coverUrl,
                          });
                          onClose();
                        }}
                        className="min-h-[34px] shrink-0 rounded-xl bg-brand-gradient px-3 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-transform active:scale-95 cursor-pointer"
                      >
                        Attach
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Local Audio Upload Tab */
            <div className="space-y-4 pt-1">
              <div className="rounded-2xl border-2 border-dashed border-black/15 dark:border-white/15 p-6 text-center space-y-3">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                  <FileAudio size={26} />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold">Pick Audio from Your Device</h3>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0] mt-1">
                    Select an MP3, M4A, or WAV audio file from your files or music library.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => localAudioInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-brand-gradient px-5 text-xs font-bold text-white shadow-brand-glow cursor-pointer active:scale-95 transition-transform"
                >
                  <Upload size={15} />
                  <span>{localAudioFileName ? 'Change Audio File' : 'Browse Audio Files'}</span>
                </button>
              </div>

              {localAudioUrl && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                      <Volume2 size={16} /> Selected Audio File
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (playingTrackId === 'local') {
                          audioPreviewRef.current?.pause();
                          setPlayingTrackId(null);
                        } else {
                          audioPreviewRef.current?.play().catch(() => {});
                          setPlayingTrackId('local');
                        }
                      }}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {playingTrackId === 'local' ? 'Pause Audio' : 'Preview Audio ▶️'}
                    </button>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Song / Audio Title"
                      value={localTitle}
                      onChange={(e) => setLocalTitle(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#0B0B12] px-3 text-xs font-medium focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Artist / Creator Name"
                      value={localArtist}
                      onChange={(e) => setLocalArtist(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#0B0B12] px-3 text-xs font-medium focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmLocal}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-transform active:scale-95 cursor-pointer"
                  >
                    Attach This Song to Post 🎵
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
