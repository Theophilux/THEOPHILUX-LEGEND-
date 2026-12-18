export interface ReelItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  isVerified?: boolean;
  videoUrl: string;
  posterUrl?: string;
  audioUrl?: string;
  caption: string;
  audioTitle: string;
  audioArtist: string;
  audioCoverUrl: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  isFollowing: boolean;
  county?: string;
  tags?: string[];
}

export const CURATED_REELS: ReelItem[] = [
  {
    id: 'reel-1',
    userId: 'user-nairobi-vibes',
    username: 'nairobi_vibes',
    displayName: 'Nairobi Pulse 🔥',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&h=200&fit=crop&crop=faces',
    isVerified: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3',
    caption: 'Friday night energy in Westlands! Nothing beats the Nairobi squad vibes when the weekend drops 🔥🇰🇪 #NairobiNights #TheophiluxConnect #Sherehe',
    audioTitle: 'City Boys (Nairobi Remix)',
    audioArtist: 'Burna Boy & Bien',
    audioCoverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100&h=100&fit=crop',
    likesCount: 14200,
    commentsCount: 384,
    sharesCount: 1205,
    likedByMe: false,
    savedByMe: false,
    isFollowing: false,
    county: 'Nairobi',
    tags: ['NairobiNights', 'Sherehe', 'VibeCheck'],
  },
  {
    id: 'reel-2',
    userId: 'user-kenya-skater',
    username: 'skate_nairobi',
    displayName: 'Kenyan Roller & Skater 🛹',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&h=200&fit=crop&crop=faces',
    isVerified: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1520045892732-304bc3ac5d8e?w=600&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/10/14/audio_9939f77c30.mp3',
    caption: 'Cruising through Uhuru Park on a sunny Tuesday afternoon. The freedom of wheels in the green city in the sun ☀️🛹 #SkateLife #UhuruPark #Nairobi',
    audioTitle: 'Kuuza Mandazi (Lofi Chill)',
    audioArtist: 'Sauti Sol & Friends',
    audioCoverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=100&h=100&fit=crop',
    likesCount: 8930,
    commentsCount: 192,
    sharesCount: 440,
    likedByMe: true,
    savedByMe: true,
    isFollowing: true,
    county: 'Nairobi',
    tags: ['UhuruPark', 'Skater', 'Nairobi'],
  },
  {
    id: 'reel-3',
    userId: 'user-mombasa-breeze',
    username: 'mombasa_coastal',
    displayName: 'Coastal Waves & Sun 🌴',
    avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&h=200&fit=crop&crop=faces',
    isVerified: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/01/18/audio_d0a13f69d2.mp3',
    caption: 'Diani Beach mornings hit different! Crisp blue water, white sand, and cold madafu. Who is booking the SGR this weekend? 🌊🥥 #DianiBeach #Mombasa #CoastalVibes',
    audioTitle: 'Diani Sunrise (Afrobeats Sunset)',
    audioArtist: 'Otile Brown',
    audioCoverUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=100&h=100&fit=crop',
    likesCount: 22600,
    commentsCount: 512,
    sharesCount: 3100,
    likedByMe: false,
    savedByMe: false,
    isFollowing: false,
    county: 'Mombasa',
    tags: ['Diani', 'Mombasa', 'BeachVibes'],
  },
  {
    id: 'reel-4',
    userId: 'user-rift-valley-run',
    username: 'itencamp_run',
    displayName: 'Home of Champions 🏃🏾‍♂️',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&h=200&fit=crop&crop=faces',
    isVerified: true,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
    posterUrl: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=600&fit=crop',
    audioUrl: 'https://cdn.pixabay.com/download/audio/2022/03/15/audio_c8c8a73467.mp3',
    caption: '5:30 AM in Iten. 2,400m altitude. Breathe in the morning mist and push beyond limits. Dedication is everything 🥇🇰🇪 #Iten #Marathon #KenyanAthletes',
    audioTitle: 'Champions Anthem 254',
    audioArtist: 'Nyashinski & Sauti Sol',
    audioCoverUrl: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=100&h=100&fit=crop',
    likesCount: 31500,
    commentsCount: 940,
    sharesCount: 5200,
    likedByMe: true,
    savedByMe: false,
    isFollowing: true,
    county: 'Uasin Gishu',
    tags: ['Iten', 'Athletics', 'Champions'],
  },
];
