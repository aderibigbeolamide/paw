import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import BackButton from "@/components/back-button";
import FollowButton from "@/components/follow-button";
import { Search, User, FileText, Loader2, Eye, Calendar, Shield } from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import type { PostWithAuthor, UserWithFollowCounts } from "@shared/schema";
import { format } from "date-fns";

interface SearchResults {
  posts: PostWithAuthor[];
  users: UserWithFollowCounts[];
}

export default function SearchPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [submittedQuery, setSubmittedQuery] = useState("");

  // Get query from URL params
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const query = urlParams.get('q');
    if (query) {
      setSearchQuery(query);
      setSubmittedQuery(query);
    }
  }, []);

  // Search results query
  const { data: results, isLoading, refetch } = useQuery<SearchResults>({
    queryKey: ['/api/search', submittedQuery, activeTab, user?.id],
    queryFn: async () => {
      const params = new URLSearchParams({
        q: submittedQuery,
        ...(activeTab !== 'all' && { type: activeTab }),
        ...(user?.id && { currentUserId: user.id }),
        limit: '20'
      });
      const response = await fetch(`/api/search?${params}`);
      if (!response.ok) throw new Error('Search failed');
      return response.json();
    },
    enabled: !!submittedQuery,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSubmittedQuery(searchQuery.trim());
      // Update URL
      const url = new URL(window.location.href);
      url.searchParams.set('q', searchQuery.trim());
      window.history.replaceState({}, '', url);
    }
  };

  const handleUserClick = (userId: string) => {
    setLocation(`/profile/${userId}`);
  };

  const handlePostClick = (postId: string) => {
    // Navigate to a post detail view (if implemented) or stay on search
    // For now, we'll just log it since there's no dedicated post page
    console.log(`Navigate to post: ${postId}`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="container mx-auto">
          <BackButton />
        </div>
      </div>

      <div className="container mx-auto px-4 py-6 max-w-4xl">
        {/* Search Bar */}
        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <Search className="w-6 h-6 text-gray-600" />
            <h1 className="text-2xl font-bold text-gray-900">Search</h1>
          </div>
          
          <form onSubmit={handleSearch} className="flex items-center gap-2 border border-gray-300 rounded-lg overflow-hidden focus-within:border-viewlimit-primary focus-within:ring-2 focus-within:ring-viewlimit-primary/20">
            <Search className="w-5 h-5 text-gray-400 ml-3" />
            <Input
              type="text"
              placeholder="Search for posts, users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 border-0 py-3 text-lg focus-visible:ring-0 focus-visible:outline-none"
              data-testid="input-search-page"
            />
            <Button 
              type="submit" 
              className="mr-1 px-4 py-2 rounded"
              data-testid="button-search-submit"
            >
              Search
            </Button>
          </form>
        </div>

        {/* Results */}
        {submittedQuery && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 text-gray-600">
              <span>Results for</span>
              <Badge variant="secondary" className="font-medium">
                {submittedQuery}
              </Badge>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="all" data-testid="tab-search-all">
                  All ({(results?.posts.length || 0) + (results?.users.length || 0)})
                </TabsTrigger>
                <TabsTrigger value="posts" data-testid="tab-search-posts">
                  <FileText className="w-4 h-4 mr-1" />
                  Posts ({results?.posts.length || 0})
                </TabsTrigger>
                <TabsTrigger value="users" data-testid="tab-search-users">
                  <User className="w-4 h-4 mr-1" />
                  Users ({results?.users.length || 0})
                </TabsTrigger>
              </TabsList>

              {isLoading ? (
                <div className="text-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-gray-400" />
                  <p className="text-gray-600">Searching...</p>
                </div>
              ) : (
                <>
                  {/* All Results */}
                  <TabsContent value="all" className="space-y-6">
                    {results?.users && results.users.length > 0 && (
                      <div>
                        <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                          <User className="w-5 h-5" />
                          People
                        </h3>
                        <div className="space-y-3">
                          {results.users.map((user) => (
                            <Card key={user.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => handleUserClick(user.id)}>
                              <CardContent className="p-4">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center space-x-3">
                                    <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                                      <User className="w-6 h-6 text-white" />
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h4 className="font-semibold text-gray-900">{user.username}</h4>
                                        {user.isAdmin && (
                                          <Badge variant="secondary" className="text-xs">
                                            <Shield className="w-3 h-3 mr-1" />
                                            Admin
                                          </Badge>
                                        )}
                                      </div>
                                      <p className="text-sm text-gray-600">{user.followersCount} followers · {user.followingCount} following</p>
                                      <p className="text-xs text-gray-500 flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        Joined {format(new Date(user.createdAt), 'MMMM yyyy')}
                                      </p>
                                    </div>
                                  </div>
                                  <div onClick={(e) => e.stopPropagation()}>
                                    <FollowButton
                                      userId={user.id}
                                      username={user.username}
                                      isFollowing={user.isFollowing || false}
                                      followersCount={user.followersCount}
                                    />
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    )}

                    {results?.posts && results.posts.length > 0 && (
                      <div>
                        <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                          <FileText className="w-5 h-5" />
                          Posts
                        </h3>
                        <div className="space-y-4">
                          {results.posts.map((post) => (
                            <Card key={post.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => handlePostClick(post.id)}>
                              <CardContent className="p-4">
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center space-x-3">
                                      <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-blue-600 rounded-full flex items-center justify-center">
                                        <User className="w-4 h-4 text-white" />
                                      </div>
                                      <div>
                                        <p className="font-medium text-gray-900">{post.author.username}</p>
                                        <p className="text-xs text-gray-500">{format(new Date(post.createdAt), 'MMM d, yyyy')}</p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-4 text-sm text-gray-500">
                                      <span className="flex items-center gap-1">
                                        <Eye className="w-4 h-4" />
                                        {post.currentViews}
                                      </span>
                                      {post.viewLimit > 0 && (
                                        <Badge variant="outline" className="text-xs">
                                          {post.viewLimit - post.currentViews} left
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                  <div>
                                    <h4 className="font-semibold text-gray-900 mb-1">{post.title}</h4>
                                    {post.excerpt && (
                                      <p className="text-gray-600 text-sm line-clamp-2">{post.excerpt}</p>
                                    )}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </div>
                    )}

                    {(!results?.posts?.length && !results?.users?.length) && (
                      <div className="text-center py-12">
                        <Search className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                        <h3 className="text-lg font-semibold text-gray-900 mb-2">No results found</h3>
                        <p className="text-gray-600">Try different keywords or check your spelling</p>
                      </div>
                    )}
                  </TabsContent>

                  {/* Posts Only */}
                  <TabsContent value="posts" className="space-y-4">
                    {results?.posts && results.posts.length > 0 ? (
                      results.posts.map((post) => (
                        <Card key={post.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => handlePostClick(post.id)}>
                          <CardContent className="p-4">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-3">
                                  <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-blue-600 rounded-full flex items-center justify-center">
                                    <User className="w-4 h-4 text-white" />
                                  </div>
                                  <div>
                                    <p className="font-medium text-gray-900">{post.author.username}</p>
                                    <p className="text-xs text-gray-500">{format(new Date(post.createdAt), 'MMM d, yyyy')}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4 text-sm text-gray-500">
                                  <span className="flex items-center gap-1">
                                    <Eye className="w-4 h-4" />
                                    {post.currentViews}
                                  </span>
                                  {post.viewLimit > 0 && (
                                    <Badge variant="outline" className="text-xs">
                                      {post.viewLimit - post.currentViews} left
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              <div>
                                <h4 className="font-semibold text-gray-900 mb-1">{post.title}</h4>
                                {post.excerpt && (
                                  <p className="text-gray-600 text-sm line-clamp-2">{post.excerpt}</p>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    ) : (
                      <div className="text-center py-12">
                        <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                        <h3 className="text-lg font-semibold text-gray-900 mb-2">No posts found</h3>
                        <p className="text-gray-600">Try different keywords or check your spelling</p>
                      </div>
                    )}
                  </TabsContent>

                  {/* Users Only */}
                  <TabsContent value="users" className="space-y-3">
                    {results?.users && results.users.length > 0 ? (
                      results.users.map((user) => (
                        <Card key={user.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => handleUserClick(user.id)}>
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-3">
                                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                                  <User className="w-6 h-6 text-white" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-semibold text-gray-900">{user.username}</h4>
                                    {user.isAdmin && (
                                      <Badge variant="secondary" className="text-xs">
                                        <Shield className="w-3 h-3 mr-1" />
                                        Admin
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-sm text-gray-600">{user.followersCount} followers · {user.followingCount} following</p>
                                  <p className="text-xs text-gray-500 flex items-center gap-1">
                                    <Calendar className="w-3 h-3" />
                                    Joined {format(new Date(user.createdAt), 'MMMM yyyy')}
                                  </p>
                                </div>
                              </div>
                              <div onClick={(e) => e.stopPropagation()}>
                                <FollowButton
                                  userId={user.id}
                                  username={user.username}
                                  isFollowing={user.isFollowing || false}
                                  followersCount={user.followersCount}
                                />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    ) : (
                      <div className="text-center py-12">
                        <User className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                        <h3 className="text-lg font-semibold text-gray-900 mb-2">No users found</h3>
                        <p className="text-gray-600">Try different keywords or check your spelling</p>
                      </div>
                    )}
                  </TabsContent>
                </>
              )}
            </Tabs>
          </div>
        )}

        {!submittedQuery && (
          <div className="text-center py-12">
            <Search className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Start searching</h3>
            <p className="text-gray-600">Find posts and people on Exusly</p>
          </div>
        )}
      </div>
    </div>
  );
}