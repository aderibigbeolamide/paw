import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle, MoreVertical, ThumbsDown, Flag, Shield, Trash2, Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { PostWithAuthor } from "@shared/schema";
import FollowButton from "./follow-button";
import YouTubePlayer from "./youtube-player";
import PinterestPlayer from "./pinterest-player";
import CommentsSection from "./comments-section";

interface PostCardProps {
  post: PostWithAuthor;
  onUpdate: () => void;
}

import { useAuth } from "@/lib/auth";

export default function PostCard({ post, onUpdate }: PostCardProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showComments, setShowComments] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Calculate progress for all interaction types
  const viewProgress = (post.currentViews / post.viewLimit) * 100;
  const likeProgress = (post.likesCount / post.likeLimit) * 100;
  const dislikeProgress = (post.dislikesCount / post.dislikeLimit) * 100;
  const commentProgress = (post.commentsCount / post.commentLimit) * 100;
  
  // Check if any limit is near being reached (>80%)
  const isNearLimit = viewProgress > 80 || likeProgress > 80 || dislikeProgress > 80 || commentProgress > 80;
  const viewsRemaining = post.viewLimit - post.currentViews;

  // Get the highest progress to determine overall urgency
  const maxProgress = Math.max(viewProgress, likeProgress, dislikeProgress, commentProgress);
  
  // Determine which limit is closest to being reached
  const getClosestLimit = () => {
    const limits = [
      { name: 'views', progress: viewProgress, current: post.currentViews, total: post.viewLimit },
      { name: 'likes', progress: likeProgress, current: post.likesCount, total: post.likeLimit },
      { name: 'dislikes', progress: dislikeProgress, current: post.dislikesCount, total: post.dislikeLimit },
      { name: 'comments', progress: commentProgress, current: post.commentsCount, total: post.commentLimit },
    ];
    
    return limits.reduce((max, current) => current.progress > max.progress ? current : max);
  };
  
  const closestLimit = getClosestLimit();

  // Get avatar color based on author name
  const getAvatarGradient = (name: string) => {
    const colors = [
      "from-purple-400 to-pink-400",
      "from-blue-400 to-cyan-400", 
      "from-green-400 to-emerald-400",
      "from-yellow-400 to-orange-400",
      "from-red-400 to-pink-400",
      "from-indigo-400 to-purple-400"
    ];
    const index = name.length % colors.length;
    return colors[index];
  };

  // Format time ago
  const formatTimeAgo = (date: string) => {
    const now = new Date();
    const postDate = new Date(date);
    const diffInMinutes = Math.floor((now.getTime() - postDate.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return `${Math.floor(diffInMinutes / 1440)}d ago`;
  };

  // Interaction mutation
  const interactionMutation = useMutation({
    mutationFn: async ({ type, remove }: { type: string; remove?: boolean }) => {
      if (remove) {
        await apiRequest("DELETE", `/api/posts/${post.id}/interactions`, {
          userId: user?.id || "",
          type
        });
      } else {
        await apiRequest("POST", `/api/posts/${post.id}/interactions`, {
          userId: user?.id || "",
          type
        });
      }
    },
    onSuccess: () => {
      // Silently refresh data in background without visible UI refresh
      queryClient.invalidateQueries({ queryKey: ["/api/posts"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update interaction",
        variant: "destructive",
      });
    },
  });

  // View post mutation (increment view count)
  const viewMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("GET", `/api/posts/${post.id}?userId=${user?.id || ""}`);
    },
    onSuccess: () => {
      // Silently refresh data in background without visible UI refresh
      queryClient.invalidateQueries({ queryKey: ["/api/posts"] });
    },
  });

  const handleLike = () => {
    const hasLiked = post.userInteraction?.type === "like";
    const hasDisliked = post.userInteraction?.type === "dislike";
    
    if (hasLiked) {
      // User already liked, so remove the like
      interactionMutation.mutate({ type: "like", remove: true });
    } else {
      // User hasn't liked (may have disliked), so add like (this will automatically remove dislike if it exists)
      interactionMutation.mutate({ type: "like", remove: false });
    }
  };

  const handleDislike = () => {
    const hasLiked = post.userInteraction?.type === "like";
    const hasDisliked = post.userInteraction?.type === "dislike";
    
    if (hasDisliked) {
      // User already disliked, so remove the dislike
      interactionMutation.mutate({ type: "dislike", remove: true });
    } else {
      // User hasn't disliked (may have liked), so add dislike (this will automatically remove like if it exists)
      interactionMutation.mutate({ type: "dislike", remove: false });
    }
  };


  const handleViewPost = () => {
    viewMutation.mutate();
  };

  // Auto-track views when post comes into view (only once per user per post)
  useEffect(() => {
    if (user?.id) {
      // Check if user has already viewed this post
      const hasViewed = post.userInteraction?.type === "view";
      if (!hasViewed) {
        // Small delay to ensure user is actually viewing the post
        const timer = setTimeout(() => {
          viewMutation.mutate();
        }, 1000);
        
        return () => clearTimeout(timer);
      }
    }
  }, [post.id, user?.id, viewMutation]); // Only run when post or user changes

  const handleReport = () => {
    toast({
      title: "Post reported",
      description: "Thank you for reporting this post. We'll review it shortly.",
    });
    setIsDropdownOpen(false);
  };


  return (
    <article className="post-card bg-white rounded-xl border border-gray-200 overflow-hidden" data-testid={`post-card-${post.id}`}>
      <div className="p-6">
        {/* Post Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            {post.author.avatar ? (
              <img 
                src={post.author.avatar} 
                alt={post.author.username}
                className="w-10 h-10 rounded-full object-cover"
                data-testid="avatar-author"
              />
            ) : (
              <div className={`w-10 h-10 bg-gradient-to-br ${getAvatarGradient(post.author.username)} rounded-full flex items-center justify-center text-white font-medium`} data-testid="avatar-author">
                {post.author.username.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <button 
                  className="font-semibold text-sm hover:underline cursor-pointer" 
                  data-testid="text-author-name"
                  onClick={() => window.location.href = `/profile/${post.author.id}`}
                >
                  {post.author.username}
                </button>
              </div>
              <p className="text-gray-500 text-xs" data-testid="text-post-time">{formatTimeAgo(post.createdAt.toString())}</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            {/* Follow Button */}
            {user && user.id !== post.author.id && (
              <FollowButton
                userId={post.author.id}
                username={post.author.username}
                isFollowing={post.author.isFollowing || false}
                followersCount={post.author.followersCount || 0}
                className="text-xs h-7 px-3"
              />
            )}
            
            {/* Three dots menu */}
            <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-gray-400 hover:text-gray-600 h-8 w-8 p-0"
                  data-testid="button-post-menu"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem onClick={handleReport} data-testid="menu-item-report">
                  <Flag className="w-4 h-4 mr-2" />
                  Report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Interaction Limits Progress */}
        <div className="mb-4">
          <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-300 ${
                maxProgress > 80 ? "bg-orange-400" : maxProgress > 60 ? "bg-yellow-400" : "bg-green-400"
              }`}
              style={{ width: `${maxProgress}%` }}
              data-testid="progress-closest-limit"
            />
          </div>
          {maxProgress > 80 && (
            <p className="text-xs text-orange-600 mt-1 font-medium" data-testid="text-limit-warning">
              ⚠️ {closestLimit.name} limit almost reached! ({Math.round(maxProgress)}%)
            </p>
          )}
          
          {/* Interaction limits display */}
          <div className="flex items-center justify-between mt-2 text-xs text-gray-600 w-full">
            <span className="font-medium" data-testid="views-count">
              {post.currentViews}/{post.viewLimit} views
            </span>
            <span className="text-gray-400">•</span>
            <span className="font-medium" data-testid="likes-count">
              {post.likesCount}/{post.likeLimit} likes
            </span>
            <span className="text-gray-400">•</span>
            <span className="font-medium" data-testid="dislikes-count">
              {post.dislikesCount}/{post.dislikeLimit} dislikes
            </span>
            <span className="text-gray-400">•</span>
            <span className="font-medium" data-testid="comments-count">
              {post.commentsCount}/{post.commentLimit} comments
            </span>
          </div>
        </div>

        {/* Post Content */}
        <div className="mb-4">
          <h3 
            className="text-lg font-semibold mb-2 leading-tight cursor-pointer hover:text-viewlimit-primary transition-colors"
            onClick={handleViewPost}
            data-testid="title-post"
          >
            {post.title}
          </h3>
          <p className="text-gray-700 text-sm leading-relaxed" data-testid="text-post-excerpt">
            {post.excerpt}
          </p>
        </div>

        {/* Pinterest Pin */}
        {post.pinterestUrl && (
          <div className="mb-4" data-testid="container-pinterest-pin">
            <PinterestPlayer pinUrl={post.pinterestUrl} className="w-full" />
          </div>
        )}

        {/* YouTube Video */}
        {post.youtubeUrl && (
          <div className="mb-4" data-testid="container-youtube-video">
            <YouTubePlayer videoUrl={post.youtubeUrl} className="w-full" />
          </div>
        )}

        {/* Post Tags */}
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4" data-testid="container-post-tags">
            {post.tags.map((tag, index) => (
              <span
                key={index}
                className="px-2 py-1 bg-viewlimit-primary/10 text-viewlimit-primary text-xs font-medium rounded-full"
                data-testid={`tag-${tag}`}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Social Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
          <div className="flex items-center space-x-6">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLike}
              className={`social-button flex items-center space-x-2 ${
                post.userInteraction?.type === "like" ? "text-red-500" : "text-gray-600 hover:text-red-500"
              }`}
              data-testid="button-like"
            >
              <Heart className={`w-5 h-5 ${post.userInteraction?.type === "like" ? "fill-current" : ""}`} />
              <span className="text-sm font-medium">{post.likesCount}</span>
            </Button>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDislike}
              className={`social-button flex items-center space-x-2 ${
                post.userInteraction?.type === "dislike" ? "text-blue-500" : "text-gray-600 hover:text-blue-500"
              }`}
              data-testid="button-dislike"
            >
              <ThumbsDown className={`w-5 h-5 ${post.userInteraction?.type === "dislike" ? "fill-current" : ""}`} />
              <span className="text-sm font-medium">{post.dislikesCount}</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowComments(!showComments)}
              className="social-button flex items-center space-x-2 text-gray-600 hover:text-blue-600"
              data-testid="button-comment"
            >
              <MessageCircle className="w-5 h-5" />
              <span className="text-sm font-medium">{post.commentsCount}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Comments Section */}
      {showComments && (
        <CommentsSection post={post} isExpanded={showComments} onCommentsUpdate={onUpdate} />
      )}
    </article>
  );
}
