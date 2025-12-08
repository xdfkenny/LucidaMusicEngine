const path = require('path');

// Application configuration
const config = {
    // Server configuration
    PORT: process.env.PORT || 3000,
    NODE_ENV: process.env.NODE_ENV || 'development',
    
    // Directory configuration
    DOWNLOADS_DIR: path.join(__dirname, '..', 'downloads'),
    PUBLIC_DIR: path.join(__dirname, '..', 'public'),
    
    // Lucida downloader configuration
    LUCIDA: {
        BASE_URL: 'https://lucida.to',
        TIMEOUT: 30000,
        USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        DEFAULT_COUNTRY: 'auto'
    },
    
    // Supported countries for downloads
    SUPPORTED_COUNTRIES: ['auto', 'us', 'uk', 'de', 'fr', 'ca'],
    
    // Download options defaults
    DEFAULT_DOWNLOAD_OPTIONS: {
        country: 'auto',
        metadata: true,
        private: false,
        forceDownload: false,
        groupSingles: false,
        flattenDirectories: false,
        albumYear: null,
        skipTracks: false,
        skipCover: false
    },
    
    // File configuration
    ALLOWED_FILE_TYPES: ['.flac', '.jpg', '.png'],
    MAX_FILE_SIZE: '50mb',
    
    // Progress tracking
    PROGRESS_UPDATE_INTERVAL: 1000, // ms
    CLEANUP_INTERVAL: 300000, // 5 minutes
    DOWNLOAD_TIMEOUT: 3600000, // 1 hour
    
    // Logging
    LOG_LEVEL: process.env.LOG_LEVEL || 'info',
    LOG_REQUESTS: process.env.NODE_ENV === 'development'
};

module.exports = config;
