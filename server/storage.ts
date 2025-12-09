import { 
  users, posts, comments, postInteractions, passwordResetTokens, follows,
  type User, type Post, type Comment, type PostInteraction, type PasswordResetToken, type Follow,
  type InsertUser, type InsertPost, type InsertComment, type InsertInteraction, type InsertPasswordResetToken, type InsertFollow,
  type PostWithAuthor, type UserWithFollowCounts
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, asc, ilike, count, and, or, sql, inArray } from "drizzle-orm";

// Helper function to retry database operations on connection errors
async function withDatabaseRetry<T>(operation: () => Promise<T>, maxRetries: number = 2): Promise<T> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      const isLastAttempt = attempt === maxRetries;
      const isConnectionError = error?.message?.includes('connection terminated') ||
                               error?.message?.includes('connection closed') ||
                               error?.message?.includes('ECONNRESET') ||
                               error?.code === '57P01' ||
                               error?.code === 'ECONNRESET' ||
                               error?.message?.includes('WebSocket connection');
      
      if (isConnectionError && !isLastAttempt) {
        console.warn(`Database connection error on attempt ${attempt + 1}, retrying...`, error.message);
        // Wait briefly before retry
        await new Promise(resolve => setTimeout(resolve, 100 + (attempt * 200)));
        continue;
      }
      
      // If it's not a connection error or this is the last attempt, rethrow
      throw error;
    }
  }
  
  // This should never be reached, but TypeScript needs it
  throw new Error('Unexpected end of retry loop');
}

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(insertUser: InsertUser): Promise<User>;
  updateUserUsername(id: string, username: string): Promise<User | undefined>;
  updateUserPassword(id: string, password: string): Promise<User | undefined>;
  updateUser(id: string, data: Partial<Pick<User, 'avatar' | 'username'>>): Promise<User>;
  
  // Post methods
  getPosts(options: { page: number; limit: number; sortBy: string; currentUserId?: string; filterUserId?: string }): Promise<PostWithAuthor[]>;
  getPost(id: string): Promise<PostWithAuthor | undefined>;
  createPost(insertPost: InsertPost): Promise<PostWithAuthor>;
  updatePost(postId: string, data: Partial<Pick<Post, 'title' | 'content' | 'tags'>>): Promise<Post | undefined>;
  incrementPostViews(postId: string, userId?: string): Promise<void>;
  searchPosts(query: string, options: { page: number; limit: number }): Promise<PostWithAuthor[]>;
  searchUsers(query: string, options: { page: number; limit: number }, currentUserId?: string): Promise<UserWithFollowCounts[]>;
  
  // Interaction methods
  addInteraction(interaction: InsertInteraction): Promise<PostInteraction>;
  removeInteraction(postId: string, userId: string, type: string): Promise<void>;
  
  // Comment methods
  getPostComments(postId: string): Promise<Array<Comment & { user: User }>>;
  addComment(comment: InsertComment): Promise<Comment & { user: User }>;
  
  // Additional methods for profile dashboard
  getPostsByUserId(userId: string): Promise<Post[]>;
  getInteractionsByType(userId: string, type: string): Promise<PostInteraction[]>;
  getCommentsByUserId(userId: string): Promise<Comment[]>;
  
  // Password reset methods
  createPasswordResetToken(data: InsertPasswordResetToken): Promise<PasswordResetToken>;
  getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined>;
  markPasswordResetTokenAsUsed(token: string): Promise<void>;
  cleanupExpiredTokens(): Promise<void>;

  // Follow methods
  createFollow(data: InsertFollow): Promise<Follow>;
  deleteFollow(followerId: string, followingId: string): Promise<void>;
  getUserWithFollowCounts(userId: string, currentUserId?: string): Promise<UserWithFollowCounts | undefined>;
  getUserFollowers(userId: string): Promise<User[]>;
  getUserFollowing(userId: string): Promise<User[]>;

  // Admin methods
  setAdminStatus(email: string, isAdmin: boolean): Promise<User | undefined>;
  getAllUsersAdmin(): Promise<User[]>;
  deleteUser(userId: string): Promise<void>;
  deletePost(postId: string): Promise<void>;
  getAllPostsAdmin(): Promise<PostWithAuthor[]>;
}

