const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');

// Import routes
const searchRoutes = require('../routes/search');
const downloadRoutes = require('../routes/download');
const statusRoutes = require('../routes/status');
const healthRoutes = require('../routes/health');

// Import middleware
const { errorHandler } = require('../middleware/errorHandler');
const { requestLogger } = require('../middleware/requestLogger');

// Import config
const { PORT, NODE_ENV } = require('../config/config');

class MusicApp {
    constructor() {
        this.app = express();
        this.port = PORT || process.env.PORT || 3000;
        this.downloadsDir = path.join(__dirname, '..', 'downloads');
        
        this.setupMiddleware();
        this.setupDirectories();
        this.setupRoutes();
        this.setupErrorHandling();
    }

    setupMiddleware() {
        // Basic middleware
        this.app.use(cors());
        this.app.use(express.json({ limit: '50mb' }));
        this.app.use(express.urlencoded({ extended: true, limit: '50mb' }));
        this.app.use(express.static('public'));
        
        // Custom middleware
        if (NODE_ENV === 'development') {
            this.app.use(requestLogger);
        }
    }

    setupDirectories() {
        // Create downloads directory if it doesn't exist
        if (!fsSync.existsSync(this.downloadsDir)) {
            fsSync.mkdirSync(this.downloadsDir, { recursive: true });
            console.log(`📁 Created downloads directory: ${this.downloadsDir}`);
        }
    }

    setupRoutes() {
        // API routes
        this.app.use('/api/search', searchRoutes);
        this.app.use('/api/download', downloadRoutes);
        this.app.use('/api/status', statusRoutes);
        this.app.use('/api/health', healthRoutes);
        
        // Legacy route support (for backward compatibility)
        this.app.use('/search', (req, res, next) => {
            req.url = req.url.replace('/search', '/api/search');
            next();
        }, searchRoutes);
        
        this.app.use('/lucidadw', (req, res, next) => {
            req.url = req.url.replace('/lucidadw', '/api/download');
            next();
        }, downloadRoutes);
        
        this.app.use('/status', (req, res, next) => {
            req.url = req.url.replace('/status', '/api/status');
            next();
        }, statusRoutes);
        
        this.app.use('/health', (req, res, next) => {
            req.url = req.url.replace('/health', '/api/health');
            next();
        }, healthRoutes);
        
        // Downloads list endpoint
        this.app.get('/downloads', async (req, res) => {
            try {
                const artistDirs = await fs.readdir(this.downloadsDir);
                const downloads = [];

                for (const artistDir of artistDirs) {
                    const artistPath = path.join(this.downloadsDir, artistDir);
                    const stat = await fs.stat(artistPath);
                    
                    if (!stat.isDirectory()) continue;

                    const albumDirs = await fs.readdir(artistPath);
                    const albums = [];

                    for (const albumDir of albumDirs) {
                        const albumPath = path.join(artistPath, albumDir);
                        const albumStat = await fs.stat(albumPath);
                        
                        if (!albumStat.isDirectory()) continue;

                        const files = await fs.readdir(albumPath);
                        const fileList = files.filter(file => 
                            file.endsWith('.flac') || file.endsWith('.jpg')
                        );

                        albums.push({
                            name: albumDir,
                            files: fileList
                        });
                    }

                    if (albums.length > 0) {
                        downloads.push({
                            name: artistDir,
                            albums: albums
                        });
                    }
                }

                res.json(downloads);
            } catch (error) {
                console.error('Error reading downloads:', error);
                res.status(500).json({ error: 'Failed to read downloads' });
            }
        });

        // Serve the main pages
        this.app.get('/', (req, res) => {
            res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
        });

        this.app.get('/download.html', (req, res) => {
            res.sendFile(path.join(__dirname, '..', 'public', 'download.html'));
        });

        // 404 handler
        this.app.use('*', (req, res) => {
            res.status(404).json({
                success: false,
                error: 'Endpoint not found',
                message: `Cannot ${req.method} ${req.originalUrl}`,
                availableEndpoints: [
                    'GET /api/search?q=<query>',
                    'POST /api/download',
                    'GET /api/status/:downloadId',
                    'GET /api/health',
                    'GET /downloads'
                ]
            });
        });
    }

    setupErrorHandling() {
        this.app.use(errorHandler);
    }

    start() {
        this.server = this.app.listen(this.port, () => {
            console.log(`🎵 Combined Music App running on http://localhost:${this.port}`);
            console.log(`📁 Downloads directory: ${this.downloadsDir}`);
            console.log(`🔍 Search endpoint: GET /api/search?q=<query>`);
            console.log(`⬇️  Download endpoint: POST /api/download (Legacy: POST /lucidadw)`);
            console.log(`📊 Status endpoint: GET /api/status/:downloadId (Legacy: GET /status/:downloadId)`);
            console.log(`❤️  Health check: GET /api/health (Legacy: GET /health)`);
            console.log(`📂 Downloads list: GET /downloads`);
            console.log(`🌍 Environment: ${NODE_ENV || 'development'}`);
        });

        // Handle graceful shutdown
        process.on('SIGTERM', () => this.shutdown());
        process.on('SIGINT', () => this.shutdown());

        return this.server;
    }

    async shutdown() {
        console.log('🔄 Shutting down gracefully...');
        
        if (this.server) {
            this.server.close(() => {
                console.log('✅ Server closed');
                process.exit(0);
            });
        } else {
            process.exit(0);
        }
    }
}

// Create and export app instance
const app = new MusicApp();

module.exports = app;
