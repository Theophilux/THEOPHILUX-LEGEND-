export type SocialEmbedPlatform = 'instagram' | 'tiktok';

export interface ParsedSocialEmbed {
  platform: SocialEmbedPlatform;
  id: string;
  embedUrl: string;
  sourceUrl: string;
  label: string;
}

export interface CuratedSocialReelItem {
  id: string;
  title: string;
  platform: SocialEmbedPlatform;
  url: string;
  durationNote?: string;
}

export const CURATED_SOCIAL_REELS: CuratedSocialReelItem[] = [
  {
    id: 'ig-DhET4YfpE4P',
    title: 'TSA beagle celebrates a tiny banana',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhET4YfpE4P',
  },
  {
    id: 'ig-DhEMmZPq44o',
    title: 'Gingerbread costume comedy',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhEMmZPq44o',
    durationNote: '7s',
  },
  {
    id: 'ig-DhDpH2hSKzX',
    title: 'Winter weather before-and-after comedy',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhDpH2hSKzX',
    durationNote: '10s',
  },
  {
    id: 'ig-DhDmcuSugLm',
    title: 'Office fitness product parody',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhDmcuSugLm',
    durationNote: '43s',
  },
  {
    id: 'ig-DhDZDasgnlq',
    title: 'Mom discovers hidden items',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhDZDasgnlq',
  },
  {
    id: 'ig-DhCwAuWTFbO',
    title: 'Choose your favourite drift car',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhCwAuWTFbO',
    durationNote: '8s',
  },
  {
    id: 'ig-DhCpAaII3Y8',
    title: 'Advice on turning 23',
    platform: 'instagram',
    url: 'https://www.instagram.com/p/DhCpAaII3Y8',
    durationNote: '32s',
  },
  {
    id: 'tt-7719693358213467405',
    title: 'Childhood entertainment: then vs now',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@northvalleygrp/video/7719693358213467405',
    durationNote: '26s',
  },
  {
    id: 'tt-7719315095070723359',
    title: 'Electricians dance to Mean Girls',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@victory.electrical/video/7719315095070723359',
    durationNote: '23s',
  },
];

export const SKIPPED_GENERIC_SOCIAL_ITEMS = [
  '1. Golfing near a wild hippo (homepage link only)',
  '2. Married guy at the office Christmas party (homepage link only)',
  '3. Three-week travel montage (profile link only: @monetmcmichael)',
  '4. Stand-up comedy about finances (profile link only: @intuitofficial)',
  '5. Ducklings finding their way out of a pool (profile link only: @pubity)',
];

/**
 * Parses a specific Instagram post/reel or TikTok video URL into its official embed player URL.
 * Returns null for generic homepages, profile URLs, or non-social URLs.
 */
export function parseSocialEmbed(rawUrl?: string | null): ParsedSocialEmbed | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');

    if (host === 'instagram.com') {
      const match = parsed.pathname.match(/^\/(p|reel|reels)\/([A-Za-z0-9_-]+)\/?/i);
      if (!match) return null;
      const type = match[1].toLowerCase() === 'p' ? 'p' : 'reel';
      const id = match[2];
      return {
        platform: 'instagram',
        id,
        embedUrl: `https://www.instagram.com/${type}/${id}/embed/`,
        sourceUrl: `https://www.instagram.com/${type}/${id}/`,
        label: 'Instagram',
      };
    }

    if (host === 'tiktok.com') {
      const match = parsed.pathname.match(/^\/@[^/]+\/video\/(\d+)/i);
      if (!match) return null;
      const id = match[1];
      return {
        platform: 'tiktok',
        id,
        embedUrl: `https://www.tiktok.com/embed/v2/${id}`,
        sourceUrl: trimmed.split('?')[0],
        label: 'TikTok',
      };
    }
  } catch {
    return null;
  }

  return null;
}

export function isSocialEmbedUrl(rawUrl?: string | null): boolean {
  return parseSocialEmbed(rawUrl) !== null;
}

export function formatEmbedCaption(title: string, embed: ParsedSocialEmbed): string {
  const cleanTitle = title.trim();
  return cleanTitle
    ? `${cleanTitle}\n\nSource: ${embed.label} (${embed.sourceUrl})`
    : `Shared from ${embed.label}\n${embed.sourceUrl}`;
}
