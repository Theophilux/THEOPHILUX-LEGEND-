import type { GamePromptItem } from './types';

export interface ShengEntry {
  no: number;
  word: string;
  meaning: string;
}

export const CSV_SHENG_PATH = '/assets/aistudio/sheng_words_and_meanings_1000_a3993763.csv';

let cachedEntries: ShengEntry[] | null = null;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function loadCsvShengEntries(forceReload = false): Promise<ShengEntry[]> {
  if (cachedEntries && !forceReload) {
    return cachedEntries;
  }

  const fallbackEntries: ShengEntry[] = [
    { no: 1, word: 'Sheng', meaning: 'Kenyan urban slang' },
    { no: 2, word: 'Niaje', meaning: 'How are you / Hello' },
    { no: 3, word: 'Vipi', meaning: 'How is it / Hi' },
    { no: 4, word: 'Msee', meaning: 'Guy / Friend / Person' },
    { no: 5, word: 'Matza', meaning: 'Matatu / Bus' },
    { no: 6, word: 'Rada', meaning: 'What is up / Situation' },
    { no: 7, word: 'Chipo', meaning: 'Chips / French fries' },
    { no: 8, word: 'Chochoro', meaning: 'Alleyway / Backstreet' },
    { no: 9, word: 'Majuu', meaning: 'Abroad / Overseas' },
    { no: 10, word: 'Doh', meaning: 'Money / Cash' },
    { no: 11, word: 'Form', meaning: 'Plan / What is happening' },
    { no: 12, word: 'Buda', meaning: 'Old man / Father / Friend' },
    { no: 13, word: 'Yule', meaning: 'That one' },
    { no: 14, word: 'Gachora', meaning: 'Informant / Snoop' },
    { no: 15, word: 'Takataka', meaning: 'Rubbish / Trash' },
    { no: 16, word: 'Nduthi', meaning: 'Motorcycle taxi / Boda boda' },
    { no: 17, word: 'Sato', meaning: 'Saturday' },
    { no: 18, word: 'Wasee', meaning: 'Guys / People' },
    { no: 19, word: 'Kwani', meaning: 'Why / Is it that' },
    { no: 20, word: 'Kubaff', meaning: 'Foolish / Idiot' },
    { no: 21, word: 'Gari', meaning: 'Car' },
    { no: 22, word: 'Kula', meaning: 'Eat' },
    { no: 23, word: 'Mnyama', meaning: 'Beast / Pro' },
    { no: 24, word: 'Fegi', meaning: 'Cigarette' },
    { no: 25, word: 'Patanisho', meaning: 'Reconciliation' },
    { no: 26, word: 'Kuom', meaning: 'To drink alcohol' },
    { no: 27, word: 'Mangoma', meaning: 'Music tracks / Songs' },
    { no: 28, word: 'Kachumbari', meaning: 'Tomato and onion salad' },
    { no: 29, word: 'Kapiiru', meaning: 'Commoner / Ordinary person' },
    { no: 30, word: 'Inama', meaning: 'Bend down / Dance style' },
  ];

  try {
    const res = await fetch(CSV_SHENG_PATH, { cache: 'no-cache' });
    if (!res.ok) {
      cachedEntries = fallbackEntries;
      return fallbackEntries;
    }

    const rawText = await res.text();
    const cleanText = rawText.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) {
      cachedEntries = fallbackEntries;
      return fallbackEntries;
    }

    const entries: ShengEntry[] = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 3) continue;

      const no = Number(cols[0]) || i;
      const word = cols[1];
      const meaning = cols[2];
      if (!word || !meaning) continue;

      entries.push({ no, word, meaning });
    }

    cachedEntries = entries.length > 0 ? entries : fallbackEntries;
    return cachedEntries;
  } catch {
    cachedEntries = fallbackEntries;
    return fallbackEntries;
  }
}

/**
 * Picks 3 distinct wrong English meanings for a Sheng word from the pool.
 */
export function buildShengDistractors(
  target: ShengEntry,
  allEntries: ShengEntry[]
): string[] {
  const usedMeanings = new Set<string>([target.meaning.trim().toLowerCase()]);
  const distractors: string[] = [];

  // Sample random indices first to avoid shuffling all 1,000 entries for every item
  const total = allEntries.length;
  const maxAttempts = Math.min(total * 2, 120);

  for (let attempt = 0; attempt < maxAttempts && distractors.length < 3; attempt += 1) {
    const candidate = allEntries[Math.floor(Math.random() * total)];
    const key = candidate.meaning.trim().toLowerCase();
    if (!usedMeanings.has(key)) {
      usedMeanings.add(key);
      distractors.push(candidate.meaning);
    }
  }

  if (distractors.length < 3) {
    for (const candidate of shuffle(allEntries)) {
      if (distractors.length >= 3) break;
      const key = candidate.meaning.trim().toLowerCase();
      if (!usedMeanings.has(key)) {
        usedMeanings.add(key);
        distractors.push(candidate.meaning);
      }
    }
  }

  return shuffle([target.meaning, ...distractors]);
}

export function csvEntriesToGamePrompts(
  entries: ShengEntry[],
  gameId: string
): GamePromptItem[] {
  return entries.map((entry) => ({
    id: `csv-sheng-${entry.no}`,
    game_id: gameId || 'sheng-csv',
    kind: 'sheng',
    prompt: entry.word,
    options: [entry.meaning], // Full 4 options are generated freshly per round via buildShengDistractors
    answer: entry.meaning,
  }));
}
