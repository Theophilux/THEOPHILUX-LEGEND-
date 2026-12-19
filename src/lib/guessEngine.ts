import { shuffleArray } from './csvPlayers';
import type { GuessCategoryId, GuessItem } from './guessData';

export interface ResolvedGuessItem extends GuessItem {
  imageUrl: string;
}

export interface DeckBuildProgress {
  resolved: number;
  target: number;
  checked: number;
}

const IMAGE_CACHE_KEY = 'guess_arena_img_cache_v2';
const LEGACY_IMAGE_CACHE_KEY = 'guess_arena_img_cache_v1';
const PERSONAL_BEST_KEY = 'guess_arena_best_v1';
const RESOLVE_CONCURRENCY = 6;
const WIKI_BATCH_SIZE = 25;
const IMAGE_TIMEOUT_MS = 8000;
const MAX_RECENT_GLOBAL = 1000;
const MAX_SEEN_PER_CAT = 1000;
const SEEN_CAT_PREFIX = 'guess_arena_seen_v2_';
const GLOBAL_SEEN_KEY = 'guess_arena_global_seen_v2';

// Cached anti-repeat history backed by localStorage (up to 1,000 IDs FIFO)
const sessionUsedByUserCat = new Map<string, string[]>();
let recentGlobalIdsCache: string[] | null = null;

function readGlobalRecentIds(): string[] {
  if (recentGlobalIdsCache) return recentGlobalIdsCache;
  try {
    const raw = localStorage.getItem(GLOBAL_SEEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) {
      recentGlobalIdsCache = parsed.filter((x): x is string => typeof x === 'string').slice(-MAX_RECENT_GLOBAL);
      return recentGlobalIdsCache;
    }
  } catch {
    // ignore storage errors
  }
  recentGlobalIdsCache = [];
  return recentGlobalIdsCache;
}