export class DatabaseStorage implements IStorage {
  // Helper function to create SQL expression for checking if all limits are completed
  private getLimitsCompletedExpression() {
    return sql`(
      -- At least one limit must be configured (> 0)
      (${posts.viewLimit} > 0 OR ${posts.likeLimit} > 0 OR ${posts.dislikeLimit} > 0 OR ${posts.commentLimit} > 0) AND
      -- All configured limits must be reached
      (${posts.viewLimit} = 0 OR ${posts.currentViews} >= ${posts.viewLimit}) AND
      (${posts.likeLimit} = 0 OR ${posts.currentLikes} >= ${posts.likeLimit}) AND
      (${posts.dislikeLimit} = 0 OR ${posts.currentDislikes} >= ${posts.dislikeLimit}) AND
      (${posts.commentLimit} = 0 OR ${posts.currentComments} >= ${posts.commentLimit})
    )`;
  }

  // Helper function to check which limits are reached for a post
  private getCompletedLimits(post: Post): string[] {
    const completedLimits: string[] = [];
    
    if (post.viewLimit > 0 && post.currentViews >= post.viewLimit) {
      completedLimits.push('views');
    }
    if (post.likeLimit > 0 && post.currentLikes >= post.likeLimit) {
      completedLimits.push('likes');
    }
    if (post.dislikeLimit > 0 && post.currentDislikes >= post.dislikeLimit) {
      completedLimits.push('dislikes');
    }
    if (post.commentLimit > 0 && post.currentComments >= post.commentLimit) {
      completedLimits.push('comments');
    }
    
    return completedLimits;
  }

  // Helper function to check if any limits are completed for a post
  private areAnyLimitsCompleted(post: Post): boolean {
    return this.getCompletedLimits(post).length > 0;
  }

  // Helper function to check if all limits are completed for a post
  private areAllLimitsCompleted(post: Post): boolean {
    // Get all limits that are set (> 0)
    const setLimits: Array<{ limit: number; current: number }> = [];
    
    if (post.viewLimit > 0) {
      setLimits.push({ limit: post.viewLimit, current: post.currentViews });
    }
    if (post.likeLimit > 0) {
      setLimits.push({ limit: post.likeLimit, current: post.currentLikes });
    }
    if (post.dislikeLimit > 0) {
      setLimits.push({ limit: post.dislikeLimit, current: post.currentDislikes });
    }
    if (post.commentLimit > 0) {
      setLimits.push({ limit: post.commentLimit, current: post.currentComments });
    }
    
    // If no limits are set, return false
    if (setLimits.length === 0) {
      return false;
    }
    
    // Check if ALL set limits are reached
    return setLimits.every(({ limit, current }) => current >= limit);
  }

  // Helper function to check if a post should be hidden from public access
  // (both isHidden AND all limits completed)
  public shouldPostBeHidden(post: Post): boolean {
    return post.isHidden && this.areAllLimitsCompleted(post);
  }

  async getUser(id: string): Promise<User | undefined> {
    return withDatabaseRetry(async () => {
      const [user] = await db.select().from(users).where(eq(users.id, id));
      return user || undefined;
    });
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return withDatabaseRetry(async () => {
      const [user] = await db.select().from(users).where(eq(users.username, username));
      return user || undefined;
    });
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return withDatabaseRetry(async () => {
      const [user] = await db.select().from(users).where(eq(users.email, email));
      return user || undefined;
    });
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    return withDatabaseRetry(async () => {
      const [user] = await db
        .insert(users)
        .values(insertUser)
        .returning();
      return user;
    });
  }

  async updateUserUsername(id: string, username: string): Promise<User | undefined> {
    // Only allow username updates, never email
    const [user] = await db
      .update(users)
      .set({ username })
      .where(eq(users.id, id))
      .returning();
    return user || undefined;
  }

