import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { UserPlus, UserMinus, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

interface FollowButtonProps {
  userId: string;
  username: string;
  isFollowing: boolean;
  followersCount: number;
  className?: string;
}

export default function FollowButton({ 
  userId, 
  username, 
  isFollowing, 
  followersCount,
  className = "" 
}: FollowButtonProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const followMutation = useMutation({
    mutationFn: async () => {
      if (isFollowing) {
        await apiRequest("DELETE", `/api/users/${userId}/follow`, { followerId: user?.id });
      } else {
        await apiRequest("POST", `/api/users/${userId}/follow`, { followerId: user?.id });
      }
    },
    onSuccess: () => {
      // Invalidate all follow-related queries to ensure UI updates everywhere
      queryClient.invalidateQueries({ queryKey: ["/api/users"] }); // All user queries
      queryClient.invalidateQueries({ queryKey: [`/api/users/${userId}`] }); // Target user profile (exact match)
      queryClient.invalidateQueries({ queryKey: [`/api/users/${userId}/followers`] }); // Target user's followers
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}`] }); // Current user profile (exact match)
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/following`] }); // Current user's following  
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.id}/followers`] }); // Current user's followers (in case they get followed back)
      queryClient.invalidateQueries({ queryKey: ["/api/posts"] }); // All posts to update follow buttons
      
      // Force refetch profile data immediately
      queryClient.refetchQueries({ queryKey: [`/api/users/${userId}`] });
      queryClient.refetchQueries({ queryKey: [`/api/users/${user?.id}`] });
      
      toast({
        title: "Success",
        description: isFollowing 
          ? `You unfollowed ${username}` 
          : `You are now following ${username}`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update follow status",
        variant: "destructive",
      });
    },
  });

  // Don't show follow button for own profile
  if (!user || user.id === userId) {
    return null;
  }

  return (
    <Button
      onClick={() => followMutation.mutate()}
      disabled={followMutation.isPending}
      variant={isFollowing ? "outline" : "default"}
      className={`${className} ${
        isFollowing 
          ? "border-gray-300 text-gray-700 hover:border-red-300 hover:text-red-600" 
          : "bg-viewlimit-primary hover:bg-viewlimit-primary/90 text-white"
      }`}
      data-testid={isFollowing ? "button-unfollow" : "button-follow"}
    >
      {followMutation.isPending ? (
        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
      ) : isFollowing ? (
        <UserMinus className="w-4 h-4 mr-2" />
      ) : (
        <UserPlus className="w-4 h-4 mr-2" />
      )}
      {followMutation.isPending
        ? "Loading..."
        : isFollowing
        ? "Unfollow"
        : "Follow"
      }
    </Button>
  );
}