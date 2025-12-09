import { Youtube } from "lucide-react";

interface YouTubePlayerProps {
  videoUrl: string;
  className?: string;
}

// YouTube utility functions
const extractYouTubeVideoId = (url: string): string | null => {
  if (!url) return null;
  // Handle YouTube Shorts format (youtube.com/shorts/{videoId})
  const shortsRegExp = /youtube\.com\/shorts\/([^#&?\/\s]+)/;
  const shortsMatch = url.match(shortsRegExp);
  if (shortsMatch && shortsMatch[1] && shortsMatch[1].length > 0) {
    return shortsMatch[1];
  }
  // Handle regular YouTube videos
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2] && match[2].length === 11) ? match[2] : null;
};

const getYouTubeEmbedUrl = (videoId: string): string => {
  return `https://www.youtube.com/embed/${videoId}`;
};

export default function YouTubePlayer({ videoUrl, className = "" }: YouTubePlayerProps) {
  const videoId = extractYouTubeVideoId(videoUrl);

  if (!videoId) {
    return (
      <div className={`bg-gray-100 rounded-lg p-4 text-center ${className}`}>
        <Youtube className="w-8 h-8 text-gray-400 mx-auto mb-2" />
        <p className="text-gray-500 text-sm">Invalid YouTube URL</p>
      </div>
    );
  }

  return (
    <div className={`bg-black rounded-lg overflow-hidden ${className}`}>
      <div className="aspect-video w-full">
        <iframe
          src={getYouTubeEmbedUrl(videoId)}
          title="YouTube video player"
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="w-full h-full"
          data-testid="youtube-player"
        />
      </div>
    </div>
  );
}

export { extractYouTubeVideoId, getYouTubeEmbedUrl };