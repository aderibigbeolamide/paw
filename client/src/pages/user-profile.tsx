import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import FollowButton from "@/components/follow-button";
import BackButton from "@/components/back-button";
import { ProfilePictureUpload } from "@/components/profile-picture-upload";
import PinterestPlayer from "@/components/pinterest-player";
import YouTubePlayer from "@/components/youtube-player";
import { useAuth } from "@/lib/auth";
import { useParams, useLocation } from "wouter";
import { 
  User, 
  Calendar,
  FileText,
  Settings,
  Loader2,
  Shield,
  Grid3X3,
  Users,
  UserPlus,
  Video
} from "lucide-react";
import { format } from "date-fns";
import type { Post, User as UserType, UserWithFollowCounts } from "@shared/schema";

export default function UserProfilePage() {
  const { user } = useAuth();
  const params = useParams();
  const [, setLocation] = useLocation();
  const profileUserId = params.userId;
  const isOwnProfile = profileUserId === user?.id;
  const [activeTab, setActiveTab] = useState<string>("posts");

  // Fetch profile user data
  const { data: profileUser, isLoading: profileLoading } = useQuery<UserWithFollowCounts>({
    queryKey: [`/api/users/${profileUserId}`],
    queryFn: async () => {
      const response = await fetch(`/api/users/${profileUserId}?currentUserId=${user?.id || ''}`);
      if (!response.ok) throw new Error('Failed to fetch user');
      return response.json();
    },
    enabled: !!profileUserId,
    refetchOnWindowFocus: true, // Refetch when window regains focus
  });

  // Fetch user's posts
  const { data: userPosts = [], isLoading: postsLoading } = useQuery<Post[]>({
    queryKey: ["/api/posts", { userId: profileUserId }],
    queryFn: async () => {
      const response = await fetch(`/api/posts?userId=${profileUserId}&limit=100`);
      if (!response.ok) throw new Error('Failed to fetch user posts');
      return response.json();
    },
    enabled: !!profileUserId,
  });

  // Fetch followers
  const { data: followers = [], isLoading: followersLoading } = useQuery<UserWithFollowCounts[]>({
    queryKey: [`/api/users/${profileUserId}/followers`],
    enabled: !!profileUserId,
    refetchOnWindowFocus: true,
  });

  // Fetch following
  const { data: following = [], isLoading: followingLoading } = useQuery<UserWithFollowCounts[]>({
    queryKey: [`/api/users/${profileUserId}/following`],
    enabled: !!profileUserId,
    refetchOnWindowFocus: true,
  });

  // Loading state
  if (profileLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4" />
          <p>Loading profile...</p>
        </div>
      </div>
    );
  }

  // User not found
  if (!profileUser) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">User not found</h1>
          <p className="text-gray-600">The user you're looking for doesn't exist.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Back Button - Sticky/Floating */}
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 px-4 py-3 shadow-sm">
        <div className="max-w-6xl mx-auto">
          <BackButton />
        </div>
      </div>
      <div className="max-w-4xl mx-auto py-8 px-4">
        <div className="space-y-8">
          {/* Instagram-like Profile Header */}
          <div className="bg-white rounded-xl shadow-sm p-8">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-8">
              {/* Profile Picture */}
              <ProfilePictureUpload 
                user={profileUser} 
                currentUserId={user?.id}
                onAvatarUpdate={(newAvatarUrl) => {
                  // Update local state if needed - queries will auto-invalidate
                  console.log('Avatar updated:', newAvatarUrl);
                }}
              />
              
              {/* Profile Info */}
              <div className="flex-1 space-y-4">
                {/* Username and actions */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="flex items-center gap-3">
                    <h1 className="text-2xl font-bold">{profileUser.username}</h1>
                    {profileUser.isAdmin && (
                      <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-200">
                        <Shield className="w-3 h-3 mr-1" />
                        ADMIN
                      </Badge>
                    )}
                  </div>
                  
                  {/* Action buttons */}
                  <div className="flex gap-3">
                    {isOwnProfile ? (
                      <Button 
                        variant="outline" 
                        data-testid="button-settings"
                        onClick={() => {
                          // TODO: Navigate to settings page
                          alert('Settings functionality coming soon!');
                        }}
                      >
                        <Settings className="w-4 h-4 mr-2" />
                        Settings
                      </Button>
                    ) : (
                      <FollowButton
                        userId={profileUser.id}
                        username={profileUser.username}
                        isFollowing={profileUser.isFollowing || false}
                        followersCount={profileUser.followersCount}
                        className="px-6"
                      />
                    )}
                  </div>
                </div>
                
                {/* Stats */}
                <div className="flex gap-8">
                  <div className="text-center">
                    <div className="text-xl font-bold">{userPosts.length}</div>
                    <div className="text-gray-600 text-sm">posts</div>
                  </div>
                  <div 
                    className="text-center cursor-pointer hover:text-gray-900" 
                    data-testid="followers-count"
                    onClick={() => setActiveTab("followers")}
                  >
                    <div className="text-xl font-bold">{profileUser.followersCount || 0}</div>
                    <div className="text-gray-600 text-sm">followers</div>
                  </div>
                  <div 
                    className="text-center cursor-pointer hover:text-gray-900" 
                    data-testid="following-count"
                    onClick={() => setActiveTab("following")}
                  >
                    <div className="text-xl font-bold">{profileUser.followingCount || 0}</div>
                    <div className="text-gray-600 text-sm">following</div>
                  </div>
                </div>
                
                {/* Bio/Email */}
                <div className="text-gray-600">
                  <p className="flex items-center gap-2">
                    <User className="w-4 h-4" />
                    {profileUser.email}
                  </p>
                  <p className="text-sm flex items-center gap-2 mt-1">
                    <Calendar className="w-4 h-4" />
                    Joined {format(new Date(profileUser.createdAt), 'MMMM yyyy')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Content Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="posts" className="flex items-center gap-2">
                <Grid3X3 className="w-4 h-4" />
                Posts
              </TabsTrigger>
              <TabsTrigger value="followers" className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                Followers ({profileUser.followersCount || 0})
              </TabsTrigger>
              <TabsTrigger value="following" className="flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                Following ({profileUser.followingCount || 0})
              </TabsTrigger>
            </TabsList>

            {/* Posts Grid */}
            <TabsContent value="posts" className="space-y-6">
              {postsLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4" />
                  <p>Loading posts...</p>
                </div>
              ) : userPosts.length === 0 ? (
                <div className="text-center py-12">
                  <Grid3X3 className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No posts yet</h3>
                  <p className="text-gray-500">
                    {isOwnProfile ? "Share your first post!" : `${profileUser.username} hasn't posted anything yet.`}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {userPosts.map((post) => (
                    <Card key={post.id} className="hover:shadow-lg transition-shadow cursor-pointer overflow-hidden flex flex-col h-full">
                      {/* Media Display - Pinterest and YouTube */}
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

                      <CardContent className="p-4 flex-1 flex flex-col">
                        <h3 className="font-medium text-sm mb-2 line-clamp-2">
                          {post.title || "Untitled"}
                        </h3>
                        <p className="text-xs text-gray-500 mb-2 line-clamp-3">
                          {post.content}
                        </p>
                        <div className="flex justify-between text-xs text-gray-400 mt-auto">
                          <span>{post.currentViews}/{post.viewLimit} views</span>
                          <span>{format(new Date(post.createdAt), 'MMM dd')}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Followers Tab */}
            <TabsContent value="followers" className="space-y-6">
              {followersLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4" />
                  <p>Loading followers...</p>
                </div>
              ) : followers.length === 0 ? (
                <div className="text-center py-12">
                  <Users className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No followers yet</h3>
                  <p className="text-gray-500">
                    {isOwnProfile ? "Share your content to gain followers!" : `${profileUser.username} doesn't have any followers yet.`}
                  </p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {followers.map((follower) => (
                    <Card key={follower.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${
                              follower.username.length % 2 === 0 
                                ? "from-purple-400 to-pink-400" 
                                : "from-blue-400 to-green-400"
                            } flex items-center justify-center text-white font-medium`}>
                              {follower.username.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <button 
                                className="font-medium hover:underline"
                                onClick={() => setLocation(`/profile/${follower.id}`)}
                                data-testid={`button-profile-${follower.id}`}
                              >
                                {follower.username}
                              </button>
                              <p className="text-gray-600 text-sm">{follower.followersCount} followers</p>
                              {follower.isAdmin && (
                                <Badge variant="secondary" className="ml-2 text-xs">
                                  <Shield className="w-3 h-3 mr-1" />
                                  Admin
                                </Badge>
                              )}
                            </div>
                          </div>
                          {user && user.id !== follower.id && (
                            <FollowButton
                              userId={follower.id}
                              username={follower.username}
                              isFollowing={!!follower.isFollowing}
                              followersCount={follower.followersCount}
                              className="text-xs h-8 px-3"
                            />
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Following Tab */}
            <TabsContent value="following" className="space-y-6">
              {followingLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4" />
                  <p>Loading following...</p>
                </div>
              ) : following.length === 0 ? (
                <div className="text-center py-12">
                  <UserPlus className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">Not following anyone</h3>
                  <p className="text-gray-500">
                    {isOwnProfile ? "Discover users to follow!" : `${profileUser.username} isn't following anyone yet.`}
                  </p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {following.map((followedUser) => (
                    <Card key={followedUser.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${
                              followedUser.username.length % 2 === 0 
                                ? "from-purple-400 to-pink-400" 
                                : "from-blue-400 to-green-400"
                            } flex items-center justify-center text-white font-medium`}>
                              {followedUser.username.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <button 
                                className="font-medium hover:underline"
                                onClick={() => setLocation(`/profile/${followedUser.id}`)}
                                data-testid={`button-profile-${followedUser.id}`}
                              >
                                {followedUser.username}
                              </button>
                              <p className="text-gray-600 text-sm">{followedUser.followersCount} followers</p>
                              {followedUser.isAdmin && (
                                <Badge variant="secondary" className="ml-2 text-xs">
                                  <Shield className="w-3 h-3 mr-1" />
                                  Admin
                                </Badge>
                              )}
                            </div>
                          </div>
                          {user && user.id !== followedUser.id && (
                            <FollowButton
                              userId={followedUser.id}
                              username={followedUser.username}
                              isFollowing={!!followedUser.isFollowing}
                              followersCount={followedUser.followersCount}
                              className="text-xs h-8 px-3"
                            />
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}