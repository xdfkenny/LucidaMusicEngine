<p align="center"><img src="https://github.com/xdfkenny/music-app-lucida/blob/main/public/Astrahye%20Veylora.svg?raw=true" width="100%" /></p>

<h1 align="center">Combined Music App (Legacy)</h1>

<p align="center"><b>Legacy Node.js music search and download workflow for lucida.to integration. | Flujo heredado en Node.js para busqueda y descarga con lucida.to. | 基于 Node.js 的旧版 lucida.to 音乐搜索与下载流程。</b></p>

<p align="center"><a href="#overview">Overview</a> • <a href="#quick-start">Quick Start</a> • <a href="#architecture">Architecture</a> • <a href="#documentation">Documentation</a> • <a href="#scripts">Scripts</a> • <a href="#recommended-agent-workflow">Recommended Agent Workflow</a> • <a href="#folder-structure">Folder Structure</a> • <a href="#current-reality--caveats">Current Reality / Caveats</a></p>

---

## Overview

This repository is the **older implementation** of the Lucida music app stack. The actively maintained rewrite is here: [https://github.com/xdfkenny/LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0).

| Surface | Route | Description | Data Source |
|---|---|---|---|
| Search UI | `/` | Browser UI for searching songs/artists/albums and launching downloads. | `GET /search` (legacy) or `GET /api/search` |
| Download UI | `/download.html` | Download configuration page with options and progress polling. | `POST /lucidadw`, `GET /status/:id`, `GET /downloads` |
| Search API | `/api/search?q=` (legacy: `/search?q=`) | Scrapes lucida search results and normalizes metadata + cover URLs. | `https://lucida.to/search?service=tidal...` |
| Download API | `/api/download` (legacy: `/lucidadw`) | Creates and tracks async downloads with option flags. | `https://lucida.to` APIs via `services/lucida-downloader.js` |
| Status API | `/api/status`, `/api/status/:id`, `/api/status/stats` (legacy: `/status/...`) | Returns single download state, filtered list, and aggregate stats. | In-memory `Map` (`global.activeDownloads`) |
| Health API | `/api/health`, `/api/health/detailed`, `/api/health/ready`, `/api/health/live` (legacy: `/health`) | Service/liveness/readiness checks plus dependency checks. | Process metrics + filesystem + lucida reachability |
| Downloaded Files Listing | `/downloads` | Enumerates downloaded artist/album folders and track/cover files. | Local `downloads/` directory |

## Quick Start

```bash
# install
npm install

# run in development (nodemon)
npm run dev

# run production-style
npm run start

# build (no build script exists in this legacy repo)
npm run build || echo "No build script defined in package.json"

# optional: test lucida search scraping directly
node test_lucida.js "your query"
```

## Architecture

- Runtime: Node.js (CommonJS)
- Web framework: Express
- Client surface: Server-rendered static HTML pages in `public/`
- Parsing/scraping: Cheerio
- HTTP clients: Native `fetch` + Axios (inside downloader service)
- File operations: `fs`, `fs-extra`, `path`
- Validation/middleware: custom validators and global error/request middleware
- Download engine: `services/lucida-downloader.js` orchestrates lucida resolve/fetch/download flow

```text
[Browser: / + /download.html]
            |
            v
    [Express App: src/app.js]
      |       |         |
      |       |         +--> [Health Routes]
      |       +------------> [Status Routes] --> [In-memory activeDownloads Map]
      +--------------------> [Search/Download Routes]
                                  |                     \
                                  v                      v
                        [lucida.to search pages]    [lucida.to API fetch stream]
                                  \                      /
                                   v                    v
                            [services/lucida-downloader.js]
                                          |
                                          v
                                [Local downloads/ filesystem]
```

## Documentation

> Read these in order if you are onboarding to this legacy codebase.

### Core Docs

1. [README.md](README.md)
2. [src/app.js](src/app.js)
3. [routes/search.js](routes/search.js)
4. [routes/download.js](routes/download.js)
5. [services/lucida-downloader.js](services/lucida-downloader.js)

### Specialized Docs

- [routes/status.js](routes/status.js) for download metrics, filtering, and cleanup behavior
- [routes/health.js](routes/health.js) for detailed readiness/liveness checks
- [utils/validators.js](utils/validators.js) for request validation rules
- [bridge-server.js](bridge-server.js) for transitional/compat server behavior
- [test_lucida.js](test_lucida.js) for isolated scraping verification
- New-generation rewrite reference: [LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0)

## Scripts

| Command | Purpose |
|---|---|
| `npm run start` | Starts the app via `node bridge-server.js`. |
| `npm run dev` | Starts the app in watch mode via `nodemon bridge-server.js`. |

## Recommended Agent Workflow

1. Confirm dependency state with `npm install` and run baseline startup using `npm run dev`.
2. Validate core API behavior before edits: `GET /search?q=...`, `POST /lucidadw`, `GET /status/:id`, and `GET /health`.
3. Prefer working from modular entrypoints (`index.js -> src/app.js -> routes/*`) instead of patching legacy one-off servers first.
4. Keep endpoint compatibility intact when editing: `/api/*` and legacy routes (`/search`, `/lucidadw`, `/status`, `/health`).
5. Re-test with `node test_lucida.js "query"` when changing scraping/parsing logic.
6. If behavior differs from expected long-term direction, document the delta and check the maintained repo: [LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0).

## Folder Structure

```text
music-app-lucida/
├── config/                    # Runtime config constants (ports, lucida options, defaults)
├── controllers/               # Reserved for controller layer (currently minimal/placeholder)
├── downloads/                 # Local downloaded audio + cover output
├── middleware/                # Error handling and request logging middleware
├── public/                    # Frontend HTML/CSS/JS surfaces (search + download pages)
├── routes/                    # Modular API routes (search, download, status, health)
├── services/                  # Core lucida downloader implementation
├── src/                       # Main modular application class and route wiring
├── utils/                     # Validators and utility helpers
├── version-2.0+/              # Newer code drop/work area in this workspace
├── bridge-server.js           # Current npm start/dev entry target (legacy bridge behavior)
├── index.js                   # Modular entrypoint wrapper for src/app.js
├── scrape_server.js           # Older standalone scrape/download server variant
├── server.js                  # Older combined server variant
├── donwload_server.js         # Legacy downloader server file (note filename typo)
├── test_lucida.js             # CLI helper for lucida search scraping checks
├── package.json               # npm metadata, dependencies, and scripts
└── README.md                  # Project documentation
```

## Current Reality / Caveats

<details>
<summary>Operational caveats and maintenance risks</summary>

- **This repository is the old version.** The maintained rewrite is **[LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0)**.
- **Multiple server implementations coexist** (`bridge-server.js`, `server.js`, `scrape_server.js`, `src/app.js`), which increases drift risk.
- npm scripts currently target **`bridge-server.js`**, not the modular `src/app.js` path by default.
- Download status is held in an **in-memory Map**; process restarts clear active state/history.
- The app depends on **external lucida.to HTML/API contracts**; selector or endpoint changes can break search/download flows.
- There is **no `build` script**, and there are **no test scripts** configured in `package.json`.
- There is **no explicit lint script** in `package.json`.
- Legacy route compatibility is intentional; removing `/search`, `/lucidadw`, `/status`, or `/health` can break existing clients.

</details>

<p align="center"><sub>Legacy README for xdfkenny/music-app-lucida. New development should target <a href="https://github.com/xdfkenny/LucidaMusicEngine-2.0">LucidaMusicEngine-2.0</a>. | Documento legado; usa el nuevo repositorio para trabajo activo. | 旧版仓库文档，建议迁移到新仓库继续开发。</sub></p>
Combined Music App (Legacy)
Legacy Node.js music search and download workflow for lucida.to integration. | Flujo heredado en Node.js para busqueda y descarga con lucida.to. | 基于 Node.js 的旧版 lucida.to 音乐搜索与下载流程。

Overview • Quick Start • Architecture • Documentation • Scripts • Recommended Agent Workflow • Folder Structure • Current Reality / Caveats

Overview
This repository is the older implementation of the Lucida music app stack. The actively maintained rewrite is here: https://github.com/xdfkenny/LucidaMusicEngine-2.0.

Surface	Route	Description	Data Source
Search UI	/	Browser UI for searching songs/artists/albums and launching downloads.	GET /search (legacy) or GET /api/search
Download UI	/download.html	Download configuration page with options and progress polling.	POST /lucidadw, GET /status/:id, GET /downloads
Search API	/api/search?q= (legacy: /search?q=)	Scrapes lucida search results and normalizes metadata + cover URLs.	https://lucida.to/search?service=tidal...
Download API	/api/download (legacy: /lucidadw)	Creates and tracks async downloads with option flags.	https://lucida.to APIs via services/lucida-downloader.js
Status API	/api/status, /api/status/:id, /api/status/stats (legacy: /status/...)	Returns single download state, filtered list, and aggregate stats.	In-memory Map (global.activeDownloads)
Health API	/api/health, /api/health/detailed, /api/health/ready, /api/health/live (legacy: /health)	Service/liveness/readiness checks plus dependency checks.	Process metrics + filesystem + lucida reachability
Downloaded Files Listing	/downloads	Enumerates downloaded artist/album folders and track/cover files.	Local downloads/ directory
Quick Start
# install
npm install
# run in development (nodemon)
npm run dev
# run production-style
npm run start
# build (no build script exists in this legacy repo)
npm run build || echo "No build script defined in package.json"
# optional: test lucida search scraping directly
node test_lucida.js "your query"
Architecture
Runtime: Node.js (CommonJS)
Web framework: Express
Client surface: Server-rendered static HTML pages in public/
Parsing/scraping: Cheerio
HTTP clients: Native fetch + Axios (inside downloader service)
File operations: fs, fs-extra, path
Validation/middleware: custom validators and global error/request middleware
Download engine: services/lucida-downloader.js orchestrates lucida resolve/fetch/download flow
[Browser: / + /download.html]
            |
            v
    [Express App: src/app.js]
      |       |         |
      |       |         +--> [Health Routes]
      |       +------------> [Status Routes] --> [In-memory activeDownloads Map]
      +--------------------> [Search/Download Routes]
                                  |                     \
                                  v                      v
                        [lucida.to search pages]    [lucida.to API fetch stream]
                                  \                      /
                                   v                    v
                            [services/lucida-downloader.js]
                                          |
                                          v
                                [Local downloads/ filesystem]
Documentation
Read these in order if you are onboarding to this legacy codebase.

Core Docs
README.md
src/app.js
routes/search.js
routes/download.js
services/lucida-downloader.js
Specialized Docs
routes/status.js for download metrics, filtering, and cleanup behavior
routes/health.js for detailed readiness/liveness checks
utils/validators.js for request validation rules
bridge-server.js for transitional/compat server behavior
test_lucida.js for isolated scraping verification
New-generation rewrite reference: LucidaMusicEngine-2.0
Scripts
Command	Purpose
npm run start	Starts the app via node bridge-server.js.
npm run dev	Starts the app in watch mode via nodemon bridge-server.js.
Recommended Agent Workflow
Confirm dependency state with npm install and run baseline startup using npm run dev.
Validate core API behavior before edits: GET /search?q=..., POST /lucidadw, GET /status/:id, and GET /health.
Prefer working from modular entrypoints (index.js -> src/app.js -> routes/*) instead of patching legacy one-off servers first.
Keep endpoint compatibility intact when editing: /api/* and legacy routes (/search, /lucidadw, /status, /health).
Re-test with node test_lucida.js "query" when changing scraping/parsing logic.
If behavior differs from expected long-term direction, document the delta and check the maintained repo: LucidaMusicEngine-2.0.
Folder Structure
music-app-lucida/
├── config/                    # Runtime config constants (ports, lucida options, defaults)
├── controllers/               # Reserved for controller layer (currently minimal/placeholder)
├── downloads/                 # Local downloaded audio + cover output
├── middleware/                # Error handling and request logging middleware
├── public/                    # Frontend HTML/CSS/JS surfaces (search + download pages)
├── routes/                    # Modular API routes (search, download, status, health)
├── services/                  # Core lucida downloader implementation
├── src/                       # Main modular application class and route wiring
├── utils/                     # Validators and utility helpers
├── version-2.0+/              # Newer code drop/work area in this workspace
├── bridge-server.js           # Current npm start/dev entry target (legacy bridge behavior)
├── index.js                   # Modular entrypoint wrapper for src/app.js
├── scrape_server.js           # Older standalone scrape/download server variant
├── server.js                  # Older combined server variant
├── donwload_server.js         # Legacy downloader server file (note filename typo)
├── test_lucida.js             # CLI helper for lucida search scraping checks
├── package.json               # npm metadata, dependencies, and scripts
└── README.md                  # Project documentation
Current Reality / Caveats
Operational caveats and maintenance risks
Legacy README for xdfkenny/music-app-lucida. New development should target LucidaMusicEngine-2.0. | Documento legado; usa el nuevo repositorio para trabajo activo. | 旧版仓库文档，建议迁移到新仓库继续开发。
# 🎵 Combined Music App - Advanced Music Search & Download System

A powerful Node.js web application for searching and downloading music with integrated lucida.to functionality, featuring real downloads, progress tracking, and comprehensive user options.

## ✨ Features

### 🔍 **Advanced Search**
- **Smart Search**: Search for songs, artists, and albums using modern UI
- **Real Results**: Fetches actual music data from Tidal via lucida.to
- **Cover Art**: High-resolution album artwork display
- **Responsive Design**: Works perfectly on desktop and mobile devices
- **Beautiful UI**: Modern gradient backgrounds with vibrant colors

### ⬇️ **Real Download System**
- **Direct Downloads**: Actual music file downloads (not just redirects)
- **Progress Tracking**: Real-time download progress with detailed status updates
- **User Options**: Comprehensive download configuration options
- **File Management**: Automatic file organization and metadata embedding
- **Quality Support**: High-quality FLAC downloads with metadata

### 🎛️ **Download Options**
- **Country Selection**: Auto, US, UK, Germany, France, Canada
- **Force Download**: Overwrite existing files
- **Group Singles**: Place singles in dedicated "Singles" directory
- **Flatten Directories**: Use "Artist - Album" format
- **Album Year**: Append or prepend year to album names
- **Skip Options**: Download tracks only, covers only, or both
- **Metadata**: Toggle metadata embedding on/off
- **Private Mode**: Hide downloads from recent activity

### 📊 **Progress & Status**
- **Real-time Updates**: Live progress tracking during downloads
- **Status Messages**: Detailed information about current download stage
- **Error Handling**: Comprehensive error reporting and recovery
- **Download History**: View all downloaded albums and tracks

## 🛠️ Tech Stack

### Frontend
- **HTML5**: Semantic markup with modern standards
- **CSS3**: Advanced styling with gradients, animations, and responsive design
- **JavaScript**: Dynamic functionality with async/await, fetch API
- **Progress UI**: Real-time progress bars and status displays

### Backend
- **Node.js**: Runtime environment
- **Express.js**: Web server framework
- **LucidaDownloader**: Custom music download implementation
- **Cheerio**: HTML parsing for web scraping
- **JSON5**: Robust JSON parsing with error handling
- **File System**: Advanced file management and organization

## 📦 Dependencies

```json
{
  "express": "^4.18.2",
  "cors": "^2.8.5",
  "cheerio": "^1.0.0-rc.12",
  "axios": "^1.6.0",
  "fs-extra": "^11.1.1",
  "json5": "^2.2.3"
}
```

## 🚀 Getting Started

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn
- Internet connection for lucida.to access

### Installation

1. **Clone or download project**
   ```bash
   cd combined-music-app
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start server**
   ```bash
   node index.js
   ```

4. **Open website**
   Navigate to [http://localhost:3000](http://localhost:3000) in your browser

## 📁 Project Structure

```
combined-music-app/
├── src/
│   └── app.js              # Main application class and server setup
├── config/
│   └── config.js           # Application configuration and settings
├── routes/
│   ├── search.js           # Search API routes
│   ├── download.js         # Download API routes with progress tracking
│   ├── status.js           # Download status and management routes
│   └── health.js           # Health check and monitoring routes
├── middleware/
│   ├── errorHandler.js     # Global error handling middleware
│   └── requestLogger.js    # Request logging and debugging middleware
├── utils/
│   └── validators.js       # Input validation and sanitization utilities
├── services/
│   └── lucida-downloader.js # Core music download service
├── controllers/            # Controller files (future expansion)
├── public/
│   ├── index.html          # Main search interface
│   └── download.html       # Download configuration page
├── index.js               # Application entry point
├── package.json           # Dependencies and scripts
├── downloads/             # Downloaded music storage
└── README.md             # This file
```

## 🔧 API Endpoints

### Search Music
**New API:**
```
GET /api/search?q=<query>
```
**Legacy (for backward compatibility):**
```
GET /search?q=<query>
```
**Parameters:**
- `q` (required): Search query string

**Response:**
```json
{
  "success": true,
  "query": "artist name",
  "results": [
    {
      "title": "Song Title",
      "artist": "Artist Name",
      "url": "http://tidal.com/track/123",
      "cover": "https://resources.tidal.com/images/..."
    }
  ],
  "total": 10
}
```

### Download Music (Real Downloads)
**New API:**
```
POST /api/download
```
**Legacy (for backward compatibility):**
```
POST /lucidadw
```
**Body:**
```json
{
  "url": "http://tidal.com/track/123",
  "options": {
    "country": "auto",
    "forceDownload": false,
    "groupSingles": false,
    "flattenDirectories": false,
    "albumYear": "append",
    "skipTracks": false,
    "skipCover": false,
    "metadata": true,
    "private": false
  }
}
```

**Response:**
```json
{
  "success": true,
  "downloadId": "1234567890",
  "message": "Download started successfully"
}
```

### Download Status
**New API:**
```
GET /api/status/:downloadId
```
**Legacy (for backward compatibility):**
```
GET /status/:downloadId
```
**Response:**
```json
{
  "success": true,
  "data": {
    "url": "http://tidal.com/track/123",
    "status": "processing",
    "progress": 45,
    "message": "Downloading track 3/10: Song Title",
    "startTime": 1234567890,
    "endTime": null,
    "albumPath": "downloads/Artist/Album",
    "error": null
  }
}
```

### All Downloads List
```
GET /api/download
```
**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "1234567890",
      "url": "http://tidal.com/track/123",
      "status": "completed",
      "progress": 100,
      "message": "Download completed",
      "startTime": 1234567890,
      "endTime": 1234567990,
      "albumPath": "downloads/Artist/Album"
    }
  ],
  "total": 1
}
```

### Download Statistics
```
GET /api/status/stats
```
**Response:**
```json
{
  "success": true,
  "data": {
    "total": 25,
    "pending": 2,
    "processing": 1,
    "completed": 20,
    "error": 2,
    "cancelled": 0,
    "averageProcessingTime": 245,
    "successRate": 91
  }
}
```

### Downloaded Files List
```
GET /downloads
```
**Response:**
```json
[
  {
    "name": "Artist Name",
    "albums": [
      {
        "name": "Album Title",
        "files": ["01 Track Title.flac", "cover.jpg"]
      }
    ]
  }
]
```

### Health Check
**New API:**
```
GET /api/health
GET /api/health/detailed
GET /api/health/ready
GET /api/health/live
```
**Legacy (for backward compatibility):**
```
GET /health
```
**Response:**
```json
{
  "status": "ok",
  "timestamp": "2023-12-08T19:23:45.678Z",
  "uptime": 3600.5,
  "environment": "development",
  "version": "2.0.0",
  "memory": {
    "rss": "75MB",
    "heapTotal": "45MB",
    "heapUsed": "38MB",
    "external": "2MB"
  },
  "message": "Combined Music App is running"
}
```

### Cancel Download
```
DELETE /api/download/:downloadId
```
**Response:**
```json
{
  "success": true,
  "message": "Download cancelled successfully"
}
```

### Cleanup Old Downloads
```
DELETE /api/status/cleanup?olderThan=3600000
```
**Response:**
```json
{
  "success": true,
  "message": "Cleaned up 5 old downloads",
  "cleanedCount": 5
}
```

## 🎨 Design Features

### Search Interface
- **Gradient Backgrounds**: Beautiful color transitions
- **Circular Search Bar**: Modern, animated search input
- **Result Cards**: Vibrant containers with hover effects
- **Smooth Animations**: CSS transitions and keyframe animations
- **Responsive Layout**: Adapts to different screen sizes

### Download Interface
- **Professional Design**: Clean, modern download configuration page
- **Progress Visualization**: Real-time progress bars and status updates
- **Option Controls**: Comprehensive download settings
- **File Management**: Built-in downloads browser
- **Error Display**: Clear error messages and recovery options

## 🔍 How It Works

### 1. Search Process
1. User enters search query in the modern search interface
2. Frontend sends request to `/search` endpoint
3. Server scrapes lucida.to for Tidal search results
4. Results are parsed and returned as JSON with cover art
5. Frontend displays beautiful result cards with download buttons

### 2. Download Process
1. User clicks download button on a song
2. Frontend sends request to `/lucidadw` with download options
3. Server creates download ID and starts LucidaDownloader
4. User is redirected to download page with pre-filled URL
5. User configures download options and starts actual download
6. Real-time progress tracking provides status updates
7. Files are downloaded with proper organization and metadata

### 3. Download Engine
- **LucidaDownloader**: Custom implementation based on Rust original
- **Progress Callbacks**: Real-time status updates
- **Error Recovery**: Robust error handling and retry logic
- **File Organization**: Automatic directory structure creation
- **Metadata Integration**: Embedded album art and track information

## 🎯 Advanced Features

### Real Downloads
- **Direct File Downloads**: Actual music files (FLAC format)
- **Metadata Embedding**: Album art, artist info, track details
- **Quality Preservation**: High-quality audio downloads
- **File Verification**: Complete download verification

### International Support
- **Unicode Support**: Chinese, Japanese, special characters
- **Multi-language**: Proper handling of international titles
- **Character Encoding**: UTF-8 support throughout
- **Regional Options**: Country-specific download settings

### Progress Tracking
- **Real-time Updates**: Live progress during downloads
- **Detailed Messages**: Specific status for each download stage
- **Error Reporting**: Comprehensive error information
- **Download History**: Persistent download records

## 🐛 Troubleshooting

### Common Issues

1. **Server won't start**:
   - Check Node.js installation: `node --version`
   - Verify port 3000 availability
   - Install dependencies: `npm install`

2. **Search not working**:
   - Check internet connection
   - Verify lucida.to accessibility
   - Check server console for errors

3. **Download issues**:
   - Verify URL is valid Tidal/Qobuz link
   - Check download directory permissions
   - Review progress messages for specific errors

4. **Progress tracking not updating**:
   - Refresh browser to clear cache
   - Check WebSocket connection
   - Verify download ID is valid

### Error Messages

- **"Failed to parse JSON"**: Fixed with robust JSON5 parsing
- **"Download URL not available"**: Check search results validity
- **"File already exists"**: Use "Force Download" option
- **"Country not supported"**: Try different country setting

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch
3. Make your changes with proper testing
4. Update documentation as needed
5. Submit a pull request with description

### Development Guidelines
- Use modern JavaScript features (async/await, ES6+)
- Follow existing code style and patterns
- Add proper error handling
- Update documentation for new features
- Test thoroughly before submitting

## 📄 License

This project is for educational purposes. Please respect terms of service of music services used.

## 🙏 Acknowledgments

- **lucida.to**: For providing music search and download service
- **Tidal/Qobuz**: For providing music catalog and streaming
- **Cheerio**: For HTML parsing capabilities
- **Express.js**: For the web server framework

---

## 🚀 Recent Updates

### Version 2.0 - Complete Redownload System
- ✅ **Real Downloads**: Actual music file downloads
- ✅ **Progress Tracking**: Real-time download status
- ✅ **User Options**: Comprehensive download configuration
- ✅ **File Management**: Automatic organization and metadata
- ✅ **International Support**: Unicode and multi-language
- ✅ **Error Handling**: Robust error recovery
- ✅ **Modern UI**: Updated interfaces and animations

### Key Improvements
- 🔄 **Replaced redirects with actual downloads**
- 📊 **Added real-time progress tracking**
- ⚙️ **Comprehensive download options**
- 🗂️ **Automatic file organization**
- 🌍 **International character support**
- 🛡️ **Enhanced error handling**
- 📱 **Responsive design improvements**

**Note**: This project is intended for educational purposes. Please ensure you have the right to download and use any music files. Respect copyright laws and terms of service of music providers.
