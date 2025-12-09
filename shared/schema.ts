import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, boolean, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  password: text("password").default('password').notNull(), // Default password for existing users
  avatar: text("avatar"),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const posts = pgTable("posts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  content: text("content").notNull(),
  excerpt: text("excerpt"),
  pinterestUrl: text("pinterest_url"), // Pinterest pin URL
  youtubeUrl: text("youtube_url"), // YouTube video or Shorts URL
  // Interaction limits set by the post creator (0 = unlimited)
  viewLimit: integer("view_limit").notNull().default(0),
  likeLimit: integer("like_limit").notNull().default(0),
  dislikeLimit: integer("dislike_limit").notNull().default(0),
  commentLimit: integer("comment_limit").notNull().default(0),
  // Current interaction counts
  currentViews: integer("current_views").notNull().default(0),
  currentLikes: integer("current_likes").notNull().default(0),
  currentDislikes: integer("current_dislikes").notNull().default(0),
  currentComments: integer("current_comments").notNull().default(0),
  // Post visibility
  isHidden: boolean("is_hidden").notNull().default(false),
  hiddenReason: text("hidden_reason"), // Which limit was reached: 'views', 'likes', 'dislikes', 'comments'
  authorId: varchar("author_id").notNull().references(() => users.id),
  tags: text("tags").array(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const postInteractions = pgTable("post_interactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  postId: varchar("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: text("type").notNull(), // 'like', 'dislike', 'view'
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  // Ensure one interaction per user per post per type
  uniqueUserPostType: unique().on(table.userId, table.postId, table.type),
}));

export const comments = pgTable("comments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  postId: varchar("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull(),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  used: boolean("used").notNull().default(false),
});

export const follows = pgTable("follows", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  followerId: varchar("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  followingId: varchar("following_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  unique: unique().on(table.followerId, table.followingId),
}));

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  posts: many(posts),
  interactions: many(postInteractions),
  comments: many(comments),
  followers: many(follows, { relationName: "following" }),
  following: many(follows, { relationName: "followers" }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, {
    fields: [posts.authorId],
    references: [users.id],
  }),
  interactions: many(postInteractions),
  comments: many(comments),
}));

export const postInteractionsRelations = relations(postInteractions, ({ one }) => ({
  post: one(posts, {
    fields: [postInteractions.postId],
    references: [posts.id],
  }),
  user: one(users, {
    fields: [postInteractions.userId],
    references: [users.id],
  }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  post: one(posts, {
    fields: [comments.postId],
    references: [posts.id],
  }),
  user: one(users, {
    fields: [comments.userId],
    references: [users.id],
  }),
}));

export const followsRelations = relations(follows, ({ one }) => ({
  follower: one(users, {
    fields: [follows.followerId],
    references: [users.id],
    relationName: "followers",
  }),
  following: one(users, {
    fields: [follows.followingId],
    references: [users.id],
    relationName: "following",
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
}).extend({
  // Validate username is not empty
  username: z.string().min(1, "Username is required").max(50, "Username must be less than 50 characters"),
  // Validate email format
  email: z.string().email("Please enter a valid email address"),
  // Validate password strength
  password: z.string().min(6, "Password must be at least 6 characters long").max(100, "Password must be less than 100 characters"),
});

export const insertPostSchema = createInsertSchema(posts).omit({
  id: true,
  currentViews: true,
  currentLikes: true,
  currentDislikes: true,
  currentComments: true,
  isHidden: true,
  hiddenReason: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  // Only allow Pinterest or YouTube URLs (including YouTube Shorts)
  pinterestUrl: z.string().optional().nullable(),
  youtubeUrl: z.string().optional().nullable(),
  // Content becomes caption/description (required)
  content: z.string().min(1, "Caption or description is required").max(2000, "Content must be less than 2000 characters"),
  // Title is optional
  title: z.string().optional(),
  // Tags should be an array of strings
  tags: z.array(z.string()).optional(),
}).refine((data) => {
  // Ensure either a Pinterest or YouTube URL is provided
  const hasPinterest = !!data.pinterestUrl;
  const hasYoutube = !!data.youtubeUrl;
  return hasPinterest || hasYoutube;
}, {
  message: "Please provide either a Pinterest pin link or a YouTube video/Shorts URL",
  path: ["pinterestUrl"],
});

export const insertCommentSchema = createInsertSchema(comments).omit({
  id: true,
  createdAt: true,
});

export const insertInteractionSchema = createInsertSchema(postInteractions).omit({
  id: true,
  createdAt: true,
}).extend({
  // Validate interaction type
  type: z.enum(['like', 'dislike', 'view'], { 
    errorMap: () => ({ message: "Interaction type must be one of: like, dislike, view" })
  }),
});

export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetTokens).omit({
  id: true,
  createdAt: true,
  used: true,
});

export const insertFollowSchema = createInsertSchema(follows).omit({
  id: true,
  createdAt: true,
});

// Types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertPost = z.infer<typeof insertPostSchema>;
export type Post = typeof posts.$inferSelect;
export type InsertComment = z.infer<typeof insertCommentSchema>;
export type Comment = typeof comments.$inferSelect;
export type InsertInteraction = z.infer<typeof insertInteractionSchema>;
export type PostInteraction = typeof postInteractions.$inferSelect;
export type InsertPasswordResetToken = z.infer<typeof insertPasswordResetTokenSchema>;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type InsertFollow = z.infer<typeof insertFollowSchema>;
export type Follow = typeof follows.$inferSelect;

// Extended types for API responses
export type PostWithAuthor = Post & {
  author: User & {
    followersCount?: number;
    isFollowing?: boolean;
  };
  likesCount: number;
  dislikesCount: number;
  commentsCount: number;
  userInteraction?: PostInteraction | null;
  isLimitReached: boolean;
  limitsReached: string[];
};

export type UserWithFollowCounts = User & {
  followersCount: number;
  followingCount: number;
  isFollowing?: boolean;
};
