const express = require('express');
const path = require('path');
const fs = require('fs-extra');
const LucidaDownloader = require('./lucida-downloader');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Store active downloads
const activeDownloads = new Map();

// Create downloads directory
fs.ensureDir('./downloads');

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/download', async (req, res) => {
    const { url, options } = req.body;
    
    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    const downloadId = Date.now().toString();
    
    try {
        // Create downloader with options
        const downloaderOptions = {
            outputPath: './downloads',
            forceDownload: options?.forceDownload || false,
            groupSingles: options?.groupSingles || false,
            flattenDirectories: options?.flattenDirectories || false,
            albumYear: options?.albumYear || null,
            skipTracks: options?.skipTracks || false,
            skipCover: options?.skipCover || false,
            metadata: options?.metadata !== false,
            private: options?.private || false,
            country: options?.country || 'auto'
        };

        const downloader = new LucidaDownloader(downloaderOptions);
        
        // Store download info
        activeDownloads.set(downloadId, {
            url,
            status: 'starting',
            progress: 0,
            message: 'Initializing download...',
            startTime: Date.now()
        });

        // Start download in background
        startDownload(downloadId, downloader, url);
        
        res.json({ 
            success: true, 
            downloadId,
            message: 'Download started' 
        });
        
    } catch (error) {
        console.error('Error starting download:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/status/:downloadId', (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ error: 'Download not found' });
    }
    
    res.json(download);
});

app.get('/downloads', async (req, res) => {
    try {
        const downloadsPath = './downloads';
        const items = await fs.readdir(downloadsPath);
        const result = [];
        
        for (const item of items) {
            const itemPath = path.join(downloadsPath, item);
            const stats = await fs.stat(itemPath);
            
            if (stats.isDirectory()) {
                // Get artist folders
                const artistItems = await fs.readdir(itemPath);
                const albums = [];
                
                for (const artistItem of artistItems) {
                    const artistItemPath = path.join(itemPath, artistItem);
                    const artistStats = await fs.stat(artistItemPath);
                    
                    if (artistStats.isDirectory()) {
                        const albumFiles = await fs.readdir(artistItemPath);
                        albums.push({
                            name: artistItem,
                            path: artistItemPath,
                            files: albumFiles
                        });
                    }
                }
                
                result.push({
                    type: 'artist',
                    name: item,
                    albums
                });
            }
        }
        
        res.json(result);
    } catch (error) {
        console.error('Error getting downloads:', error);
        res.status(500).json({ error: error.message });
    }
});

async function startDownload(downloadId, downloader, url) {
    const download = activeDownloads.get(downloadId);
    const originalLog = console.log;
    
    try {
        // Override console.log to capture progress
        console.log = (...args) => {
            const message = args.join(' ');
            download.message = message;
            
            // Update progress based on messages
            if (message.includes('Resolving album')) {
                download.status = 'resolving';
                download.progress = 10;
            } else if (message.includes('Downloading album')) {
                download.status = 'downloading';
                download.progress = 20;
            } else if (message.includes('Downloading track')) {
                download.status = 'downloading';
                download.progress = Math.min(download.progress + 5, 90);
            } else if (message.includes('Successfully downloaded')) {
                download.progress = Math.min(download.progress + 3, 95);
            } else if (message.includes('completed')) {
                download.status = 'completed';
                download.progress = 100;
                download.message = 'Download completed successfully!';
            }
            
            originalLog(...args);
        };
        
        const result = await downloader.downloadAlbum(url);
        
        download.status = 'completed';
        download.progress = 100;
        download.message = 'Download completed successfully!';
        download.result = result;
        download.endTime = Date.now();
        
    } catch (error) {
        download.status = 'error';
        download.message = `Error: ${error.message}`;
        download.endTime = Date.now();
        console.error(`Download ${downloadId} failed:`, error);
    } finally {
        // Always restore console.log
        console.log = originalLog;
    }
}

// Clean up old downloads periodically
setInterval(() => {
    const now = Date.now();
    for (const [id, download] of activeDownloads.entries()) {
        if (download.endTime && (now - download.endTime) > 3600000) { // 1 hour
            activeDownloads.delete(id);
        }
    }
}, 300000); // Check every 5 minutes

app.listen(PORT, () => {
    console.log(`Lucida Downloader server running on http://localhost:${PORT}`);
});
