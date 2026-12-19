import { loadCsvFootballers, POSITION_LABELS, type CsvFootballer } from './csvPlayers';

export type GuessGroupId =
  | 'all'
  | 'footballers'
  | 'celebrities'
  | 'countries'
  | 'logos'
  | 'nature'
  | 'gaming';

export type GuessImageKind = 'face' | 'landmark' | 'crest' | 'flag' | 'logo' | 'animal';

/**
 * Optional masking applied over logos/crests while the player is guessing,
 * so club/brand text printed inside badges never gives away the answer.
 * The mask smoothly dissolves away on reveal.
 */
export type GuessGender = 'man' | 'woman' | 'group';

export type LogoMaskMode =
  | 'none'
  | 'crest-ring'
  | 'top-band'
  | 'bottom-band'
  | 'top-bottom'
  | 'center-band'
  | 'zoom-center'
  | 'wordmark-blur';

export type GuessCategoryId =
  | 'football-legends'
  | 'football-active'
  | 'football-mix'
  | 'football-stadiums'
  | 'actors'
  | 'music-stars'
  | 'sports-icons'
  | 'african-icons'
  | 'leaders-innovators'
  | 'world-flags'
  | 'african-flags'
  | 'european-flags'
  | 'americas-asia-flags'
  | 'landmarks'
  | 'club-logos'
  | 'tech-apps'
  | 'car-brands'
  | 'fashion-sportswear'
  | 'food-drinks'
  | 'wild-animals'
  | 'birds-sea-life'
  | 'gaming-brands';

export interface GuessItem {
  id: string;
  answer: string;
  aliases?: string[];
  clue: string;
  source: 'wikipedia' | 'flag' | 'simpleicon';
  wikiTitle?: string;
  iso2?: string;
  slug?: string;
  isFootballer?: boolean;
  isPerson?: boolean;
  /** Used so multiple-choice distractors always match the subject's gender/group */
  gender?: GuessGender;
  /** Optional text-hiding mask applied to crests/logos that contain printed names */
  maskMode?: LogoMaskMode;
}

export interface GuessCategoryMeta {
  id: GuessCategoryId;
  group: Exclude<GuessGroupId, 'all'>;
  title: string;
  shortTitle: string;
  subtitle: string;
  emoji: string;
  imageKind: GuessImageKind;
  accentFrom: string;
  accentTo: string;
  tall?: boolean;
  countLabel: string;
  /** Default mask for items in this category that don't specify one */
  defaultMask?: LogoMaskMode;
}