function saveGlobalRecentIds(ids: string[]): void {
  const trimmed = ids.slice(-MAX_RECENT_GLOBAL);
  recentGlobalIdsCache = trimmed;
  try {
    localStorage.setItem(GLOBAL_SEEN_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

/**
 * Cryptographically secure Fisher-Yates shuffle so different accounts and sessions
 * never share predictable sequences.
 */
export function secureShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  const len = copy.length;
  if (len <= 1) return copy;

  const hasCrypto =
    typeof globalThis !== 'undefined' &&
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function';

  if (hasCrypto) {
    const rand = new Uint32Array(len);
    globalThis.crypto.getRandomValues(rand);
    for (let i = len - 1; i > 0; i -= 1) {
      const j = rand[i] % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  return shuffleArray(copy);
}

/**
 * Deterministic shuffle driven by a tournament round seed so every player
 * competing in the same knockout round gets the exact same items fairly.
 */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  const copy = [...items];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const nextRand = () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function recordGlobalRecent(id: string): void {
  const list = readGlobalRecentIds();
  const existingIdx = list.indexOf(id);
  if (existingIdx !== -1) list.splice(existingIdx, 1);
  list.push(id);
  saveGlobalRecentIds(list);
}

// ---------- localStorage: Image cache & Personal Bests ONLY ----------

let memoryImageCache: Record<string, string> | null = null;

function readImageCache(): Record<string, string> {
  if (memoryImageCache) return memoryImageCache;
  try {
    // Clear legacy v1 cache that stored broken /800px- Wikimedia URLs
    localStorage.removeItem(LEGACY_IMAGE_CACHE_KEY);
    const raw = localStorage.getItem(IMAGE_CACHE_KEY);
    if (!raw) {
      memoryImageCache = {};
      return memoryImageCache;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'string' && v && v !== '__MISS__' && !/\/800px-/i.test(v)) {
          cleaned[k] = v;
        }
      }
      memoryImageCache = cleaned;
      return memoryImageCache;
    }
  } catch {
    // ignore storage read errors
  }
  memoryImageCache = {};
  return memoryImageCache;
}

function writeImageCache(cache: Record<string, string>): void {
  try {
    const entries = Object.entries(cache);
    const trimmed =
      entries.length > 900 ? Object.fromEntries(entries.slice(entries.length - 900)) : cache;
    memoryImageCache = trimmed;
    localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

export function getPersonalBests(): Partial<Record<GuessCategoryId, number>> {
  try {
    const raw = localStorage.getItem(PERSONAL_BEST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Partial<Record<GuessCategoryId, number>>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function savePersonalBest(categoryId: GuessCategoryId, score: number): boolean {
  const bests = getPersonalBests();
  const prev = Number(bests[categoryId] ?? 0);
  if (score <= prev) return false;
  const next = { ...bests, [categoryId]: score };
  try {
    localStorage.setItem(PERSONAL_BEST_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return true;
}

// ---------- Image resolution ----------

interface WikiSummaryResponse {
  type?: string;
  title?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string; width?: number; height?: number };
  originalimage?: { source?: string; width?: number; height?: number };
}

interface MediaWikiPage {
  title?: string;
  missing?: boolean;
  description?: string;
  pageprops?: { disambiguation?: string };
  thumbnail?: { source?: string; width?: number; height?: number };
  original?: { source?: string; width?: number; height?: number };
}

interface MediaWikiBatchResponse {
  query?: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    pages?: MediaWikiPage[];
  };
}

/**
 * Builds deduplicated Wikimedia candidate URLs using ONLY widths actually returned
 * by Wikipedia (never arbitrary /800px- rewrites, which Wikimedia rejects with HTTP 400).
 */
function buildWikimediaCandidateUrls(
  thumbnail?: { source?: string; width?: number },
  original?: { source?: string; width?: number }
): string[] {
  const candidates: string[] = [];
  const thumbSrc = thumbnail?.source?.trim();
  const origSrc = original?.source?.trim();
  const origW = original?.width ?? 0;

  if (thumbSrc) candidates.push(thumbSrc);
  if (origSrc && origW > 0 && origW <= 2400 && !candidates.includes(origSrc)) {
    candidates.push(origSrc);
  }
  // If original was > 2400 and no thumbnail was given, still keep it as last-resort fallback
  if (candidates.length === 0 && origSrc) {
    candidates.push(origSrc);
  }
  return candidates;
}

async function fetchWikiSummary(title: string): Promise<WikiSummaryResponse | null> {
  const encoded = encodeURIComponent(title.trim().replace(/ /g, '_'));
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 7000) : null;
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as WikiSummaryResponse;
    if (!data || data.type === 'disambiguation') return null;
    const desc = (data.description || '').toLowerCase();
    const ext = (data.extract || '').toLowerCase();
    if (desc.includes('may refer to') || ext.startsWith(`${title.toLowerCase()} may refer to`)) {
      return null;
    }
    return data;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchWikiBatch(
  titles: string[],
  preferLogo: boolean
): Promise<Map<string, MediaWikiPage>> {
  const result = new Map<string, MediaWikiPage>();
  const uniqueTitles = Array.from(new Set(titles.map((t) => t.trim()).filter(Boolean)));
  if (uniqueTitles.length === 0) return result;

  const license = preferLogo ? 'any' : 'free';
  for (let i = 0; i < uniqueTitles.length; i += WIKI_BATCH_SIZE) {
    const chunk = uniqueTitles.slice(i, i + WIKI_BATCH_SIZE);
    const params = new URLSearchParams({
      action: 'query',
      origin: '*',
      format: 'json',
      formatversion: '2',
      redirects: '1',
      prop: 'pageimages|description|pageprops',
      ppprop: 'disambiguation',
      piprop: 'thumbnail|original',
      pilicense: license,
      pithumbsize: '500',
      titles: chunk.join('|'),
    });

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: controller?.signal,
      });
      if (!res.ok) continue;
      const data = (await res.json()) as MediaWikiBatchResponse;
      const query = data?.query;
      if (!query?.pages) continue;

      const normMap = new Map<string, string>();
      for (const n of query.normalized ?? []) normMap.set(n.from, n.to);
      const redirMap = new Map<string, string>();
      for (const r of query.redirects ?? []) redirMap.set(r.from, r.to);
      const pageByTitle = new Map<string, MediaWikiPage>();
      for (const page of query.pages) {
        if (page.title) pageByTitle.set(page.title, page);
      }

      for (const inputTitle of chunk) {
        let resolved = inputTitle;
        if (normMap.has(resolved)) resolved = normMap.get(resolved) as string;
        if (redirMap.has(resolved)) resolved = redirMap.get(resolved) as string;
        const page = pageByTitle.get(resolved) ?? pageByTitle.get(inputTitle);
        if (page && !page.missing && page.pageprops?.disambiguation === undefined) {
          result.set(inputTitle, page);
        }
      }
    } catch {
      // swallow batch errors; items fall back to REST summary if needed
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return result;
}

function looksLikeFootballerText(text: string): boolean {
  const combined = text.toLowerCase();
  return (
    combined.includes('football') ||
    combined.includes('soccer') ||
    combined.includes('goalkeeper') ||
    combined.includes('midfielder') ||
    combined.includes('striker') ||
    combined.includes('defender') ||
    combined.includes('winger')
  );
}

/**
 * Resolves candidate image URLs for a whole shortlist in batched MediaWiki requests
 * so Wikipedia never rate-limits (HTTP 429) and club/brand logos include fair-use SVGs.
 */
async function resolveShortlistWikiCandidates(
  items: GuessItem[],
  preferLogo: boolean
): Promise<Map<string, string[]>> {
  const cache = readImageCache();
  const candidatesMap = new Map<string, string[]>();

  const uncachedWiki = items.filter(
    (item) => item.source === 'wikipedia' && !cache[item.id]
  );
  if (uncachedWiki.length === 0) return candidatesMap;

  const baseTitles = uncachedWiki.map((item) => item.wikiTitle || item.answer);
  const batchPages = await fetchWikiBatch(baseTitles, preferLogo);

  const footballerRetryItems: GuessItem[] = [];
  for (const item of uncachedWiki) {
    const title = item.wikiTitle || item.answer;
    const page = batchPages.get(title);
    if (!page) {
      if (item.isFootballer) footballerRetryItems.push(item);
      continue;
    }

    if (item.isFootballer && !looksLikeFootballerText(page.description || '')) {
      footballerRetryItems.push(item);
      continue;
    }

    const urls = buildWikimediaCandidateUrls(page.thumbnail, page.original);
    if (urls.length > 0) {
      candidatesMap.set(item.id, urls);
    }
  }

  if (footballerRetryItems.length > 0) {
    const retryTitles = footballerRetryItems.map((i) => `${i.answer} (footballer)`);
    const retryPages = await fetchWikiBatch(retryTitles, false);
    for (const item of footballerRetryItems) {
      const retryTitle = `${item.answer} (footballer)`;
      const page = retryPages.get(retryTitle);
      if (page && looksLikeFootballerText(page.description || '')) {
        const urls = buildWikimediaCandidateUrls(page.thumbnail, page.original);
        if (urls.length > 0) {
          candidatesMap.set(item.id, urls);
        }
      }
    }
  }

  return candidatesMap;
}

async function resolveItemImageCandidates(
  item: GuessItem,
  prefetched: Map<string, string[]>
): Promise<string[]> {
  if (item.source === 'flag' && item.iso2) {
    return [`https://flagcdn.com/w640/${item.iso2.toLowerCase()}.png`];
  }
  if (item.source === 'simpleicon' && item.slug) {
    return [`https://cdn.simpleicons.org/${item.slug.toLowerCase()}`];
  }

  const cache = readImageCache();
  const cached = cache[item.id];
  if (cached && cached !== '__MISS__' && !/\/800px-/i.test(cached)) {
    return [cached];
  }

  const batchHits = prefetched.get(item.id);
  if (batchHits && batchHits.length > 0) {
    return batchHits;
  }

  // Individual REST fallback only if batch missed this item (e.g. non-English title quirk)
  const baseTitle = item.wikiTitle || item.answer;
  let summary = await fetchWikiSummary(baseTitle);

  if (item.isFootballer) {
    const baseText = `${summary?.description || ''} ${summary?.extract || ''}`;
    if (!summary || !looksLikeFootballerText(baseText)) {
      const retrySummary = await fetchWikiSummary(`${item.answer} (footballer)`);
      const retryText = `${retrySummary?.description || ''} ${retrySummary?.extract || ''}`;
      summary = retrySummary && looksLikeFootballerText(retryText) ? retrySummary : null;
    }
  }

  if (!summary) return [];
  return buildWikimediaCandidateUrls(summary.thumbnail, summary.originalimage);
}

export function preloadImage(url: string, timeoutMs = IMAGE_TIMEOUT_MS): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.src = url;
  });
}

function getPersistedUsedList(userKey: string, categoryId: string): string[] {
  const mapKey = `${userKey || 'anon'}:${categoryId}`;
  const existing = sessionUsedByUserCat.get(mapKey);
  if (existing) return existing;
  try {
    const raw = localStorage.getItem(`${SEEN_CAT_PREFIX}${mapKey}`);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter((x): x is string => typeof x === 'string').slice(-MAX_SEEN_PER_CAT);
      sessionUsedByUserCat.set(mapKey, cleaned);
      return cleaned;
    }
  } catch {
    // ignore storage errors
  }
  const empty: string[] = [];
  sessionUsedByUserCat.set(mapKey, empty);
  return empty;
}

function savePersistedUsedList(userKey: string, categoryId: string, list: string[]): void {
  const mapKey = `${userKey || 'anon'}:${categoryId}`;
  const trimmed = list.slice(-MAX_SEEN_PER_CAT);
  sessionUsedByUserCat.set(mapKey, trimmed);
  try {
    localStorage.setItem(`${SEEN_CAT_PREFIX}${mapKey}`, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

/**
 * Resolves and preloads `targetCount` verified images with concurrency = 6.
 * Uses persistent FIFO anti-repeat memory (up to 1,000 IDs) + cryptographically
 * secure shuffling before & after resolving so questions feel fresh for ages.
 */
export async function buildVerifiedRoundDeck(
  categoryId: GuessCategoryId,
  pool: GuessItem[],
  targetCount: number,
  onProgress?: (progress: DeckBuildProgress) => void,
  userKey = 'anon',
  options?: { preferLogo?: boolean }
): Promise<ResolvedGuessItem[]> {
  const usedList = getPersistedUsedList(userKey, categoryId);
  const usedSet = new Set(usedList);
  const recentSet = new Set(readGlobalRecentIds());

  // Prefer items unused by this account AND not recently shown across categories
  const freshGlobal = secureShuffle(
    pool.filter((item) => !usedSet.has(item.id) && !recentSet.has(item.id))
  );
  const freshUser = secureShuffle(
    pool.filter((item) => !usedSet.has(item.id) && recentSet.has(item.id))
  );

  let candidates: GuessItem[];
  if (freshGlobal.length + freshUser.length >= Math.min(targetCount, pool.length)) {
    candidates = [...freshGlobal, ...freshUser];
  } else {
    // Pool exhausted — keep the oldest items first so even after cycling it takes longest to repeat
    const recencyRank = new Map<string, number>();
    usedList.forEach((id, i) => recencyRank.set(id, i));
    const oldestFirst = [...pool].sort(
      (a, b) => (recencyRank.get(a.id) ?? -1) - (recencyRank.get(b.id) ?? -1)
    );
    const oldestWindow = oldestFirst.slice(0, Math.max(targetCount * 3, Math.ceil(pool.length / 2)));
    candidates = [
      ...secureShuffle(oldestWindow),
      ...secureShuffle(oldestFirst.slice(oldestWindow.length)),
    ];
  }

  // Widen candidate pool across the full shuffled roster
  const maxCandidates = Math.min(candidates.length, Math.max(targetCount * 3, 45));
  const shortlist = candidates.slice(0, maxCandidates);
  const effectiveTarget = Math.min(targetCount, shortlist.length);
  const preferLogo = Boolean(options?.preferLogo);

  // Batch-resolve Wikipedia candidates upfront to eliminate 429 rate limits
  const prefetchedWiki = await resolveShortlistWikiCandidates(shortlist, preferLogo);
  const cache = readImageCache();

  const verified: ResolvedGuessItem[] = [];
  const seenAnswers = new Set<string>();
  let cursor = 0;
  let checked = 0;

  const worker = async () => {
    while (cursor < shortlist.length && verified.length < effectiveTarget) {
      const idx = cursor;
      cursor += 1;
      const item = shortlist[idx];
      if (!item) continue;

      const candidateUrls = await resolveItemImageCandidates(item, prefetchedWiki);
      checked += 1;

      if (candidateUrls.length === 0) {
        onProgress?.({ resolved: verified.length, target: effectiveTarget, checked });
        continue;
      }

      let workingUrl: string | null = null;
      for (const candidateUrl of candidateUrls) {
        const ok = await preloadImage(candidateUrl);
        if (ok) {
          workingUrl = candidateUrl;
          break;
        }
      }

      if (workingUrl && verified.length < effectiveTarget) {
        // Cache ONLY verified working Wikipedia URLs
        if (item.source === 'wikipedia' && cache[item.id] !== workingUrl) {
          cache[item.id] = workingUrl;
          writeImageCache(cache);
        }
        const answerKey = normalizeText(item.answer);
        if (!seenAnswers.has(answerKey)) {
          seenAnswers.add(answerKey);
          const pos = usedList.indexOf(item.id);
          if (pos !== -1) usedList.splice(pos, 1);
          usedList.push(item.id);
          usedSet.add(item.id);
          recordGlobalRecent(item.id);
          verified.push({ ...item, imageUrl: workingUrl });
        }
      }

      onProgress?.({ resolved: verified.length, target: effectiveTarget, checked });
    }
  };

  const workers = Array.from({ length: Math.min(RESOLVE_CONCURRENCY, shortlist.length) }, () =>
    worker()
  );
  await Promise.all(workers);

  savePersistedUsedList(userKey, categoryId, usedList);

  // Critical anti-hint step: shuffle verified items again so fast cached URLs
  // don't always appear at the beginning of a round!
  return secureShuffle(verified.slice(0, targetCount));
}

// ---------- Choices, Answer Matching, Hints & Scoring ----------

function isAmbiguousDistractor(aNorm: string, bNorm: string): boolean {
  if (aNorm === bNorm) return true;
  if (Math.min(aNorm.length, bNorm.length) >= 5 && (aNorm.includes(bNorm) || bNorm.includes(aNorm))) {
    return true;
  }
  return false;
}

export interface BuildChoicesOptions {
  /** Deterministic seed for fair multiplayer Super Tournament option ordering */
  seed?: string;
  /** Optional cross-category fallback pool (used when same-gender pool has < 3 distractors) */
  fallbackPool?: GuessItem[];
}

export function buildEasyChoices(
  target: GuessItem,
  pool: GuessItem[],
  options?: BuildChoicesOptions
): string[] {
  const shuffleFn = <T,>(arr: T[]): T[] =>
    options?.seed ? seededShuffle(arr, options.seed) : secureShuffle(arr);

  const targetNorm = normalizeText(target.answer);
  const pickFrom = (source: GuessItem[]) =>
    shuffleFn(
      source.filter((item) => {
        const norm = normalizeText(item.answer);
        return norm && !isAmbiguousDistractor(targetNorm, norm);
      })
    );

  // Strict gender/group matching so e.g. a woman's photo NEVER gets 3 men distractors!
  const sameGenderInPool = target.gender
    ? pool.filter((item) => item.gender === target.gender)
    : pool;
  const sameGenderInFallback =
    target.gender && options?.fallbackPool
      ? options.fallbackPool.filter((item) => item.gender === target.gender)
      : [];

  // Prefer same gender in same category first, then same gender from fallback,
  // and only as a last resort fill from same category (if group/untagged has < 3 entries).
  const orderedCandidates = [
    ...pickFrom(sameGenderInPool),
    ...pickFrom(sameGenderInFallback),
    ...pickFrom(pool),
  ];

  const choices: string[] = [target.answer];
  const seen: string[] = [targetNorm];

  for (const item of orderedCandidates) {
    if (choices.length >= 4) break;
    const norm = normalizeText(item.answer);
    if (!seen.some((existing) => isAmbiguousDistractor(existing, norm))) {
      seen.push(norm);
      choices.push(item.answer);
    }
  }

  return options?.seed ? seededShuffle(choices, `${options.seed}-order`) : secureShuffle(choices);
}

export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
  }
  return prev[n];
}

function isFuzzyEqual(guess: string, target: string): boolean {
  if (!guess || !target) return false;
  if (guess === target) return true;
  if (Math.min(guess.length, target.length) <= 3) return false;
  const maxDist = target.length >= 7 ? 2 : 1;
  return levenshtein(guess, target) <= maxDist;
}

/**
 * Matches typed guesses against answer, aliases, accents, small typos,
 * and surname alone for people.
 */
export function isGuessMatch(rawGuess: string, item: GuessItem): boolean {
  const guess = normalizeText(rawGuess);
  if (!guess) return false;

  const candidates = [item.answer, ...(item.aliases ?? [])];
  for (const cand of candidates) {
    const clean = normalizeText(cand);
    if (!clean) continue;
    if (isFuzzyEqual(guess, clean)) return true;

    if (item.isPerson) {
      const parts = clean.split(' ').filter(Boolean);
      if (parts.length >= 2) {
        const surname = parts[parts.length - 1];
        if (surname.length >= 3 && isFuzzyEqual(guess, surname)) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Hint 2 formatter: first letter of each word + underscores + total letter count.
 * Example: "Mohamed Salah" -> "M______ S____ · 12 letters"
 */
export function formatLetterHint(answer: string): string {
  const words = answer
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let letterCount = 0;
  const maskedWords = words.map((word) => {
    const cleanWord = word
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '');
    if (!cleanWord) return word;
    letterCount += cleanWord.length;
    if (cleanWord.length === 1) return cleanWord.toUpperCase();
    return `${cleanWord[0].toUpperCase()}${'_'.repeat(cleanWord.length - 1)}`;
  });

  return `${maskedWords.join(' ')} · ${letterCount} ${letterCount === 1 ? 'letter' : 'letters'}`;
}

export function calculateRoundPoints(params: {
  mode: 'easy' | 'hard';
  timeLeft: number;
  totalTime: number;
  nextStreak: number;
  hintsUsed: number;
}): number {
  const base = params.mode === 'hard' ? 200 : 100;
  const maxSpeed = params.mode === 'hard' ? 100 : 50;
  const ratio = Math.max(0, Math.min(1, params.totalTime > 0 ? params.timeLeft / params.totalTime : 0));
  const speedBonus = Math.round(maxSpeed * ratio);
  const streakBonus = params.nextStreak >= 3 ? 25 : 0;
  const hintPenalty = params.hintsUsed * 25;
  return Math.max(20, base + speedBonus + streakBonus - hintPenalty);
}

/**
 * Builds a deterministic verified deck for a multiplayer Super Tournament round
 * so every competitor gets the same category questions in the exact same order.
 */
export async function buildSeededRoundDeck(
  pool: GuessItem[],
  seed: string,
  targetCount: number,
  options?: { preferLogo?: boolean }
): Promise<ResolvedGuessItem[]> {
  const ordered = seededShuffle(pool, seed);
  const shortlist = ordered.slice(0, Math.min(ordered.length, Math.max(targetCount * 2, 24)));
  const preferLogo = Boolean(options?.preferLogo);

  const prefetchedWiki = await resolveShortlistWikiCandidates(shortlist, preferLogo);
  const cache = readImageCache();
  const resolved: ResolvedGuessItem[] = [];

  for (const item of shortlist) {
    if (resolved.length >= targetCount) break;
    const candidateUrls = await resolveItemImageCandidates(item, prefetchedWiki);
    for (const candidateUrl of candidateUrls) {
      const ok = await preloadImage(candidateUrl);
      if (ok) {
        if (item.source === 'wikipedia' && cache[item.id] !== candidateUrl) {
          cache[item.id] = candidateUrl;
          writeImageCache(cache);
        }
        resolved.push({ ...item, imageUrl: candidateUrl });
        break;
      }
    }
  }

  return resolved;
}
