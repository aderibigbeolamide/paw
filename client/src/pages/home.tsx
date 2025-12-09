import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import PullToRefresh from "react-pull-to-refresh";
import Header from "@/components/header";
import PostCard from "@/components/post-card";
import CreatePostModal from "@/components/create-post-modal";
import BottomNavigation from "@/components/bottom-navigation";
import AddToHomeScreen from "@/components/add-to-home-screen";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import type { PostWithAuthor } from "@shared/schema";

export default function Home() {
  const { user } = useAuth();
  const [sortBy, setSortBy] = useState("recent");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [allPosts, setAllPosts] = useState<PostWithAuthor[]>([]);
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Listen for home button refresh event
  useEffect(() => {
    const handleHomeRefresh = () => {
      handleRefresh();
    };

    window.addEventListener('home-refresh', handleHomeRefresh);
    return () => window.removeEventListener('home-refresh', handleHomeRefresh);
  }, []);

  const { data: posts = [], isLoading, refetch } = useQuery<PostWithAuthor[]>({
    queryKey: ["/api/posts", { page: currentPage, sortBy }],
    queryFn: async () => {
      const response = await fetch(`/api/posts?page=${currentPage}&limit=10&sortBy=${sortBy}&currentUserId=${user?.id || ''}`);
      if (!response.ok) throw new Error('Failed to fetch posts');
      return response.json();
    },
    refetchInterval: 30000, // Refetch every 30 seconds for real-time updates
    refetchOnWindowFocus: true, // Refetch when window regains focus
  });

  // Reset pagination when sort order changes
  useEffect(() => {
    setCurrentPage(1);
    setAllPosts([]);
    setHasMorePosts(true);
  }, [sortBy]);

  // Handle new posts data
  useEffect(() => {
    if (posts) {
      if (currentPage === 1) {
        // First page or after sort change - replace all posts
        setAllPosts(posts);
        setHasMorePosts(posts.length === 10); // If we got 10 posts, there might be more
      } else {
        // Additional page - append to existing posts
        setAllPosts(prev => {
          // Remove duplicates by filtering out posts that already exist
          const newPosts = posts.filter(post => !prev.some(existingPost => existingPost.id === post.id));
          return [...prev, ...newPosts];
        });
        setHasMorePosts(posts.length === 10); // If we got less than 10 posts, we've reached the end
      }
      setIsLoadingMore(false);
    }
  }, [posts, currentPage]);

  const loadMorePosts = () => {
    if (!hasMorePosts || isLoadingMore) return;
    setIsLoadingMore(true);
    setCurrentPage(prev => prev + 1);
  };

  const handlePostUpdate = () => {
    // Reset to first page and refresh
    setCurrentPage(1);
    setAllPosts([]);
    setHasMorePosts(true);
    refetch();
  };

  const handleRefresh = async () => {
    // Reset to first page and refresh data
    // Don't clear posts immediately - let refetch update them
    setCurrentPage(1);
    setHasMorePosts(true);
    const result = await refetch();
    
    // Update posts with fresh data
    if (result.data) {
      setAllPosts(result.data);
    }
    
    return Promise.resolve();
  };

  return (
    <div className="min-h-screen bg-viewlimit-background">
      <Header />
      
      <PullToRefresh
        onRefresh={handleRefresh}
        className="ptr-container"
        resistance={3}
      >
        <main className="max-w-4xl mx-auto pb-20 sm:pb-6 pt-4">
        {/* Sticky Feed Header */}
        <div className="sticky top-16 z-30 bg-viewlimit-background border-b border-gray-100 shadow-sm pt-4 pb-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 gap-y-2 flex-wrap sm:flex-nowrap">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl sm:text-2xl font-bold text-viewlimit-text truncate" data-testid="page-title">
                Latest Photos
              </h2>
              <p className="text-sm sm:text-base text-gray-600 mt-1 truncate">Discover photos with interaction limits</p>
            </div>
            <div className="flex-shrink-0">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-36 sm:w-40" data-testid="sort-select">
                  <SelectValue placeholder="Sort by..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Most Recent</SelectItem>
                  <SelectItem value="popular">Most Popular</SelectItem>
                  <SelectItem value="expiring">Expiring Soon</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-6 lg:px-8 pt-6">

        {/* Post Feed */}
        <div className="space-y-6" data-testid="posts-feed">
          {isLoading && currentPage === 1 ? (
            // Loading skeleton for initial load
            <div className="space-y-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-xl border border-gray-200 p-6 animate-pulse">
                  <div className="flex items-center space-x-3 mb-4">
                    <div className="w-10 h-10 bg-gray-200 rounded-full"></div>
                    <div className="space-y-2">
                      <div className="h-4 bg-gray-200 rounded w-20"></div>
                      <div className="h-3 bg-gray-200 rounded w-16"></div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                    <div className="h-4 bg-gray-200 rounded w-full"></div>
                    <div className="h-4 bg-gray-200 rounded w-2/3"></div>
                    <div className="h-32 bg-gray-200 rounded"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : allPosts.length === 0 ? (
            <div className="text-center py-12" data-testid="empty-state">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Plus className="w-8 h-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No posts yet</h3>
              <p className="text-gray-600">
                {user
                  ? "Be the first to share something with the community!" 
                  : "Sign in to share your favorite content!"}
              </p>
            </div>
          ) : (
            allPosts.map((post) => (
              <PostCard key={post.id} post={post} onUpdate={handlePostUpdate} />
            ))
          )}
        </div>

        {/* End Message */}
        {allPosts.length > 0 && !hasMorePosts && (
          <div className="text-center mt-8">
            <div className="text-gray-500 text-sm bg-gray-50 rounded-lg py-3 px-4 border" data-testid="no-more-posts">
              🎉 You've seen all the posts! That's everything for now.
            </div>
          </div>
        )}
        </div>
      </main>
      </PullToRefresh>

      {/* Floating Action Button - For All Users */}
      {user && (
        <button
          onClick={() => setShowCreateModal(true)}
          className="floating-button fixed bottom-28 right-6 w-14 h-14 bg-viewlimit-primary text-white rounded-full shadow-lg hover:shadow-xl z-50 sm:bottom-6"
          data-testid="button-create-post"
        >
          <Plus className="w-6 h-6 mx-auto" />
        </button>
      )}

      {/* Create Post Modal - For All Users */}
      {user && (
        <CreatePostModal 
          open={showCreateModal} 
          onOpenChange={setShowCreateModal}
          onPostCreated={handlePostUpdate}
        />
      )}

      {/* Add to Home Screen Prompt */}
      <AddToHomeScreen showAfterLogin={true} />

      {/* Bottom Navigation for Mobile */}
      <BottomNavigation />
    </div>
  );
}