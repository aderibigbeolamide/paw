import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import CreatePostModal from "@/components/create-post-modal";
import FollowButton from "@/components/follow-button";
import BackButton from "@/components/back-button";
import PinterestPlayer from "@/components/pinterest-player";
import YouTubePlayer from "@/components/youtube-player";
import { useAuth } from "@/lib/auth";
import { useLocation, useParams } from "wouter";
import { useEffect, useState } from "react";
import { 
  User, 
  Heart, 
  MessageCircle, 
  Share2, 
  Calendar,
  FileText,
  Settings,
  Edit3,
  Check,
  X,
  Loader2,
  Lock,
  Shield,
  Users,
  UserPlus,
  Camera,
  Eye,
  ThumbsUp,
  ThumbsDown,
  EyeOff
} from "lucide-react";
import { format } from "date-fns";

import { useToast } from "@/hooks/use-toast";
import type { Post, Comment, User as UserType, UserWithFollowCounts } from "@shared/schema";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [, setLocation] = useLocation();
  const params = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Get user ID from params or use current user
  const profileUserId = params.userId || user?.id;
  const isOwnProfile = profileUserId === user?.id;
  
  // Username editing state
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState(user?.username || "");
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);

  // Password change state
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Create post modal state
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Profile picture upload state
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Redirect if not authenticated and trying to view own profile
  useEffect(() => {
    if (!user && !profileUserId) {
      setLocation("/auth");
    }
  }, [user, profileUserId, setLocation]);

  // Fetch profile user data  
  const { data: profileUser, isLoading: profileLoading } = useQuery<UserWithFollowCounts>({
    queryKey: [`/api/users/${profileUserId || user?.id}`],
    queryFn: async () => {
      const targetUserId = profileUserId || user?.id;
      const response = await fetch(`/api/users/${targetUserId}?currentUserId=${user?.id || ''}`);
      if (!response.ok) throw new Error('Failed to fetch user');
      return response.json();
    },
    enabled: !!(profileUserId || user?.id),
    refetchOnWindowFocus: true, // Refetch when window regains focus
  });

  // Fetch user's posts
  const { data: userPosts = [], isLoading: postsLoading } = useQuery<Post[]>({
    queryKey: ["/api/posts", { userId: profileUserId }],
    enabled: !!profileUserId,
  });

  // Fetch followers with enhanced data for own profile  
  const { data: followers = [], isLoading: followersLoading } = useQuery<UserWithFollowCounts[]>({
    queryKey: [`/api/users/${profileUserId || user?.id}/followers`],
    enabled: !!(profileUserId || user?.id),
    refetchOnWindowFocus: true,
  });

  // Fetch following with enhanced data for own profile
  const { data: following = [], isLoading: followingLoading } = useQuery<UserWithFollowCounts[]>({
    queryKey: [`/api/users/${profileUserId || user?.id}/following`],
    enabled: !!(profileUserId || user?.id),
    refetchOnWindowFocus: true,
  });

  // Fetch user statistics
  const { data: userStats } = useQuery({
    queryKey: ["/api/users", profileUserId, "stats"],
    queryFn: async () => {
      // Calculate stats from posts data
      const totalPosts = userPosts.length;
      const totalViews = userPosts.reduce((sum, post) => sum + post.currentViews, 0);
      
      return {
        totalPosts,
        totalViews,
        totalLikes: Math.floor(totalViews * 0.1),
        totalComments: Math.floor(totalViews * 0.05),
        avgViewsPerPost: totalPosts > 0 ? Math.round(totalViews / totalPosts) : 0,
        activePostsCount: userPosts.filter(post => post.currentViews < post.viewLimit).length,
        completedPostsCount: userPosts.filter(post => post.currentViews >= post.viewLimit).length,
      };
    },
    enabled: !!userPosts.length,
  });

  // Check username availability
  const checkUsernameAvailability = async (username: string) => {
    if (!username || username === user?.username) {
      setUsernameAvailable(null);
      return;
    }
    
    setCheckingUsername(true);
    try {
      const response = await fetch(`/api/users/check-username/${encodeURIComponent(username)}`);
      const data = await response.json();
      setUsernameAvailable(data.available);
    } catch (error) {
      console.error("Error checking username:", error);
      setUsernameAvailable(null);
    } finally {
      setCheckingUsername(false);
    }
  };

  // Update username mutation
  const updateUsernameMutation = useMutation({
    mutationFn: async (username: string) => {
      const response = await fetch(`/api/users/${user?.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to update username");
      }
      
      return response.json();
    },
    onSuccess: async (updatedUser: any) => {
      // Directly use the server response which contains all fields
      setUser(updatedUser);
      
      setIsEditingUsername(false);
      toast({
        title: "Username updated",
        description: "Your username has been successfully changed.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update username",
        variant: "destructive",
      });
    },
  });

  // Handle username change
  const handleUsernameChange = (value: string) => {
    setNewUsername(value);
    // Debounce the username check
    const timer = setTimeout(() => {
      checkUsernameAvailability(value);
    }, 500);
    return () => clearTimeout(timer);
  };

  const handleSaveUsername = () => {
    if (!newUsername.trim() || !usernameAvailable) return;
    updateUsernameMutation.mutate(newUsername.trim());
  };

  const handleCancelEdit = () => {
    setIsEditingUsername(false);
    setNewUsername(user?.username || "");
    setUsernameAvailable(null);
  };

  // Password change mutation
  const changePasswordMutation = useMutation({
    mutationFn: async (passwordData: { currentPassword: string; newPassword: string }) => {
      const response = await fetch(`/api/users/${user?.id}/password`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(passwordData),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to change password");
      }
      
      return response.json();
    },
    onSuccess: () => {
      setIsChangingPassword(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Password changed",
        description: "Your password has been successfully updated.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to change password",
        variant: "destructive",
      });
    },
  });

  const handleChangePassword = () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast({
        title: "Error",
        description: "Please fill in all password fields",
        variant: "destructive",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: "Error",
        description: "New passwords do not match",
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 6) {
      toast({
        title: "Error",
        description: "Password must be at least 6 characters long",
        variant: "destructive",
      });
      return;
    }

    changePasswordMutation.mutate({
      currentPassword,
      newPassword,
    });
  };

  const handleCancelPasswordChange = () => {
    setIsChangingPassword(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  // Profile picture upload handler
  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    // Validate file is an image
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Error",
        description: "Please select an image file",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (2MB limit)
    if (file.size > 2 * 1024 * 1024) {
      toast({
        title: "Error",
        description: "Image size must be less than 2MB",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploadingAvatar(true);

      // Create FormData and upload
      const formData = new FormData();
      formData.append('avatar', file);

      const response = await fetch(`/api/users/${user.id}/avatar`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to upload profile picture');
      }

      const data = await response.json();

      // Update auth context with new user data (if uploading for self)
      if (data.user && isOwnProfile) {
        setUser(data.user);
      }

      // Invalidate queries to refetch user data
      queryClient.invalidateQueries({ queryKey: [`/api/users/${profileUserId || user.id}`] });
      
      // Also invalidate the auth user query if it's own profile
      if (isOwnProfile) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.id}`] });
      }

      toast({
        title: "Success",
        description: "Profile picture updated successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to upload profile picture",
        variant: "destructive",
      });
    } finally {
      setUploadingAvatar(false);
      // Reset file input
      event.target.value = '';
    }
  };

  if (!user) {
    return null; // Will redirect
  }

  // Use profileUser data for display, fallback to user for loading states
  const displayUser = profileUser || user;
  
  // Use actual user creation date from database
  const joinDate = displayUser.createdAt ? new Date(displayUser.createdAt) : new Date();

  return (
    <div className="min-h-screen bg-viewlimit-background">
      {/* Back Button - Sticky/Floating */}
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 px-4 py-3 shadow-sm">
        <div className="max-w-6xl mx-auto">
          <BackButton />
        </div>
      </div>
      
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            {/* Profile Picture */}
            <div className="relative group flex-shrink-0">
              <div className="w-20 sm:w-24 h-20 sm:h-24 rounded-full overflow-hidden bg-viewlimit-secondary flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity mx-auto sm:mx-0">
                {displayUser.avatar ? (
                  <img 
                    src={displayUser.avatar} 
                    alt={displayUser.username}
                    className="w-full h-full object-cover"
                    data-testid="img-profile-avatar"
                  />
                ) : (
                  <User className="w-10 sm:w-12 h-10 sm:h-12 text-white" />
                )}
                {uploadingAvatar && (
                  <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                    <Loader2 className="w-6 sm:w-8 h-6 sm:h-8 text-white animate-spin" />
                  </div>
                )}
              </div>
              
              {/* Upload button overlay - only show for own profile */}
              {isOwnProfile && (
                <label 
                  htmlFor="avatar-upload" 
                  className="absolute bottom-0 right-0 bg-viewlimit-primary hover:bg-viewlimit-primary/90 text-white rounded-full p-2 cursor-pointer shadow-lg transition-colors"
                  data-testid="button-upload-avatar"
                >
                  <Camera className="w-3 sm:w-4 h-3 sm:h-4" />
                  <input
                    id="avatar-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                    disabled={uploadingAvatar}
                  />
                </label>
              )}
            </div>
            
            <div className="flex-1 w-full">
              {/* Username Section */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                {!isEditingUsername ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-bold text-viewlimit-text break-all">{displayUser.username}</h1>
                    {displayUser.isAdmin && (
                      <Badge variant="secondary" className="bg-viewlimit-primary text-white w-fit">
                        Admin
                      </Badge>
                    )}
                    {/* Only show edit button on own profile */}
                    {isOwnProfile && (
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => setIsEditingUsername(true)}
                        className="text-viewlimit-primary hover:text-viewlimit-primary/80"
                        data-testid="button-edit-username"
                      >
                        <Edit3 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2 w-full">
                    <div className="relative flex-1">
                      <Input
                        value={newUsername}
                        onChange={(e) => handleUsernameChange(e.target.value)}
                        className="text-lg sm:text-xl font-bold w-full"
                        placeholder="Enter username"
                        data-testid="input-username"
                      />
                      {checkingUsername && (
                        <Loader2 className="w-4 h-4 animate-spin absolute right-2 top-1/2 transform -translate-y-1/2" />
                      )}
                      {!checkingUsername && usernameAvailable === true && (
                        <Check className="w-4 h-4 text-green-500 absolute right-2 top-1/2 transform -translate-y-1/2" />
                      )}
                      {!checkingUsername && usernameAvailable === false && (
                        <X className="w-4 h-4 text-red-500 absolute right-2 top-1/2 transform -translate-y-1/2" />
                      )}
                    </div>
                    <Button 
                      size="sm" 
                      onClick={handleSaveUsername}
                      disabled={!newUsername.trim() || usernameAvailable !== true || updateUsernameMutation.isPending}
                      data-testid="button-save-username"
                    >
                      {updateUsernameMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={handleCancelEdit}
                      data-testid="button-cancel-edit"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                )}
                
                {/* Only show admin control on own profile */}
                {displayUser.isAdmin && !isEditingUsername && isOwnProfile && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setLocation('/admin')}
                    className="bg-viewlimit-primary/10 border-viewlimit-primary text-viewlimit-primary hover:bg-viewlimit-primary hover:text-white w-full sm:w-auto"
                    data-testid="button-admin-control"
                  >
                    <Shield className="w-4 h-4 mr-2" />
                    Admin Control
                  </Button>
                )}
              </div>
              
              {/* Username availability message */}
              {isEditingUsername && newUsername && newUsername !== user.username && (
                <div className="text-xs sm:text-sm mb-2">
                  {checkingUsername && (
                    <span className="text-gray-500">Checking availability...</span>
                  )}
                  {!checkingUsername && usernameAvailable === true && (
                    <span className="text-green-600">Username is available!</span>
                  )}
                  {!checkingUsername && usernameAvailable === false && (
                    <span className="text-red-600">Username is already taken</span>
                  )}
                </div>
              )}
              
              <p className="text-gray-600 text-sm break-all" data-testid="text-user-email">{displayUser.email}</p>
              <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-3">
                <div className="flex items-center gap-1 text-xs sm:text-sm text-gray-500">
                  <Calendar className="w-4 h-4 flex-shrink-0" />
                  <span className="break-all">Joined {format(joinDate, 'MMM yyyy')}</span>
                </div>
              </div>
              
              {/* Follow counts with real data */}
              <div className="flex items-center gap-4 sm:gap-6 mt-4 text-sm">
                <div className="text-center">
                  <div className="font-bold text-base sm:text-lg" data-testid="count-followers">{profileUser?.followersCount || 0}</div>
                  <div className="text-gray-500 text-xs sm:text-sm">Followers</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-base sm:text-lg" data-testid="count-following">{profileUser?.followingCount || 0}</div>
                  <div className="text-gray-500 text-xs sm:text-sm">Following</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <Tabs defaultValue="posts" className="space-y-6">
          <TabsList className={`grid w-full ${isOwnProfile ? 'grid-cols-4' : 'grid-cols-3'}`}>
            <TabsTrigger value="posts" data-testid="tab-posts" className="text-xs sm:text-sm">
              <FileText className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">{isOwnProfile ? 'My Posts' : `Posts`}</span>
            </TabsTrigger>
            <TabsTrigger value="followers" data-testid="tab-followers" className="text-xs sm:text-sm">
              <Users className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Followers ({profileUser?.followersCount || 0})</span>
            </TabsTrigger>
            <TabsTrigger value="following" data-testid="tab-following" className="text-xs sm:text-sm">
              <UserPlus className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Following ({profileUser?.followingCount || 0})</span>
            </TabsTrigger>
            {isOwnProfile && (
              <TabsTrigger value="settings" data-testid="tab-settings" className="text-xs sm:text-sm">
                <Settings className="w-4 h-4 sm:mr-2" />
                <span className="hidden sm:inline">Settings</span>
              </TabsTrigger>
            )}
          </TabsList>

          {/* Posts Tab */}
          <TabsContent value="posts" className="space-y-6 w-full">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold">{isOwnProfile ? 'My Posts' : `${displayUser.username}'s Posts`}</h2>
                <p className="text-gray-600 text-sm">{isOwnProfile ? 'Manage and track your posts' : `Check out ${displayUser.username}'s posts`}</p>
              </div>
              {isOwnProfile && (
                <Button 
                  onClick={() => setShowCreateModal(true)}
                  className="bg-viewlimit-primary hover:bg-viewlimit-primary/90 w-full sm:w-auto" 
                  data-testid="button-create-post"
                >
                  <Edit3 className="w-4 h-4 mr-2" />
                  Create Post
                </Button>
              )}
            </div>

            {postsLoading ? (
              <div className="text-center py-12">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-gray-400" />
                <p className="text-gray-600">Loading your posts...</p>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
              {userPosts.map((post) => {
                // Calculate if post should be hidden based on ALL limits being reached
                const viewLimitReached = post.viewLimit > 0 && post.currentViews >= post.viewLimit;
                const likeLimitReached = post.likeLimit > 0 && post.currentLikes >= post.likeLimit;
                const dislikeLimitReached = post.dislikeLimit > 0 && post.currentDislikes >= post.dislikeLimit;
                const commentLimitReached = post.commentLimit > 0 && post.currentComments >= post.commentLimit;
                
                // Check if any limits are configured
                const hasAnyLimit = post.viewLimit > 0 || post.likeLimit > 0 || post.dislikeLimit > 0 || post.commentLimit > 0;
                
                // Check if all configured limits are reached (only show badge if there are limits AND all are reached)
                const allLimitsReached = hasAnyLimit && 
                  (post.viewLimit === 0 || viewLimitReached) &&
                  (post.likeLimit === 0 || likeLimitReached) &&
                  (post.dislikeLimit === 0 || dislikeLimitReached) &&
                  (post.commentLimit === 0 || commentLimitReached);
                
                return (
                  <Card key={post.id} className="hover:shadow-md transition-shadow overflow-hidden flex flex-col h-full">
                    {/* Media Display - Top of card for prominence */}
                    <div className="bg-gray-100 flex-shrink-0 flex items-center justify-center" style={{ minHeight: '300px', maxHeight: '450px', height: '350px' }}>
                      {post.pinterestUrl && (
                        <div className="h-full w-full flex">
                          <PinterestPlayer pinUrl={post.pinterestUrl} className="w-full h-full" />
                        </div>
                      )}
                      {post.youtubeUrl && (
                        <div className="w-full h-full flex items-center justify-center">
                          <div className="aspect-video w-full">
                            <YouTubePlayer videoUrl={post.youtubeUrl} />
                          </div>
                        </div>
                      )}
                    </div>

                    <CardHeader className="flex-shrink-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <CardTitle className="text-base line-clamp-2">{post.title || 'Untitled Post'}</CardTitle>
                          <CardDescription className="mt-1 line-clamp-2 text-xs">{post.content.slice(0, 100)}...</CardDescription>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {post.isHidden ? (
                            <Badge variant="destructive" className="flex items-center gap-0.5 text-xs">
                              <EyeOff className="w-2.5 h-2.5" />
                              Hidden
                            </Badge>
                          ) : (
                            <Badge variant="default" className="flex items-center gap-0.5 text-xs bg-green-500">
                              <Eye className="w-2.5 h-2.5" />
                              Active
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 overflow-y-auto">
                      <div className="space-y-3">

                        {/* All Limits Display */}
                        <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                          <h4 className="font-semibold text-xs text-gray-700 mb-1">Limits</h4>
                          
                          {/* View Limit */}
                          {post.viewLimit > 0 ? (
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-xs">
                                <div className="flex items-center gap-0.5">
                                  <Eye className="w-3 h-3 text-gray-600" />
                                  <span className="text-gray-700">Views</span>
                                </div>
                                <span className="font-medium text-xs">{post.currentViews}/{post.viewLimit}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-1.5">
                                <div 
                                  className={`h-1.5 rounded-full transition-all duration-300 ${
                                    viewLimitReached ? 'bg-red-500' : 'bg-viewlimit-primary'
                                  }`}
                                  style={{ 
                                    width: `${Math.min((post.currentViews / post.viewLimit) * 100, 100)}%` 
                                  }}
                                ></div>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-xs">
                                <div className="flex items-center gap-0.5">
                                  <Eye className="w-3 h-3 text-gray-600" />
                                  <span className="text-gray-700">Views</span>
                                </div>
                                <span className="font-medium text-green-600 text-xs">{post.currentViews} (Unlimited)</span>
                              </div>
                            </div>
                          )}

                          {/* Like Limit */}
                          {post.likeLimit > 0 && (
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-xs">
                                <div className="flex items-center gap-0.5">
                                  <ThumbsUp className="w-3 h-3 text-gray-600" />
                                  <span className="text-gray-700">Likes</span>
                                </div>
                                <span className="font-medium text-xs">{post.currentLikes}/{post.likeLimit}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-1.5">
                                <div 
                                  className={`h-1.5 rounded-full transition-all duration-300 ${
                                    likeLimitReached ? 'bg-red-500' : 'bg-green-500'
                                  }`}
                                  style={{ 
                                    width: `${Math.min((post.currentLikes / post.likeLimit) * 100, 100)}%` 
                                  }}
                                ></div>
                              </div>
                            </div>
                          )}

                          {/* Dislike Limit */}
                          {post.dislikeLimit > 0 && (
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-xs">
                                <div className="flex items-center gap-0.5">
                                  <ThumbsDown className="w-3 h-3 text-gray-600" />
                                  <span className="text-gray-700">Dislikes</span>
                                </div>
                                <span className="font-medium text-xs">{post.currentDislikes}/{post.dislikeLimit}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-1.5">
                                <div 
                                  className={`h-1.5 rounded-full transition-all duration-300 ${
                                    dislikeLimitReached ? 'bg-red-500' : 'bg-orange-500'
                                  }`}
                                  style={{ 
                                    width: `${Math.min((post.currentDislikes / post.dislikeLimit) * 100, 100)}%` 
                                  }}
                                ></div>
                              </div>
                            </div>
                          )}

                          {/* Comment Limit */}
                          {post.commentLimit > 0 && (
                            <div className="space-y-0.5">
                              <div className="flex justify-between text-xs">
                                <div className="flex items-center gap-0.5">
                                  <MessageCircle className="w-3 h-3 text-gray-600" />
                                  <span className="text-gray-700">Comments</span>
                                </div>
                                <span className="font-medium text-xs">{post.currentComments}/{post.commentLimit}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-1.5">
                                <div 
                                  className={`h-1.5 rounded-full transition-all duration-300 ${
                                    commentLimitReached ? 'bg-red-500' : 'bg-purple-500'
                                  }`}
                                  style={{ 
                                    width: `${Math.min((post.currentComments / post.commentLimit) * 100, 100)}%` 
                                  }}
                                ></div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Post Date */}
                        <div className="flex items-center justify-between text-sm text-gray-600">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            <span>Created {format(new Date(post.createdAt), 'MMM d, yyyy')}</span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

              {userPosts.length === 0 && (
                <Card className="text-center py-12">
                  <CardContent>
                    <FileText className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <h3 className="text-lg font-medium mb-2">No posts yet</h3>
                    <p className="text-gray-600 mb-6">Start sharing your content with view limits</p>
                    <Button 
                      onClick={() => setShowCreateModal(true)} 
                      className="bg-viewlimit-primary hover:bg-viewlimit-primary/90"
                    >
                      <Edit3 className="w-4 h-4 mr-2" />
                      Create Your First Post
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
            )}
          </TabsContent>

          {/* Followers Tab */}
          <TabsContent value="followers" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold">Followers</h2>
                <p className="text-gray-600">People who follow you</p>
              </div>
            </div>

            {followersLoading ? (
              <div className="text-center py-8">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4" />
                <p>Loading followers...</p>
              </div>
            ) : followers.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Users className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                  <h3 className="text-lg font-medium mb-2">No followers yet</h3>
                  <p className="text-gray-600">Share interesting content to attract followers!</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {followers.map((follower) => (
                  <Card key={follower.id} className="hover:shadow-md transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-semibold">
                            {follower.username?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="font-medium text-lg">{follower.username}</h3>
                            <p className="text-gray-600 text-sm">{follower.email}</p>
                            <p className="text-gray-500 text-xs">
                              {follower.followersCount || 0} followers • {follower.followingCount || 0} following
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          {follower.isAdmin && (
                            <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
                              <Shield className="w-3 h-3 mr-1" />
                              Admin
                            </Badge>
                          )}
                          <FollowButton 
                            userId={follower.id} 
                            username={follower.username || follower.email}
                            isFollowing={follower.isFollowing || false}
                            followersCount={follower.followersCount || 0}
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Following Tab */}
          <TabsContent value="following" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold">Following</h2>
                <p className="text-gray-600">People you follow</p>
              </div>
            </div>

            {followingLoading ? (
              <div className="text-center py-8">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4" />
                <p>Loading following...</p>
              </div>
            ) : following.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <UserPlus className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                  <h3 className="text-lg font-medium mb-2">Not following anyone yet</h3>
                  <p className="text-gray-600">Discover and follow interesting users!</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {following.map((followedUser) => (
                  <Card key={followedUser.id} className="hover:shadow-md transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-500 to-blue-600 flex items-center justify-center text-white font-semibold">
                            {followedUser.username?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="font-medium text-lg">{followedUser.username}</h3>
                            <p className="text-gray-600 text-sm">{followedUser.email}</p>
                            <p className="text-gray-500 text-xs">
                              {followedUser.followersCount || 0} followers • {followedUser.followingCount || 0} following
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          {followedUser.isAdmin && (
                            <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
                              <Shield className="w-3 h-3 mr-1" />
                              Admin
                            </Badge>
                          )}
                          <FollowButton 
                            userId={followedUser.id} 
                            username={followedUser.username || followedUser.email}
                            isFollowing={true}
                            followersCount={followedUser.followersCount || 0}
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Account Settings</CardTitle>
                <CardDescription>Manage your account settings and security</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-medium mb-2">Profile Information</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Username</label>
                      <div className="p-2 bg-gray-50 rounded border text-gray-600">
                        {user?.username}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Email</label>
                      <div className="p-2 bg-gray-50 rounded border text-gray-600 relative">
                        {user?.email}
                        <Lock className="w-4 h-4 absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-400" />
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                <div>
                  <h4 className="font-medium mb-2">Security</h4>
                  <div className="p-4 border rounded-lg bg-gray-50">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <p className="font-medium">Change Password</p>
                        <p className="text-sm text-gray-600">Update your account password</p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsChangingPassword(!isChangingPassword)}
                        data-testid="button-change-password"
                      >
                        <Lock className="w-4 h-4 mr-2" />
                        {isChangingPassword ? "Cancel" : "Change Password"}
                      </Button>
                    </div>

                    {isChangingPassword && (
                      <div className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium mb-1">Current Password</label>
                          <Input
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Enter current password"
                            data-testid="input-current-password"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">New Password</label>
                          <Input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Enter new password"
                            data-testid="input-new-password"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Confirm New Password</label>
                          <Input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm new password"
                            data-testid="input-confirm-password"
                          />
                        </div>
                        <div className="flex items-center space-x-2 pt-2">
                          <Button 
                            onClick={handleChangePassword}
                            disabled={changePasswordMutation.isPending}
                            data-testid="button-save-password"
                            className="bg-viewlimit-primary hover:bg-viewlimit-primary/90"
                          >
                            {changePasswordMutation.isPending ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Updating...
                              </>
                            ) : (
                              <>
                                <Check className="w-4 h-4 mr-2" />
                                Save Password
                              </>
                            )}
                          </Button>
                          <Button 
                            variant="outline" 
                            onClick={handleCancelPasswordChange}
                            disabled={changePasswordMutation.isPending}
                            data-testid="button-cancel-password"
                          >
                            <X className="w-4 h-4 mr-2" />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <Separator />

                <div>
                  <h4 className="font-medium mb-2 text-red-600">Danger Zone</h4>
                  <div className="p-4 border border-red-200 rounded-lg bg-red-50">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-red-800">Delete Account</p>
                        <p className="text-sm text-red-600">This action cannot be undone</p>
                      </div>
                      <Button variant="destructive" size="sm">
                        Delete Account
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Create Post Modal */}
      <CreatePostModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        onPostCreated={() => {
          queryClient.invalidateQueries({ queryKey: ["/api/posts", { userId: user?.id }] });
        }}
      />
    </div>
  );
}