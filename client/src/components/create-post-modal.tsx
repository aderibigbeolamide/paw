import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { X, Youtube, Clock, AlertTriangle, Pin } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { insertPostSchema } from "@shared/schema";
import { useAuth } from "@/lib/auth";
import PinterestPlayer from "@/components/pinterest-player";

interface CreatePostModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPostCreated: () => void;
}

const formSchema = insertPostSchema.and(z.object({
  tagsInput: z.string().optional(),
}));

type FormData = z.infer<typeof formSchema>;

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

// Pinterest preview helper
const extractPinterestPinId = (url: string): string | null => {
  if (!url) return null;
  
  // Match full Pinterest URLs like pinterest.com/pin/123456789/
  const fullMatch = url.match(/pinterest\.com\/pin\/(\d+)/);
  if (fullMatch) return fullMatch[1];
  
  // Match Pinterest short URLs like pin.it/xxxxx
  const shortMatch = url.match(/pin\.it\/([a-zA-Z0-9]+)/);
  if (shortMatch) return shortMatch[1];
  
  return null;
};

const isPinterestUrl = (url: string): boolean => {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.includes("pinterest.com") || urlObj.hostname.includes("pin.it");
  } catch {
    return false;
  }
};

export default function CreatePostModal({ open, onOpenChange, onPostCreated }: CreatePostModalProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [viewLimit, setViewLimit] = useState(1);
  const [likeLimit, setLikeLimit] = useState(1);
  const [dislikeLimit, setDislikeLimit] = useState(0);
  const [commentLimit, setCommentLimit] = useState(0);
  const [showYouTubePreview, setShowYouTubePreview] = useState(false);
  const [showPinterestPreview, setShowPinterestPreview] = useState(false);
  const [contentType, setContentType] = useState<"pinterest" | "youtube" | null>(null);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      content: "",
      excerpt: "",
      pinterestUrl: "",
      youtubeUrl: "",
      viewLimit: 100,
      likeLimit: 50,
      dislikeLimit: 25,
      commentLimit: 20,
      authorId: user?.id || "",
      tagsInput: "",
    },
  });

  // Clear content when switching between pinterest and youtube
  const clearContent = (type: "pinterest" | "youtube") => {
    if (type === "pinterest") {
      form.setValue("youtubeUrl", "");
      setShowYouTubePreview(false);
    } else {
      form.setValue("pinterestUrl", "");
      setShowPinterestPreview(false);
    }
  };

  const handleYouTubeUrlChange = (url: string) => {
    const videoId = extractYouTubeVideoId(url);
    setShowYouTubePreview(!!videoId);
    
    if (videoId) {
      setContentType("youtube");
      clearContent("youtube");
    } else if (!url) {
      setContentType(null);
    }
  };

  const handlePinterestUrlChange = (url: string) => {
    const pinId = extractPinterestPinId(url);
    setShowPinterestPreview(!!pinId);
    
    if (pinId) {
      setContentType("pinterest");
      clearContent("pinterest");
    } else if (!url) {
      setContentType(null);
    }
  };

  const createPostMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const hasContent = data.pinterestUrl || data.youtubeUrl;
      
      if (!hasContent) {
        throw new Error("Please provide either a Pinterest pin link or a YouTube video/Shorts URL");
      }

      // Validate that at least one interaction limit is 1 or higher
      const hasValidLimit = viewLimit >= 1 || likeLimit >= 1 || dislikeLimit >= 1 || commentLimit >= 1;
      if (!hasValidLimit) {
        throw new Error("At least one interaction limit must be 1 or higher");
      }

      // Process tags from tagsInput string into array
      const tags = data.tagsInput 
        ? data.tagsInput.split(",").map((tag: string) => tag.trim()).filter((tag: string) => tag.length > 0)
        : [];

      // Generate excerpt from caption
      const excerpt = data.content.substring(0, 150) + (data.content.length > 150 ? "..." : "");

      const postData = {
        title: data.title || "",
        content: data.content,
        excerpt,
        pinterestUrl: data.pinterestUrl || null,
        youtubeUrl: data.youtubeUrl || null,
        tags,
        viewLimit: viewLimit,
        likeLimit: likeLimit,
        dislikeLimit: dislikeLimit,
        commentLimit: commentLimit,
        authorId: user?.id || "",
      };

      await apiRequest("POST", "/api/posts", postData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/posts"] });
      onPostCreated();
      onOpenChange(false);
      form.reset();
      setViewLimit(1);
      setLikeLimit(1);
      setDislikeLimit(0);
      setCommentLimit(0);
      setShowYouTubePreview(false);
      setShowPinterestPreview(false);
      setContentType(null);
      toast({
        title: "Success",
        description: "Your post has been shared!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create post. Please try again.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    createPostMutation.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="modal-backdrop sm:max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="modal-create-post">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">Create New Post</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Content Type Selection */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Choose Content Type *</h3>
              <div className="grid grid-cols-2 gap-4">
                <Button
                  type="button"
                  variant={contentType === "pinterest" ? "default" : "outline"}
                  className="h-20 flex flex-col items-center space-y-2"
                  onClick={() => {
                    setContentType("pinterest");
                    clearContent("pinterest");
                  }}
                  data-testid="button-select-pinterest"
                >
                  <Pin className="w-6 h-6" />
                  <span>Pinterest</span>
                </Button>
                <Button
                  type="button"
                  variant={contentType === "youtube" ? "default" : "outline"}
                  className="h-20 flex flex-col items-center space-y-2"
                  onClick={() => {
                    setContentType("youtube");
                    clearContent("youtube");
                  }}
                  data-testid="button-select-youtube"
                >
                  <Youtube className="w-6 h-6" />
                  <span>YouTube & Shorts</span>
                </Button>
              </div>
            </div>

            {/* Pinterest URL - only show if Pinterest is selected */}
            {contentType === "pinterest" && (
              <FormField
                control={form.control}
                name="pinterestUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center space-x-2">
                      <Pin className="w-4 h-4 text-red-600" />
                      <span>Pinterest Pin Link</span>
                    </FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Paste Pinterest pin URL (e.g., https://pinterest.com/pin/...)" 
                        {...field}
                        value={field.value || ""}
                        data-testid="input-pinterest-url"
                        className="border-2 border-gray-300 focus:border-viewlimit-primary"
                        onChange={(e) => {
                          field.onChange(e);
                          handlePinterestUrlChange(e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    
                    {/* Pinterest Preview - Using Enhanced PinterestPlayer Component */}
                    {field.value && extractPinterestPinId(field.value) && (
                      <div className="mt-4 space-y-3">
                        <PinterestPlayer 
                          pinUrl={field.value} 
                          className="w-full"
                        />
                        <div className="flex items-center text-xs text-green-600 bg-green-50 p-2 rounded">
                          <svg className="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                          </svg>
                          <span>Valid Pinterest pin detected - Ready to post!</span>
                        </div>
                      </div>
                    )}
                  </FormItem>
                )}
              />
            )}

            {/* YouTube Video or Shorts URL - only show if youtube is selected */}
            {contentType === "youtube" && (
              <FormField
                control={form.control}
                name="youtubeUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center space-x-2">
                      <Youtube className="w-4 h-4 text-red-600" />
                      <span>YouTube Video or Shorts URL</span>
                    </FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Paste YouTube video or Shorts URL (e.g., https://youtube.com/watch?v=... or https://youtube.com/shorts/...)" 
                        {...field}
                        value={field.value || ""}
                        data-testid="input-youtube-url"
                        className="border-2 border-gray-300 focus:border-viewlimit-primary"
                        onChange={(e) => {
                          field.onChange(e);
                          handleYouTubeUrlChange(e.target.value);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    
                    {/* YouTube Video or Shorts Preview */}
                    {showYouTubePreview && field.value && extractYouTubeVideoId(field.value) && (
                      <div className="mt-3 p-3 bg-gray-50 rounded-lg border">
                        <div className="flex items-center space-x-2 mb-2">
                          <Youtube className="w-4 h-4 text-red-600" />
                          <span className="text-sm font-medium text-gray-700">Preview</span>
                        </div>
                        <div className="aspect-video w-full max-w-md bg-black rounded-lg overflow-hidden">
                          <iframe
                            src={getYouTubeEmbedUrl(extractYouTubeVideoId(field.value)!)}
                            title="YouTube video preview"
                            frameBorder="0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full"
                          />
                        </div>
                      </div>
                    )}
                  </FormItem>
                )}
              />
            )}

            {/* Caption/Description */}
            {contentType && (
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-lg font-semibold">
                      Description *
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        rows={4}
                        placeholder="Write a description for your content..."
                        className="resize-none text-base border-2 border-gray-300 focus:border-viewlimit-primary"
                        {...field}
                        data-testid="textarea-post-caption"
                        maxLength={369}
                      />
                    </FormControl>
                    <div className="flex justify-between items-center">
                      <FormMessage />
                      <span className="text-xs text-gray-500">
                        {field.value?.length || 0}/369
                      </span>
                    </div>
                  </FormItem>
                )}
              />
            )}

            {/* Optional Title */}
            {contentType && (
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title (Optional)</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Add a title to your post..." 
                        {...field}
                        data-testid="input-post-title"
                        className="border-2 border-gray-300 focus:border-viewlimit-primary"
                        maxLength={369}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Interaction Limits Settings */}
            {contentType && (
              <div className="bg-gray-50 rounded-lg p-4 space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-3 block">Interaction Limits</Label>
                <p className="text-xs text-gray-500 mb-4">At least one limit must be 1 or higher. Your post will hide when any limit is reached.</p>
                {!(viewLimit >= 1 || likeLimit >= 1 || dislikeLimit >= 1 || commentLimit >= 1) && (
                  <div className="text-xs text-red-600 bg-red-50 p-2 rounded mb-2">
                    ⚠️ At least one interaction limit must be set to 1 or higher
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* View Limit */}
                <div>
                  <Label className="text-sm font-medium text-gray-600 mb-2 block">Views</Label>
                  <Input
                    type="number"
                    min={1}
                    max={1000}
                    value={viewLimit}
                    onChange={(e) => setViewLimit(parseInt(e.target.value) || 1)}
                    className="w-full border-2 border-gray-300 focus:border-viewlimit-primary"
                    data-testid="input-view-limit"
                  />
                </div>

                {/* Like Limit */}
                <div>
                  <Label className="text-sm font-medium text-gray-600 mb-2 block">Likes</Label>
                  <Input
                    type="number"
                    min={0}
                    max={500}
                    value={likeLimit}
                    onChange={(e) => setLikeLimit(parseInt(e.target.value) || 0)}
                    className="w-full border-2 border-gray-300 focus:border-viewlimit-primary"
                    data-testid="input-like-limit"
                  />
                </div>

                {/* Dislike Limit */}
                <div>
                  <Label className="text-sm font-medium text-gray-600 mb-2 block">Dislikes</Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={dislikeLimit}
                    onChange={(e) => setDislikeLimit(parseInt(e.target.value) || 0)}
                    className="w-full border-2 border-gray-300 focus:border-viewlimit-primary"
                    data-testid="input-dislike-limit"
                  />
                </div>

                {/* Comment Limit */}
                <div>
                  <Label className="text-sm font-medium text-gray-600 mb-2 block">Comments</Label>
                  <Input
                    type="number"
                    min={0}
                    max={200}
                    value={commentLimit}
                    onChange={(e) => setCommentLimit(parseInt(e.target.value) || 0)}
                    className="w-full border-2 border-gray-300 focus:border-viewlimit-primary"
                    data-testid="input-comment-limit"
                  />
                </div>

              </div>
              </div>
            )}

            {/* Tags */}
            {contentType && (
              <FormField
                control={form.control}
                name="tagsInput"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tags</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Add tags separated by commas..." 
                        {...field}
                        value={field.value || ""}
                        data-testid="input-post-tags"
                        className="border-2 border-gray-300 focus:border-viewlimit-primary"
                        maxLength={369}
                      />
                    </FormControl>
                    <p className="text-xs text-gray-500">Help others discover your content</p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-6 border-t border-gray-200">
              <Button 
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <div className="flex items-center space-x-3">
                <Button 
                  type="submit"
                  disabled={
                    createPostMutation.isPending || 
                    !contentType || 
                    (contentType === "pinterest" && !form.watch("pinterestUrl")) ||
                    (contentType === "youtube" && !form.watch("youtubeUrl")) ||
                    !(viewLimit >= 1 || likeLimit >= 1 || dislikeLimit >= 1 || commentLimit >= 1)
                  }
                  className="bg-viewlimit-primary hover:bg-viewlimit-primary/90"
                  data-testid="button-publish"
                >
                  {createPostMutation.isPending ? "Publishing..." : "Publish Post"}
                </Button>
              </div>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
