import { useState } from "react";
import { Pin, ExternalLink, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";

interface PinterestPlayerProps {
  pinUrl: string;
  className?: string;
}

interface PinterestPreview {
  imageUrl: string;
  title: string;
  pinUrl: string;
}

const isPinterestUrl = (url: string): boolean => {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.includes("pinterest.com") || urlObj.hostname.includes("pin.it");
  } catch {
    return false;
  }
};

export default function PinterestPlayer({ pinUrl, className = "" }: PinterestPlayerProps) {
  // State for fallback image handling
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);

  // Validate that we have a valid Pinterest URL
  if (!pinUrl || !isPinterestUrl(pinUrl)) {
    return (
      <div className={`bg-gray-100 rounded-lg p-4 text-center ${className}`}>
        <Pin className="w-8 h-8 text-gray-400 mx-auto mb-2" />
        <p className="text-gray-500 text-sm">Invalid Pinterest URL</p>
      </div>
    );
  }

  // Fetch Pinterest preview data
  const { data: preview, isLoading, isError, error } = useQuery<PinterestPreview>({
    queryKey: ['/api/pinterest/preview', pinUrl],
    queryFn: async () => {
      const response = await fetch(`/api/pinterest/preview?url=${encodeURIComponent(pinUrl)}`);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to fetch Pinterest preview');
      }
      return response.json();
    },
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
    retry: 1, // Reduce retries for faster feedback
    refetchOnWindowFocus: false, // Prevent excessive refetches
  });

  // Loading state
  if (isLoading) {
    return (
      <div className={`rounded-lg overflow-hidden border-2 border-gray-200 bg-gray-50 p-8 ${className}`} data-testid="pinterest-player-loading">
        <div className="w-full flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 text-gray-400 animate-spin" />
          <p className="text-sm text-gray-500">Loading Pinterest pin...</p>
        </div>
      </div>
    );
  }

  // Error state or fallback for when image can't be loaded
  if (isError || !preview || imageError) {
    return (
      <div className={`rounded-lg overflow-hidden border-2 border-red-200 bg-gradient-to-br from-red-50 to-pink-50 ${className}`} data-testid="pinterest-player-error">
        <div className="p-6">
          {/* Pinterest Header */}
          <div className="flex items-center justify-center mb-4">
            <div className="bg-red-600 text-white rounded-full p-3">
              <Pin className="w-8 h-8" />
            </div>
          </div>
          
          {/* Content Area */}
          <div className="text-center space-y-3">
            <h3 className="text-xl font-bold text-gray-900">Pinterest Pin</h3>
            <p className="text-sm text-gray-600 max-w-md mx-auto">
              {error?.message || "Preview unavailable. Click below to view this pin directly on Pinterest."}
            </p>
            
            {/* Display the URL for transparency */}
            <div className="bg-white/70 rounded-lg p-2">
              <p className="text-xs text-gray-500 truncate">{pinUrl}</p>
            </div>
            
            {/* Action Button */}
            <Button
              asChild
              variant="default"
              className="bg-red-600 hover:bg-red-700 text-white shadow-lg"
              size="lg"
            >
              <a href={pinUrl} target="_blank" rel="noopener noreferrer" className="flex items-center">
                <Pin className="w-5 h-5 mr-2" />
                View on Pinterest
                <ExternalLink className="w-5 h-5 ml-2" />
              </a>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Success state - display the actual Pinterest image
  return (
    <div className={`rounded-lg overflow-hidden border-2 border-red-200 bg-white shadow-lg h-full flex flex-col ${className}`} data-testid="pinterest-player">
      {/* Pinterest Header */}
      <div className="bg-gradient-to-r from-red-600 to-pink-600 text-white p-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pin className="w-5 h-5" />
            <span className="font-semibold text-sm">Pinterest Pin</span>
          </div>
          <Button
            asChild
            variant="ghost"
            className="text-white hover:bg-white/20 p-1"
            size="sm"
          >
            <a href={pinUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4" />
            </a>
          </Button>
        </div>
      </div>

      {/* Image Container */}
      <div className="relative bg-gray-100 flex-1 min-h-[150px] flex items-center justify-center overflow-hidden">
        {!imageLoaded && !imageError && (
          <div className="absolute inset-0 flex items-center justify-center p-8">
            <Loader2 className="w-8 h-8 text-gray-400 animate-spin" />
          </div>
        )}
        
        {/* Pinterest Image with error handling */}
        <img
          src={preview.imageUrl}
          alt={preview.title || "Pinterest Pin"}
          className={`w-full h-full object-cover cursor-pointer hover:opacity-90 transition-opacity ${imageLoaded ? 'block' : 'invisible'}`}
          style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'cover' }}
          data-testid="img-pinterest-preview"
          onLoad={() => setImageLoaded(true)}
          onError={() => {
            console.error("Failed to load Pinterest image:", preview.imageUrl);
            setImageError(true);
          }}
          onClick={() => setShowImageModal(true)}
        />
      </div>
      
      {/* Title and URL Info */}
      <div className="p-4 bg-gradient-to-r from-red-50 to-pink-50 border-t border-red-200">
        {preview.title && (
          <p className="text-sm font-medium text-gray-800 mb-2 line-clamp-2">
            {preview.title}
          </p>
        )}
        
        {/* Action Button */}
        <Button
          asChild
          variant="default"
          className="w-full bg-red-600 hover:bg-red-700 text-white"
        >
          <a href={preview.pinUrl || pinUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center">
            <Pin className="w-4 h-4 mr-2" />
            View Full Pin on Pinterest
            <ExternalLink className="w-4 h-4 ml-2" />
          </a>
        </Button>
      </div>

      {/* Image Preview Modal - Floating */}
      <Dialog open={showImageModal} onOpenChange={setShowImageModal}>
        <DialogContent className="max-w-xl p-0 border border-gray-300 bg-white shadow-2xl rounded-xl">
          <div className="flex items-center justify-center w-full h-auto p-4">
            <img 
              src={preview.imageUrl} 
              alt={preview.title || "Pinterest Pin"}
              className="max-w-full max-h-[70vh] object-contain rounded-lg"
              data-testid="img-pinterest-modal"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { isPinterestUrl };