  async updateUserPassword(id: string, password: string): Promise<User | undefined> {
    // Update user password
    const [user] = await db
      .update(users)
      .set({ password })
      .where(eq(users.id, id))
      .returning();
    return user || undefined;
  }

  async updateUser(id: string, data: Partial<Pick<User, 'avatar' | 'username'>>): Promise<User> {
    // Update user with provided data
    const [user] = await db
      .update(users)
      .set(data)
      .where(eq(users.id, id))
      .returning();

    if (!user) {
      throw new Error('User not found');
    }

    return user;
  }

  async getPosts(options: { page: number; limit: number; sortBy: string; currentUserId?: string; filterUserId?: string }): Promise<PostWithAuthor[]> {
    const offset = (options.page - 1) * options.limit;
    
    let orderBy;
    switch (options.sortBy) {
      case 'popular':
        orderBy = desc(posts.currentViews);
        break;
      case 'trending':
        orderBy = desc(posts.currentViews);
        break;
      case 'expiring':
        // Sort by posts closest to reaching their limits (exclude unlimited posts)
        // Use a CASE to handle unlimited posts (viewLimit = 0)
        orderBy = asc(sql`
          CASE 
            WHEN ${posts.viewLimit} = 0 THEN 999999
            ELSE ${posts.viewLimit} - ${posts.currentViews}
          END
        `);
        break;
      case 'recent':
      default:
        orderBy = desc(posts.createdAt);
    }

    // Build where conditions - show all posts except those that are both hidden AND have completed limits
    const limitsCompleted = this.getLimitsCompletedExpression();
    const whereConditions = [sql`NOT (${posts.isHidden} = true AND ${limitsCompleted})`];
    
    // Add user filter if specified
    if (options.filterUserId) {
      whereConditions.push(eq(posts.authorId, options.filterUserId));
    }

    const result = await db
      .select({
        post: posts,
        author: users,
      })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(whereConditions.length > 1 ? and(...whereConditions) : whereConditions[0])
      .orderBy(orderBy)
      .limit(options.limit)
      .offset(offset);

    // Get user interactions for these posts if currentUserId is provided
    let userInteractions: Map<string, PostInteraction> = new Map();
    if (options.currentUserId) {
      const postIds = result.map(row => row.post.id);
      if (postIds.length > 0) {
        const interactions = await db
          .select()
          .from(postInteractions)
          .where(and(
            eq(postInteractions.userId, options.currentUserId),
            inArray(postInteractions.postId, postIds)
          ));
        
        interactions.forEach(interaction => {
          userInteractions.set(`${interaction.postId}_${interaction.type}`, interaction);
        });
      }
    }

    // Get follow status and follower counts for post authors
    let followData: Map<string, { isFollowing: boolean; followersCount: number }> = new Map();
    const uniqueAuthorIds = Array.from(new Set(result.map(row => row.author.id)));
    
    if (uniqueAuthorIds.length > 0) {
      // Get follower counts for all authors
      const followerCounts = await db
        .select({
          authorId: follows.followingId,
          count: count(follows.id).as('followersCount')
        })
        .from(follows)
        .where(inArray(follows.followingId, uniqueAuthorIds))
        .groupBy(follows.followingId);

      // Initialize follow data with follower counts
      followerCounts.forEach(({ authorId, count: followersCount }) => {
        followData.set(authorId, { 
          isFollowing: false, 
          followersCount: Number(followersCount) 
        });
      });

      // Initialize authors with 0 followers if they don't appear in results
      uniqueAuthorIds.forEach(authorId => {
        if (!followData.has(authorId)) {
          followData.set(authorId, { isFollowing: false, followersCount: 0 });
        }
      });

      // Get follow status if currentUserId is provided
      if (options.currentUserId) {
        const followStatuses = await db
          .select({
            followingId: follows.followingId
          })
          .from(follows)
          .where(and(
            eq(follows.followerId, options.currentUserId),
            inArray(follows.followingId, uniqueAuthorIds)
          ));

        followStatuses.forEach(({ followingId }) => {
          const existing = followData.get(followingId);
          if (existing) {
            followData.set(followingId, { ...existing, isFollowing: true });
          }
        });
      }
    }

    return result.map(row => {
      // Get user interaction for this post (prefer view, then like, then dislike, then share)
      let userInteraction: PostInteraction | null = null;
      if (options.currentUserId) {
        const postId = row.post.id;
        userInteraction = userInteractions.get(`${postId}_view`) ||
                         userInteractions.get(`${postId}_like`) ||
                         userInteractions.get(`${postId}_dislike`) ||
                         null;
      }

      // Get follow data for the author
      const authorFollowData = followData.get(row.author.id) || { isFollowing: false, followersCount: 0 };

      return {
        ...row.post,
        author: {
          ...row.author,
          isFollowing: authorFollowData.isFollowing,
          followersCount: authorFollowData.followersCount,
        },
        likesCount: row.post.currentLikes,
        dislikesCount: row.post.currentDislikes,
        commentsCount: row.post.currentComments,
        userInteraction,
        isLimitReached: this.areAnyLimitsCompleted(row.post),
        limitsReached: this.getCompletedLimits(row.post),
      };
    });
  }

