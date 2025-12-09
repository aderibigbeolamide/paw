# Overview

Exusly is a Progressive Web App (PWA) designed for content sharing, featuring a unique view-limit functionality. Users can create posts that automatically become unavailable after reaching a specified view count, fostering scarcity and engagement. The application integrates social media features with gamification, built as a full-stack TypeScript PWA using React, Express.js, and PostgreSQL. It supports offline functionality via service workers.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
The frontend is a React 18 TypeScript application using a component-based architecture. It leverages `shadcn/ui` (built on Radix UI) for accessible components, `Wouter` for routing, and `TanStack Query` for server state management. It features a mobile-first, responsive design with PWA capabilities and uses `Tailwind CSS` for styling with a custom design system.

## Backend Architecture
The backend is an Express.js server adhering to a RESTful API design. It employs a modular structure for route handlers, storage abstractions, and includes middleware for logging and error handling. The architecture separates concerns between route handling, data access, and business logic, using an abstract interface for the storage layer.

## Data Storage
PostgreSQL is the primary database, managed by Drizzle ORM for type-safe operations. The schema includes tables for users, posts, comments, and interactions with foreign key relationships. Drizzle ORM provides compile-time type safety and TypeScript type generation from the schema, utilizing Neon's serverless PostgreSQL adapter for connection pooling.

## Authentication and Authorization
The system features a complete email-based authentication system with `React Hook Form` and `Zod` validation. Usernames are editable, but email addresses are immutable. Authentication state persists in `localStorage`, securing authenticated routes. Password fields include reveal/hide toggle buttons (eye icons) for improved user experience on signin and signup pages.

### Password Reset System
A secure password reset system uses email-based links via `Mailgun`, with tokens stored in PostgreSQL for 1 hour. A development mode fallback displays reset links when `Mailgun` is unavailable. Password changes require current password verification.

### Admin System
Configured admin users (`nitinr54321@gmail.com`, `1ms17te032@gmail.com`) have elevated privileges. An admin dashboard at `/admin` allows user and post management, with admin badges visible throughout the UI (posts, profiles, comments, header). Admin users can delete users and posts, with comprehensive status labels for post visibility in the dashboard. The admin dashboard features a sticky header navigation with the back button, "Admin Dashboard" title, and Users/Posts tabs remaining visible when scrolling down for improved usability.

### Content Posting System
Posts are restricted to Pinterest pin links or YouTube video/Shorts links, with live previews during creation. The system ensures each post has either a `pinterestUrl` or `youtubeUrl`. Pinterest images are displayed via a backend preview service (`/api/pinterest/preview`) that fetches metadata server-side, supporting both `pinterest.com` and `pin.it` URLs with security measures like SSRF protection. YouTube content uses standard iframe embeds. All authenticated users can create posts.

### Profile Picture System (Fixed November 2025)
User avatars are uploaded via `/api/users/:userId/avatar` endpoint using multer with a 2MB limit. Images are stored in the `/uploads/` directory and served via Express static middleware. The ProfilePictureUpload component displays avatars from both `/uploads/` and `/objects/` paths, ensuring backward compatibility. Avatar URLs are properly persisted in the database and included in all user queries (getUserWithFollowCounts explicitly selects avatar field).

### Pull-to-Refresh & Home Navigation (November 2025)
- **Pull-to-Refresh**: Users can pull down from the top of the home feed to refresh posts. Implemented using `react-pull-to-refresh` with custom CSS styling. Posts remain visible during refresh for a smooth user experience.
- **Smart Home Button**: Clicking the home button (mobile bottom nav or desktop logo) when already on the home page scrolls to top and refreshes the feed. When on other pages, it navigates to home normally. Uses custom event system (`home-refresh` event) for communication between navigation and home page components.

#### Pinterest Integration Enhancement (November 2025)
- **Redesigned Pinterest Display**: Complete overhaul of Pinterest pin presentation
  - Clear Pinterest branding with red-to-pink gradient header
  - Robust image loading with proper error states and fallback UI
  - Full-width "View Full Pin on Pinterest" call-to-action button
  - Loading indicators while images fetch
  - Console logging for debugging image load failures
  - Optimized query performance with reduced retries

#### Profile Page Media Display (November 2025)
- **Fixed Media Visibility on Profile Pages**: Enhanced post card media containers
  - Media containers now use explicit height (350px) with flex layout for consistent display
  - Pinterest images and YouTube videos are fully visible on all user profile pages
  - Centered media presentation with proper aspect ratio handling
  - Consistent card heights across grid layout (1/2/3 columns based on screen size)
  - Fixed issue where Pinterest images were collapsed or hidden when viewing other users' profiles
  - **Account Page Posts Display**: Fixed media display in account page (user-profile.tsx)
    - Pinterest images and YouTube videos now display properly in posts tab
    - Media containers use explicit 350px height with flex layout
    - Removed deprecated social media embed fields (Facebook, Instagram, Twitter, Reddit)
    - Streamlined post card display with title, content, and view count information

### Follow/Follower System
A dedicated database schema manages follows, with API endpoints for follow/unfollow actions. Follower and following counts are displayed on profile pages with real-time updates and cache invalidation.

# External Dependencies

- **Database**: PostgreSQL (Neon serverless)
- **ORM**: Drizzle ORM, Drizzle Kit
- **UI Components**: Radix UI, shadcn/ui
- **State Management**: TanStack Query
- **Styling**: Tailwind CSS, PostCSS
- **Build Tooling**: Vite
- **PWA**: Custom service worker
- **Routing**: Wouter
- **Form Handling**: React Hook Form, Zod
- **Icons**: Lucide React
- **Date Handling**: date-fns
- **Email Service**: Mailgun