export const GUESS_GROUPS: Array<{ id: GuessGroupId; label: string; emoji: string }> = [
  { id: 'all', label: 'All', emoji: '✨' },
  { id: 'footballers', label: 'Football', emoji: '⚽' },
  { id: 'celebrities', label: 'Celebs', emoji: '🌟' },
  { id: 'countries', label: 'Countries', emoji: '🌍' },
  { id: 'logos', label: 'Logos', emoji: '🏷️' },
  { id: 'nature', label: 'Nature', emoji: '🦁' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮' },
];

export const GUESS_CATEGORIES: GuessCategoryMeta[] = [
  // Footballers
  {
    id: 'football-legends',
    group: 'footballers',
    title: 'Football Legends',
    shortTitle: 'Legends',
    subtitle: '100 all-time top-rated icons',
    emoji: '👑',
    imageKind: 'face',
    accentFrom: '#7C3AED',
    accentTo: '#EC4899',
    tall: true,
    countLabel: '100 icons',
  },
  {
    id: 'football-active',
    group: 'footballers',
    title: 'Stars Playing Now',
    shortTitle: 'Active Stars',
    subtitle: '400 top-rated current stars',
    emoji: '⚡',
    imageKind: 'face',
    accentFrom: '#2563EB',
    accentTo: '#7C3AED',
    countLabel: '400 stars',
  },
  {
    id: 'football-mix',
    group: 'footballers',
    title: 'Random Mix',
    shortTitle: 'Mix',
    subtitle: 'Legends & active stars shuffled',
    emoji: '🎲',
    imageKind: 'face',
    accentFrom: '#EC4899',
    accentTo: '#F59E0B',
    countLabel: '1000+ players',
  },
  {
    id: 'football-stadiums',
    group: 'footballers',
    title: 'Famous Stadiums',
    shortTitle: 'Stadiums',
    subtitle: 'Guess the iconic football ground',
    emoji: '🏟️',
    imageKind: 'landmark',
    accentFrom: '#059669',
    accentTo: '#2563EB',
    tall: true,
    countLabel: '30 grounds',
  },

  // Celebrities
  {
    id: 'actors',
    group: 'celebrities',
    title: 'Actors',
    shortTitle: 'Actors',
    subtitle: 'Cinema & TV household names',
    emoji: '🎬',
    imageKind: 'face',
    accentFrom: '#DB2777',
    accentTo: '#9333EA',
    tall: true,
    countLabel: '40 stars',
  },
  {
    id: 'music-stars',
    group: 'celebrities',
    title: 'Music Stars',
    shortTitle: 'Music',
    subtitle: 'Global hitmakers & icons',
    emoji: '🎤',
    imageKind: 'face',
    accentFrom: '#EC4899',
    accentTo: '#F43F5E',
    countLabel: '40 artists',
  },
  {
    id: 'sports-icons',
    group: 'celebrities',
    title: 'Sports Icons',
    shortTitle: 'Sports',
    subtitle: 'Non-football champions',
    emoji: '🏀',
    imageKind: 'face',
    accentFrom: '#F59E0B',
    accentTo: '#EA580C',
    countLabel: '36 icons',
  },
  {
    id: 'african-icons',
    group: 'celebrities',
    title: 'African Icons',
    shortTitle: 'Africa Icons',
    subtitle: 'Music, film, sport & leaders',
    emoji: '🌍',
    imageKind: 'face',
    accentFrom: '#059669',
    accentTo: '#0D9488',
    tall: true,
    countLabel: '38 icons',
  },
  {
    id: 'leaders-innovators',
    group: 'celebrities',
    title: 'Leaders & Innovators',
    shortTitle: 'Leaders',
    subtitle: 'Founders, scientists & pioneers',
    emoji: '💡',
    imageKind: 'face',
    accentFrom: '#4338CA',
    accentTo: '#0284C7',
    countLabel: '30 icons',
  },

  // Countries
  {
    id: 'world-flags',
    group: 'countries',
    title: 'World Flags',
    shortTitle: 'World Flags',
    subtitle: 'Flags from across the globe',
    emoji: '🏳️',
    imageKind: 'flag',
    accentFrom: '#0EA5E9',
    accentTo: '#2563EB',
    tall: true,
    countLabel: '132 flags',
  },
  {
    id: 'african-flags',
    group: 'countries',
    title: 'African Flags',
    shortTitle: 'Africa Flags',
    subtitle: 'All 54 African nations',
    emoji: '🇰🇪',
    imageKind: 'flag',
    accentFrom: '#16A34A',
    accentTo: '#F59E0B',
    countLabel: '54 flags',
  },
  {
    id: 'european-flags',
    group: 'countries',
    title: 'European Flags',
    shortTitle: 'Europe Flags',
    subtitle: 'Nations across Europe',
    emoji: '🇪🇺',
    imageKind: 'flag',
    accentFrom: '#1D4ED8',
    accentTo: '#6366F1',
    countLabel: '40 flags',
  },
  {
    id: 'americas-asia-flags',
    group: 'countries',
    title: 'Americas & Asia Flags',
    shortTitle: 'Americas/Asia',
    subtitle: 'Flags from East & West',
    emoji: '🧭',
    imageKind: 'flag',
    accentFrom: '#DC2626',
    accentTo: '#F59E0B',
    countLabel: '38 flags',
  },
  {
    id: 'landmarks',
    group: 'countries',
    title: 'Landmarks',
    shortTitle: 'Landmarks',
    subtitle: 'Guess the country from the place',
    emoji: '🗽',
    imageKind: 'landmark',
    accentFrom: '#D97706',
    accentTo: '#DC2626',
    tall: true,
    countLabel: '42 places',
  },

  // Logos (No-Name Mode masks out printed text!)
  {
    id: 'club-logos',
    group: 'logos',
    title: 'Football Club Logos',
    shortTitle: 'Club Crests',
    subtitle: 'Text hidden — guess by emblem!',
    emoji: '🛡️',
    imageKind: 'crest',
    accentFrom: '#4F46E5',
    accentTo: '#7C3AED',
    tall: true,
    countLabel: '44 crests',
    defaultMask: 'top-bottom',
  },
  {
    id: 'tech-apps',
    group: 'logos',
    title: 'Tech & Apps',
    shortTitle: 'Tech',
    subtitle: 'Pure icons · no brand names',
    emoji: '📱',
    imageKind: 'logo',
    accentFrom: '#0284C7',
    accentTo: '#6366F1',
    countLabel: '36 icons',
  },
  {
    id: 'car-brands',
    group: 'logos',
    title: 'Car Brands',
    shortTitle: 'Cars',
    subtitle: 'Emblems with text hidden',
    emoji: '🏎️',
    imageKind: 'logo',
    accentFrom: '#334155',
    accentTo: '#DC2626',
    countLabel: '32 emblems',
  },
  {
    id: 'fashion-sportswear',
    group: 'logos',
    title: 'Fashion & Sportswear',
    shortTitle: 'Fashion',
    subtitle: 'Symbols & luxury crests',
    emoji: '👟',
    imageKind: 'logo',
    accentFrom: '#BE185D',
    accentTo: '#7C3AED',
    tall: true,
    countLabel: '24 brands',
  },
  {
    id: 'food-drinks',
    group: 'logos',
    title: 'Food & Drinks',
    shortTitle: 'Food',
    subtitle: 'Restaurants, delivery & stores',
    emoji: '🍔',
    imageKind: 'logo',
    accentFrom: '#EA580C',
    accentTo: '#F59E0B',
    countLabel: '24 brands',
  },

  // Nature
  {
    id: 'wild-animals',
    group: 'nature',
    title: 'Wild Animals',
    shortTitle: 'Wildlife',
    subtitle: 'Safari, jungle & polar wildlife',
    emoji: '🦁',
    imageKind: 'animal',
    accentFrom: '#B45309',
    accentTo: '#15803D',
    tall: true,
    countLabel: '40 animals',
  },
  {
    id: 'birds-sea-life',
    group: 'nature',
    title: 'Birds & Sea Life',
    shortTitle: 'Birds & Sea',
    subtitle: 'Ocean giants & exotic birds',
    emoji: '🐬',
    imageKind: 'animal',
    accentFrom: '#0369A1',
    accentTo: '#0D9488',
    countLabel: '32 species',
  },

  // Gaming
  {
    id: 'gaming-brands',
    group: 'gaming',
    title: 'Gaming & Esports',
    shortTitle: 'Gaming',
    subtitle: 'Consoles, launchers & games',
    emoji: '🎮',
    imageKind: 'logo',
    accentFrom: '#6D28D9',
    accentTo: '#EC4899',
    tall: true,
    countLabel: '26 icons',
  },
];

export function getCategoryMeta(id: GuessCategoryId): GuessCategoryMeta {
  return GUESS_CATEGORIES.find((c) => c.id === id) ?? GUESS_CATEGORIES[0];
}

// ---------- Celebrities ----------

const ACTORS_ITEMS: GuessItem[] = [
  { id: 'act-1', answer: 'Denzel Washington', clue: 'American actor · Two-time Oscar winner', wikiTitle: 'Denzel Washington', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-2', answer: 'Leonardo DiCaprio', clue: 'American actor · Titanic & Inception', wikiTitle: 'Leonardo DiCaprio', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-3', answer: 'Will Smith', clue: 'American actor · Men in Black & Fresh Prince', wikiTitle: 'Will Smith', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-4', answer: 'Scarlett Johansson', clue: 'American actress · Black Widow in MCU', wikiTitle: 'Scarlett Johansson', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-5', answer: 'Tom Cruise', clue: 'American actor · Mission: Impossible', wikiTitle: 'Tom Cruise', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-6', answer: 'Morgan Freeman', clue: 'American actor · Iconic narrator voice', wikiTitle: 'Morgan Freeman', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-7', answer: 'Viola Davis', clue: 'American actress · EGOT winner', wikiTitle: 'Viola Davis', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-8', answer: 'Zendaya', clue: 'American actress · Euphoria & Dune', wikiTitle: 'Zendaya', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-9', answer: 'Robert Downey Jr.', aliases: ['rdj', 'robert downey'], clue: 'American actor · Iron Man', wikiTitle: 'Robert Downey Jr.', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-10', answer: 'Samuel L. Jackson', aliases: ['samuel jackson'], clue: 'American actor · Pulp Fiction & Nick Fury', wikiTitle: 'Samuel L. Jackson', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-11', answer: 'Brad Pitt', clue: 'American actor · Fight Club & Ocean’s Eleven', wikiTitle: 'Brad Pitt', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-12', answer: 'Angelina Jolie', clue: 'American actress · Tomb Raider & Maleficent', wikiTitle: 'Angelina Jolie', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-13', answer: 'Dwayne Johnson', aliases: ['the rock', 'rock'], clue: 'American actor · Former WWE champion', wikiTitle: 'Dwayne Johnson', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-14', answer: 'Margot Robbie', clue: 'Australian actress · Barbie & Wolf of Wall Street', wikiTitle: 'Margot Robbie', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-15', answer: 'Cillian Murphy', clue: 'Irish actor · Oppenheimer & Peaky Blinders', wikiTitle: 'Cillian Murphy', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-16', answer: 'Idris Elba', clue: 'British actor · Luther & The Wire', wikiTitle: 'Idris Elba', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-17', answer: 'Keanu Reeves', clue: 'Canadian actor · John Wick & The Matrix', wikiTitle: 'Keanu Reeves', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-18', answer: 'Emma Stone', clue: 'American actress · La La Land & Poor Things', wikiTitle: 'Emma Stone', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-19', answer: 'Ryan Reynolds', clue: 'Canadian actor · Deadpool', wikiTitle: 'Ryan Reynolds', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-20', answer: 'Jackie Chan', clue: 'Hong Kong actor · Martial arts comedy legend', wikiTitle: 'Jackie Chan', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-21', answer: 'Meryl Streep', clue: 'American actress · Record Oscar nominations', wikiTitle: 'Meryl Streep', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-22', answer: 'Michael B. Jordan', aliases: ['michael b jordan'], clue: 'American actor · Creed & Black Panther', wikiTitle: 'Michael B. Jordan', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-23', answer: 'Johnny Depp', clue: 'American actor · Pirates of the Caribbean', wikiTitle: 'Johnny Depp', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-24', answer: 'Tom Holland', clue: 'British actor · Spider-Man in MCU', wikiTitle: 'Tom Holland', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-25', answer: 'Jennifer Lawrence', clue: 'American actress · The Hunger Games', wikiTitle: 'Jennifer Lawrence', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-26', answer: 'Pedro Pascal', clue: 'Chilean-American actor · The Last of Us', wikiTitle: 'Pedro Pascal', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-27', answer: 'Timothee Chalamet', aliases: ['timothée chalamet'], clue: 'American-French actor · Dune & Wonka', wikiTitle: 'Timothée Chalamet', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-28', answer: 'Anne Hathaway', clue: 'American actress · Interstellar & Les Misérables', wikiTitle: 'Anne Hathaway', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-29', answer: 'Kevin Hart', clue: 'American comedian & actor · Jumanji', wikiTitle: 'Kevin Hart', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-30', answer: 'Chris Hemsworth', clue: 'Australian actor · Thor in MCU', wikiTitle: 'Chris Hemsworth', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-31', answer: 'Nicole Kidman', clue: 'Australian actress · Moulin Rouge!', wikiTitle: 'Nicole Kidman', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-32', answer: 'Shah Rukh Khan', aliases: ['srk'], clue: 'Indian actor · King of Bollywood', wikiTitle: 'Shah Rukh Khan', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-33', answer: 'Lupita Nyongo', aliases: ['lupita nyong’o', 'lupita'], clue: 'Kenyan-Mexican actress · 12 Years a Slave', wikiTitle: "Lupita Nyong'o", source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-34', answer: 'Eddie Murphy', clue: 'American actor · Coming to America & Shrek', wikiTitle: 'Eddie Murphy', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-35', answer: 'Emma Watson', clue: 'British actress · Harry Potter', wikiTitle: 'Emma Watson', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-36', answer: 'Daniel Craig', clue: 'British actor · James Bond', wikiTitle: 'Daniel Craig', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-37', answer: 'Chris Evans', clue: 'American actor · Captain America', wikiTitle: 'Chris Evans (actor)', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-38', answer: 'Jamie Foxx', clue: 'American actor · Ray & Django Unchained', wikiTitle: 'Jamie Foxx', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'act-39', answer: 'Florence Pugh', clue: 'British actress · Midsommar & Oppenheimer', wikiTitle: 'Florence Pugh', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'act-40', answer: 'Matthew McConaughey', clue: 'American actor · Interstellar & Dallas Buyers Club', wikiTitle: 'Matthew McConaughey', source: 'wikipedia', isPerson: true, gender: 'man' },
];

const MUSIC_STARS_ITEMS: GuessItem[] = [
  { id: 'mus-1', answer: 'Beyonce', aliases: ['beyoncé', 'queen bey'], clue: 'American singer · Lemonade & Cowboy Carter', wikiTitle: 'Beyoncé', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-2', answer: 'Taylor Swift', clue: 'American singer · The Eras Tour', wikiTitle: 'Taylor Swift', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-3', answer: 'Drake', clue: 'Canadian rapper · Toronto · OVO', wikiTitle: 'Drake (musician)', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-4', answer: 'Rihanna', clue: 'Barbadian singer · Umbrella & Fenty', wikiTitle: 'Rihanna', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-5', answer: 'The Weeknd', aliases: ['abel tesfaye', 'weeknd'], clue: 'Canadian singer · Blinding Lights', wikiTitle: 'The Weeknd', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-6', answer: 'Kendrick Lamar', clue: 'American rapper · Compton · Pulitzer winner', wikiTitle: 'Kendrick Lamar', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-7', answer: 'Billie Eilish', clue: 'American singer · Bad Guy & Birds of a Feather', wikiTitle: 'Billie Eilish', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-8', answer: 'Bruno Mars', clue: 'American singer · Uptown Funk', wikiTitle: 'Bruno Mars', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-9', answer: 'Ed Sheeran', clue: 'British singer-songwriter · Shape of You', wikiTitle: 'Ed Sheeran', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-10', answer: 'Adele', clue: 'British singer · Hello & Rolling in the Deep', wikiTitle: 'Adele', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-11', answer: 'Justin Bieber', clue: 'Canadian pop star · Sorry & Peaches', wikiTitle: 'Justin Bieber', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-12', answer: 'Ariana Grande', clue: 'American singer · Thank U, Next', wikiTitle: 'Ariana Grande', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-13', answer: 'Eminem', aliases: ['marshall mathers'], clue: 'American rapper · Detroit · Slim Shady', wikiTitle: 'Eminem', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-14', answer: 'Snoop Dogg', clue: 'American rapper · West Coast legend', wikiTitle: 'Snoop Dogg', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-15', answer: 'Jay-Z', aliases: ['jay z', 'shawn carter'], clue: 'American rapper · Brooklyn · Roc Nation', wikiTitle: 'Jay-Z', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-16', answer: 'Kanye West', aliases: ['ye'], clue: 'American rapper & producer · Chicago', wikiTitle: 'Kanye West', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-17', answer: 'Dua Lipa', clue: 'British-Albanian singer · Levitating', wikiTitle: 'Dua Lipa', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-18', answer: 'Lady Gaga', clue: 'American singer · Bad Romance & Shallow', wikiTitle: 'Lady Gaga', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-19', answer: 'Shakira', clue: 'Colombian singer · Hips Don’t Lie', wikiTitle: 'Shakira', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-20', answer: 'Bad Bunny', clue: 'Puerto Rican rapper · Reggaeton superstar', wikiTitle: 'Bad Bunny', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-21', answer: 'Nicki Minaj', clue: 'Trinidadian-American rapper · Pink Friday', wikiTitle: 'Nicki Minaj', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-22', answer: 'SZA', clue: 'American R&B singer · Kill Bill & SOS', wikiTitle: 'SZA', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-23', answer: 'Post Malone', clue: 'American singer · Circles & Sunflower', wikiTitle: 'Post Malone', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-24', answer: 'Travis Scott', clue: 'American rapper · Astroworld', wikiTitle: 'Travis Scott', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-25', answer: 'Michael Jackson', aliases: ['mj'], clue: 'American singer · King of Pop', wikiTitle: 'Michael Jackson', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-26', answer: 'Bob Marley', clue: 'Jamaican legend · Reggae pioneer', wikiTitle: 'Bob Marley', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-27', answer: 'Whitney Houston', clue: 'American singer · I Will Always Love You', wikiTitle: 'Whitney Houston', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-28', answer: 'Alicia Keys', clue: 'American singer · Empire State of Mind', wikiTitle: 'Alicia Keys', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-29', answer: 'John Legend', clue: 'American singer · All of Me', wikiTitle: 'John Legend', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-30', answer: 'Chris Brown', clue: 'American R&B singer & dancer', wikiTitle: 'Chris Brown', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-31', answer: 'Usher', clue: 'American R&B star · Yeah! & Confessions', wikiTitle: 'Usher (musician)', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-32', answer: 'J. Cole', aliases: ['j cole'], clue: 'American rapper · Dreamville', wikiTitle: 'J. Cole', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-33', answer: 'Doja Cat', clue: 'American rapper & singer · Say So', wikiTitle: 'Doja Cat', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-34', answer: 'Elton John', clue: 'British legend · Rocket Man', wikiTitle: 'Elton John', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-35', answer: 'Cardi B', clue: 'American rapper · Bodak Yellow', wikiTitle: 'Cardi B', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-36', answer: 'Olivia Rodrigo', clue: 'American singer · Drivers License', wikiTitle: 'Olivia Rodrigo', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-37', answer: 'Sam Smith', clue: 'British singer · Stay with Me', wikiTitle: 'Sam Smith', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-38', answer: 'Pharrell Williams', aliases: ['pharrell'], clue: 'American producer · Happy', wikiTitle: 'Pharrell Williams', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'mus-39', answer: 'Selena Gomez', clue: 'American singer & actress', wikiTitle: 'Selena Gomez', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'mus-40', answer: '50 Cent', aliases: ['fifty cent', 'curtis jackson'], clue: 'American rapper · In da Club', wikiTitle: '50 Cent', source: 'wikipedia', isPerson: true, gender: 'man' },
];

const SPORTS_ICONS_ITEMS: GuessItem[] = [
  { id: 'spr-1', answer: 'LeBron James', clue: 'Basketball · 4x NBA champion', wikiTitle: 'LeBron James', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-2', answer: 'Michael Jordan', aliases: ['mj'], clue: 'Basketball · Chicago Bulls #23', wikiTitle: 'Michael Jordan', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-3', answer: 'Stephen Curry', aliases: ['steph curry'], clue: 'Basketball · All-time 3-point king', wikiTitle: 'Stephen Curry', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-4', answer: 'Kobe Bryant', clue: 'Basketball · Lakers legend · Black Mamba', wikiTitle: 'Kobe Bryant', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-5', answer: 'Kevin Durant', aliases: ['kd'], clue: 'Basketball · 2x NBA Finals MVP', wikiTitle: 'Kevin Durant', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-6', answer: 'Giannis Antetokounmpo', aliases: ['giannis'], clue: 'Basketball · Greek Freak · Bucks', wikiTitle: 'Giannis Antetokounmpo', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-7', answer: 'Usain Bolt', clue: 'Athletics · 100m world record 9.58s', wikiTitle: 'Usain Bolt', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-8', answer: 'Serena Williams', clue: 'Tennis · 23 Grand Slam singles titles', wikiTitle: 'Serena Williams', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-9', answer: 'Roger Federer', clue: 'Tennis · Swiss 20x Grand Slam winner', wikiTitle: 'Roger Federer', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-10', answer: 'Rafael Nadal', clue: 'Tennis · King of Clay · 14 French Opens', wikiTitle: 'Rafael Nadal', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-11', answer: 'Novak Djokovic', clue: 'Tennis · Serbian 24x Grand Slam winner', wikiTitle: 'Novak Djokovic', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-12', answer: 'Lewis Hamilton', clue: 'Formula 1 · 7x World Champion', wikiTitle: 'Lewis Hamilton', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-13', answer: 'Max Verstappen', clue: 'Formula 1 · Dutch Red Bull champion', wikiTitle: 'Max Verstappen', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-14', answer: 'Muhammad Ali', clue: 'Boxing · The Greatest heavyweight', wikiTitle: 'Muhammad Ali', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-15', answer: 'Mike Tyson', clue: 'Boxing · Iron Mike heavyweight legend', wikiTitle: 'Mike Tyson', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-16', answer: 'Floyd Mayweather', aliases: ['floyd mayweather jr'], clue: 'Boxing · Undefeated 50–0', wikiTitle: 'Floyd Mayweather Jr.', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-17', answer: 'Anthony Joshua', aliases: ['aj'], clue: 'Boxing · British-Nigerian heavyweight', wikiTitle: 'Anthony Joshua', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-18', answer: 'Tiger Woods', clue: 'Golf · 15 major championships', wikiTitle: 'Tiger Woods', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-19', answer: 'Simone Biles', clue: 'Gymnastics · Most decorated gymnast ever', wikiTitle: 'Simone Biles', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-20', answer: 'Eliud Kipchoge', clue: 'Athletics · Kenyan marathon legend', wikiTitle: 'Eliud Kipchoge', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-21', answer: 'Faith Kipyegon', clue: 'Athletics · Kenyan 1500m Olympic star', wikiTitle: 'Faith Kipyegon', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-22', answer: 'Conor McGregor', clue: 'MMA · Irish UFC two-division champion', wikiTitle: 'Conor McGregor', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-23', answer: 'Israel Adesanya', clue: 'MMA · Nigerian-New Zealand UFC star', wikiTitle: 'Israel Adesanya', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-24', answer: 'Virat Kohli', clue: 'Cricket · Indian batting superstar', wikiTitle: 'Virat Kohli', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-25', answer: 'Coco Gauff', clue: 'Tennis · American US Open champion', wikiTitle: 'Coco Gauff', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-26', answer: 'Naomi Osaka', clue: 'Tennis · Japanese 4x Grand Slam winner', wikiTitle: 'Naomi Osaka', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-27', answer: 'Michael Phelps', clue: 'Swimming · 23 Olympic gold medals', wikiTitle: 'Michael Phelps', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-28', answer: 'Shaquille ONeal', aliases: ['shaq', 'shaquille o neal'], clue: 'Basketball · Dominant NBA center', wikiTitle: "Shaquille O'Neal", source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-29', answer: 'Venus Williams', clue: 'Tennis · 7x Grand Slam singles winner', wikiTitle: 'Venus Williams', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-30', answer: 'Charles Leclerc', clue: 'Formula 1 · Ferrari driver from Monaco', wikiTitle: 'Charles Leclerc', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-31', answer: 'Tyson Fury', clue: 'Boxing · Gypsy King heavyweight', wikiTitle: 'Tyson Fury', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-32', answer: 'Shelly-Ann Fraser-Pryce', aliases: ['shelly ann fraser pryce'], clue: 'Athletics · Jamaican sprint legend', wikiTitle: 'Shelly-Ann Fraser-Pryce', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'spr-33', answer: 'Carlos Alcaraz', clue: 'Tennis · Spanish Grand Slam champion', wikiTitle: 'Carlos Alcaraz', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-34', answer: 'Luka Doncic', aliases: ['luka dončić'], clue: 'Basketball · Slovenian NBA superstar', wikiTitle: 'Luka Dončić', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-35', answer: 'Nikola Jokic', aliases: ['nikola jokić', 'joker'], clue: 'Basketball · Serbian 3x NBA MVP', wikiTitle: 'Nikola Jokić', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'spr-36', answer: 'Manny Pacquiao', clue: 'Boxing · Filipino eight-division champion', wikiTitle: 'Manny Pacquiao', source: 'wikipedia', isPerson: true, gender: 'man' },
];

const AFRICAN_ICONS_ITEMS: GuessItem[] = [
  { id: 'afr-1', answer: 'Burna Boy', clue: 'Nigeria · Afro-fusion Grammy winner', wikiTitle: 'Burna Boy', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-2', answer: 'Wizkid', clue: 'Nigeria · Essence & Made in Lagos', wikiTitle: 'Wizkid', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-3', answer: 'Davido', clue: 'Nigeria · Fall & Unavailable', wikiTitle: 'Davido', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-4', answer: 'Tiwa Savage', clue: 'Nigeria · Queen of Afrobeats', wikiTitle: 'Tiwa Savage', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-5', answer: 'Tems', clue: 'Nigeria · Oscar-nominated singer', wikiTitle: 'Tems', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-6', answer: 'Rema', clue: 'Nigeria · Calm Down hitmaker', wikiTitle: 'Rema (musician)', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-7', answer: 'Diamond Platnumz', aliases: ['diamond'], clue: 'Tanzania · Bongo Flava megastar', wikiTitle: 'Diamond Platnumz', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-8', answer: 'Tyla', clue: 'South Africa · Water · Grammy winner', wikiTitle: 'Tyla', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-9', answer: 'Black Coffee', clue: 'South Africa · House DJ & Grammy winner', wikiTitle: 'Black Coffee (DJ)', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-10', answer: 'Trevor Noah', clue: 'South Africa · Comedian & Daily Show', wikiTitle: 'Trevor Noah', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-11', answer: 'Lupita Nyongo', aliases: ['lupita nyong’o'], clue: 'Kenya · Oscar-winning actress', wikiTitle: "Lupita Nyong'o", source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-12', answer: 'Eliud Kipchoge', clue: 'Kenya · Sub-2-hour marathon pioneer', wikiTitle: 'Eliud Kipchoge', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-13', answer: 'Faith Kipyegon', clue: 'Kenya · 1500m Olympic champion', wikiTitle: 'Faith Kipyegon', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-14', answer: 'Wangari Maathai', clue: 'Kenya · Nobel Peace Prize winner', wikiTitle: 'Wangari Maathai', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-15', answer: 'Nelson Mandela', aliases: ['madiba'], clue: 'South Africa · Anti-apartheid icon', wikiTitle: 'Nelson Mandela', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-16', answer: 'Chimamanda Ngozi Adichie', aliases: ['chimamanda'], clue: 'Nigeria · Author of Half of a Yellow Sun', wikiTitle: 'Chimamanda Ngozi Adichie', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-17', answer: 'Yemi Alade', clue: 'Nigeria · Johnny hitmaker', wikiTitle: 'Yemi Alade', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-18', answer: 'Angelique Kidjo', aliases: ['angélique kidjo'], clue: 'Benin · 5x Grammy-winning singer', wikiTitle: 'Angélique Kidjo', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'afr-19', answer: 'Sarkodie', clue: 'Ghana · Rapper & BET award winner', wikiTitle: 'Sarkodie (rapper)', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-20', answer: 'Fela Kuti', clue: 'Nigeria · Pioneer of Afrobeat', wikiTitle: 'Fela Kuti', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-21', answer: 'Didier Drogba', clue: 'Ivory Coast · Football legend', wikiTitle: 'Didier Drogba', source: 'wikipedia', isPerson: true, isFootballer: true, gender: 'man' },
  { id: 'afr-22', answer: 'Sadio Mane', aliases: ['sadio mané'], clue: 'Senegal · AFCON champion', wikiTitle: 'Sadio Mané', source: 'wikipedia', isPerson: true, isFootballer: true, gender: 'man' },
  { id: 'afr-23', answer: 'Mohamed Salah', aliases: ['mo salah'], clue: 'Egypt · Liverpool forward', wikiTitle: 'Mohamed Salah', source: 'wikipedia', isPerson: true, isFootballer: true, gender: 'man' },
  { id: 'afr-24', answer: 'Victor Osimhen', clue: 'Nigeria · African Footballer of the Year', wikiTitle: 'Victor Osimhen', source: 'wikipedia', isPerson: true, isFootballer: true, gender: 'man' },
  { id: 'afr-25', answer: 'Samuel Etoo', aliases: ['samuel eto’o', 'etoo'], clue: 'Cameroon · 4x African Player of the Year', wikiTitle: "Samuel Eto'o", source: 'wikipedia', isPerson: true, isFootballer: true, gender: 'man' },
  { id: 'afr-26', answer: 'Ngugi wa Thiongo', aliases: ['ngũgĩ wa thiong’o'], clue: 'Kenya · Renowned novelist & playwright', wikiTitle: "Ngũgĩ wa Thiong'o", source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-27', answer: 'Cassper Nyovest', clue: 'South Africa · Hip-hop superstar', wikiTitle: 'Cassper Nyovest', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-28', answer: 'Koffi Olomide', clue: 'DR Congo · Soukous music icon', wikiTitle: 'Koffi Olomidé', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-29', answer: 'Youssou NDour', aliases: ['youssou n dour'], clue: 'Senegal · 7 Seconds legend', wikiTitle: "Youssou N'Dour", source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-30', answer: 'Kofi Annan', clue: 'Ghana · Former UN Secretary-General', wikiTitle: 'Kofi Annan', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-31', answer: 'Desmond Tutu', clue: 'South Africa · Archbishop & Nobel laureate', wikiTitle: 'Desmond Tutu', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-32', answer: 'Nyashinski', clue: 'Kenya · Malaika & Now You Know', wikiTitle: 'Nyashinski', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-33', answer: 'Sauti Sol', clue: 'Kenya · Award-winning afro-pop band', wikiTitle: 'Sauti Sol', source: 'wikipedia', isPerson: false, gender: 'group' },
  { id: 'afr-34', answer: 'Haile Gebrselassie', clue: 'Ethiopia · Distance running legend', wikiTitle: 'Haile Gebrselassie', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-35', answer: 'Akon', clue: 'Senegalese-American singer · Lonely', wikiTitle: 'Akon', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-36', answer: 'Jay-Jay Okocha', aliases: ['okocha'], clue: 'Nigeria · Magical dribbling icon', wikiTitle: 'Jay-Jay Okocha', source: 'wikipedia', isPerson: true, isFootballer: true, gender: 'man' },
  { id: 'afr-37', answer: 'Ferdinand Omanyala', clue: 'Kenya · Africa’s fastest sprinter', wikiTitle: 'Ferdinand Omanyala', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'afr-38', answer: 'David Rudisha', clue: 'Kenya · 800m world record holder', wikiTitle: 'David Rudisha', source: 'wikipedia', isPerson: true, gender: 'man' },
];

const LEADERS_INNOVATORS_ITEMS: GuessItem[] = [
  { id: 'ldr-1', answer: 'Elon Musk', clue: 'Tech founder · Tesla & SpaceX', wikiTitle: 'Elon Musk', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-2', answer: 'Bill Gates', clue: 'Co-founder of Microsoft', wikiTitle: 'Bill Gates', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-3', answer: 'Steve Jobs', clue: 'Co-founder of Apple', wikiTitle: 'Steve Jobs', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-4', answer: 'Mark Zuckerberg', clue: 'Co-founder of Facebook / Meta', wikiTitle: 'Mark Zuckerberg', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-5', answer: 'Jeff Bezos', clue: 'Founder of Amazon', wikiTitle: 'Jeff Bezos', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-6', answer: 'Barack Obama', clue: '44th President of the United States', wikiTitle: 'Barack Obama', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-7', answer: 'Nelson Mandela', aliases: ['madiba'], clue: 'First Black President of South Africa', wikiTitle: 'Nelson Mandela', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-8', answer: 'Albert Einstein', clue: 'Physicist · Theory of relativity', wikiTitle: 'Albert Einstein', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-9', answer: 'Marie Curie', clue: 'Two-time Nobel Prize scientist', wikiTitle: 'Marie Curie', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'ldr-10', answer: 'Nikola Tesla', clue: 'Inventor · Alternating current pioneer', wikiTitle: 'Nikola Tesla', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-11', answer: 'Stephen Hawking', clue: 'Theoretical physicist · Black holes', wikiTitle: 'Stephen Hawking', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-12', answer: 'Oprah Winfrey', aliases: ['oprah'], clue: 'Media mogul & talk show icon', wikiTitle: 'Oprah Winfrey', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'ldr-13', answer: 'Malala Yousafzai', aliases: ['malala'], clue: 'Education activist · Youngest Nobel laureate', wikiTitle: 'Malala Yousafzai', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'ldr-14', answer: 'Mahatma Gandhi', aliases: ['gandhi'], clue: 'Indian independence leader', wikiTitle: 'Mahatma Gandhi', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-15', answer: 'Martin Luther King Jr.', aliases: ['mlk', 'martin luther king'], clue: 'Civil rights leader · I Have a Dream', wikiTitle: 'Martin Luther King Jr.', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-16', answer: 'Greta Thunberg', clue: 'Swedish climate activist', wikiTitle: 'Greta Thunberg', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'ldr-17', answer: 'Sundar Pichai', clue: 'CEO of Google & Alphabet', wikiTitle: 'Sundar Pichai', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-18', answer: 'Tim Cook', clue: 'CEO of Apple', wikiTitle: 'Tim Cook', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-19', answer: 'Jensen Huang', clue: 'CEO & co-founder of Nvidia', wikiTitle: 'Jensen Huang', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-20', answer: 'Warren Buffett', clue: 'Investor · Oracle of Omaha', wikiTitle: 'Warren Buffett', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-21', answer: 'Richard Branson', clue: 'Founder of Virgin Group', wikiTitle: 'Richard Branson', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-22', answer: 'Jomo Kenyatta', clue: 'Founding President of Kenya', wikiTitle: 'Jomo Kenyatta', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-23', answer: 'Kwame Nkrumah', clue: 'Founding President of Ghana', wikiTitle: 'Kwame Nkrumah', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-24', answer: 'Julius Nyerere', clue: 'Founding President of Tanzania', wikiTitle: 'Julius Nyerere', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-25', answer: 'Ellen Johnson Sirleaf', clue: 'Former President of Liberia · Nobel laureate', wikiTitle: 'Ellen Johnson Sirleaf', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'ldr-26', answer: 'Emmanuel Macron', clue: 'President of France', wikiTitle: 'Emmanuel Macron', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-27', answer: 'Abraham Lincoln', clue: '16th President of the United States', wikiTitle: 'Abraham Lincoln', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-28', answer: 'Isaac Newton', clue: 'Physicist · Laws of motion & gravity', wikiTitle: 'Isaac Newton', source: 'wikipedia', isPerson: true, gender: 'man' },
  { id: 'ldr-29', answer: 'Ada Lovelace', clue: 'First computer programmer', wikiTitle: 'Ada Lovelace', source: 'wikipedia', isPerson: true, gender: 'woman' },
  { id: 'ldr-30', answer: 'Neil Armstrong', clue: 'First human to walk on the Moon', wikiTitle: 'Neil Armstrong', source: 'wikipedia', isPerson: true, gender: 'man' },
];

// ---------- Stadiums ----------

const STADIUMS_ITEMS: GuessItem[] = [
  { id: 'std-1', answer: 'Camp Nou', aliases: ['nou camp', 'spotify camp nou'], clue: 'FC Barcelona · Spain', wikiTitle: 'Camp Nou', source: 'wikipedia' },
  { id: 'std-2', answer: 'Santiago Bernabeu', aliases: ['bernabeu', 'santiago bernabéu'], clue: 'Real Madrid · Spain', wikiTitle: 'Santiago Bernabéu Stadium', source: 'wikipedia' },
  { id: 'std-3', answer: 'Old Trafford', clue: 'Manchester United · Theatre of Dreams', wikiTitle: 'Old Trafford', source: 'wikipedia' },
  { id: 'std-4', answer: 'Anfield', clue: 'Liverpool · You’ll Never Walk Alone', wikiTitle: 'Anfield', source: 'wikipedia' },
  { id: 'std-5', answer: 'Wembley Stadium', aliases: ['wembley'], clue: 'England national team · London', wikiTitle: 'Wembley Stadium', source: 'wikipedia' },
  { id: 'std-6', answer: 'Emirates Stadium', aliases: ['emirates'], clue: 'Arsenal · North London', wikiTitle: 'Emirates Stadium', source: 'wikipedia' },
  { id: 'std-7', answer: 'Stamford Bridge', clue: 'Chelsea · West London', wikiTitle: 'Stamford Bridge (stadium)', source: 'wikipedia' },
  { id: 'std-8', answer: 'Etihad Stadium', aliases: ['city of manchester stadium'], clue: 'Manchester City · England', wikiTitle: 'City of Manchester Stadium', source: 'wikipedia' },
  { id: 'std-9', answer: 'Tottenham Hotspur Stadium', aliases: ['tottenham stadium'], clue: 'Spurs · North London', wikiTitle: 'Tottenham Hotspur Stadium', source: 'wikipedia' },
  { id: 'std-10', answer: 'Allianz Arena', clue: 'Bayern Munich · Illuminated exterior', wikiTitle: 'Allianz Arena', source: 'wikipedia' },
  { id: 'std-11', answer: 'Signal Iduna Park', aliases: ['westfalenstadion'], clue: 'Borussia Dortmund · Yellow Wall', wikiTitle: 'Westfalenstadion', source: 'wikipedia' },
  { id: 'std-12', answer: 'San Siro', aliases: ['giuseppe meazza'], clue: 'AC Milan & Inter Milan · Italy', wikiTitle: 'San Siro', source: 'wikipedia' },
  { id: 'std-13', answer: 'Allianz Stadium', aliases: ['juventus stadium'], clue: 'Juventus · Turin, Italy', wikiTitle: 'Juventus Stadium', source: 'wikipedia' },
  { id: 'std-14', answer: 'Stadio Olimpico', clue: 'AS Roma & Lazio · Rome', wikiTitle: 'Stadio Olimpico', source: 'wikipedia' },
  { id: 'std-15', answer: 'Parc des Princes', clue: 'Paris Saint-Germain · France', wikiTitle: 'Parc des Princes', source: 'wikipedia' },
  { id: 'std-16', answer: 'Stade de France', clue: 'France national team · Paris', wikiTitle: 'Stade de France', source: 'wikipedia' },
  { id: 'std-17', answer: 'Maracana', aliases: ['maracanã'], clue: 'Rio de Janeiro · Brazil', wikiTitle: 'Maracanã Stadium', source: 'wikipedia' },
  { id: 'std-18', answer: 'La Bombonera', clue: 'Boca Juniors · Buenos Aires', wikiTitle: 'La Bombonera', source: 'wikipedia' },
  { id: 'std-19', answer: 'Estadio Azteca', aliases: ['azteca'], clue: 'Mexico City · World Cup classic', wikiTitle: 'Estadio Azteca', source: 'wikipedia' },
  { id: 'std-20', answer: 'Metropolitano', aliases: ['civitas metropolitano', 'riyadh air metropolitano'], clue: 'Atletico Madrid · Spain', wikiTitle: 'Metropolitano Stadium', source: 'wikipedia' },
  { id: 'std-21', answer: 'Stade Velodrome', aliases: ['velodrome', 'stade vélodrome'], clue: 'Olympique de Marseille · France', wikiTitle: 'Stade Vélodrome', source: 'wikipedia' },
  { id: 'std-22', answer: 'Johan Cruyff Arena', aliases: ['amsterdam arena'], clue: 'Ajax · Amsterdam', wikiTitle: 'Johan Cruyff Arena', source: 'wikipedia' },
  { id: 'std-23', answer: 'Estadio da Luz', aliases: ['da luz'], clue: 'Benfica · Lisbon', wikiTitle: 'Estádio da Luz', source: 'wikipedia' },
  { id: 'std-24', answer: 'Estadio do Dragao', aliases: ['dragao'], clue: 'FC Porto · Portugal', wikiTitle: 'Estádio do Dragão', source: 'wikipedia' },
  { id: 'std-25', answer: 'Celtic Park', aliases: ['parkhead'], clue: 'Celtic · Glasgow', wikiTitle: 'Celtic Park', source: 'wikipedia' },
  { id: 'std-26', answer: 'St James Park', aliases: ['st james park'], clue: 'Newcastle United · England', wikiTitle: "St James' Park", source: 'wikipedia' },
  { id: 'std-27', answer: 'FNB Stadium', aliases: ['soccer city'], clue: 'Johannesburg · 2010 World Cup Final', wikiTitle: 'FNB Stadium', source: 'wikipedia' },
  { id: 'std-28', answer: 'Cairo International Stadium', aliases: ['cairo stadium'], clue: 'Al Ahly & Egypt · Cairo', wikiTitle: 'Cairo International Stadium', source: 'wikipedia' },
  { id: 'std-29', answer: 'Lusail Stadium', clue: 'Qatar · 2022 World Cup Final', wikiTitle: 'Lusail Stadium', source: 'wikipedia' },
  { id: 'std-30', answer: 'Rose Bowl', clue: 'Pasadena · 1994 World Cup Final', wikiTitle: 'Rose Bowl (stadium)', source: 'wikipedia' },
];

// ---------- Flags ----------

const AFRICAN_FLAGS_RAW: Array<[string, string, string, string[]?]> = [
  ['dz', 'Algeria', 'Capital: Algiers · North Africa'],
  ['ao', 'Angola', 'Capital: Luanda · Southern Africa'],
  ['bj', 'Benin', 'Capital: Porto-Novo · West Africa'],
  ['bw', 'Botswana', 'Capital: Gaborone · Southern Africa'],
  ['bf', 'Burkina Faso', 'Capital: Ouagadougou · West Africa'],
  ['bi', 'Burundi', 'Capital: Gitega · East Africa'],
  ['cv', 'Cabo Verde', 'Capital: Praia · West Africa', ['cape verde']],
  ['cm', 'Cameroon', 'Capital: Yaoundé · Central Africa'],
  ['cf', 'Central African Republic', 'Capital: Bangui · Central Africa', ['car']],
  ['td', 'Chad', 'Capital: N’Djamena · Central Africa'],
  ['km', 'Comoros', 'Capital: Moroni · Indian Ocean'],
  ['cg', 'Republic of the Congo', 'Capital: Brazzaville · Central Africa', ['congo', 'congo brazzaville']],
  ['cd', 'DR Congo', 'Capital: Kinshasa · Central Africa', ['drc', 'democratic republic of the congo']],
  ['ci', 'Ivory Coast', 'Capital: Yamoussoukro · West Africa', ['cote d ivoire', 'côte d’ivoire']],
  ['dj', 'Djibouti', 'Capital: Djibouti · Horn of Africa'],
  ['eg', 'Egypt', 'Capital: Cairo · North Africa'],
  ['gq', 'Equatorial Guinea', 'Capital: Malabo · Central Africa'],
  ['er', 'Eritrea', 'Capital: Asmara · Horn of Africa'],
  ['sz', 'Eswatini', 'Capital: Mbabane · Southern Africa', ['swaziland']],
  ['et', 'Ethiopia', 'Capital: Addis Ababa · East Africa'],
  ['ga', 'Gabon', 'Capital: Libreville · Central Africa'],
  ['gm', 'Gambia', 'Capital: Banjul · West Africa', ['the gambia']],
  ['gh', 'Ghana', 'Capital: Accra · West Africa'],
  ['gn', 'Guinea', 'Capital: Conakry · West Africa'],
  ['gw', 'Guinea-Bissau', 'Capital: Bissau · West Africa'],
  ['ke', 'Kenya', 'Capital: Nairobi · East Africa'],
  ['ls', 'Lesotho', 'Capital: Maseru · Southern Africa'],
  ['lr', 'Liberia', 'Capital: Monrovia · West Africa'],
  ['ly', 'Libya', 'Capital: Tripoli · North Africa'],
  ['mg', 'Madagascar', 'Capital: Antananarivo · Indian Ocean'],
  ['mw', 'Malawi', 'Capital: Lilongwe · Southern Africa'],
  ['ml', 'Mali', 'Capital: Bamako · West Africa'],
  ['mr', 'Mauritania', 'Capital: Nouakchott · West Africa'],
  ['mu', 'Mauritius', 'Capital: Port Louis · Indian Ocean'],
  ['ma', 'Morocco', 'Capital: Rabat · North Africa'],
  ['mz', 'Mozambique', 'Capital: Maputo · Southern Africa'],
  ['na', 'Namibia', 'Capital: Windhoek · Southern Africa'],
  ['ne', 'Niger', 'Capital: Niamey · West Africa'],
  ['ng', 'Nigeria', 'Capital: Abuja · West Africa'],
  ['rw', 'Rwanda', 'Capital: Kigali · East Africa'],
  ['st', 'Sao Tome and Principe', 'Capital: São Tomé · Central Africa', ['sao tome']],
  ['sn', 'Senegal', 'Capital: Dakar · West Africa'],
  ['sc', 'Seychelles', 'Capital: Victoria · Indian Ocean'],
  ['sl', 'Sierra Leone', 'Capital: Freetown · West Africa'],
  ['so', 'Somalia', 'Capital: Mogadishu · Horn of Africa'],
  ['za', 'South Africa', 'Capital: Pretoria / Cape Town · Southern Africa', ['rsa']],
  ['ss', 'South Sudan', 'Capital: Juba · East Africa'],
  ['sd', 'Sudan', 'Capital: Khartoum · North Africa'],
  ['tz', 'Tanzania', 'Capital: Dodoma · East Africa'],
  ['tg', 'Togo', 'Capital: Lomé · West Africa'],
  ['tn', 'Tunisia', 'Capital: Tunis · North Africa'],
  ['ug', 'Uganda', 'Capital: Kampala · East Africa'],
  ['zm', 'Zambia', 'Capital: Lusaka · Southern Africa'],
  ['zw', 'Zimbabwe', 'Capital: Harare · Southern Africa'],
];

const EUROPEAN_FLAGS_RAW: Array<[string, string, string, string[]?]> = [
  ['gb', 'United Kingdom', 'Capital: London · Europe', ['uk', 'britain', 'great britain']],
  ['fr', 'France', 'Capital: Paris · Europe'],
  ['de', 'Germany', 'Capital: Berlin · Europe'],
  ['it', 'Italy', 'Capital: Rome · Europe'],
  ['es', 'Spain', 'Capital: Madrid · Europe'],
  ['pt', 'Portugal', 'Capital: Lisbon · Europe'],
  ['nl', 'Netherlands', 'Capital: Amsterdam · Europe', ['holland']],
  ['be', 'Belgium', 'Capital: Brussels · Europe'],
  ['ch', 'Switzerland', 'Capital: Bern · Europe'],
  ['se', 'Sweden', 'Capital: Stockholm · Europe'],
  ['no', 'Norway', 'Capital: Oslo · Europe'],
  ['dk', 'Denmark', 'Capital: Copenhagen · Europe'],
  ['fi', 'Finland', 'Capital: Helsinki · Europe'],
  ['pl', 'Poland', 'Capital: Warsaw · Europe'],
  ['ie', 'Ireland', 'Capital: Dublin · Europe'],
  ['gr', 'Greece', 'Capital: Athens · Europe'],
  ['at', 'Austria', 'Capital: Vienna · Europe'],
  ['hr', 'Croatia', 'Capital: Zagreb · Europe'],
  ['cz', 'Czech Republic', 'Capital: Prague · Europe', ['czechia']],
  ['ro', 'Romania', 'Capital: Bucharest · Europe'],
  ['ua', 'Ukraine', 'Capital: Kyiv · Europe'],
  ['ru', 'Russia', 'Capital: Moscow · Europe / Asia'],
  ['tr', 'Turkey', 'Capital: Ankara · Europe / Asia', ['turkiye']],
  ['is', 'Iceland', 'Capital: Reykjavík · Europe'],
  ['hu', 'Hungary', 'Capital: Budapest · Europe'],
  ['bg', 'Bulgaria', 'Capital: Sofia · Europe'],
  ['sk', 'Slovakia', 'Capital: Bratislava · Europe'],
  ['si', 'Slovenia', 'Capital: Ljubljana · Europe'],
  ['rs', 'Serbia', 'Capital: Belgrade · Europe'],
  ['ba', 'Bosnia and Herzegovina', 'Capital: Sarajevo · Europe', ['bosnia']],
  ['al', 'Albania', 'Capital: Tirana · Europe'],
  ['mk', 'North Macedonia', 'Capital: Skopje · Europe'],
  ['me', 'Montenegro', 'Capital: Podgorica · Europe'],
  ['ee', 'Estonia', 'Capital: Tallinn · Europe'],
  ['lv', 'Latvia', 'Capital: Riga · Europe'],
  ['lt', 'Lithuania', 'Capital: Vilnius · Europe'],
  ['lu', 'Luxembourg', 'Capital: Luxembourg · Europe'],
  ['mt', 'Malta', 'Capital: Valletta · Europe'],
  ['cy', 'Cyprus', 'Capital: Nicosia · Europe'],
  ['ge', 'Georgia', 'Capital: Tbilisi · Europe / Asia'],
];

const AMERICAS_ASIA_FLAGS_RAW: Array<[string, string, string, string[]?]> = [
  ['us', 'United States', 'Capital: Washington, D.C. · North America', ['usa', 'america']],
  ['ca', 'Canada', 'Capital: Ottawa · North America'],
  ['mx', 'Mexico', 'Capital: Mexico City · North America'],
  ['br', 'Brazil', 'Capital: Brasília · South America'],
  ['ar', 'Argentina', 'Capital: Buenos Aires · South America'],
  ['co', 'Colombia', 'Capital: Bogotá · South America'],
  ['cl', 'Chile', 'Capital: Santiago · South America'],
  ['pe', 'Peru', 'Capital: Lima · South America'],
  ['uy', 'Uruguay', 'Capital: Montevideo · South America'],
  ['ec', 'Ecuador', 'Capital: Quito · South America'],
  ['ve', 'Venezuela', 'Capital: Caracas · South America'],
  ['py', 'Paraguay', 'Capital: Asunción · South America'],
  ['bo', 'Bolivia', 'Capital: Sucre / La Paz · South America'],
  ['jm', 'Jamaica', 'Capital: Kingston · Caribbean'],
  ['cu', 'Cuba', 'Capital: Havana · Caribbean'],
  ['do', 'Dominican Republic', 'Capital: Santo Domingo · Caribbean'],
  ['cr', 'Costa Rica', 'Capital: San José · Central America'],
  ['pa', 'Panama', 'Capital: Panama City · Central America'],
  ['jp', 'Japan', 'Capital: Tokyo · Asia'],
  ['kr', 'South Korea', 'Capital: Seoul · Asia', ['korea']],
  ['cn', 'China', 'Capital: Beijing · Asia'],
  ['in', 'India', 'Capital: New Delhi · Asia'],
  ['pk', 'Pakistan', 'Capital: Islamabad · Asia'],
  ['bd', 'Bangladesh', 'Capital: Dhaka · Asia'],
  ['id', 'Indonesia', 'Capital: Jakarta · Asia'],
  ['ph', 'Philippines', 'Capital: Manila · Asia'],
  ['th', 'Thailand', 'Capital: Bangkok · Asia'],
  ['vn', 'Vietnam', 'Capital: Hanoi · Asia'],
  ['my', 'Malaysia', 'Capital: Kuala Lumpur · Asia'],
  ['sg', 'Singapore', 'Capital: Singapore · Asia'],
  ['au', 'Australia', 'Capital: Canberra · Oceania'],
  ['nz', 'New Zealand', 'Capital: Wellington · Oceania'],
  ['sa', 'Saudi Arabia', 'Capital: Riyadh · Middle East'],
  ['ae', 'United Arab Emirates', 'Capital: Abu Dhabi · Middle East', ['uae']],
  ['qa', 'Qatar', 'Capital: Doha · Middle East'],
  ['il', 'Israel', 'Capital: Jerusalem · Middle East'],
  ['jo', 'Jordan', 'Capital: Amman · Middle East'],
  ['np', 'Nepal', 'Capital: Kathmandu · Asia'],
];

const AFRICAN_FLAGS_ITEMS: GuessItem[] = AFRICAN_FLAGS_RAW.map(([iso2, answer, clue, aliases]) => ({
  id: `flag-af-${iso2}`,
  answer,
  aliases,
  clue,
  iso2,
  source: 'flag',
}));

const EUROPEAN_FLAGS_ITEMS: GuessItem[] = EUROPEAN_FLAGS_RAW.map(([iso2, answer, clue, aliases]) => ({
  id: `flag-eu-${iso2}`,
  answer,
  aliases,
  clue,
  iso2,
  source: 'flag',
}));

const AMERICAS_ASIA_FLAGS_ITEMS: GuessItem[] = AMERICAS_ASIA_FLAGS_RAW.map(([iso2, answer, clue, aliases]) => ({
  id: `flag-aa-${iso2}`,
  answer,
  aliases,
  clue,
  iso2,
  source: 'flag',
}));

const WORLD_FLAGS_ITEMS: GuessItem[] = [
  ...AFRICAN_FLAGS_ITEMS,
  ...EUROPEAN_FLAGS_ITEMS,
  ...AMERICAS_ASIA_FLAGS_ITEMS,
];

// ---------- Landmarks (Guess the Country) ----------

const LANDMARKS_ITEMS: GuessItem[] = [
  { id: 'lnd-1', answer: 'France', clue: 'Eiffel Tower · Paris', wikiTitle: 'Eiffel Tower', source: 'wikipedia' },
  { id: 'lnd-2', answer: 'United States', aliases: ['usa', 'america'], clue: 'Statue of Liberty · New York Harbor', wikiTitle: 'Statue of Liberty', source: 'wikipedia' },
  { id: 'lnd-3', answer: 'Egypt', clue: 'Great Pyramid of Giza · Cairo', wikiTitle: 'Great Pyramid of Giza', source: 'wikipedia' },
  { id: 'lnd-4', answer: 'Italy', clue: 'Colosseum · Ancient Rome', wikiTitle: 'Colosseum', source: 'wikipedia' },
  { id: 'lnd-5', answer: 'India', clue: 'Taj Mahal · Agra', wikiTitle: 'Taj Mahal', source: 'wikipedia' },
  { id: 'lnd-6', answer: 'China', clue: 'Great Wall · Northern China', wikiTitle: 'Great Wall of China', source: 'wikipedia' },
  { id: 'lnd-7', answer: 'Australia', clue: 'Sydney Opera House · Harbour', wikiTitle: 'Sydney Opera House', source: 'wikipedia' },
  { id: 'lnd-8', answer: 'Brazil', clue: 'Christ the Redeemer · Rio de Janeiro', wikiTitle: 'Christ the Redeemer (statue)', source: 'wikipedia' },
  { id: 'lnd-9', answer: 'Peru', clue: 'Machu Picchu · Andes Mountains', wikiTitle: 'Machu Picchu', source: 'wikipedia' },
  { id: 'lnd-10', answer: 'United Kingdom', aliases: ['uk', 'england', 'britain'], clue: 'Big Ben · Westminster, London', wikiTitle: 'Big Ben', source: 'wikipedia' },
  { id: 'lnd-11', answer: 'United Arab Emirates', aliases: ['uae', 'dubai'], clue: 'Burj Khalifa · Tallest building on Earth', wikiTitle: 'Burj Khalifa', source: 'wikipedia' },
  { id: 'lnd-12', answer: 'Kenya', clue: 'Mount Kenya · East Africa', wikiTitle: 'Mount Kenya', source: 'wikipedia' },
  { id: 'lnd-13', answer: 'Tanzania', clue: 'Mount Kilimanjaro · Roof of Africa', wikiTitle: 'Mount Kilimanjaro', source: 'wikipedia' },
  { id: 'lnd-14', answer: 'South Africa', aliases: ['rsa'], clue: 'Table Mountain · Cape Town', wikiTitle: 'Table Mountain', source: 'wikipedia' },
  { id: 'lnd-15', answer: 'Zimbabwe', clue: 'Victoria Falls · Zambezi River', wikiTitle: 'Victoria Falls', source: 'wikipedia' },
  { id: 'lnd-16', answer: 'Jordan', clue: 'Petra · Rose-red ancient city', wikiTitle: 'Petra', source: 'wikipedia' },
  { id: 'lnd-17', answer: 'Greece', clue: 'Parthenon · Acropolis of Athens', wikiTitle: 'Parthenon', source: 'wikipedia' },
  { id: 'lnd-18', answer: 'Spain', clue: 'Sagrada Família · Barcelona', wikiTitle: 'Sagrada Família', source: 'wikipedia' },
  { id: 'lnd-19', answer: 'Germany', clue: 'Brandenburg Gate · Berlin', wikiTitle: 'Brandenburg Gate', source: 'wikipedia' },
  { id: 'lnd-20', answer: 'Japan', clue: 'Mount Fuji · Honshu Island', wikiTitle: 'Mount Fuji', source: 'wikipedia' },
  { id: 'lnd-21', answer: 'Mexico', clue: 'Chichén Itzá · Yucatán Peninsula', wikiTitle: 'Chichen Itza', source: 'wikipedia' },
  { id: 'lnd-22', answer: 'Russia', clue: 'Saint Basil’s Cathedral · Moscow', wikiTitle: "Saint Basil's Cathedral", source: 'wikipedia' },
  { id: 'lnd-23', answer: 'Turkey', aliases: ['turkiye'], clue: 'Hagia Sophia · Istanbul', wikiTitle: 'Hagia Sophia', source: 'wikipedia' },
  { id: 'lnd-24', answer: 'Cambodia', clue: 'Angkor Wat · Siem Reap', wikiTitle: 'Angkor Wat', source: 'wikipedia' },
  { id: 'lnd-25', answer: 'Italy', clue: 'Leaning Tower of Pisa · Tuscany', wikiTitle: 'Leaning Tower of Pisa', source: 'wikipedia' },
  { id: 'lnd-26', answer: 'United States', aliases: ['usa', 'america'], clue: 'Golden Gate Bridge · San Francisco', wikiTitle: 'Golden Gate Bridge', source: 'wikipedia' },
  { id: 'lnd-27', answer: 'Canada', clue: 'CN Tower · Toronto skyline', wikiTitle: 'CN Tower', source: 'wikipedia' },
  { id: 'lnd-28', answer: 'Singapore', clue: 'Marina Bay Sands · Waterfront hotel', wikiTitle: 'Marina Bay Sands', source: 'wikipedia' },
  { id: 'lnd-29', answer: 'Malaysia', clue: 'Petronas Towers · Kuala Lumpur', wikiTitle: 'Petronas Towers', source: 'wikipedia' },
  { id: 'lnd-30', answer: 'Morocco', clue: 'Hassan II Mosque · Casablanca', wikiTitle: 'Hassan II Mosque', source: 'wikipedia' },
  { id: 'lnd-31', answer: 'United Kingdom', aliases: ['uk', 'england', 'britain'], clue: 'Stonehenge · Wiltshire', wikiTitle: 'Stonehenge', source: 'wikipedia' },
  { id: 'lnd-32', answer: 'Netherlands', aliases: ['holland'], clue: 'Kinderdijk Windmills · South Holland', wikiTitle: 'Kinderdijk', source: 'wikipedia' },
  { id: 'lnd-33', answer: 'Chile', clue: 'Moai Statues · Easter Island', wikiTitle: 'Moai', source: 'wikipedia' },
  { id: 'lnd-34', answer: 'Nigeria', clue: 'Zuma Rock · Niger State', wikiTitle: 'Zuma Rock', source: 'wikipedia' },
  { id: 'lnd-35', answer: 'Ethiopia', clue: 'Church of Saint George · Lalibela', wikiTitle: 'Church of Saint George, Lalibela', source: 'wikipedia' },
  { id: 'lnd-36', answer: 'Portugal', clue: 'Belém Tower · Lisbon', wikiTitle: 'Belém Tower', source: 'wikipedia' },
  { id: 'lnd-37', answer: 'Switzerland', clue: 'Matterhorn · Swiss Alps', wikiTitle: 'Matterhorn', source: 'wikipedia' },
  { id: 'lnd-38', answer: 'Indonesia', clue: 'Borobudur · Central Java', wikiTitle: 'Borobudur', source: 'wikipedia' },
  { id: 'lnd-39', answer: 'Iceland', clue: 'Hallgrímskirkja · Reykjavík', wikiTitle: 'Hallgrímskirkja', source: 'wikipedia' },
  { id: 'lnd-40', answer: 'Namibia', clue: 'Sossusvlei · Red sand dunes', wikiTitle: 'Sossusvlei', source: 'wikipedia' },
  { id: 'lnd-41', answer: 'Austria', clue: 'Schönbrunn Palace · Vienna', wikiTitle: 'Schönbrunn Palace', source: 'wikipedia' },
  { id: 'lnd-42', answer: 'Senegal', clue: 'African Renaissance Monument · Dakar', wikiTitle: 'African Renaissance Monument', source: 'wikipedia' },
];

// ---------- Football Club Logos (text-masked so names never spoil!) ----------

const CLUB_LOGOS_ITEMS: GuessItem[] = [
  { id: 'clb-1', answer: 'Arsenal', clue: 'England · Premier League · North London', wikiTitle: 'Arsenal F.C.', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-2', answer: 'Chelsea', clue: 'England · Premier League · West London', wikiTitle: 'Chelsea F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-3', answer: 'Liverpool', clue: 'England · Premier League · Anfield', wikiTitle: 'Liverpool F.C.', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-4', answer: 'Manchester United', aliases: ['man utd', 'man united', 'mufc'], clue: 'England · Premier League · Old Trafford', wikiTitle: 'Manchester United F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-5', answer: 'Manchester City', aliases: ['man city', 'mcfc'], clue: 'England · Premier League · Etihad', wikiTitle: 'Manchester City F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-6', answer: 'Tottenham Hotspur', aliases: ['spurs', 'tottenham'], clue: 'England · Premier League · North London', wikiTitle: 'Tottenham Hotspur F.C.', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'clb-7', answer: 'Real Madrid', aliases: ['madrid'], clue: 'Spain · La Liga · Santiago Bernabéu', wikiTitle: 'Real Madrid CF', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-8', answer: 'FC Barcelona', aliases: ['barca', 'barcelona'], clue: 'Spain · La Liga · Camp Nou', wikiTitle: 'FC Barcelona', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-9', answer: 'Atletico Madrid', aliases: ['atleti', 'atlético madrid'], clue: 'Spain · La Liga · Metropolitano', wikiTitle: 'Atlético Madrid', source: 'wikipedia', maskMode: 'none' },
  { id: 'clb-10', answer: 'Sevilla', clue: 'Spain · La Liga · Europa League kings', wikiTitle: 'Sevilla FC', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-11', answer: 'Bayern Munich', aliases: ['bayern'], clue: 'Germany · Bundesliga · Allianz Arena', wikiTitle: 'FC Bayern Munich', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-12', answer: 'Borussia Dortmund', aliases: ['dortmund', 'bvb'], clue: 'Germany · Bundesliga · Yellow Wall', wikiTitle: 'Borussia Dortmund', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-13', answer: 'Bayer Leverkusen', aliases: ['leverkusen'], clue: 'Germany · Bundesliga · BayArena', wikiTitle: 'Bayer 04 Leverkusen', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-14', answer: 'Juventus', aliases: ['juve'], clue: 'Italy · Serie A · Turin', wikiTitle: 'Juventus FC', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-15', answer: 'AC Milan', aliases: ['milan'], clue: 'Italy · Serie A · San Siro', wikiTitle: 'AC Milan', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-16', answer: 'Inter Milan', aliases: ['inter', 'internazionale'], clue: 'Italy · Serie A · Nerazzurri', wikiTitle: 'Inter Milan', source: 'wikipedia', maskMode: 'wordmark-blur' },
  { id: 'clb-17', answer: 'Napoli', clue: 'Italy · Serie A · Diego Maradona Stadium', wikiTitle: 'SSC Napoli', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-18', answer: 'AS Roma', aliases: ['roma'], clue: 'Italy · Serie A · Stadio Olimpico', wikiTitle: 'AS Roma', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'clb-19', answer: 'Paris Saint-Germain', aliases: ['psg', 'paris'], clue: 'France · Ligue 1 · Parc des Princes', wikiTitle: 'Paris Saint-Germain F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-20', answer: 'Olympique de Marseille', aliases: ['marseille', 'om'], clue: 'France · Ligue 1 · Vélodrome', wikiTitle: 'Olympique de Marseille', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'clb-21', answer: 'Ajax', clue: 'Netherlands · Eredivisie · Amsterdam', wikiTitle: 'AFC Ajax', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-22', answer: 'Benfica', clue: 'Portugal · Primeira Liga · Lisbon', wikiTitle: 'S.L. Benfica', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-23', answer: 'FC Porto', aliases: ['porto'], clue: 'Portugal · Primeira Liga · Estádio do Dragão', wikiTitle: 'FC Porto', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-24', answer: 'Newcastle United', aliases: ['newcastle'], clue: 'England · Premier League · Magpies', wikiTitle: 'Newcastle United F.C.', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'clb-25', answer: 'Aston Villa', aliases: ['villa'], clue: 'England · Premier League · Birmingham', wikiTitle: 'Aston Villa F.C.', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-26', answer: 'West Ham United', aliases: ['west ham'], clue: 'England · Premier League · Hammers', wikiTitle: 'West Ham United F.C.', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-27', answer: 'Celtic', clue: 'Scotland · Premiership · Glasgow', wikiTitle: 'Celtic F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-28', answer: 'Galatasaray', clue: 'Turkey · Süper Lig · Istanbul', wikiTitle: 'Galatasaray S.K. (football)', source: 'wikipedia', maskMode: 'wordmark-blur' },
  { id: 'clb-29', answer: 'Boca Juniors', aliases: ['boca'], clue: 'Argentina · Buenos Aires · La Bombonera', wikiTitle: 'Boca Juniors', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-30', answer: 'Al Ahly', clue: 'Egypt · Cairo · African giant', wikiTitle: 'Al Ahly SC', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-31', answer: 'Inter Miami', clue: 'USA · MLS · Florida', wikiTitle: 'Inter Miami CF', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-32', answer: 'RB Leipzig', aliases: ['leipzig'], clue: 'Germany · Bundesliga · Red Bull Arena', wikiTitle: 'RB Leipzig', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-33', answer: 'Everton', clue: 'England · Premier League · Liverpool', wikiTitle: 'Everton F.C.', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'clb-34', answer: 'Leicester City', aliases: ['leicester'], clue: 'England · Foxes · 2016 champions', wikiTitle: 'Leicester City F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-35', answer: 'Wolverhampton', aliases: ['wolves'], clue: 'England · Premier League · Black & Gold', wikiTitle: 'Wolverhampton Wanderers F.C.', source: 'wikipedia', maskMode: 'none' },
  { id: 'clb-36', answer: 'Brighton', aliases: ['brighton and hove albion'], clue: 'England · Seagulls · South Coast', wikiTitle: 'Brighton & Hove Albion F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
  { id: 'clb-37', answer: 'Olympique Lyonnais', aliases: ['lyon', 'ol'], clue: 'France · Ligue 1 · Groupama Stadium', wikiTitle: 'Olympique Lyonnais', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-38', answer: 'AS Monaco', aliases: ['monaco'], clue: 'France · Ligue 1 · Principality', wikiTitle: 'AS Monaco FC', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-39', answer: 'Sporting CP', aliases: ['sporting', 'sporting lisbon'], clue: 'Portugal · Lisbon · Green & White', wikiTitle: 'Sporting CP', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-40', answer: 'SS Lazio', aliases: ['lazio'], clue: 'Italy · Serie A · Rome eagle', wikiTitle: 'SS Lazio', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-41', answer: 'Fiorentina', clue: 'Italy · Serie A · Florence violet', wikiTitle: 'ACF Fiorentina', source: 'wikipedia', maskMode: 'top-bottom' },
  { id: 'clb-42', answer: 'River Plate', clue: 'Argentina · Buenos Aires · El Monumental', wikiTitle: 'Club Atlético River Plate', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'clb-43', answer: 'Flamengo', clue: 'Brazil · Rio de Janeiro · Red & Black', wikiTitle: 'CR Flamengo', source: 'wikipedia', maskMode: 'top-band' },
  { id: 'clb-44', answer: 'Gor Mahia', aliases: ['kogalo'], clue: 'Kenya · Nairobi · K’Ogalo giants', wikiTitle: 'Gor Mahia F.C.', source: 'wikipedia', maskMode: 'crest-ring' },
];

// ---------- Verified 200-OK Pure Symbol Logos (Simple Icons) ----------

const TECH_APPS_ITEMS: GuessItem[] = [
  { id: 'tch-1', answer: 'Apple', clue: 'Hardware & iOS · Cupertino', slug: 'apple', source: 'simpleicon' },
  { id: 'tch-2', answer: 'Google', clue: 'Search, Android & Cloud', slug: 'google', source: 'simpleicon' },
  { id: 'tch-3', answer: 'YouTube', clue: 'Video streaming giant', slug: 'youtube', source: 'simpleicon' },
  { id: 'tch-4', answer: 'Instagram', aliases: ['ig'], clue: 'Photo & reels social app', slug: 'instagram', source: 'simpleicon' },
  { id: 'tch-5', answer: 'TikTok', clue: 'Short-form video app', slug: 'tiktok', source: 'simpleicon' },
  { id: 'tch-6', answer: 'WhatsApp', clue: 'Encrypted messaging app', slug: 'whatsapp', source: 'simpleicon' },
  { id: 'tch-7', answer: 'Snapchat', clue: 'Vanishing photo messaging app', slug: 'snapchat', source: 'simpleicon' },
  { id: 'tch-8', answer: 'Spotify', clue: 'Music & podcast streaming', slug: 'spotify', source: 'simpleicon' },
  { id: 'tch-9', answer: 'Netflix', clue: 'Movies & series streaming', slug: 'netflix', source: 'simpleicon' },
  { id: 'tch-10', answer: 'Discord', clue: 'Voice & community chat platform', slug: 'discord', source: 'simpleicon' },
  { id: 'tch-11', answer: 'Telegram', clue: 'Fast cloud messaging app', slug: 'telegram', source: 'simpleicon' },
  { id: 'tch-12', answer: 'X', aliases: ['twitter'], clue: 'Microblogging social network', slug: 'x', source: 'simpleicon' },
  { id: 'tch-13', answer: 'Facebook', aliases: ['fb'], clue: 'Social network founded in 2004', slug: 'facebook', source: 'simpleicon' },
  { id: 'tch-14', answer: 'Pinterest', clue: 'Visual inspiration pinboards', slug: 'pinterest', source: 'simpleicon' },
  { id: 'tch-15', answer: 'Reddit', clue: 'Forum & community platform', slug: 'reddit', source: 'simpleicon' },
  { id: 'tch-16', answer: 'Twitch', clue: 'Live gaming streaming', slug: 'twitch', source: 'simpleicon' },
  { id: 'tch-17', answer: 'GitHub', clue: 'Code hosting & Git platform', slug: 'github', source: 'simpleicon' },
  { id: 'tch-18', answer: 'Airbnb', clue: 'Home-sharing travel marketplace', slug: 'airbnb', source: 'simpleicon' },
  { id: 'tch-19', answer: 'Android', clue: 'Mobile operating system', slug: 'android', source: 'simpleicon' },
  { id: 'tch-20', answer: 'PlayStation', aliases: ['ps5', 'sony playstation'], clue: 'Sony gaming console brand', slug: 'playstation', source: 'simpleicon' },
  { id: 'tch-21', answer: 'Figma', clue: 'Collaborative UI design tool', slug: 'figma', source: 'simpleicon' },
  { id: 'tch-22', answer: 'Notion', clue: 'All-in-one notes & workspace', slug: 'notion', source: 'simpleicon' },
  { id: 'tch-23', answer: 'Duolingo', clue: 'Language learning owl app', slug: 'duolingo', source: 'simpleicon' },
  { id: 'tch-24', answer: 'SoundCloud', clue: 'Indie audio & music sharing', slug: 'soundcloud', source: 'simpleicon' },
  { id: 'tch-25', answer: 'Threads', clue: 'Meta text conversation app', slug: 'threads', source: 'simpleicon' },
  { id: 'tch-26', answer: 'Dropbox', clue: 'Cloud file storage service', slug: 'dropbox', source: 'simpleicon' },
  { id: 'tch-27', answer: 'Meta', clue: 'Parent company of Instagram & WhatsApp', slug: 'meta', source: 'simpleicon' },
  { id: 'tch-28', answer: 'Nvidia', clue: 'GPU & AI chip leader', slug: 'nvidia', source: 'simpleicon' },
  { id: 'tch-29', answer: 'Shopify', clue: 'E-commerce store builder', slug: 'shopify', source: 'simpleicon' },
  { id: 'tch-30', answer: 'Bluesky', clue: 'Butterfly microblogging app', slug: 'bluesky', source: 'simpleicon' },
  { id: 'tch-31', answer: 'Google Chrome', aliases: ['chrome'], clue: 'Popular web browser', slug: 'googlechrome', source: 'simpleicon' },
  { id: 'tch-32', answer: 'Brave', clue: 'Privacy-first lion browser', slug: 'brave', source: 'simpleicon' },
  { id: 'tch-33', answer: 'Firefox', clue: 'Mozilla fox browser', slug: 'firefox', source: 'simpleicon' },
  { id: 'tch-34', answer: 'DuckDuckGo', clue: 'Private search engine', slug: 'duckduckgo', source: 'simpleicon' },
  { id: 'tch-35', answer: 'Linux', clue: 'Open-source penguin OS', slug: 'linux', source: 'simpleicon' },
  { id: 'tch-36', answer: 'Shazam', clue: 'Music identification app', slug: 'shazam', source: 'simpleicon' },
];

const CAR_BRANDS_ITEMS: GuessItem[] = [
  { id: 'car-1', answer: 'Toyota', clue: 'Japan · Corolla & Land Cruiser', slug: 'toyota', source: 'simpleicon' },
  { id: 'car-2', answer: 'BMW', clue: 'Germany · Munich · M Series', slug: 'bmw', source: 'simpleicon', maskMode: 'crest-ring' },
  { id: 'car-3', answer: 'Audi', clue: 'Germany · Four interlocking rings', slug: 'audi', source: 'simpleicon' },
  { id: 'car-4', answer: 'Volkswagen', aliases: ['vw'], clue: 'Germany · Golf & Beetle', slug: 'volkswagen', source: 'simpleicon' },
  { id: 'car-5', answer: 'Porsche', clue: 'Germany · Stuttgart · 911', slug: 'porsche', source: 'simpleicon', maskMode: 'top-band' },
  { id: 'car-6', answer: 'Ferrari', clue: 'Italy · Prancing horse', slug: 'ferrari', source: 'simpleicon', maskMode: 'bottom-band' },
  { id: 'car-7', answer: 'Lamborghini', aliases: ['lambo'], clue: 'Italy · Raging bull', slug: 'lamborghini', source: 'simpleicon', maskMode: 'top-band' },
  { id: 'car-8', answer: 'Tesla', clue: 'USA · Electric vehicles & Cybertruck', slug: 'tesla', source: 'simpleicon' },
  { id: 'car-9', answer: 'Chevrolet', aliases: ['chevy'], clue: 'USA · Bowtie emblem · Camaro', slug: 'chevrolet', source: 'simpleicon' },
  { id: 'car-10', answer: 'Honda', clue: 'Japan · Civic & Accord', slug: 'honda', source: 'simpleicon' },
  { id: 'car-11', answer: 'Nissan', clue: 'Japan · GT-R & Patrol', slug: 'nissan', source: 'simpleicon', maskMode: 'center-band' },
  { id: 'car-12', answer: 'Subaru', clue: 'Japan · Impreza WRX & boxer engines', slug: 'subaru', source: 'simpleicon' },
  { id: 'car-13', answer: 'Mazda', clue: 'Japan · MX-5 Miata & CX-5', slug: 'mazda', source: 'simpleicon' },
  { id: 'car-14', answer: 'Mitsubishi', clue: 'Japan · Three diamonds emblem', slug: 'mitsubishi', source: 'simpleicon' },
  { id: 'car-15', answer: 'Hyundai', clue: 'South Korea · Tucson & Elantra', slug: 'hyundai', source: 'simpleicon' },
  { id: 'car-16', answer: 'Peugeot', clue: 'France · Lion emblem', slug: 'peugeot', source: 'simpleicon', maskMode: 'top-band' },
  { id: 'car-17', answer: 'Renault', clue: 'France · Diamond emblem', slug: 'renault', source: 'simpleicon' },
  { id: 'car-18', answer: 'Maserati', clue: 'Italy · Trident emblem', slug: 'maserati', source: 'simpleicon' },
  { id: 'car-19', answer: 'Bentley', clue: 'UK · Winged luxury grand tourers', slug: 'bentley', source: 'simpleicon', maskMode: 'center-band' },
  { id: 'car-20', answer: 'Aston Martin', clue: 'UK · James Bond winged cars', slug: 'astonmartin', source: 'simpleicon', maskMode: 'center-band' },
  { id: 'car-21', answer: 'Bugatti', clue: 'France · Chiron hypercar', slug: 'bugatti', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'car-22', answer: 'McLaren', clue: 'UK · F1 & supercars', slug: 'mclaren', source: 'simpleicon' },
  { id: 'car-23', answer: 'Suzuki', clue: 'Japan · Swift & Jimny', slug: 'suzuki', source: 'simpleicon' },
  { id: 'car-24', answer: 'Skoda', aliases: ['škoda'], clue: 'Czech Republic · Winged arrow', slug: 'skoda', source: 'simpleicon' },
  { id: 'car-25', answer: 'Opel', clue: 'Germany · Lightning bolt ring', slug: 'opel', source: 'simpleicon' },
  { id: 'car-26', answer: 'SEAT', clue: 'Spain · Iberian automaker', slug: 'seat', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'car-27', answer: 'Cadillac', clue: 'USA · Luxury crest emblem', slug: 'cadillac', source: 'simpleicon' },
  { id: 'car-28', answer: 'Infiniti', clue: 'Japan · Open road horizon emblem', slug: 'infiniti', source: 'simpleicon' },
  { id: 'car-29', answer: 'Acura', clue: 'Japan · Caliper luxury emblem', slug: 'acura', source: 'simpleicon' },
  { id: 'car-30', answer: 'Citroen', aliases: ['citroën'], clue: 'France · Double chevron emblem', slug: 'citroen', source: 'simpleicon' },
  { id: 'car-31', answer: 'Polestar', clue: 'Sweden · EV star emblem', slug: 'polestar', source: 'simpleicon' },
  { id: 'car-32', answer: 'Koenigsegg', clue: 'Sweden · Shield hypercar maker', slug: 'koenigsegg', source: 'simpleicon' },
];

const FASHION_SPORTSWEAR_ITEMS: GuessItem[] = [
  { id: 'fsh-1', answer: 'Nike', clue: 'USA · Just Do It swoosh', slug: 'nike', source: 'simpleicon' },
  { id: 'fsh-2', answer: 'Adidas', clue: 'Germany · Three stripes', slug: 'adidas', source: 'simpleicon' },
  { id: 'fsh-3', answer: 'Puma', clue: 'Germany · Leaping cat logo', slug: 'puma', source: 'simpleicon' },
  { id: 'fsh-4', answer: 'Jordan', aliases: ['air jordan'], clue: 'Basketball Jumpman brand', slug: 'jordan', source: 'simpleicon' },
  { id: 'fsh-5', answer: 'Under Armour', clue: 'USA · Performance sportswear', slug: 'underarmour', source: 'simpleicon' },
  { id: 'fsh-6', answer: 'The North Face', aliases: ['north face'], clue: 'Outdoor jackets & backpacks', slug: 'thenorthface', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fsh-7', answer: 'Reebok', clue: 'Classic fitness & running brand', slug: 'reebok', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fsh-8', answer: 'New Balance', aliases: ['nb'], clue: 'Boston running & lifestyle sneakers', slug: 'newbalance', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fsh-9', answer: 'Hermes', aliases: ['hermès'], clue: 'France · Luxury horse-carriage house', slug: 'hermes', source: 'simpleicon', maskMode: 'bottom-band' },
  { id: 'fsh-10', answer: 'Dior', clue: 'France · Parisian haute couture', slug: 'dior', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fsh-11', answer: 'Chanel', clue: 'France · Interlocking C luxury mark', wikiTitle: 'Chanel', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-12', answer: 'Gucci', clue: 'Italy · Double-G luxury house', wikiTitle: 'Gucci', source: 'wikipedia', maskMode: 'wordmark-blur' },
  { id: 'fsh-13', answer: 'Louis Vuitton', aliases: ['lv'], clue: 'France · Monogram luxury trunks', wikiTitle: 'Louis Vuitton', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-14', answer: 'Lacoste', clue: 'France · Green crocodile emblem', wikiTitle: 'Lacoste', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-15', answer: 'Ralph Lauren', aliases: ['polo', 'polo ralph lauren'], clue: 'USA · Polo player silhouette', wikiTitle: 'Ralph Lauren Corporation', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-16', answer: 'Versace', clue: 'Italy · Medusa head emblem', wikiTitle: 'Versace', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-17', answer: 'Prada', clue: 'Italy · Milanese luxury triangle', wikiTitle: 'Prada', source: 'wikipedia', maskMode: 'wordmark-blur' },
  { id: 'fsh-18', answer: 'Burberry', clue: 'UK · Equestrian knight & tartan', wikiTitle: 'Burberry', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-19', answer: 'Umbro', clue: 'UK · Double diamond football brand', wikiTitle: 'Umbro', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-20', answer: 'Kappa', clue: 'Italy · Back-to-back silhouette mark', wikiTitle: 'Kappa (brand)', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-21', answer: 'Timberland', clue: 'USA · Outdoor tree emblem', wikiTitle: 'Timberland (company)', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-22', answer: 'ASICS', clue: 'Japan · Stylized A running mark', wikiTitle: 'ASICS', source: 'wikipedia', maskMode: 'wordmark-blur' },
  { id: 'fsh-23', answer: 'Converse', clue: 'USA · All Star Chuck Taylor star', wikiTitle: 'Converse (brand)', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fsh-24', answer: 'Fila', clue: 'Heritage tennis & streetwear mark', slug: 'fila', source: 'simpleicon', maskMode: 'wordmark-blur' },
];

const FOOD_DRINKS_ITEMS: GuessItem[] = [
  { id: 'fd-1', answer: 'McDonald’s', aliases: ['mcdonalds', 'maccas'], clue: 'Golden arches fast food', slug: 'mcdonalds', source: 'simpleicon' },
  { id: 'fd-2', answer: 'Starbucks', clue: 'Green siren coffeehouse', slug: 'starbucks', source: 'simpleicon' },
  { id: 'fd-3', answer: 'Red Bull', clue: 'Energy drink · Two charging bulls', slug: 'redbull', source: 'simpleicon' },
  { id: 'fd-4', answer: 'Taco Bell', clue: 'Mexican-inspired bell emblem', slug: 'tacobell', source: 'simpleicon' },
  { id: 'fd-5', answer: 'Monster Energy', aliases: ['monster'], clue: 'Three green claw marks', slug: 'monster', source: 'simpleicon' },
  { id: 'fd-6', answer: 'Deliveroo', clue: 'Teal kangaroo food delivery', slug: 'deliveroo', source: 'simpleicon' },
  { id: 'fd-7', answer: 'DoorDash', clue: 'Red wing food delivery', slug: 'doordash', source: 'simpleicon' },
  { id: 'fd-8', answer: 'Target', clue: 'Red bullseye retail store', slug: 'target', source: 'simpleicon' },
  { id: 'fd-9', answer: 'Carrefour', clue: 'French supermarket emblem', slug: 'carrefour', source: 'simpleicon' },
  { id: 'fd-10', answer: 'HelloFresh', clue: 'Meal kit lime emblem', slug: 'hellofresh', source: 'simpleicon' },
  { id: 'fd-11', answer: 'Instacart', clue: 'Carrot grocery delivery icon', slug: 'instacart', source: 'simpleicon' },
  { id: 'fd-12', answer: 'Glovo', clue: 'Yellow balloon delivery app', slug: 'glovo', source: 'simpleicon' },
  { id: 'fd-13', answer: 'Just Eat', aliases: ['justeat'], clue: 'Orange house fork delivery', slug: 'justeat', source: 'simpleicon' },
  { id: 'fd-14', answer: 'Burger King', aliases: ['bk'], clue: 'Home of the Whopper', slug: 'burgerking', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fd-15', answer: 'KFC', aliases: ['kentucky fried chicken'], clue: 'Colonel Sanders fried chicken', slug: 'kfc', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fd-16', answer: 'Coca-Cola', aliases: ['coke', 'coca cola'], clue: 'Classic red soda brand', slug: 'cocacola', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'fd-17', answer: 'Pepsi', clue: 'Red, white & blue globe cola', wikiTitle: 'Pepsi', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'fd-18', answer: 'Domino’s', aliases: ['dominos', 'dominos pizza'], clue: 'Pizza delivery domino tiles', wikiTitle: "Domino's Pizza", source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fd-19', answer: 'Pizza Hut', clue: 'Red roof pizza chain', wikiTitle: 'Pizza Hut', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fd-20', answer: 'Pringles', clue: 'Mustache mascot chips brand', wikiTitle: 'Pringles', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fd-21', answer: 'Heineken', clue: 'Dutch green star lager', wikiTitle: 'Heineken N.V.', source: 'wikipedia', maskMode: 'center-band' },
  { id: 'fd-22', answer: 'Nestle', aliases: ['nestlé'], clue: 'Swiss bird nest food giant', wikiTitle: 'Nestlé', source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fd-23', answer: 'Wendy’s', aliases: ['wendys'], clue: 'Square burger patties mascot', wikiTitle: "Wendy's", source: 'wikipedia', maskMode: 'bottom-band' },
  { id: 'fd-24', answer: 'Shell', clue: 'Yellow & red pecten shell', wikiTitle: 'Shell plc', source: 'wikipedia', maskMode: 'bottom-band' },
];

// ---------- Nature: Wild Animals & Birds/Sea Life ----------

const WILD_ANIMALS_ITEMS: GuessItem[] = [
  { id: 'anm-1', answer: 'Lion', clue: 'Savannah apex predator · Mane', wikiTitle: 'Lion', source: 'wikipedia' },
  { id: 'anm-2', answer: 'Cheetah', clue: 'Fastest land animal on Earth', wikiTitle: 'Cheetah', source: 'wikipedia' },
  { id: 'anm-3', answer: 'Leopard', clue: 'Spotted big cat · Climbs trees', wikiTitle: 'Leopard', source: 'wikipedia' },
  { id: 'anm-4', answer: 'African Elephant', aliases: ['elephant'], clue: 'Largest land mammal on Earth', wikiTitle: 'African bush elephant', source: 'wikipedia' },
  { id: 'anm-5', answer: 'Giraffe', clue: 'Tallest living terrestrial animal', wikiTitle: 'Giraffe', source: 'wikipedia' },
  { id: 'anm-6', answer: 'Zebra', clue: 'Black-and-white striped equine', wikiTitle: 'Plains zebra', source: 'wikipedia' },
  { id: 'anm-7', answer: 'Hippopotamus', aliases: ['hippo'], clue: 'River horse of Sub-Saharan Africa', wikiTitle: 'Hippopotamus', source: 'wikipedia' },
  { id: 'anm-8', answer: 'Rhinoceros', aliases: ['rhino'], clue: 'Horned armored herbivore', wikiTitle: 'White rhinoceros', source: 'wikipedia' },
  { id: 'anm-9', answer: 'Tiger', clue: 'Largest striped cat · Asia', wikiTitle: 'Tiger', source: 'wikipedia' },
  { id: 'anm-10', answer: 'Giant Panda', aliases: ['panda'], clue: 'Bamboo-eating bear of China', wikiTitle: 'Giant panda', source: 'wikipedia' },
  { id: 'anm-11', answer: 'Koala', clue: 'Eucalyptus-eating Australian marsupial', wikiTitle: 'Koala', source: 'wikipedia' },
  { id: 'anm-12', answer: 'Kangaroo', clue: 'Hopping pouched mammal · Australia', wikiTitle: 'Kangaroo', source: 'wikipedia' },
  { id: 'anm-13', answer: 'Polar Bear', clue: 'Arctic apex predator', wikiTitle: 'Polar bear', source: 'wikipedia' },
  { id: 'anm-14', answer: 'Grizzly Bear', aliases: ['brown bear', 'bear'], clue: 'North American woodland giant', wikiTitle: 'Grizzly bear', source: 'wikipedia' },
  { id: 'anm-15', answer: 'Gorilla', clue: 'Largest living primate', wikiTitle: 'Mountain gorilla', source: 'wikipedia' },
  { id: 'anm-16', answer: 'Chimpanzee', aliases: ['chimp'], clue: 'Highly intelligent great ape', wikiTitle: 'Chimpanzee', source: 'wikipedia' },
  { id: 'anm-17', answer: 'Orangutan', clue: 'Red-haired tree-dwelling ape', wikiTitle: 'Orangutan', source: 'wikipedia' },
  { id: 'anm-18', answer: 'Snow Leopard', clue: 'Elusive cat of Himalayan peaks', wikiTitle: 'Snow leopard', source: 'wikipedia' },
  { id: 'anm-19', answer: 'Jaguar', clue: 'Powerful rosette cat of Americas', wikiTitle: 'Jaguar', source: 'wikipedia' },
  { id: 'anm-20', answer: 'Hyena', aliases: ['spotted hyena'], clue: 'Laughing African scavenger & hunter', wikiTitle: 'Spotted hyena', source: 'wikipedia' },
  { id: 'anm-21', answer: 'Warthog', clue: 'Tusked pig · Pumbaa!', wikiTitle: 'Common warthog', source: 'wikipedia' },
  { id: 'anm-22', answer: 'Wildebeest', aliases: ['gnu'], clue: 'Famous Great Migration herds', wikiTitle: 'Blue wildebeest', source: 'wikipedia' },
  { id: 'anm-23', answer: 'Meerkat', clue: 'Standing lookout of Kalahari', wikiTitle: 'Meerkat', source: 'wikipedia' },
  { id: 'anm-24', answer: 'Red Fox', aliases: ['fox'], clue: 'Bushy-tailed woodland canine', wikiTitle: 'Red fox', source: 'wikipedia' },
  { id: 'anm-25', answer: 'Gray Wolf', aliases: ['wolf', 'grey wolf'], clue: 'Pack hunter of forests & tundra', wikiTitle: 'Wolf', source: 'wikipedia' },
  { id: 'anm-26', answer: 'Sloth', clue: 'Slowest mammal in rainforest canopies', wikiTitle: 'Sloth', source: 'wikipedia' },
  { id: 'anm-27', answer: 'Red Panda', clue: 'Rusty-furred tree mammal · Himalayas', wikiTitle: 'Red panda', source: 'wikipedia' },
  { id: 'anm-28', answer: 'Camel', aliases: ['dromedary'], clue: 'Ship of the desert', wikiTitle: 'Dromedary', source: 'wikipedia' },
  { id: 'anm-29', answer: 'Lemur', aliases: ['ring tailed lemur'], clue: 'Striped-tail primate · Madagascar', wikiTitle: 'Ring-tailed lemur', source: 'wikipedia' },
  { id: 'anm-30', answer: 'Bison', aliases: ['buffalo', 'american bison'], clue: 'Shaggy giant of North American plains', wikiTitle: 'American bison', source: 'wikipedia' },
  { id: 'anm-31', answer: 'African Buffalo', aliases: ['cape buffalo', 'buffalo'], clue: 'One of the Big Five', wikiTitle: 'African buffalo', source: 'wikipedia' },
  { id: 'anm-32', answer: 'Impala', clue: 'Graceful leaping African antelope', wikiTitle: 'Impala', source: 'wikipedia' },
  { id: 'anm-33', answer: 'Otter', aliases: ['sea otter'], clue: 'Playful floating marine mammal', wikiTitle: 'Sea otter', source: 'wikipedia' },
  { id: 'anm-34', answer: 'Raccoon', clue: 'Masked nocturnal mammal', wikiTitle: 'Raccoon', source: 'wikipedia' },
  { id: 'anm-35', answer: 'Capybara', clue: 'World’s largest living rodent', wikiTitle: 'Capybara', source: 'wikipedia' },
  { id: 'anm-36', answer: 'Platypus', clue: 'Egg-laying duck-billed mammal', wikiTitle: 'Platypus', source: 'wikipedia' },
  { id: 'anm-37', answer: 'Pangolin', clue: 'Scaled anteating mammal', wikiTitle: 'Pangolin', source: 'wikipedia' },
  { id: 'anm-38', answer: 'Chameleon', clue: 'Color-changing lizard', wikiTitle: 'Chameleon', source: 'wikipedia' },
  { id: 'anm-39', answer: 'Komodo Dragon', clue: 'Largest living lizard · Indonesia', wikiTitle: 'Komodo dragon', source: 'wikipedia' },
  { id: 'anm-40', answer: 'Nile Crocodile', aliases: ['crocodile', 'croc'], clue: 'Freshwater apex reptile of Africa', wikiTitle: 'Nile crocodile', source: 'wikipedia' },
];

const BIRDS_SEA_LIFE_ITEMS: GuessItem[] = [
  { id: 'bsl-1', answer: 'Flamingo', clue: 'Pink wading bird · One leg', wikiTitle: 'Greater flamingo', source: 'wikipedia' },
  { id: 'bsl-2', answer: 'Peacock', aliases: ['peafowl'], clue: 'Iridescent tail-fan bird', wikiTitle: 'Indian peafowl', source: 'wikipedia' },
  { id: 'bsl-3', answer: 'Emperor Penguin', aliases: ['penguin'], clue: 'Flightless Antarctic swimmer', wikiTitle: 'Emperor penguin', source: 'wikipedia' },
  { id: 'bsl-4', answer: 'Toucan', clue: 'Huge colorful tropical bill', wikiTitle: 'Toco toucan', source: 'wikipedia' },
  { id: 'bsl-5', answer: 'Bald Eagle', aliases: ['eagle'], clue: 'White-headed raptor of North America', wikiTitle: 'Bald eagle', source: 'wikipedia' },
  { id: 'bsl-6', answer: 'Snowy Owl', aliases: ['owl'], clue: 'Arctic white nocturnal bird', wikiTitle: 'Snowy owl', source: 'wikipedia' },
  { id: 'bsl-7', answer: 'Ostrich', clue: 'World’s largest flightless bird', wikiTitle: 'Ostrich', source: 'wikipedia' },
  { id: 'bsl-8', answer: 'Hummingbird', clue: 'Hovers & flies backwards', wikiTitle: 'Hummingbird', source: 'wikipedia' },
  { id: 'bsl-9', answer: 'Kingfisher', clue: 'Diving jewel-colored bird', wikiTitle: 'Common kingfisher', source: 'wikipedia' },
  { id: 'bsl-10', answer: 'Puffin', clue: 'Colorful-billed seabird', wikiTitle: 'Atlantic puffin', source: 'wikipedia' },
  { id: 'bsl-11', answer: 'Macaw', aliases: ['parrot'], clue: 'Vibrant tropical parrot', wikiTitle: 'Scarlet macaw', source: 'wikipedia' },
  { id: 'bsl-12', answer: 'Secretary Bird', aliases: ['secretarybird'], clue: 'Long-legged African snake hunter', wikiTitle: 'Secretarybird', source: 'wikipedia' },
  { id: 'bsl-13', answer: 'Shoebill', clue: 'Prehistoric-looking African stork', wikiTitle: 'Shoebill', source: 'wikipedia' },
  { id: 'bsl-14', answer: 'Dolphin', aliases: ['bottlenose dolphin'], clue: 'Intelligent echolocating marine mammal', wikiTitle: 'Bottlenose dolphin', source: 'wikipedia' },
  { id: 'bsl-15', answer: 'Orca', aliases: ['killer whale'], clue: 'Black-and-white apex ocean predator', wikiTitle: 'Orca', source: 'wikipedia' },
  { id: 'bsl-16', answer: 'Humpback Whale', aliases: ['whale'], clue: 'Singing leaping baleen whale', wikiTitle: 'Humpback whale', source: 'wikipedia' },
  { id: 'bsl-17', answer: 'Great White Shark', aliases: ['shark'], clue: 'Famous ocean apex shark', wikiTitle: 'Great white shark', source: 'wikipedia' },
  { id: 'bsl-18', answer: 'Hammerhead Shark', aliases: ['hammerhead'], clue: 'T-shaped head shark', wikiTitle: 'Hammerhead shark', source: 'wikipedia' },
  { id: 'bsl-19', answer: 'Manta Ray', aliases: ['stingray', 'ray'], clue: 'Gliding gentle ocean giant', wikiTitle: 'Giant oceanic manta ray', source: 'wikipedia' },
  { id: 'bsl-20', answer: 'Sea Turtle', aliases: ['green sea turtle', 'turtle'], clue: 'Migrating shelled ocean swimmer', wikiTitle: 'Green sea turtle', source: 'wikipedia' },
  { id: 'bsl-21', answer: 'Octopus', clue: 'Eight-armed three-hearted mollusk', wikiTitle: 'Common octopus', source: 'wikipedia' },
  { id: 'bsl-22', answer: 'Jellyfish', clue: 'Translucent glowing drifting sea creature', wikiTitle: 'Jellyfish', source: 'wikipedia' },
  { id: 'bsl-23', answer: 'Clownfish', aliases: ['nemo'], clue: 'Orange-and-white anemone fish', wikiTitle: 'Ocellaris clownfish', source: 'wikipedia' },
  { id: 'bsl-24', answer: 'Seahorse', clue: 'Curled-tail upright fish', wikiTitle: 'Seahorse', source: 'wikipedia' },
  { id: 'bsl-25', answer: 'Starfish', aliases: ['sea star'], clue: 'Five-armed regenerating echinoderm', wikiTitle: 'Starfish', source: 'wikipedia' },
  { id: 'bsl-26', answer: 'Walrus', clue: 'Tusked Arctic pinniped', wikiTitle: 'Walrus', source: 'wikipedia' },
  { id: 'bsl-27', answer: 'Narwhal', clue: 'Unicorn of the sea', wikiTitle: 'Narwhal', source: 'wikipedia' },
  { id: 'bsl-28', answer: 'Manatee', clue: 'Gentle herbivorous sea cow', wikiTitle: 'Manatee', source: 'wikipedia' },
  { id: 'bsl-29', answer: 'Pelican', clue: 'Large throat-pouch fishing bird', wikiTitle: 'Pelican', source: 'wikipedia' },
  { id: 'bsl-30', answer: 'Swan', clue: 'Graceful white lake bird', wikiTitle: 'Mute swan', source: 'wikipedia' },
  { id: 'bsl-31', answer: 'Albatross', clue: 'Widest wingspan of any bird', wikiTitle: 'Wandering albatross', source: 'wikipedia' },
  { id: 'bsl-32', answer: 'Hornbill', clue: 'Curved-beak African forest bird', wikiTitle: 'Hornbill', source: 'wikipedia' },
];

// ---------- Gaming & Esports (verified 200-OK Simple Icons) ----------

const GAMING_BRANDS_ITEMS: GuessItem[] = [
  { id: 'gam-1', answer: 'PlayStation', aliases: ['ps5', 'ps4'], clue: 'Sony gaming console brand', slug: 'playstation', source: 'simpleicon' },
  { id: 'gam-2', answer: 'Steam', clue: 'Valve PC games store & launcher', slug: 'steam', source: 'simpleicon' },
  { id: 'gam-3', answer: 'Epic Games', aliases: ['epic'], clue: 'Fortnite creator & game store', slug: 'epicgames', source: 'simpleicon' },
  { id: 'gam-4', answer: 'Fortnite', clue: 'Battle royale building game', slug: 'fortnite', source: 'simpleicon' },
  { id: 'gam-5', answer: 'Valorant', clue: 'Riot tactical 5v5 shooter', slug: 'valorant', source: 'simpleicon' },
  { id: 'gam-6', answer: 'League of Legends', aliases: ['lol'], clue: 'Riot MOBA esports giant', slug: 'leagueoflegends', source: 'simpleicon' },
  { id: 'gam-7', answer: 'Counter-Strike', aliases: ['cs2', 'csgo'], clue: 'Classic tactical FPS', slug: 'counterstrike', source: 'simpleicon' },
  { id: 'gam-8', answer: 'Dota 2', aliases: ['dota'], clue: 'Valve MOBA · The International', slug: 'dota2', source: 'simpleicon' },
  { id: 'gam-9', answer: 'Roblox', clue: 'User-built blocky metaverse', slug: 'roblox', source: 'simpleicon' },
  { id: 'gam-10', answer: 'Twitch', clue: 'Purple live game streaming', slug: 'twitch', source: 'simpleicon' },
  { id: 'gam-11', answer: 'Kick', clue: 'Green live streaming platform', slug: 'kick', source: 'simpleicon' },
  { id: 'gam-12', answer: 'Discord', clue: 'Voice & squad gaming chat', slug: 'discord', source: 'simpleicon' },
  { id: 'gam-13', answer: 'Unity', clue: 'Cross-platform game engine', slug: 'unity', source: 'simpleicon' },
  { id: 'gam-14', answer: 'Unreal Engine', aliases: ['unreal'], clue: 'Epic photorealistic 3D engine', slug: 'unrealengine', source: 'simpleicon' },
  { id: 'gam-15', answer: 'Chess.com', aliases: ['chess'], clue: 'Green pawn online chess', slug: 'chessdotcom', source: 'simpleicon' },
  { id: 'gam-16', answer: 'Lichess', clue: 'Free open-source chess knight', slug: 'lichess', source: 'simpleicon' },
  { id: 'gam-17', answer: 'GOG', aliases: ['gog.com'], clue: 'DRM-free classic PC game store', slug: 'gogdotcom', source: 'simpleicon' },
  { id: 'gam-18', answer: 'itch.io', aliases: ['itch'], clue: 'Indie games storefront', slug: 'itchdotio', source: 'simpleicon' },
  { id: 'gam-19', answer: 'Nvidia', clue: 'GeForce RTX gaming GPUs', slug: 'nvidia', source: 'simpleicon' },
  { id: 'gam-20', answer: 'AMD', clue: 'Ryzen & Radeon gaming chips', slug: 'amd', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'gam-21', answer: 'Apple TV', clue: 'Living room media & Arcade box', slug: 'appletv', source: 'simpleicon', maskMode: 'wordmark-blur' },
  { id: 'gam-22', answer: 'Google Play', clue: 'Android apps & games store', slug: 'googleplay', source: 'simpleicon' },
  { id: 'gam-23', answer: 'Blender', clue: 'Free 3D modeling & animation', slug: 'blender', source: 'simpleicon' },
  { id: 'gam-24', answer: 'YouTube', clue: 'Gaming videos & streams', slug: 'youtube', source: 'simpleicon' },
  { id: 'gam-25', answer: 'Beats', clue: 'Headphones brand by Dr. Dre', slug: 'beats', source: 'simpleicon' },
  { id: 'gam-26', answer: 'DJI', clue: 'Drones & action cameras', slug: 'dji', source: 'simpleicon', maskMode: 'wordmark-blur' },
];

// ---------- CSV Footballers Loader ----------

function footballerToGuessItem(player: CsvFootballer): GuessItem {
  const posLabel = POSITION_LABELS[player.position] ?? player.position;
  const clubPart =
    player.club && player.club !== 'Icon/Legend' ? ` · ${player.club}` : ' · Football Legend';
  return {
    id: `fb-${player.id}`,
    answer: player.name,
    clue: `${player.nationality} · ${posLabel}${clubPart}`,
    source: 'wikipedia',
    wikiTitle: player.name,
    isFootballer: true,
    isPerson: true,
    gender: 'man',
  };
}

let cachedLegendItems: GuessItem[] | null = null;
let cachedActiveItems: GuessItem[] | null = null;
let cachedAllFootballItems: GuessItem[] | null = null;

export async function loadCategoryItems(categoryId: GuessCategoryId): Promise<GuessItem[]> {
  if (
    categoryId === 'football-legends' ||
    categoryId === 'football-active' ||
    categoryId === 'football-mix'
  ) {
    if (!cachedLegendItems || !cachedActiveItems || !cachedAllFootballItems) {
      const players = await loadCsvFootballers();
      const sorted = [...players].sort((a, b) => b.overallRating - a.overallRating);
      const legends = sorted.filter((p) => p.status === 'Legend');
      const active = sorted.filter((p) => p.status === 'Active');
      cachedLegendItems = legends.map(footballerToGuessItem);
      cachedActiveItems = active.map(footballerToGuessItem);
      cachedAllFootballItems = sorted.map(footballerToGuessItem);
    }
    if (categoryId === 'football-legends') return cachedLegendItems;
    if (categoryId === 'football-active') return cachedActiveItems;
    return cachedAllFootballItems;
  }

  switch (categoryId) {
    case 'football-stadiums':
      return STADIUMS_ITEMS;
    case 'actors':
      return ACTORS_ITEMS;
    case 'music-stars':
      return MUSIC_STARS_ITEMS;
    case 'sports-icons':
      return SPORTS_ICONS_ITEMS;
    case 'african-icons':
      return AFRICAN_ICONS_ITEMS;
    case 'leaders-innovators':
      return LEADERS_INNOVATORS_ITEMS;
    case 'world-flags':
      return WORLD_FLAGS_ITEMS;
    case 'african-flags':
      return AFRICAN_FLAGS_ITEMS;
    case 'european-flags':
      return EUROPEAN_FLAGS_ITEMS;
    case 'americas-asia-flags':
      return AMERICAS_ASIA_FLAGS_ITEMS;
    case 'landmarks':
      return LANDMARKS_ITEMS;
    case 'club-logos':
      return CLUB_LOGOS_ITEMS;
    case 'tech-apps':
      return TECH_APPS_ITEMS;
    case 'car-brands':
      return CAR_BRANDS_ITEMS;
    case 'fashion-sportswear':
      return FASHION_SPORTSWEAR_ITEMS;
    case 'food-drinks':
      return FOOD_DRINKS_ITEMS;
    case 'wild-animals':
      return WILD_ANIMALS_ITEMS;
    case 'birds-sea-life':
      return BIRDS_SEA_LIFE_ITEMS;
    case 'gaming-brands':
      return GAMING_BRANDS_ITEMS;
    default:
      return WORLD_FLAGS_ITEMS;
  }
}
