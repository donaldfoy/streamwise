# StreamWise

## Overview

StreamWise is a cross-platform movie and TV show discovery application built with Expo (React Native) and an Express backend. Its primary purpose is to enable users to discover trending movies and TV shows, access detailed content information (cast, watch providers, recommendations), and manage a personalized watchlist. The application integrates with The Movie Database (TMDB) API via a secure Express proxy server. Key features include personalized recommendations, watch progress tracking, local episode notifications, and social features like a movie matchmaker and community reviews. The project aims to provide a comprehensive and engaging entertainment discovery experience across various platforms.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend (Expo / React Native)

The frontend is built with Expo SDK 54 and React Native 0.81, supporting iOS, Android, and Web. It uses `expo-router` for file-based routing, with tab-based navigation for Home, Search, Watchlist, Friends, and Settings. The Podcasts tab has been replaced by the Friends social feature. Detail screens for content are presented modally. State management utilizes TanStack React Query for server state and local React state for UI. Watchlist, watched items with ratings, content preferences (thumbs up/down), subscribed streaming services, episode notifications, and watch progress are all stored locally using AsyncStorage. The application also includes calendar integration for episode air dates, a "Music & Soundtrack" section on detail screens, and offline caching for API responses using an LRU eviction strategy. Store review prompts are managed via `expo-store-review`. Social features include community reviews with @mentions, a movie matchmaker for taste comparison, and a full Friends social layer with mutual friend connections, activity feeds, in-app notifications with tab badge, and granular sharing controls. Styling is dark-theme only, using Inter font, and key UI libraries like `expo-image`, `expo-linear-gradient`, `react-native-reanimated`, `expo-haptics`, `expo-blur`, and `react-native-keyboard-controller` are employed. Gamification elements include achievements and watch streaks.

### Backend (Express Server)

The backend is an Express 5 server running on Node.js, primarily serving as a proxy for the TMDB API to secure the API key. All API routes are prefixed with `/api/` and handle requests such as trending content, search, detailed movie/TV info, recommendations, and watch provider checks. CORS is dynamically configured for development and production environments. In production, the server also serves static web files from the Expo build. Additional API routes support user reviews, taste profile management for the matchmaker feature, and an admin dashboard for managing referral campaigns.

### Admin Dashboard

A password-protected web dashboard located at `streamwise.live/admin` allows administrators to manage referral campaigns. It features campaign creation, activation, status updates, entry leaderboard viewing, and weighted random winner draws.

### Data Layer

The database schema is defined using Drizzle ORM with a PostgreSQL dialect, specified in `shared/schema.ts`. This includes tables for users, user reviews, taste profiles, referral campaigns, referrals, sync_profiles, and sync_devices. While the schema is defined for PostgreSQL, the current application uses an in-memory storage solution (`MemStorage`). Schema validation is handled by `drizzle-zod`.

### Cross-Device Sync

Users can sync their watchlist, watched items, liked/disliked content, and streaming service selections across devices using sync codes. The feature uses `sync_profiles` (stores merged data as JSON) and `sync_devices` (tracks linked devices) tables. Sync codes are 8-character alphanumeric strings. The frontend sync library is at `lib/sync.ts` and the UI is in the Settings tab under "Cross-Device Sync". API routes: `/api/sync/enable`, `/api/sync/link`, `/api/sync/push`, `/api/sync/pull`, `/api/sync/devices`, `/api/sync/disable`. Data merge strategy: union-based (items from both devices are combined, duplicates removed by ID).

### Build & Development

Development involves running separate processes for the Expo Metro bundler and the Express server. Production builds involve creating static web assets and bundling the server with esbuild. Database migrations are managed via Drizzle-kit.

## External Dependencies

### APIs

- **TMDB (The Movie Database)**: The core data source for all movie and TV show information, accessed exclusively through the Express backend.

### Database

- **PostgreSQL**: Configured for schema definition and migrations via Drizzle ORM, although currently in-memory storage is utilized. Requires `DATABASE_URL`.

### Environment Variables

- `TMDB_API_KEY`: Required for TMDB API access.
- `DATABASE_URL`: PostgreSQL connection string.
- `EXPO_PUBLIC_DOMAIN`: Auto-set for API URL construction.
- `REPLIT_DEV_DOMAIN`: Auto-set for development server configuration.

### Key NPM Dependencies

- `expo`: Core framework for React Native development.
- `express`: Backend server framework.
- `drizzle-orm` & `drizzle-kit`: ORM for database interaction and migrations.
- `@tanstack/react-query`: For data fetching, caching, and state management.
- `pg`: PostgreSQL client.
- `zod` & `drizzle-zod`: For schema validation.