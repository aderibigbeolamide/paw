import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Send, Clock, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { formatDistanceToNow } from "date-fns";
import type { PostWithAuthor } from "@shared/schema";

interface CommentsSectionProps {
  post: PostWithAuthor;
  isExpanded: boolean;
  onCommentsUpdate: () => void;
}

interface Comment {
  id: string;
  postId: string;
  userId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    username: string;
    email: string;
    isAdmin: boolean;
  };
}

function getAvatarGradient(username: string): string {
  const gradients = [
    "from-purple-400 to-pink-400",
    "from-blue-400 to-cyan-400", 
    "from-green-400 to-blue-500",
    "from-yellow-400 to-orange-500",
    "from-pink-400 to-red-500",
    "from-indigo-400 to-purple-500"
  ];
  
  const hash = username.split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0);
    return a & a;
  }, 0);
  
  return gradients[Math.abs(hash) % gradients.length];
}

export default function CommentsSection({ post, isExpanded, onCommentsUpdate }: CommentsSectionProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState("");

  // Fetch comments for this post
  const { data: comments = [], isLoading } = useQuery<Comment[]>({
    queryKey: ["/api/posts", post.id, "comments"],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/posts/${post.id}/comments`);
      return await response.json();
    },
    enabled: isExpanded, // Only fetch when expanded
  });

  // Add comment mutation
  const addCommentMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!user?.id) throw new Error("Must be logged in to comment");
      if (content.trim().length === 0) throw new Error("Comment cannot be empty");
      if (content.length > 369) throw new Error("Comment too long (max 369 characters)");

      const response = await apiRequest("POST", `/api/posts/${post.id}/comments`, {
        userId: user.id,
        content: content.trim(),
      });
      return await response.json();
    },
    onSuccess: () => {
      setNewComment("");
      // Silently refresh data in background without visible UI refresh
      queryClient.invalidateQueries({ queryKey: ["/api/posts", post.id, "comments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/posts"] });
      toast({
        title: "Comment added",
        description: "Your comment has been posted successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add comment",
        variant: "destructive",
      });
    },
  });

  const handleSubmitComment = () => {
    if (!user) {
      toast({
        title: "Authentication required",
        description: "Please sign in to comment",
        variant: "destructive",
      });
      return;
    }
    addCommentMutation.mutate(newComment);
  };

  // Allow comments on active posts (not fully hidden) if comment limit not reached
  const canComment = user && (post.commentLimit === 0 || post.currentComments < post.commentLimit);
  const commentsProgress = post.commentLimit > 0 ? (post.currentComments / post.commentLimit) * 100 : 0;

  // Don't render anything if not expanded
  if (!isExpanded) {
    return null;
  }

  return (
    <div className="w-full pt-4" data-testid="comments-section">
      {/* Expanded Comments Section */}
      <Card className="mt-3" data-testid="comments-container">
          <CardContent className="p-4">
            {/* Comments Limit Progress */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-gray-600 mb-2">
                <span>Comments: {post.currentComments}/{post.commentLimit}</span>
                <span className={`font-medium ${commentsProgress > 80 ? 'text-orange-600' : 'text-gray-600'}`}>
                  {Math.round(commentsProgress)}%
                </span>
              </div>
              <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-300 ${
                    commentsProgress > 80 ? "bg-orange-400" : commentsProgress > 60 ? "bg-yellow-400" : "bg-green-400"
                  }`}
                  style={{ width: `${commentsProgress}%` }}
                  data-testid="progress-comments-limit"
                />
              </div>
              {commentsProgress > 80 && (
                <p className="text-xs text-orange-600 mt-1" data-testid="text-comments-warning">
                  ⚠️ Comment limit almost reached!
                </p>
              )}
            </div>

            {/* Add Comment Form */}
            {canComment && (
              <div className="mb-4" data-testid="comment-form">
                <Textarea
                  placeholder="Write a comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  className="min-h-[80px] resize-none"
                  maxLength={369}
                  data-testid="textarea-new-comment"
                />
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs text-gray-500">
                    {newComment.length}/369 characters
                  </span>
                  <Button
                    onClick={handleSubmitComment}
                    disabled={!newComment.trim() || addCommentMutation.isPending}
                    size="sm"
                    className="flex items-center gap-2"
                    data-testid="button-submit-comment"
                  >
                    <Send className="w-3 h-3" />
                    {addCommentMutation.isPending ? "Posting..." : "Post Comment"}
                  </Button>
                </div>
              </div>
            )}

            {/* Comments disabled message */}
            {!canComment && user && (
              <div className="text-sm text-gray-500 text-center py-3 border-2 border-dashed border-gray-200 rounded-lg mb-4" data-testid="comments-disabled-message">
                Comment limit reached for this post
              </div>
            )}

            {/* Sign in prompt */}
            {!user && (
              <div className="text-sm text-gray-500 text-center py-3 border-2 border-dashed border-gray-200 rounded-lg mb-4" data-testid="signin-prompt">
                <a href="/auth" className="text-blue-600 hover:underline">Sign in</a> to leave a comment
              </div>
            )}

            <Separator className="mb-4" />

            {/* Comments List */}
            {isLoading ? (
              <div className="space-y-3" data-testid="comments-loading">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="animate-pulse">
                    <div className="flex space-x-3">
                      <div className="w-8 h-8 bg-gray-200 rounded-full"></div>
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                        <div className="h-3 bg-gray-200 rounded w-3/4"></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : comments.length === 0 ? (
              <div className="text-center py-8" data-testid="no-comments">
                <MessageCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500">No comments yet</p>
                <p className="text-xs text-gray-400 mt-1">Be the first to share your thoughts!</p>
              </div>
            ) : (
              <div className="space-y-4" data-testid="comments-list">
                {comments.map((comment: Comment) => (
                  <div key={comment.id} className="flex space-x-3" data-testid={`comment-${comment.id}`}>
                    {/* Comment Author Avatar */}
                    <div className={`w-8 h-8 bg-gradient-to-br ${getAvatarGradient(comment.user.username)} rounded-full flex items-center justify-center text-white text-sm font-medium flex-shrink-0`} data-testid="avatar-commenter">
                      {comment.user.username.charAt(0).toUpperCase()}
                    </div>
                    
                    {/* Comment Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-sm text-gray-900" data-testid="text-commenter-name">
                          {comment.user.username}
                        </span>
                        <span className="flex items-center text-xs text-gray-500" data-testid="text-comment-time">
                          <Clock className="w-3 h-3 mr-1" />
                          {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 leading-relaxed break-words" data-testid="text-comment-content">
                        {comment.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
      </Card>
    </div>
  );
}