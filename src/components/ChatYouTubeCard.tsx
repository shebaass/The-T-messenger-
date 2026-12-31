import React, { useEffect, useState } from 'react';
import { ExternalLink, ListPlus, Play, Tv } from 'lucide-react';
import {
  fetchYouTubeMeta,
  getYouTubeEmbedUrl,
  getYouTubeThumbnail,
  getYouTubeWatchUrl,
  type YouTubeMeta,
} from '../youtube';

interface ChatYouTubeCardProps {
  videoId: string;
  onPlayInLounge: (meta: YouTubeMeta) => void;
  onQueueInLounge: (meta: YouTubeMeta) => void;
}

export const ChatYouTubeCard: React.FC<ChatYouTubeCardProps> = ({
  videoId,
  onPlayInLounge,
  onQueueInLounge,
}) => {
  const [meta, setMeta] = useState<YouTubeMeta>({
    videoId,
    title: 'Loading video details...',
    author: 'YouTube',
    thumbnail: getYouTubeThumbnail(videoId),
  });
  const [playingInline, setPlayingInline] = useState(false);

  useEffect(() => {
    let active = true;
    fetchYouTubeMeta(videoId).then((res) => {
      if (active) setMeta(res);
    });
    return () => {
      active = false;
    };
  }, [videoId]);

  return (
    <div className="mt-2 max-w-sm rounded-xl border border-[#C9A44C]/30 bg-[#14161B] overflow-hidden shadow-lg">
      {playingInline ? (
        <div className="aspect-video w-full bg-black">
          <iframe
            src={getYouTubeEmbedUrl(videoId, true)}
            title={meta.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPlayingInline(true)}
          className="group relative block w-full aspect-video bg-[#090A0D] overflow-hidden focus:outline-none"
          aria-label={`Play ${meta.title}`}
        >
          <img
            src={meta.thumbnail}
            alt={meta.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-center justify-center">
            <span className="w-12 h-12 rounded-full bg-[#14161B]/90 border border-[#D4AF37] text-[#E8C96D] flex items-center justify-center shadow-xl group-hover:bg-[#D4AF37] group-hover:text-[#111216] transition-colors">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
          </div>
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#0E0F12]/90 border border-[#C9A44C]/40 text-[10px] font-semibold text-[#E8C96D] inline-flex items-center gap-1">
            <Tv className="w-2.5 h-2.5" />
            YouTube
          </span>
        </button>
      )}

      <div className="p-3 space-y-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#F3EFE6] line-clamp-2 leading-snug">
            {meta.title}
          </div>
          <div className="text-[11px] text-[#A8A399] truncate mt-0.5">{meta.author}</div>
        </div>

        <div className="flex items-center gap-1.5 pt-1 border-t border-[#C9A44C]/12">
          <button
            type="button"
            onClick={() => onPlayInLounge(meta)}
            className="flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 text-[11px] font-semibold bg-[#D4AF37] hover:bg-[#E0BE5D] text-[#111216] rounded-md transition-colors whitespace-nowrap"
          >
            <Tv className="w-3 h-3" />
            Watch Together
          </button>
          <button
            type="button"
            onClick={() => onQueueInLounge(meta)}
            title="Add to room queue"
            className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium bg-[#1A1D24] hover:bg-[#232730] border border-[#C9A44C]/30 text-[#E8C96D] rounded-md whitespace-nowrap"
          >
            <ListPlus className="w-3 h-3" />
            Queue
          </button>
          <a
            href={getYouTubeWatchUrl(videoId)}
            target="_blank"
            rel="noopener noreferrer"
            title="Open on YouTube"
            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#A8A399] hover:text-[#E8C96D] hover:bg-[#1E2128]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
