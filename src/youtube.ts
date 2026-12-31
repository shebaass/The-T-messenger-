const YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts a validated 11-character YouTube video ID from standard watch,
 * youtu.be, shorts, live, embed, music.youtube.com URLs, or a raw 11-char ID.
 */
export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YT_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\.|^m\./i, '').toLowerCase();

  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YT_ID_REGEX.test(id) ? id : null;
  }

  if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YT_ID_REGEX.test(vParam)) {
      return vParam;
    }
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' ||
        segments[0] === 'shorts' ||
        segments[0] === 'live' ||
        segments[0] === 'v')
    ) {
      const id = segments[1];
      return YT_ID_REGEX.test(id) ? id : null;
    }
  }

  return null;
}

/**
 * Finds all unique YouTube video IDs linked inside a chat message text.
 */
export function extractYouTubeIdsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\/[^\s<>"')]+/gi);
  if (!matches) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,!?;:]+$/, '');
    const id = extractYouTubeId(cleaned);
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
      if (ids.length >= 2) break;
    }
  }
  return ids;
}

export function getYouTubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function getYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function getYouTubeEmbedUrl(videoId: string, autoplay = true): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1${
    autoplay ? '&autoplay=1' : ''
  }`;
}

export interface YouTubeMeta {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
}

const metaCache = new Map<string, YouTubeMeta>();

export async function fetchYouTubeMeta(videoId: string): Promise<YouTubeMeta> {
  const cached = metaCache.get(videoId);
  if (cached) return cached;

  const fallback: YouTubeMeta = {
    videoId,
    title: `YouTube Video (${videoId})`,
    author: 'YouTube',
    thumbnail: getYouTubeThumbnail(videoId),
  };

  try {
    const res = await fetch(`/api/youtube/oembed?videoId=${encodeURIComponent(videoId)}`);
    if (!res.ok) return fallback;
    const data = (await res.json()) as Partial<YouTubeMeta>;
    const resolved: YouTubeMeta = {
      videoId,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : fallback.title,
      author: typeof data.author === 'string' && data.author.trim() ? data.author.trim() : fallback.author,
      thumbnail:
        typeof data.thumbnail === 'string' && data.thumbnail.startsWith('https://')
          ? data.thumbnail
          : fallback.thumbnail,
    };
    metaCache.set(videoId, resolved);
    return resolved;
  } catch {
    return fallback;
  }
}
