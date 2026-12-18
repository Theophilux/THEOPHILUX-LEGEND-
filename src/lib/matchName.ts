/**
 * Normalizes a player name or typed guess:
 * lowercase, trim, remove diacritics/accents, strip punctuation.
 */
export function normalizePlayerText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Counts alphabetic/numeric letters in a player's name (excluding spaces & punctuation).
 */
export function getPlayerLetterCount(fullName: string): number {
  const cleaned = normalizePlayerText(fullName).replace(/\s+/g, '');
  return cleaned.length;
}

/**
 * Typed answer matching:
 * Correct if normalized guess equals:
 * - the full name, OR
 * - the last name, OR
 * - any name part with 4+ letters.
 */
export function isFootballerNameMatch(guess: string, fullName: string): boolean {
  const cleanGuess = normalizePlayerText(guess);
  const cleanFull = normalizePlayerText(fullName);

  if (!cleanGuess || !cleanFull) return false;
  if (cleanGuess === cleanFull) return true;

  const parts = cleanFull.split(' ').filter(Boolean);
  if (parts.length === 0) return false;

  const lastName = parts[parts.length - 1];
  if (cleanGuess === lastName) return true;

  return parts.some((part) => part.length >= 4 && cleanGuess === part);
}

const CLUB_ALIASES: Record<string, string[]> = {
  'manchester city': ['man city', 'mcfc', 'city'],
  'manchester united': ['man utd', 'man united', 'mufc', 'united'],
  'fc barcelona': ['barca', 'barcelona', 'fcb'],
  'real madrid': ['real', 'madrid'],
  'atletico madrid': ['atletico', 'atleti'],
  'bayern munich': ['bayern', 'fcb'],
  'borussia dortmund': ['dortmund', 'bvb'],
  'borussia mgladbach': ['gladbach', 'monchengladbach', 'bmg'],
  'paris saint germain': ['psg', 'paris', 'paris sg'],
  'inter milan': ['inter', 'internazionale'],
  'ac milan': ['milan'],
  'tottenham hotspur': ['tottenham', 'spurs'],
  'wolverhampton': ['wolves'],
  'nottingham forest': ['forest', 'nottingham'],
  'newcastle united': ['newcastle'],
  'west ham united': ['west ham'],
  'bayer leverkusen': ['leverkusen'],
  'rb leipzig': ['leipzig'],
  'eintracht frankfurt': ['frankfurt'],
  'vfb stuttgart': ['stuttgart'],
  'olympique marseille': ['marseille', 'om'],
  'olympique lyonnais': ['lyon', 'ol'],
  'lille osc': ['lille', 'losc'],
  'as monaco': ['monaco'],
  'as roma': ['roma'],
  'ss lazio': ['lazio'],
  'athletic club': ['athletic bilbao', 'bilbao'],
};

/**
 * Matches typed club names (full name, major word 4+ letters, or common aliases).
 */
export function isClubNameMatch(guess: string, clubName: string): boolean {
  const cleanGuess = normalizePlayerText(guess);
  const cleanClub = normalizePlayerText(clubName);

  if (!cleanGuess || !cleanClub) return false;
  if (cleanGuess === cleanClub) return true;

  const aliases = CLUB_ALIASES[cleanClub];
  if (aliases && aliases.includes(cleanGuess)) return true;

  const parts = cleanClub.split(' ').filter((p) => p !== 'fc' && p !== 'as' && p !== 'ac' && p !== 'rc' && p !== 'sc' && p !== 'ogc' && p !== 'vfb' && p !== 'vfl' && p !== 'tsg' && p !== 'rb' && p !== 'aj');
  if (parts.some((part) => part.length >= 4 && cleanGuess === part)) {
    return true;
  }

  return false;
}

const POSITION_SYNONYMS: Record<string, string[]> = {
  CF: ['cf', 'striker', 'center forward', 'centre forward', 'forward'],
  SS: ['ss', 'second striker', 'shadow striker', 'support striker'],
  LWF: ['lwf', 'lw', 'left wing', 'left winger', 'left wing forward'],
  RWF: ['rwf', 'rw', 'right wing', 'right winger', 'right wing forward'],
  AMF: ['amf', 'cam', 'attacking midfielder', 'attacking mid', 'number 10', 'no 10'],
  LMF: ['lmf', 'lm', 'left midfielder', 'left mid'],
  RMF: ['rmf', 'rm', 'right midfielder', 'right mid'],
  CMF: ['cmf', 'cm', 'central midfielder', 'center midfielder', 'midfielder'],
  DMF: ['dmf', 'cdm', 'dm', 'defensive midfielder', 'holding midfielder', 'anchor'],
  CB: ['cb', 'center back', 'centre back', 'defender'],
  LB: ['lb', 'left back', 'left fullback', 'left full back'],
  RB: ['rb', 'right back', 'right fullback', 'right full back'],
  GK: ['gk', 'goalkeeper', 'keeper', 'goalie'],
};

/**
 * Matches typed football position code (e.g. "CF", "AMF") or full name (e.g. "Striker", "Goalkeeper").
 */
export function isPositionMatch(guess: string, positionCode: string): boolean {
  const cleanGuess = normalizePlayerText(guess);
  const code = positionCode.trim().toUpperCase();
  if (!cleanGuess || !code) return false;

  if (cleanGuess === code.toLowerCase()) return true;
  const synonyms = POSITION_SYNONYMS[code] ?? [];
  return synonyms.includes(cleanGuess);
}