  async getPost(id: string): Promise<PostWithAuthor | undefined> {
    const result = await db
      .select({
        post: posts,
        author: users,
      })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(eq(posts.id, id));

    if (result.length === 0) return undefined;

    const row = result[0];
    return {
      ...row.post,
      author: row.author,
      likesCount: row.post.currentLikes,
      dislikesCount: row.post.currentDislikes,
      commentsCount: row.post.currentComments,
      isLimitReached: this.areAnyLimitsCompleted(row.post),
      limitsReached: this.getCompletedLimits(row.post),
    };
  }

  async createPost(insertPost: InsertPost): Promise<PostWithAuthor> {
    // Ensure title is not undefined - use empty string as default
    const postData = {
      ...insertPost,
      title: insertPost.title || ""
    };
    
    const [post] = await db
      .insert(posts)
      .values([postData])
      .returning();

    const [author] = await db
      .select()
      .from(users)
      .where(eq(users.id, post.authorId));

    return {
      ...post,
      author,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      isLimitReached: false,
      limitsReached: [],
    };
  }

  async updatePost(postId: string, data: Partial<Pick<Post, 'title' | 'content' | 'tags'>>): Promise<Post | undefined> {
    const [updatedPost] = await db
      .update(posts)
      .set(data)
      .where(eq(posts.id, postId))
      .returning();
    return updatedPost || undefined;
  }

  async incrementPostViews(postId: string, userId?: string): Promise<void> {
    // Check if user has already viewed this post (to track unique views)
    let shouldIncrementCount = true;
    if (userId) {
      const existingView = await db
        .select()
        .from(postInteractions)
        .where(
          and(
            eq(postInteractions.postId, postId),
            eq(postInteractions.userId, userId),
            eq(postInteractions.type, 'view')
          )
        );

      // If user hasn't viewed this post before, record the view interaction
      if (existingView.length === 0) {
        await db
          .insert(postInteractions)
          .values({
            postId,
            userId,
            type: 'view',
          });
      } else {
        // User has already viewed this post, don't increment count
        shouldIncrementCount = false;
      }
    }

    // Only increment view count for new/unique views
    if (shouldIncrementCount) {
      // First, get the current post to check all limits
      const [currentPost] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
      if (!currentPost) return;

      const newViewCount = currentPost.currentViews + 1;

      // Check if ALL configured limits would be reached after this view
      const allLimitsReached = 
        (currentPost.viewLimit === 0 || newViewCount >= currentPost.viewLimit) &&
        (currentPost.likeLimit === 0 || currentPost.currentLikes >= currentPost.likeLimit) &&
        (currentPost.dislikeLimit === 0 || currentPost.currentDislikes >= currentPost.dislikeLimit) &&
        (currentPost.commentLimit === 0 || currentPost.currentComments >= currentPost.commentLimit);

      // At least one limit must be configured
      const hasAnyLimit = currentPost.viewLimit > 0 || currentPost.likeLimit > 0 || currentPost.dislikeLimit > 0 || currentPost.commentLimit > 0;

      const shouldHide = hasAnyLimit && allLimitsReached;

      await db
        .update(posts)
        .set({
          currentViews: newViewCount,
          isHidden: shouldHide,
          hiddenReason: shouldHide ? 'all_limits_reached' : null,
        })
        .where(eq(posts.id, postId));
    }
  }

