import { Video } from 'lucide-react';
import type { TutorialVideoConfig } from '../types/tournament';

interface TutorialVideoPlayerProps {
  video: TutorialVideoConfig | null;
}

export function extractYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId: string | null = null;

    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || null;
      }
    }

    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube.com/embed/${videoId}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function TutorialVideoPlayer({ video }: TutorialVideoPlayerProps) {
  const hasVideo = Boolean(video && video.sourceType !== 'none' && video.videoUrl);
  const youtubeEmbed =
    hasVideo && video?.sourceType === 'url' ? extractYouTubeEmbedUrl(video.videoUrl) : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-amber-500/20 bg-[#0D0D12]">
      <div className="aspect-video w-full bg-black">
        {!hasVideo ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#140B0C] via-[#0D0D12] to-[#08080A] px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Video className="h-7 w-7" />
            </div>
            <p className="mt-4 font-display text-2xl font-bold tracking-wide text-white">
              Registration Video Guide Coming Soon
            </p>
            <p className="mt-1.5 max-w-md text-xs sm:text-sm text-neutral-400">
              A step-by-step registration tutorial video will appear here once uploaded from the
              Admin Panel.
            </p>
          </div>
        ) : youtubeEmbed ? (
          <iframe
            src={youtubeEmbed}
            title={video?.title || 'Registration Guide Video'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        ) : (
          <video
            src={video?.videoUrl}
            controls
            playsInline
            preload="metadata"
            className="h-full w-full bg-black object-contain"
          >
            Your browser does not support video playback.
          </video>
        )}
      </div>

      {(video?.title || video?.description) && (
        <div className="border-t border-white/10 px-6 py-4">
          <h3 className="font-display text-xl font-bold tracking-wide text-white">
            {video.title || 'How to Register Your Squad'}
          </h3>
          {video.description && (
            <p className="mt-1 text-sm text-neutral-400">{video.description}</p>
          )}
        </div>
      )}
    </div>
  );
}
