# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Development Commands

### Development
- `npm run dev` - Start both frontend and backend concurrently
- `npm run client` - Start frontend only (React dev server on port 3000)
- `npm run server` - Start backend only (Node.js server on port 5000)

### Frontend (client/)
- `cd client && npm start` - Start React development server
- `cd client && npm run build` - Build React app for production
- `cd client && npm test` - Run tests

### Backend (server/)
- `cd server && npm run dev` - Start Node.js server with nodemon
- `cd server && npm start` - Start Node.js server in production mode

### Electron Desktop App
- Requires building frontend first: `cd client && npm run build`
- Package with electron-builder using configuration in root package.json

## Architecture Overview

This is a multi-platform video downloader application with the following architecture:

### Frontend (React + TypeScript)
- **Stack**: React 18, TypeScript, Tailwind CSS
- **Structure**: Component-based architecture with authentication system
- **Key Components**:
  - `MainApp.tsx` - Main application container
  - `DownloadSection.tsx` - Video URL input and download functionality
  - `HistorySection.tsx` - User download history display
  - `HeaderWithAuth.tsx` - Navigation and authentication controls
  - `auth.tsx` - Authentication context provider

### Backend (Node.js + Express)
- **Stack**: Express.js, bcryptjs, jsonwebtoken
- **Key Features**:
  - User authentication with JWT tokens
  - Role-based permissions (guest, user, VIP, admin)
  - Download limits and resolution restrictions
  - Integration with yt-dlp and ffmpeg for video processing
- **Core Files**:
  - `index.js` - Main Express server with all API endpoints
  - `auth.js` - Authentication and user management logic

### Desktop Integration (Electron)
- **Entry Point**: `electron.js` - Launches embedded Node.js backend and React frontend
- **Packaging**: Uses electron-builder with Windows NSIS installer
- **External Dependencies**: Bundles yt-dlp.exe and ffmpeg.exe as unpacked resources

### Data Storage
- **Users**: `server/users.json` - User accounts and settings
- **Downloads**: `server/downloads.json` - Download history and metadata
- **Files**: Dynamic download directory (configurable by users)

## Key Technical Details

### Video Processing Pipeline
1. **Format Discovery**: Uses yt-dlp to fetch available video formats
2. **Permission Checking**: Validates user permissions based on resolution and role
3. **Download Processing**: Single format download or merged video+audio streams
4. **File Management**: Handles naming conflicts and custom download paths

### Authentication System
- **Roles**: guest (≤720p), user (≤1080p), VIP/admin (unlimited)
- **Limits**: 10 downloads per day for regular users
- **Security**: JWT tokens with 7-day expiration

### API Endpoints Structure
- `/api/auth/*` - Authentication (register, login, profile)
- `/api/formats` - Video format discovery (public)
- `/api/download` - Single format download
- `/api/download-merged` - Video+audio merge download
- `/api/admin/*` - Admin-only endpoints

## Development Notes

- Frontend development uses CRA (Create React App) with TypeScript
- Backend uses CommonJS modules (not ES6 imports)
- External tools (yt-dlp, ffmpeg) are expected as executables in server directory
- Windows-specific file operations and path handling throughout codebase
- Progress tracking system for downloads with real-time updates