  async searchPosts(query: string, options: { page: number; limit: number }): Promise<PostWithAuthor[]> {
    const offset = (options.page - 1) * options.limit;

    const result = await db
      .select({
        post: posts,
        author: users,
      })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(
        and(
          sql`NOT (${posts.isHidden} = true AND ${this.getLimitsCompletedExpression()})`,
          ilike(posts.title, `%${query}%`)
        )
      )
      .orderBy(desc(posts.createdAt))
      .limit(options.limit)
      .offset(offset);

    return result.map(row => ({
      ...row.post,
      author: row.author,
      likesCount: row.post.currentLikes,
      dislikesCount: row.post.currentDislikes,
      commentsCount: row.post.currentComments,
      isLimitReached: this.areAnyLimitsCompleted(row.post),
      limitsReached: this.getCompletedLimits(row.post),
    }));
  }

  async searchUsers(query: string, options: { page: number; limit: number }, currentUserId?: string): Promise<UserWithFollowCounts[]> {
    const offset = (options.page - 1) * options.limit;

    // Only search by username for privacy, not email
    const result = await db
      .select()
      .from(users)
      .where(ilike(users.username, `%${query}%`))
      .orderBy(asc(users.username))
      .limit(options.limit)
      .offset(offset);

    // For each user, get follow counts and following status
    const usersWithCounts = await Promise.all(
      result.map(async (user) => {
        const [followersResult, followingResult, isFollowingResult] = await Promise.all([
          // Count followers
          db.select({ count: count() }).from(follows).where(eq(follows.followingId, user.id)),
          // Count following
          db.select({ count: count() }).from(follows).where(eq(follows.followerId, user.id)),
          // Check if current user is following this user
          currentUserId 
            ? db.select().from(follows).where(
                and(
                  eq(follows.followerId, currentUserId),
                  eq(follows.followingId, user.id)
                )
              )
            : Promise.resolve([])
        ]);

        return {
          ...user,
          followersCount: followersResult[0]?.count || 0,
          followingCount: followingResult[0]?.count || 0,
          isFollowing: isFollowingResult.length > 0
        };
      })
    );

    return usersWithCounts;
  }

  async addInteraction(interaction: InsertInteraction): Promise<PostInteraction> {
    // Check if user already has this exact interaction
    const existingExactInteraction = await db
      .select()
      .from(postInteractions)
      .where(
        and(
          eq(postInteractions.postId, interaction.postId),
          eq(postInteractions.userId, interaction.userId),
          eq(postInteractions.type, interaction.type)
        )
      );

    // If user already has this exact interaction, don't add it again
    if (existingExactInteraction.length > 0) {
      return existingExactInteraction[0];
    }

    // Check for existing like/dislike interaction before removing (only for like/dislike)
    let existingInteractionType = null;
    if (interaction.type === 'like' || interaction.type === 'dislike') {
      const existingInteractions = await db
        .select()
        .from(postInteractions)
        .where(
          and(
            eq(postInteractions.postId, interaction.postId),
            eq(postInteractions.userId, interaction.userId),
            sql`${postInteractions.type} IN ('like', 'dislike')`
          )
        );
      
      if (existingInteractions.length > 0) {
        existingInteractionType = existingInteractions[0].type;
        // Remove the existing interaction
        await db
          .delete(postInteractions)
          .where(
            and(
              eq(postInteractions.postId, interaction.postId),
              eq(postInteractions.userId, interaction.userId),
              sql`${postInteractions.type} IN ('like', 'dislike')`
            )
          );
        
        // Decrement the counter for the removed interaction
        await this.updatePostCountersAndCheckLimits(interaction.postId, existingInteractionType, 'decrement');
      }
    }

    const [newInteraction] = await db
      .insert(postInteractions)
      .values(interaction)
      .returning();

    // Update the post's interaction counters and check limits
    await this.updatePostCountersAndCheckLimits(interaction.postId, interaction.type, 'increment');

    return newInteraction;
  }

