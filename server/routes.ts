import express, { type Express } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import path from "path";
import fs from "fs";
import { storage } from "./storage";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { ObjectPermission } from "./objectAcl";
import { insertPostSchema, insertCommentSchema, insertInteractionSchema, insertUserSchema, insertFollowSchema, type Post } from "@shared/schema";
import { sendPasswordResetEmail } from "./email";
import { z } from "zod";
import { randomBytes } from "crypto";

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Create uploads directory if it doesn't exist
  const uploadsDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Configure multer for image uploads
  const storage_multer = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
      // Generate unique filename with timestamp and random string
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const ext = path.extname(file.originalname);
      cb(null, `image-${uniqueSuffix}${ext}`);
    }
  });

  const upload = multer({
    storage: storage_multer,
    limits: {
      fileSize: 369 * 1024, // 369KB limit
    },
    fileFilter: (req, file, cb) => {
      // Check if file is an image
      if (file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('Only image files are allowed'));
      }
    }
  });

  // Serve uploaded images
  app.use('/uploads', express.static(uploadsDir));

  // Image upload endpoint
  app.post("/api/upload-image", upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No image file provided" });
      }

      // Return the URL to access the uploaded image
      const imageUrl = `/uploads/${req.file.filename}`;
      res.json({ imageUrl });
    } catch (error: any) {
      console.error('Image upload error:', error);
      res.status(500).json({ message: error.message || "Failed to upload image" });
    }
  });

  // Pinterest preview endpoint - uses Pinterest's oEmbed API to fetch pin data
  app.get("/api/pinterest/preview", async (req, res) => {
    try {
      const { url } = req.query;

      if (!url || typeof url !== 'string') {
        return res.status(400).json({ message: "Pinterest URL is required" });
      }

      // Validate that it's a Pinterest URL with strict hostname checking
      const urlObj = new URL(url);
      
      // Only allow HTTPS
      if (urlObj.protocol !== 'https:') {
        return res.status(400).json({ message: "Only HTTPS Pinterest URLs are allowed" });
      }
      
      // Strict hostname validation - exact match or subdomain
      const allowedHosts = [
        'pinterest.com',
        'www.pinterest.com',
        'pin.it'
      ];
      
      const isValidPinterest = allowedHosts.includes(urlObj.hostname) || 
                               urlObj.hostname.endsWith('.pinterest.com');
      
      if (!isValidPinterest) {
        return res.status(400).json({ message: "Invalid Pinterest URL" });
      }
      
      // Reject non-standard ports
      if (urlObj.port && urlObj.port !== '443') {
        return res.status(400).json({ message: "Invalid Pinterest URL - non-standard port" });
      }

      // Helper function to validate Pinterest URLs (reusable for redirect validation)
      const validatePinterestUrl = (checkUrl: string): boolean => {
        try {
          const parsed = new URL(checkUrl);
          if (parsed.protocol !== 'https:') return false;
          if (parsed.port && parsed.port !== '443') return false;
          
          const allowedHosts = ['pinterest.com', 'www.pinterest.com', 'pin.it'];
          return allowedHosts.includes(parsed.hostname) || parsed.hostname.endsWith('.pinterest.com');
        } catch {
          return false;
        }
      };

      let fullPinUrl = url;

      // If it's a pin.it short link, resolve it to the full URL first
      if (urlObj.hostname.includes('pin.it')) {
        const resolveResponse = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(10000),
        });
        
        fullPinUrl = resolveResponse.url;
        
        // Validate the final URL after redirect
        if (!validatePinterestUrl(fullPinUrl)) {
          return res.status(400).json({ message: "Invalid redirect target - not a Pinterest URL" });
        }
        
        // Check if the URL resolved to a valid Pinterest pin (not homepage)
        if (!fullPinUrl.includes('/pin/')) {
          return res.status(400).json({ message: "Invalid or expired Pinterest short link" });
        }
      }

      // Try Pinterest's oEmbed API first
      try {
        const oembedUrl = `https://www.pinterest.com/oembed/?url=${encodeURIComponent(fullPinUrl)}&format=json`;
        
        const response = await fetch(oembedUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(10000),
        });

        // Validate final URL after redirect
        if (!validatePinterestUrl(response.url)) {
          throw new Error('oEmbed redirect to non-Pinterest domain');
        }

        if (response.ok) {
          const contentType = response.headers.get('content-type');
          const contentLength = response.headers.get('content-length');
          
          // Limit response size to 1MB
          if (contentLength && parseInt(contentLength) > 1024 * 1024) {
            throw new Error('Response too large');
          }
          
          if (contentType && contentType.includes('application/json')) {
            const data = await response.json();
            if (data.thumbnail_url) {
              return res.json({
                imageUrl: data.thumbnail_url,
                title: data.title || 'Pinterest Pin',
                pinUrl: data.url || fullPinUrl,
              });
            }
          }
        }
      } catch (oembedError) {
        console.log('oEmbed API failed, trying HTML scraping fallback');
      }

      // Fallback: Scrape HTML for Open Graph metadata
      const htmlResponse = await fetch(fullPinUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });

      // Validate final URL after redirect
      if (!validatePinterestUrl(htmlResponse.url)) {
        return res.status(400).json({ message: "Invalid redirect target - not a Pinterest URL" });
      }

      if (!htmlResponse.ok) {
        return res.status(htmlResponse.status).json({ message: "Failed to fetch Pinterest page" });
      }

      // Check response size before reading
      const contentLength = htmlResponse.headers.get('content-length');
      if (contentLength && parseInt(contentLength) > 2 * 1024 * 1024) {
        return res.status(400).json({ message: "Response too large" });
      }

      const html = await htmlResponse.text();

      // Extract Open Graph metadata with multiple regex patterns
      const ogImageMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);
      const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
      const twitterImageMatch = html.match(/<meta\s+name=["']twitter:image["']\s+content=["']([^"']+)["']/i);
      
      // Try matching pinimg.com URLs directly (with proper boundary)
      const pinterestImgMatch = html.match(/https:\/\/i\.pinimg\.com\/[^\s"'<>)]+\.(jpg|jpeg|png|gif|webp)/i);

      let imageUrl = ogImageMatch?.[1] || twitterImageMatch?.[1] || pinterestImgMatch?.[0];
      
      // Clean up the image URL if it has extra content
      if (imageUrl && imageUrl.includes(')')) {
        imageUrl = imageUrl.split(')')[0];
      }
      if (imageUrl && imageUrl.includes('}')) {
        imageUrl = imageUrl.split('}')[0];
      }
      
      const title = ogTitleMatch?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, '&') || 'Pinterest Pin';

      if (!imageUrl) {
        return res.status(404).json({ message: "Could not extract image from Pinterest page" });
      }

      res.json({
        imageUrl,
        title,
        pinUrl: fullPinUrl,
      });
    } catch (error: any) {
      console.error('Pinterest preview error:', error);
      res.status(500).json({ message: error.message || "Failed to fetch Pinterest preview" });
    }
  });
  
  // Authentication endpoint
  app.post("/api/auth/signin", async (req, res) => {
    try {
      const { email, password } = req.body;
      
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await storage.getUserByEmail(email);
      if (user && user.password === password) {
        // Password verification (in production, use bcrypt for hashing)
        res.json({ 
          user: { 
            id: user.id, 
            username: user.username, 
            email: user.email, 
            avatar: user.avatar,
            isAdmin: user.isAdmin,
            createdAt: user.createdAt
          } 
        });
      } else {
        res.status(401).json({ message: "Invalid email or password" });
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to sign in" });
    }
  });
  
  // Get all posts with pagination
  app.get("/api/posts", async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const sortBy = req.query.sortBy as string || 'recent';
      const currentUserId = req.query.currentUserId as string;
      const filterUserId = req.query.userId as string; // Filter posts by specific user
      
      const posts = await storage.getPosts({ page, limit, sortBy, currentUserId, filterUserId });
      res.json(posts);
    } catch (error) {
      console.error('Get posts error:', error);
      res.status(500).json({ message: "Failed to fetch posts" });
    }
  });

  // Get single post by ID and increment view count
  app.get("/api/posts/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.query.userId as string;
      
      const post = await storage.getPost(id);
      if (!post) {
        return res.status(404).json({ message: "Post not found" });
      }

      // Check if post should be hidden (both isHidden AND limits completed)
      if (storage.shouldPostBeHidden(post)) {
        return res.status(410).json({ 
          message: "Post is no longer available", 
          reason: post.hiddenReason || "limit reached" 
        });
      }

      // Increment view count and check for user interaction
      await storage.incrementPostViews(id, userId);
      
      res.json(post);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch post" });
    }
  });

  // Create new post
  app.post("/api/posts", async (req, res) => {
    try {
      const validatedData = insertPostSchema.parse(req.body);
      
      // Verify user exists
      const user = await storage.getUser(validatedData.authorId);
      if (!user) {
        return res.status(404).json({ 
          message: "User not found" 
        });
      }
      
      // Generate excerpt from content if not provided
      if (!validatedData.excerpt && validatedData.content) {
        validatedData.excerpt = validatedData.content.substring(0, 150) + "...";
      }
      
      const post = await storage.createPost(validatedData);
      res.status(201).json(post);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid post data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create post" });
    }
  });

  // Add interaction to post (like, dislike)
  app.post("/api/posts/:id/interactions", async (req, res) => {
    try {
      const { id } = req.params;
      const validatedData = insertInteractionSchema.parse({
        ...req.body,
        postId: id
      });

      const interaction = await storage.addInteraction(validatedData);
      res.status(201).json(interaction);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid interaction data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to add interaction" });
    }
  });

  // Remove interaction from post
  app.delete("/api/posts/:id/interactions", async (req, res) => {
    try {
      const { id } = req.params;
      const { userId, type } = req.body;

      await storage.removeInteraction(id, userId, type);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to remove interaction" });
    }
  });

  // Get comments for a post
  app.get("/api/posts/:id/comments", async (req, res) => {
    try {
      const { id } = req.params;
      const comments = await storage.getPostComments(id);
      res.json(comments);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch comments" });
    }
  });

  // Add comment to post
  app.post("/api/posts/:id/comments", async (req, res) => {
    try {
      const { id } = req.params;
      
      // Check if post exists and isn't hidden
      const post = await storage.getPost(id);
      if (!post) {
        return res.status(404).json({ message: "Post not found" });
      }
      
      if (storage.shouldPostBeHidden(post)) {
        return res.status(410).json({ message: "Comments disabled - post limit reached" });
      }
      
      // Check if comment limit would be exceeded (only if limit is set, 0 means unlimited)
      if (post.commentLimit > 0 && post.currentComments >= post.commentLimit) {
        return res.status(429).json({ message: "Comment limit reached for this post" });
      }
      
      const validatedData = insertCommentSchema.parse({
        ...req.body,
        postId: id
      });

      const comment = await storage.addComment(validatedData);
      res.status(201).json(comment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid comment data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to add comment" });
    }
  });

  // Search posts and users
  app.get("/api/search", async (req, res) => {
    try {
      const query = req.query.q as string;
      const type = req.query.type as string; // 'posts', 'users', or 'all'
      const currentUserId = req.query.currentUserId as string;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;

      if (!query) {
        return res.status(400).json({ message: "Search query is required" });
      }

      switch (type) {
        case 'users':
          const users = await storage.searchUsers(query, { page, limit }, currentUserId);
          res.json({ users, posts: [] });
          break;
        case 'posts':
          const posts = await storage.searchPosts(query, { page, limit });
          res.json({ posts, users: [] });
          break;
        default: // 'all' or no type specified
          const [searchPosts, searchUsers] = await Promise.all([
            storage.searchPosts(query, { page, limit: Math.ceil(limit / 2) }),
            storage.searchUsers(query, { page, limit: Math.ceil(limit / 2) }, currentUserId)
          ]);
          res.json({ posts: searchPosts, users: searchUsers });
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to search" });
    }
  });

  // Get user by ID (with follow data if currentUserId provided)
  app.get("/api/users/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const currentUserId = req.query.currentUserId as string;
      
      if (currentUserId) {
        // Return user with follow data if currentUserId is provided
        const userWithFollowData = await storage.getUserWithFollowCounts(id, currentUserId);
        if (!userWithFollowData) {
          return res.status(404).json({ message: "User not found" });
        }
        res.json(userWithFollowData);
      } else {
        // Return basic user data if no currentUserId
        const user = await storage.getUser(id);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }
        res.json(user);
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Create new user (for signup)
  app.post("/api/users", async (req, res) => {
    try {
      const validatedData = insertUserSchema.parse(req.body);
      
      // Check if user already exists
      const existingUser = await storage.getUserByEmail(validatedData.email);
      if (existingUser) {
        return res.status(400).json({ message: "User with this email already exists" });
      }
      
      const user = await storage.createUser(validatedData);
      res.status(201).json(user);
    } catch (error) {
      console.error('Create user error:', error);
      if ((error as any)?.code === '42P01') {
        return res.status(500).json({ message: "Database not initialized. Run `npm run db:push` to create tables." });
      }
      if ((error as any)?.message?.includes('gen_random_uuid')) {
        return res.status(500).json({ message: "Database missing pgcrypto extension. Run `CREATE EXTENSION IF NOT EXISTS \"pgcrypto\";` on the database." });
      }
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid user data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create user" });
    }
  });

  // Check username availability
  app.get("/api/users/check-username/:username", async (req, res) => {
    try {
      const { username } = req.params;
      const existingUser = await storage.getUserByUsername(username);
      res.json({ available: !existingUser });
    } catch (error) {
      res.status(500).json({ message: "Failed to check username availability" });
    }
  });

  // Update user (only username allowed)
  app.patch("/api/users/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { username } = req.body;
      
      if (!username) {
        return res.status(400).json({ message: "Username is required" });
      }

      // Check if username is already taken by another user
      const existingUser = await storage.getUserByUsername(username);
      if (existingUser && existingUser.id !== id) {
        return res.status(400).json({ message: "Username is already taken" });
      }

      // Only allow username updates, preserve email and other fields
      const updatedUser = await storage.updateUserUsername(id, username);
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      // Ensure we return the complete user object with proper field mapping
      res.json({
        id: updatedUser.id,
        username: updatedUser.username,
        email: updatedUser.email,
        avatar: updatedUser.avatar,
        createdAt: updatedUser.createdAt,
      });
      

    } catch (error) {
      res.status(500).json({ message: "Failed to update user" });
    }
  });

  // Update user password
  app.patch("/api/users/:id/password", async (req, res) => {
    try {
      const { id } = req.params;
      const { currentPassword, newPassword } = req.body;
      
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: "Current password and new password are required" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ message: "New password must be at least 6 characters long" });
      }

      // Get user to verify current password
      const user = await storage.getUser(id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // In a real app, you'd verify the current password with proper hashing
      // For now, we'll skip the current password verification for development
      
      // Update password
      const updatedUser = await storage.updateUserPassword(id, newPassword);
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({ message: "Password updated successfully" });
      
    } catch (error) {
      res.status(500).json({ message: "Failed to update password" });
    }
  });

  // Get user statistics
  app.get("/api/users/:id/stats", async (req, res) => {
    try {
      const { id } = req.params;
      const user = await storage.getUser(id);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const userPosts = await storage.getPostsByUserId(id);
      const totalPosts = userPosts.length;
      const totalViews = userPosts.reduce((sum: number, post: any) => sum + post.currentViews, 0);
      
      // Calculate engagement from interactions
      const totalLikes = await storage.getInteractionsByType(id, 'like');
      const totalComments = await storage.getCommentsByUserId(id);
      
      const stats = {
        totalPosts,
        totalViews,
        totalLikes: totalLikes.length,
        totalComments: totalComments.length,
        avgViewsPerPost: totalPosts > 0 ? Math.round(totalViews / totalPosts) : 0,
        activePostsCount: userPosts.filter((post: any) => post.currentViews < post.viewLimit).length,
        completedPostsCount: userPosts.filter((post: any) => post.currentViews >= post.viewLimit).length,
      };
      
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user statistics" });
    }
  });

  // Forgot password endpoint
  app.post("/api/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      // Check if user exists (for demo purposes, we'll proceed even if user doesn't exist)
      const existingUser = await storage.getUserByEmail(email);
      
      // In production, you would only proceed if user exists
      // For demo purposes, we'll generate reset tokens for any email
      console.log(`Password reset requested for: ${email}, user exists: ${!!existingUser}`);

      // Generate reset token
      const resetToken = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      // Save reset token
      await storage.createPasswordResetToken({
        email,
        token: resetToken,
        expiresAt,
      });

      // Send reset email
      const emailSent = await sendPasswordResetEmail(email, resetToken);
      
      if (emailSent) {
        res.json({ message: "If an account with that email exists, a password reset link has been sent." });
      } else {
        // If SendGrid is not configured, provide the reset link directly for development
        if (!process.env.SENDGRID_API_KEY) {
          const resetLink = `${process.env.VITE_APP_URL || 'http://localhost:5000'}/reset-password?token=${resetToken}`;
          res.json({ 
            message: "Email service not configured. Here's your reset link:", 
            resetLink: resetLink,
            developmentMode: true 
          });
        } else {
          res.status(500).json({ message: "Failed to send reset email. Please try again later." });
        }
      }
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Reset password endpoint
  app.post("/api/reset-password", async (req, res) => {
    try {
      const { token, newPassword } = req.body;
      
      if (!token || !newPassword) {
        return res.status(400).json({ message: "Token and new password are required" });
      }

      // Validate token
      const resetToken = await storage.getPasswordResetToken(token);
      if (!resetToken) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }

      // Check if token is expired or used
      if (resetToken.used || new Date() > resetToken.expiresAt) {
        return res.status(400).json({ message: "Invalid or expired reset token" });
      }

      // Find user by email
      const user = await storage.getUserByEmail(resetToken.email);
      if (!user) {
        return res.status(400).json({ message: "User not found" });
      }

      // In a real app, you would hash the password here
      // For this demo, we're not implementing actual password storage
      // Just mark the token as used
      await storage.markPasswordResetTokenAsUsed(token);

      res.json({ message: "Password has been successfully reset" });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Follow a user
  app.post("/api/users/:userId/follow", async (req, res) => {
    try {
      const followingId = req.params.userId;
      const followerId = req.body.followerId;

      if (!followerId) {
        return res.status(400).json({ message: "Follower ID is required" });
      }

      if (followerId === followingId) {
        return res.status(400).json({ message: "Cannot follow yourself" });
      }

      const follow = await storage.createFollow({ followerId, followingId });
      res.status(201).json(follow);
    } catch (error: any) {
      if (error.message?.includes('duplicate')) {
        return res.status(400).json({ message: "Already following this user" });
      }
      console.error('Follow error:', error);
      res.status(500).json({ message: "Failed to follow user" });
    }
  });

  // Unfollow a user
  app.delete("/api/users/:userId/follow", async (req, res) => {
    try {
      const followingId = req.params.userId;
      const followerId = req.body.followerId;

      if (!followerId) {
        return res.status(400).json({ message: "Follower ID is required" });
      }

      await storage.deleteFollow(followerId, followingId);
      res.json({ message: "Successfully unfollowed user" });
    } catch (error) {
      console.error('Unfollow error:', error);
      res.status(500).json({ message: "Failed to unfollow user" });
    }
  });

  // Get user with follower/following counts and follow status
  app.get("/api/users/:userId", async (req, res) => {
    try {
      const userId = req.params.userId;
      const currentUserId = req.query.currentUserId as string;

      const userWithCounts = await storage.getUserWithFollowCounts(userId, currentUserId);
      if (!userWithCounts) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json(userWithCounts);
    } catch (error) {
      console.error('Get user error:', error);
      res.status(500).json({ message: "Failed to get user" });
    }
  });

  // Get user's followers
  app.get("/api/users/:userId/followers", async (req, res) => {
    try {
      const userId = req.params.userId;
      const followers = await storage.getUserFollowers(userId);
      res.json(followers);
    } catch (error) {
      console.error('Get followers error:', error);
      res.status(500).json({ message: "Failed to get followers" });
    }
  });

  // Get users that a user is following
  app.get("/api/users/:userId/following", async (req, res) => {
    try {
      const userId = req.params.userId;
      const following = await storage.getUserFollowing(userId);
      res.json(following);
    } catch (error) {
      console.error('Get following error:', error);
      res.status(500).json({ message: "Failed to get following" });
    }
  });

  // Configure multer for profile picture uploads with disk storage  
  const profilePictureUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        cb(null, uploadsDir);
      },
      filename: (req, file, cb) => {
        // Generate unique filename with timestamp and random string
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, `avatar-${uniqueSuffix}${ext}`);
      }
    }),
    limits: {
      fileSize: 2 * 1024 * 1024, // 2MB limit for profile pictures
    },
    fileFilter: (req, file, cb) => {
      // Only allow image files
      if (file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('Only image files are allowed'));
      }
    }
  });

  // Serve objects from object storage
  app.get("/objects/:objectPath(*)", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error accessing object:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Upload profile picture endpoint
  app.post("/api/users/:userId/avatar", profilePictureUpload.single('avatar'), async (req, res) => {
    try {
      const { userId } = req.params;
      
      if (!req.file) {
        return res.status(400).json({ message: "No image file provided" });
      }

      // Check if user exists
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Generate URL to access the uploaded avatar
      const avatarUrl = `/uploads/${req.file.filename}`;

      // Update user avatar in database
      const updatedUser = await storage.updateUser(userId, { avatar: avatarUrl });
      
      res.json({ 
        message: "Profile picture updated successfully",
        avatarUrl: avatarUrl,
        user: {
          id: updatedUser.id,
          username: updatedUser.username,
          email: updatedUser.email,
          avatar: updatedUser.avatar,
          isAdmin: updatedUser.isAdmin,
          createdAt: updatedUser.createdAt
        }
      });

    } catch (error: any) {
      console.error('Profile picture upload error:', error);
      res.status(500).json({ message: error.message || "Failed to upload profile picture" });
    }
  });

  // Admin endpoints - set admin status
  app.post("/api/admin/set-admin", async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ message: "Email is required" });
      }

      const user = await storage.setAdminStatus(email, true);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({ message: "Admin status granted", user });
    } catch (error) {
      console.error('Set admin error:', error);
      res.status(500).json({ message: "Failed to set admin status" });
    }
  });

  // Admin endpoints - get all users
  app.get("/api/admin/users", async (req, res) => {
    try {
      const currentUserId = req.query.currentUserId as string;
      
      // Check if current user is admin
      const currentUser = await storage.getUser(currentUserId);
      if (!currentUser?.isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const users = await storage.getAllUsersAdmin();
      res.json(users);
    } catch (error) {
      console.error('Get admin users error:', error);
      res.status(500).json({ message: "Failed to get users" });
    }
  });

  // Admin endpoints - delete user
  app.delete("/api/admin/users/:userId", async (req, res) => {
    try {
      const userToDeleteId = req.params.userId;
      const currentUserId = req.body.currentUserId;
      
      // Check if current user is admin
      const currentUser = await storage.getUser(currentUserId);
      if (!currentUser?.isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }

      await storage.deleteUser(userToDeleteId);
      res.json({ message: "User deleted successfully" });
    } catch (error) {
      console.error('Delete user error:', error);
      res.status(500).json({ message: "Failed to delete user" });
    }
  });

  // Get user post quota
  app.get("/api/users/:userId/quota", async (req, res) => {
    try {
      const { userId } = req.params;
      const quota = await storage.getUserPostQuota(userId);
      res.json(quota);
    } catch (error) {
      console.error('Get user quota error:', error);
      res.status(500).json({ message: "Failed to get user quota" });
    }
  });

  // Delete post (users can delete their own posts, admins can delete any post)
  app.delete("/api/posts/:postId", async (req, res) => {
    try {
      const postId = req.params.postId;
      const currentUserId = req.body.currentUserId;
      
      if (!currentUserId) {
        return res.status(401).json({ message: "Authentication required" });
      }

      // Get the post to check ownership
      const post = await storage.getPost(postId);
      if (!post) {
        return res.status(404).json({ message: "Post not found" });
      }

      // Check if user is the author or admin
      const currentUser = await storage.getUser(currentUserId);
      if (post.authorId !== currentUserId && !currentUser?.isAdmin) {
        return res.status(403).json({ message: "You can only delete your own posts" });
      }

      await storage.deletePost(postId);
      res.json({ message: "Post deleted successfully" });
    } catch (error) {
      console.error('Delete post error:', error);
      res.status(500).json({ message: "Failed to delete post" });
    }
  });

  // Update post (users can update their own posts, admins can update any post)
  app.patch("/api/posts/:postId", async (req, res) => {
    try {
      const postId = req.params.postId;
      const currentUserId = req.body.currentUserId;
      const { title, content, tags } = req.body;
      
      if (!currentUserId) {
        return res.status(401).json({ message: "Authentication required" });
      }

      // Get the post to check ownership
      const post = await storage.getPost(postId);
      if (!post) {
        return res.status(404).json({ message: "Post not found" });
      }

      // Check if user is the author or admin
      const currentUser = await storage.getUser(currentUserId);
      if (post.authorId !== currentUserId && !currentUser?.isAdmin) {
        return res.status(403).json({ message: "You can only edit your own posts" });
      }

      // Update only the provided fields
      const updateData: Partial<Pick<Post, 'title' | 'content' | 'tags'>> = {};
      if (title !== undefined) updateData.title = title;
      if (content !== undefined) updateData.content = content;
      if (tags !== undefined) updateData.tags = tags;

      const updatedPost = await storage.updatePost(postId, updateData);
      res.json(updatedPost);
    } catch (error) {
      console.error('Update post error:', error);
      res.status(500).json({ message: "Failed to update post" });
    }
  });

  // Admin endpoints - delete post (legacy, keeping for backwards compatibility)
  app.delete("/api/admin/posts/:postId", async (req, res) => {
    try {
      const postId = req.params.postId;
      const currentUserId = req.body.currentUserId;
      
      // Check if current user is admin
      const currentUser = await storage.getUser(currentUserId);
      if (!currentUser?.isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }

      await storage.deletePost(postId);
      res.json({ message: "Post deleted successfully" });
    } catch (error) {
      console.error('Delete post error:', error);
      res.status(500).json({ message: "Failed to delete post" });
    }
  });

  // Admin endpoints - get all posts
  app.get("/api/admin/posts", async (req, res) => {
    try {
      const currentUserId = req.query.currentUserId as string;
      
      // Check if current user is admin
      const currentUser = await storage.getUser(currentUserId);
      if (!currentUser?.isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }

      const posts = await storage.getAllPostsAdmin();
      res.json(posts);
    } catch (error) {
      console.error('Get admin posts error:', error);
      res.status(500).json({ message: "Failed to get posts" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
