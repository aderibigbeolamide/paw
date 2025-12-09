import { useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { User } from "@shared/schema";

interface ProfilePictureUploadProps {
  user: User;
  currentUserId?: string;
  onAvatarUpdate?: (newAvatarUrl: string) => void;
}

export function ProfilePictureUpload({ user, currentUserId, onAvatarUpdate }: ProfilePictureUploadProps) {
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  // Check if current user can upload (must be own profile)
  // Normalize both IDs to strings to ensure proper comparison
  const canUpload = String(currentUserId) === String(user.id);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Invalid file type",
        description: "Please select an image file.",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (2MB max)
    if (file.size > 2 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Please select an image smaller than 2MB.",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);

    try {
      // Create FormData for multipart upload
      const formData = new FormData();
      formData.append('avatar', file);

      // Upload to backend
      const response = await fetch(`/api/users/${user.id}/avatar`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Upload failed');
      }

      const result = await response.json();

      toast({
        title: "Profile picture updated",
        description: "Your profile picture has been successfully updated.",
      });

      // Call callback to update parent component
      if (onAvatarUpdate) {
        onAvatarUpdate(result.avatarUrl);
      }

      // Invalidate relevant queries to refresh data
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user.id}`] });
      queryClient.invalidateQueries({ queryKey: ['/api/posts'] });

    } catch (error: any) {
      console.error('Profile picture upload error:', error);
      toast({
        title: "Upload failed",
        description: error.message || "Failed to upload profile picture. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      // Clear the input
      event.target.value = '';
    }
  };

  const getAvatarDisplay = () => {
    if (user.avatar && (user.avatar.startsWith('/objects/') || user.avatar.startsWith('/uploads/'))) {
      // Display actual profile picture
      return (
        <img
          src={user.avatar}
          alt={`${user.username}'s avatar`}
          className="w-32 h-32 rounded-full object-cover shadow-lg"
          data-testid="img-user-avatar"
        />
      );
    } else {
      // Display gradient fallback
      return (
        <div className={`w-32 h-32 rounded-full bg-gradient-to-br ${
          user.username.length % 2 === 0 
            ? "from-purple-500 to-pink-500" 
            : "from-blue-500 to-green-500"
        } flex items-center justify-center text-white text-4xl font-bold shadow-lg`}>
          {user.username.charAt(0).toUpperCase()}
        </div>
      );
    }
  };

  return (
    <div className="relative flex-shrink-0" data-testid="profile-picture-container">
      {getAvatarDisplay()}
      
      {canUpload && (
        <>
          {/* File input (hidden) */}
          <input
            type="file"
            id={`avatar-upload-${user.id}`}
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
            disabled={isUploading}
            data-testid="input-avatar-upload"
          />
          
          {/* Upload button overlay */}
          <label
            htmlFor={`avatar-upload-${user.id}`}
            className="absolute bottom-0 right-0 bg-blue-500 hover:bg-blue-600 text-white rounded-full p-3 cursor-pointer shadow-xl border-2 border-white block"
            data-testid="button-upload-avatar"
          >
            {isUploading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Camera className="w-5 h-5" />
            )}
          </label>
        </>
      )}
    </div>
  );
}