  async removeInteraction(postId: string, userId: string, type: string): Promise<void> {
    await db
      .delete(postInteractions)
      .where(
        and(
          eq(postInteractions.postId, postId),
          eq(postInteractions.userId, userId),
          eq(postInteractions.type, type)
        )
      );

    // Update the post's interaction counters after removal
    await this.updatePostCountersAndCheckLimits(postId, type, 'decrement');
  }

  async getPostComments(postId: string): Promise<Array<Comment & { user: User }>> {
    const result = await db
      .select({
        comment: comments,
        user: users,
      })
      .from(comments)
      .innerJoin(users, eq(comments.userId, users.id))
      .where(eq(comments.postId, postId))
      .orderBy(desc(comments.createdAt));

    return result.map(row => ({
      ...row.comment,
      user: row.user,
    }));
  }

  async addComment(comment: InsertComment): Promise<Comment & { user: User }> {
    const [newComment] = await db
      .insert(comments)
      .values(comment)
      .returning();

    // Update the post's comment count and check limits
    await this.updatePostCountersAndCheckLimits(comment.postId, 'comment', 'increment');

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, newComment.userId));

    return {
      ...newComment,
      user,
    };
  }

  async getPostsByUserId(userId: string): Promise<Post[]> {
    const result = await db
      .select()
      .from(posts)
      .where(eq(posts.authorId, userId))
      .orderBy(desc(posts.createdAt));

    return result;
  }

  async getInteractionsByType(userId: string, type: string): Promise<PostInteraction[]> {
    const result = await db
      .select()
      .from(postInteractions)
      .where(
        and(
          eq(postInteractions.userId, userId),
          eq(postInteractions.type, type)
        )
      );

    return result;
  }

  async getCommentsByUserId(userId: string): Promise<Comment[]> {
    const result = await db
      .select()
      .from(comments)
      .where(eq(comments.userId, userId))
      .orderBy(desc(comments.createdAt));

    return result;
  }

  // Password reset methods
  async createPasswordResetToken(data: InsertPasswordResetToken): Promise<PasswordResetToken> {
    const [token] = await db
      .insert(passwordResetTokens)
      .values(data)
      .returning();
    return token;
  }

  async getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined> {
    const [resetToken] = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token, token));
    return resetToken || undefined;
  }

  async markPasswordResetTokenAsUsed(token: string): Promise<void> {
    await db
      .update(passwordResetTokens)
      .set({ used: true })
      .where(eq(passwordResetTokens.token, token));
  }

  async cleanupExpiredTokens(): Promise<void> {
    await db
      .delete(passwordResetTokens)
      .where(sql`${passwordResetTokens.expiresAt} < NOW()`);
  }

  // Helper method to update post counters and check limits
  private async updatePostCountersAndCheckLimits(postId: string, interactionType: string, operation: 'increment' | 'decrement'): Promise<void> {
    const post = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!post.length) return;

    const increment = operation === 'increment' ? 1 : -1;
    let updateData: any = {};

    // Update the appropriate counter
    switch (interactionType) {
      case 'like':
        updateData.currentLikes = sql`${posts.currentLikes} + ${increment}`;
        break;
      case 'dislike':
        updateData.currentDislikes = sql`${posts.currentDislikes} + ${increment}`;
        break;
      case 'comment':
        updateData.currentComments = sql`${posts.currentComments} + ${increment}`;
        break;
      default:
        return; // Unknown interaction type
    }

    // Calculate new counts after this update
    const currentPost = post[0];
    const newCounts = {
      likes: currentPost.currentLikes + (interactionType === 'like' ? increment : 0),
      dislikes: currentPost.currentDislikes + (interactionType === 'dislike' ? increment : 0),
      comments: currentPost.currentComments + (interactionType === 'comment' ? increment : 0),
      views: currentPost.currentViews, // Views don't change in this function
    };

    // Check if ALL configured limits would be reached after this update
    const allLimitsReached = 
      (currentPost.viewLimit === 0 || newCounts.views >= currentPost.viewLimit) &&
      (currentPost.likeLimit === 0 || newCounts.likes >= currentPost.likeLimit) &&
      (currentPost.dislikeLimit === 0 || newCounts.dislikes >= currentPost.dislikeLimit) &&
      (currentPost.commentLimit === 0 || newCounts.comments >= currentPost.commentLimit);

    // At least one limit must be configured
    const hasAnyLimit = currentPost.viewLimit > 0 || currentPost.likeLimit > 0 || currentPost.dislikeLimit > 0 || currentPost.commentLimit > 0;

    const shouldHide = hasAnyLimit && allLimitsReached;

    // Update the post with new counters and visibility
    updateData.isHidden = shouldHide;
    updateData.hiddenReason = shouldHide ? 'all_limits_reached' : null;

    await db
      .update(posts)
      .set(updateData)
      .where(eq(posts.id, postId));
  }

  // Follow methods implementation
  async createFollow(data: InsertFollow): Promise<Follow> {
    const [follow] = await db
      .insert(follows)
      .values(data)
      .returning();
    return follow;
  }

  async deleteFollow(followerId: string, followingId: string): Promise<void> {
    await db
      .delete(follows)
      .where(and(
        eq(follows.followerId, followerId),
        eq(follows.followingId, followingId)
      ));
  }

  async getUserWithFollowCounts(userId: string, currentUserId?: string): Promise<UserWithFollowCounts | undefined> {
    // Get user with explicit field selection to ensure avatar is included
    const [user] = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        password: users.password,
        avatar: users.avatar,
        isAdmin: users.isAdmin,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId));

    if (!user) return undefined;

    // Get follower count
    const [{ followersCount }] = await db
      .select({ followersCount: count(follows.id) })
      .from(follows)
      .where(eq(follows.followingId, userId));

    // Get following count
    const [{ followingCount }] = await db
      .select({ followingCount: count(follows.id) })
      .from(follows)
      .where(eq(follows.followerId, userId));

    // Check if current user is following this user
    let isFollowing = false;
    if (currentUserId && currentUserId !== userId) {
      const [existingFollow] = await db
        .select()
        .from(follows)
        .where(and(
          eq(follows.followerId, currentUserId),
          eq(follows.followingId, userId)
        ))
        .limit(1);
      isFollowing = !!existingFollow;
    }

    return {
      ...user,
      followersCount: Number(followersCount),
      followingCount: Number(followingCount),
      isFollowing,
    };
  }

  async getUserFollowers(userId: string): Promise<UserWithFollowCounts[]> {
    const followers = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        password: users.password,
        avatar: users.avatar,
        isAdmin: users.isAdmin,
        createdAt: users.createdAt,
      })
      .from(follows)
      .innerJoin(users, eq(follows.followerId, users.id))
      .where(eq(follows.followingId, userId))
      .orderBy(desc(follows.createdAt));

    // Get follow counts for each follower
    const followersWithCounts = await Promise.all(
      followers.map(async (follower) => {
        // Count followers and following for this user
        const [followersResult] = await db
          .select({ count: sql<number>`count(*)` })
          .from(follows)
          .where(eq(follows.followingId, follower.id));
        
        const [followingResult] = await db
          .select({ count: sql<number>`count(*)` })
          .from(follows)
          .where(eq(follows.followerId, follower.id));
        
        return {
          ...follower,
          followersCount: followersResult.count,
          followingCount: followingResult.count,
          isFollowing: false, // Will be updated by frontend if needed
        };
      })
    );

    return followersWithCounts;
  }

  async getUserFollowing(userId: string): Promise<UserWithFollowCounts[]> {
    const following = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        password: users.password,
        avatar: users.avatar,
        isAdmin: users.isAdmin,
        createdAt: users.createdAt,
      })
      .from(follows)
      .innerJoin(users, eq(follows.followingId, users.id))
      .where(eq(follows.followerId, userId))
      .orderBy(desc(follows.createdAt));

    // Get follow counts for each followed user
    const followingWithCounts = await Promise.all(
      following.map(async (followedUser) => {
        // Count followers and following for this user
        const [followersResult] = await db
          .select({ count: sql<number>`count(*)` })
          .from(follows)
          .where(eq(follows.followingId, followedUser.id));
        
        const [followingResult] = await db
          .select({ count: sql<number>`count(*)` })
          .from(follows)
          .where(eq(follows.followerId, followedUser.id));
        
        return {
          ...followedUser,
          followersCount: followersResult.count,
          followingCount: followingResult.count,
          isFollowing: true, // They are in the following list
        };
      })
    );

    return followingWithCounts;
  }

  // Admin methods implementation
  async setAdminStatus(email: string, isAdmin: boolean): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({ isAdmin })
      .where(eq(users.email, email))
      .returning();
    return user || undefined;
  }

  async getAllUsersAdmin(): Promise<User[]> {
    return await db
      .select()
      .from(users)
      .orderBy(desc(users.createdAt));
  }

  async deleteUser(userId: string): Promise<void> {
    // Delete user's interactions first (cascading should handle this but being explicit)
    await db.delete(postInteractions).where(eq(postInteractions.userId, userId));
    await db.delete(comments).where(eq(comments.userId, userId));
    await db.delete(follows).where(eq(follows.followerId, userId));
    await db.delete(follows).where(eq(follows.followingId, userId));
    
    // Delete user's posts
    await db.delete(posts).where(eq(posts.authorId, userId));
    
    // Delete user
    await db.delete(users).where(eq(users.id, userId));
  }

  async deletePost(postId: string): Promise<void> {
    // Delete post interactions and comments (cascading should handle this)
    await db.delete(postInteractions).where(eq(postInteractions.postId, postId));
    await db.delete(comments).where(eq(comments.postId, postId));
    
    // Delete the post
    await db.delete(posts).where(eq(posts.id, postId));
  }

  async getAllPostsAdmin(): Promise<PostWithAuthor[]> {
    const result = await db
      .select({
        post: posts,
        author: {
          id: users.id,
          username: users.username,
          email: users.email,
          password: users.password,
          avatar: users.avatar,
          isAdmin: users.isAdmin,
          createdAt: users.createdAt,
        },
      })
      .from(posts)
      .leftJoin(users, eq(posts.authorId, users.id))
      .orderBy(desc(posts.createdAt));

    return result.map(row => ({
      ...row.post,
      author: row.author!,
      likesCount: row.post.currentLikes,
      dislikesCount: row.post.currentDislikes,
      commentsCount: row.post.currentComments,
      userInteraction: null,
      isLimitReached: this.areAnyLimitsCompleted(row.post),
      limitsReached: this.getCompletedLimits(row.post),
    }));
  }

  // Check user post quota (unlimited posts for all users)
  async getUserPostQuota(userId: string): Promise<{ canPost: boolean; postsInLast24h: number; timeUntilNextPost?: number }> {
    const user = await this.getUser(userId);
    if (!user) {
      return { canPost: false, postsInLast24h: 0 };
    }

    // All users have unlimited posts
    return { canPost: true, postsInLast24h: 0 };
  }
}

export const storage = new DatabaseStorage();
