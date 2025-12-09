import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Trash2, Users, Shield, Calendar, Mail, Search, FileText, Eye, EyeOff, Image, Video } from "lucide-react";
import BackButton from "@/components/back-button";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import type { User, PostWithAuthor } from "@shared/schema";
import YouTubePlayer from "@/components/youtube-player";
import PinterestPlayer from "@/components/pinterest-player";

export default function AdminPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Search and tab state
  const [userSearch, setUserSearch] = useState("");
  const [postSearch, setPostSearch] = useState("");
  const [activeTab, setActiveTab] = useState("users");

  // Redirect if not admin
  if (!user?.isAdmin) {
    setLocation("/home");
    return null;
  }

  // Fetch all users
  const { data: allUsers = [], isLoading: usersLoading } = useQuery<User[]>({
    queryKey: ["/api/admin/users", user.id],
    queryFn: async () => {
      const response = await fetch(`/api/admin/users?currentUserId=${user.id}`);
      if (!response.ok) throw new Error('Failed to fetch users');
      return response.json();
    },
  });

  // Fetch all posts
  const { data: allPosts = [], isLoading: postsLoading } = useQuery<PostWithAuthor[]>({
    queryKey: ["/api/admin/posts", user.id],
    queryFn: async () => {
      const response = await fetch(`/api/admin/posts?currentUserId=${user.id}`);
      if (!response.ok) throw new Error('Failed to fetch posts');
      return response.json();
    },
  });

  // Delete user mutation
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiRequest("DELETE", `/api/admin/users/${userId}`, { currentUserId: user.id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "Success",
        description: "User deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete user",
        variant: "destructive",
      });
    },
  });

  // Delete post mutation
  const deletePostMutation = useMutation({
    mutationFn: async (postId: string) => {
      await apiRequest("DELETE", `/api/admin/posts/${postId}`, { currentUserId: user.id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/posts"] });
      toast({
        title: "Success",
        description: "Post deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete post",
        variant: "destructive",
      });
    },
  });

  // Filter users based on search
  const filteredUsers = allUsers.filter(user => 
    user.username.toLowerCase().includes(userSearch.toLowerCase()) ||
    user.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  // Filter posts based on search
  const filteredPosts = allPosts.filter(post => 
    post.title.toLowerCase().includes(postSearch.toLowerCase()) ||
    post.author?.username.toLowerCase().includes(postSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        {/* Sticky Header Container - Back Button + Admin Dashboard Title + Tabs Navigation + Search */}
        <div className="sticky top-0 z-40 bg-white shadow-sm">
          {/* Back Button */}
          <div className="border-b border-gray-200 px-4 py-3">
            <div className="container mx-auto">
              <BackButton />
            </div>
          </div>
          
          {/* Header */}
          <div className="border-b px-4 py-4">
            <div className="container mx-auto">
              <div className="flex items-center space-x-3">
                <Shield className="w-8 h-8 text-blue-600" />
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
                  <p className="text-gray-600">Manage users and monitor system activity</p>
                </div>
              </div>
            </div>
          </div>

          {/* Tabs Navigation */}
          <div className="border-b px-4 pt-2 pb-2">
            <div className="container mx-auto">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="users" data-testid="tab-admin-users">
                  <Users className="w-4 h-4 mr-2" />
                  Users ({filteredUsers.length}/{allUsers.length})
                </TabsTrigger>
                <TabsTrigger value="posts" data-testid="tab-admin-posts">
                  <FileText className="w-4 h-4 mr-2" />
                  Posts ({filteredPosts.length}/{allPosts.length})
                </TabsTrigger>
              </TabsList>
            </div>
          </div>

          {/* Search Inputs - Sticky with Tabs */}
          <div className="border-b px-4 py-3 bg-gray-50">
            <div className="container mx-auto">
              {activeTab === "users" && (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <Input
                    type="text"
                    placeholder="Search users by username or email..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="pl-10"
                    data-testid="input-user-search"
                  />
                </div>
              )}
              {activeTab === "posts" && (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <Input
                    type="text"
                    placeholder="Search posts by title or author..."
                    value={postSearch}
                    onChange={(e) => setPostSearch(e.target.value)}
                    className="pl-10"
                    data-testid="input-post-search"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main Content - Tab Panels */}
        <div className="container mx-auto px-4 py-8">
          <div className="space-y-6">

          {/* Users Tab */}
          <TabsContent value="users" className="space-y-6">
            <div className="grid gap-4">
              {usersLoading ? (
                <div className="text-center py-8">Loading users...</div>
              ) : filteredUsers.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  {userSearch ? `No users found matching "${userSearch}"` : "No users found"}
                </div>
              ) : (
                filteredUsers.map((userItem: User) => (
                  <Card key={userItem.id} className="hover:shadow-md transition-shadow">
                    <CardHeader>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div className="flex items-center space-x-3">
                          {userItem.avatar ? (
                            <img 
                              src={userItem.avatar} 
                              alt={userItem.username}
                              className="w-12 h-12 rounded-full object-cover"
                            />
                          ) : (
                            <div className={`w-12 h-12 rounded-full bg-gradient-to-r ${
                              userItem.username.length % 2 === 0 
                                ? "from-blue-400 to-purple-400" 
                                : "from-green-400 to-blue-400"
                            } flex items-center justify-center`}>
                              <span className="text-white font-semibold text-lg">
                                {userItem.username.charAt(0).toUpperCase()}
                              </span>
                            </div>
                          )}
                          <div>
                            <CardTitle className="flex flex-wrap items-center gap-2">
                              <span>{userItem.username}</span>
                              {userItem.isAdmin && (
                                <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-200 whitespace-nowrap">
                                  <Shield className="w-3 h-3 mr-1" />
                                  ADMIN
                                </Badge>
                              )}
                            </CardTitle>
                            <CardDescription className="flex flex-wrap items-center gap-1 mt-1">
                              <Mail className="w-3 h-3 flex-shrink-0" />
                              <span className="break-all">{userItem.email}</span>
                            </CardDescription>
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:space-x-2">
                          <div className="text-sm text-gray-500 sm:text-right">
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 flex-shrink-0" />
                              <span>Joined {format(new Date(userItem.createdAt), 'MMM yyyy')}</span>
                            </div>
                          </div>
                          {userItem.id !== user.id && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button 
                                  variant="destructive" 
                                  size="sm"
                                  disabled={deleteUserMutation.isPending}
                                  className="w-full sm:w-auto"
                                  data-testid={`button-delete-user-${userItem.id}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete User</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to delete user "{userItem.username}"? 
                                    This will permanently delete their account, all posts, comments, and interactions. 
                                    This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteUserMutation.mutate(userItem.id)}
                                    className="bg-red-600 hover:bg-red-700"
                                  >
                                    Delete User
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          {/* Posts Tab */}
          <TabsContent value="posts" className="space-y-6">
            <div className="grid gap-4">
              {postsLoading ? (
                <div className="text-center py-8">Loading posts...</div>
              ) : filteredPosts.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  {postSearch ? `No posts found matching "${postSearch}"` : "No posts found"}
                </div>
              ) : (
                filteredPosts.map((post: PostWithAuthor) => (
                  <Card key={post.id} className="hover:shadow-md transition-shadow">
                    <CardHeader>
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div className="flex-1">
                          <CardTitle className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="text-lg sm:text-xl font-bold">{post.title || "Untitled Post"}</span>
                            {post.youtubeUrl && (
                              <Badge variant="outline" className="flex items-center gap-1 whitespace-nowrap">
                                <Video className="w-3 h-3" />
                                <span className="text-xs sm:text-sm">Video</span>
                              </Badge>
                            )}
                            {post.pinterestUrl && (
                              <Badge variant="outline" className="flex items-center gap-1 whitespace-nowrap">
                                <Image className="w-3 h-3" />
                                <span className="text-xs sm:text-sm">Pinterest</span>
                              </Badge>
                            )}
                            {(() => {
                              // Calculate if all limits are completed
                              const setLimits = [];
                              if (post.viewLimit > 0) setLimits.push({ name: 'views', reached: post.currentViews >= post.viewLimit });
                              if (post.likeLimit > 0) setLimits.push({ name: 'likes', reached: post.currentLikes >= post.likeLimit });
                              if (post.dislikeLimit > 0) setLimits.push({ name: 'dislikes', reached: post.currentDislikes >= post.dislikeLimit });
                              if (post.commentLimit > 0) setLimits.push({ name: 'comments', reached: post.currentComments >= post.commentLimit });
                              
                              const allLimitsCompleted = setLimits.length > 0 && setLimits.every(l => l.reached);
                              const shouldBeHidden = post.isHidden && allLimitsCompleted;
                              
                              if (shouldBeHidden) {
                                return (
                                  <Badge variant="destructive" className="flex items-center gap-1 whitespace-nowrap">
                                    <EyeOff className="w-3 h-3" />
                                    <span className="text-xs sm:text-sm">HIDDEN (All Limits Reached)</span>
                                  </Badge>
                                );
                              } else if (post.isHidden && !allLimitsCompleted) {
                                return (
                                  <Badge variant="secondary" className="bg-orange-100 text-orange-800 border-orange-200 flex items-center gap-1 whitespace-nowrap">
                                    <EyeOff className="w-3 h-3" />
                                    <span className="text-xs sm:text-sm">Hidden Flag Set (Limits Not Reached)</span>
                                  </Badge>
                                );
                              } else if (!post.isHidden && allLimitsCompleted) {
                                return (
                                  <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 border-yellow-200 flex items-center gap-1 whitespace-nowrap">
                                    <Eye className="w-3 h-3" />
                                    <span className="text-xs sm:text-sm">Visible (All Limits Reached)</span>
                                  </Badge>
                                );
                              } else {
                                return (
                                  <Badge variant="default" className="bg-green-100 text-green-800 border-green-200 flex items-center gap-1 whitespace-nowrap">
                                    <Eye className="w-3 h-3" />
                                    <span className="text-xs sm:text-sm">Visible</span>
                                  </Badge>
                                );
                              }
                            })()}
                          </CardTitle>
                          <div className="space-y-2 text-sm text-muted-foreground">
                            <div className="flex flex-wrap items-center gap-1 sm:gap-3 text-gray-600">
                              {post.author && (
                                <div className="flex items-center gap-2">
                                  {post.author.avatar ? (
                                    <img 
                                      src={post.author.avatar} 
                                      alt={post.author.username}
                                      className="w-6 h-6 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div className={`w-6 h-6 rounded-full bg-gradient-to-r ${
                                      post.author.username.length % 2 === 0 
                                        ? "from-blue-400 to-purple-400" 
                                        : "from-green-400 to-blue-400"
                                    } flex items-center justify-center text-white text-xs font-semibold flex-shrink-0`}>
                                      {post.author.username.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <span className="truncate">By: {post.author.username}</span>
                                </div>
                              )}
                              <span className="hidden sm:inline">•</span>
                              <span className="text-xs sm:text-sm">{format(new Date(post.createdAt), 'MMM dd, yyyy')}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-gray-500 text-xs sm:text-sm">
                              <span>Views: {post.currentViews}/{post.viewLimit || '∞'}</span>
                              <span>Likes: {post.currentLikes}/{post.likeLimit || '∞'}</span>
                              <span>Comments: {post.currentComments}/{post.commentLimit || '∞'}</span>
                            </div>
                          </div>
                        </div>
                        
                        {/* Delete Button */}
                        <div className="w-full sm:w-auto sm:flex-shrink-0">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button 
                                variant="destructive" 
                                size="sm"
                                disabled={deletePostMutation.isPending}
                                className="w-full sm:w-auto"
                                data-testid={`button-delete-post-${post.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Post</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete the post "{post.title || 'Untitled'}" by {post.author?.username}? 
                                  This will permanently delete the post and all its comments and interactions. 
                                  This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deletePostMutation.mutate(post.id)}
                                  className="bg-red-600 hover:bg-red-700"
                                >
                                  Delete Post
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    </CardHeader>
                    
                    <CardContent className="space-y-4">
                      {/* Full Post Content */}
                      {post.content && (
                        <div className="prose prose-sm max-w-none">
                          <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">
                            {post.content}
                          </p>
                        </div>
                      )}
                      
                      {/* Full-size YouTube Video Display */}
                      {post.youtubeUrl && (
                        <div className="rounded-lg overflow-hidden bg-gray-100">
                          <div className="aspect-video">
                            <YouTubePlayer 
                              videoUrl={post.youtubeUrl} 
                              className="w-full h-full"
                            />
                          </div>
                        </div>
                      )}

                      {/* Full-size Pinterest Pin Display */}
                      {post.pinterestUrl && (
                        <div className="rounded-lg overflow-hidden bg-gray-100">
                          <PinterestPlayer 
                            pinUrl={post.pinterestUrl} 
                            className="w-full"
                          />
                        </div>
                      )}
                      
                      {/* Additional Post Details */}
                      <div className="border-t pt-4 mt-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">Views</span>
                            <span className="text-gray-600">{post.currentViews} / {post.viewLimit || '∞'}</span>
                          </div>
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">Likes</span>
                            <span className="text-gray-600">{post.currentLikes} / {post.likeLimit || '∞'}</span>
                          </div>
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">Dislikes</span>
                            <span className="text-gray-600">{post.currentDislikes} / {post.dislikeLimit || '∞'}</span>
                          </div>
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">Comments</span>
                            <span className="text-gray-600">{post.currentComments} / {post.commentLimit || '∞'}</span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>
          </div>
        </div>
      </Tabs>
    </div>
  );
}