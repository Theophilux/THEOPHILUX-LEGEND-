export interface CsvFootballer {
  id: number;
  name: string;
  category: string;
  league: string;
  club: string;
  nationality: string;
  position: string;
  playingStyle: string;
  overallRating: number;
  status: 'Legend' | 'Active';
}

export const CSV_PLAYERS_PATH = '/assets/aistudio/top_5_leagues_1000_players_0bec8da4.csv';

export const POSITION_LABELS: Record<string, string> = {
  CF: 'Center Forward',
  SS: 'Second Striker',
  LWF: 'Left Wing Forward',
  RWF: 'Right Wing Forward',
  AMF: 'Attacking Midfielder',
  LMF: 'Left Midfielder',
  RMF: 'Right Midfielder',
  CMF: 'Central Midfielder',
  DMF: 'Defensive Midfielder',
  CB: 'Center Back',
  LB: 'Left Back',
  RB: 'Right Back',
  GK: 'Goalkeeper',
};

export const POSITION_GROUPS: Record<string, 'Attack' | 'Midfield' | 'Defense' | 'Goalkeeper'> = {
  CF: 'Attack',
  SS: 'Attack',
  LWF: 'Attack',
  RWF: 'Attack',
  AMF: 'Midfield',
  LMF: 'Midfield',
  RMF: 'Midfield',
  CMF: 'Midfield',
  DMF: 'Midfield',
  CB: 'Defense',
  LB: 'Defense',
  RB: 'Defense',
  GK: 'Goalkeeper',
};

export const ALL_POSITION_CODES = Object.keys(POSITION_LABELS);

let cachedPlayers: CsvFootballer[] | null = null;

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

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function loadCsvFootballers(forceReload = false): Promise<CsvFootballer[]> {
  if (cachedPlayers && !forceReload) {
    return cachedPlayers;
  }

  const res = await fetch(CSV_PLAYERS_PATH, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error("Couldn't load the player list right now.");
  }

  const rawText = await res.text();
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) {
    throw new Error('No players found in the CSV file.');
  }

  const players: CsvFootballer[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 10) continue;

    const id = Number(cols[0]);
    const name = cols[1];
    const category = cols[2];
    const league = cols[3];
    const club = cols[4];
    const nationality = cols[5];
    const position = cols[6];
    const playingStyle = cols[7];
    const overallRating = Number(cols[8]) || 80;
    const status = cols[9] === 'Legend' ? 'Legend' : 'Active';

    if (!name || !club || !position) continue;

    players.push({
      id: Number.isFinite(id) ? id : i,
      name,
      category,
      league,
      club,
      nationality,
      position,
      playingStyle,
      overallRating,
      status,
    });
  }

  if (players.length === 0) {
    throw new Error('No valid players found in the CSV file.');
  }

  cachedPlayers = players;
  return players;
}
