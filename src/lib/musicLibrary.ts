export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  audioUrl: string;
  genre: 'Afrobeats' | 'Gengetone' | 'Amapiano' | 'Lofi / Chill' | 'Pop / RnB';
  durationSeconds: number;
}

export const ONLINE_MUSIC_LIBRARY: MusicTrack[] = [
  {
    id: 'track-1',
    title: 'City Boys (Westlands Vibe)',
    artist: 'Burna Boy & Bien',
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=120&h=120&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3',
    genre: 'Afrobeats',
    durationSeconds: 30,
  },
  {
    id: 'track-2',
    title: 'Kuuza Mandazi (Nairobi Chill)',
    artist: 'Sauti Sol & Friends',
    coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=120&h=120&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/10/14/audio_9939f77c30.mp3',
    genre: 'Lofi / Chill',
    durationSeconds: 30,
  },
  {
    id: 'track-3',
    title: 'Diani Sunrise Grooves',
    artist: 'Otile Brown',
    coverUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=120&h=120&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/01/18/audio_d0a13f69d2.mp3',
    genre: 'Afrobeats',
    durationSeconds: 30,
  },
  {
    id: 'track-4',
    title: 'Marathon High Altitude Anthem',
    artist: 'Nyashinski & Sauti Sol',
    coverUrl: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=120&h=120&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/03/15/audio_c8c8a73467.mp3',
    genre: 'Amapiano',
    durationSeconds: 30,
  },
  {
    id: 'track-5',
    title: 'Arbantone Night Drive',
    artist: 'Genge Kings 254',
    coverUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=120&h=120&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2023/04/18/audio_273beffca6.mp3',
    genre: 'Gengetone',
    durationSeconds: 30,
  },
  {
    id: 'track-6',
    title: 'Mombasa Sunset Amapiano',
    artist: 'Coastal Sound Collective',
    coverUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=120&h=120&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/11/06/audio_c931f6d338.mp3',
    genre: 'Amapiano',
    durationSeconds: 30,
  },
];
