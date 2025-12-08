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
