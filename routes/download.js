const express = require('express');
const LucidaDownloader = require('../services/lucida-downloader');
const config = require('../config/config');
const { validateDownloadRequest } = require('../utils/validators');

const router = express.Router();

// Store active downloads for progress tracking (global across routes)
const activeDownloads = global.activeDownloads || new Map();
if (!global.activeDownloads) {
    global.activeDownloads = activeDownloads;
}

// Clean up old downloads periodically
setInterval(() => {
    const now = Date.now();
    for (const [id, download] of activeDownloads.entries()) {
        if (download.endTime && (now - download.endTime) > config.CLEANUP_INTERVAL) {
            activeDownloads.delete(id);
            console.log(`🧹 Cleaned up old download: ${id}`);
        }
    }
}, config.CLEANUP_INTERVAL);

/**
 * Start a new download
 * POST /api/download
 */
router.post('/', async (req, res) => {
    const { url, options } = req.body;
    
    // Validate request
    const validation = validateDownloadRequest(url, options);
    if (!validation.isValid) {
        return res.status(400).json({
            success: false,
            error: validation.error
        });
    }

    // Create download ID
    const downloadId = Date.now().toString();
    
    // Store download info
    activeDownloads.set(downloadId, {
        url,
        options: { ...config.DEFAULT_DOWNLOAD_OPTIONS, ...options },
        status: 'pending',
        progress: 0,
        message: 'Initializing download...',
        startTime: Date.now(),
        endTime: null
    });

    console.log(`⬇️  Starting download ${downloadId}: ${url}`);
    
    // Start download in background
    startLucidaDownload(downloadId, url, { ...config.DEFAULT_DOWNLOAD_OPTIONS, ...options });
    
    res.json({ 
        success: true, 
        downloadId,
        message: 'Download started successfully'
    });
});

/**
 * Get download status
 * GET /api/download/:downloadId/status
 */
router.get('/:downloadId/status', (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ 
            success: false,
            error: 'Download not found' 
        });
    }
    
    res.json({
        success: true,
        data: download
    });
});

/**
 * Cancel an active download
 * DELETE /api/download/:downloadId
 */
router.delete('/:downloadId', (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ 
            success: false,
            error: 'Download not found' 
        });
    }
    
    if (download.status === 'completed') {
        return res.status(400).json({ 
            success: false,
            error: 'Cannot cancel completed download' 
        });
    }
    
    // Mark as cancelled
    download.status = 'cancelled';
    download.message = 'Download cancelled by user';
    download.endTime = Date.now();
    
    console.log(`❌ Cancelled download ${downloadId}`);
    
    res.json({
        success: true,
        message: 'Download cancelled successfully'
    });
});

/**
 * Start the actual download process
 */
async function startLucidaDownload(downloadId, url, options) {
    try {
        const download = activeDownloads.get(downloadId);
        if (!download) return;

        // Update status
        download.status = 'processing';
        download.progress = 5;
        download.message = 'Setting up downloader...';

        // Configure downloader
        const downloaderOptions = {
            country: options.country || config.LUCIDA.DEFAULT_COUNTRY,
            metadata: options.metadata !== false,
            private: options.private || false,
            outputPath: './downloads',
            forceDownload: options.forceDownload || false,
            groupSingles: options.groupSingles || false,
            flattenDirectories: options.flattenDirectories || false,
            albumYear: options.albumYear || null,
            skipTracks: options.skipTracks || false,
            skipCover: options.skipCover || false,
            progressCallback: (progress, message) => {
                const currentDownload = activeDownloads.get(downloadId);
                if (currentDownload && currentDownload.status !== 'cancelled') {
                    currentDownload.progress = Math.min(95, Math.max(5, progress));
                    currentDownload.message = message;
                }
            }
        };

        const downloader = new LucidaDownloader(downloaderOptions);

        download.progress = 10;
        download.message = 'Resolving album information...';

        // Start download
        const result = await downloader.downloadAlbum(url);
        
        // Check if download was cancelled
        const currentDownload = activeDownloads.get(downloadId);
        if (currentDownload && currentDownload.status === 'cancelled') {
            console.log(`🚫 Download ${downloadId} was cancelled`);
            return;
        }
        
        // Mark as completed
        download.progress = 100;
        download.status = 'completed';
        download.message = `Download completed successfully! Saved to: ${result.albumPath}`;
        download.endTime = Date.now();
        download.albumPath = result.albumPath;
        
        console.log(`✅ Download ${downloadId} completed:`, result);
        
    } catch (error) {
        console.error(`❌ Download ${downloadId} failed:`, error.message);
        
        const download = activeDownloads.get(downloadId);
        if (download) {
            download.status = 'error';
            download.message = `Download failed: ${error.message}`;
            download.endTime = Date.now();
            download.error = error.message;
        }
    }
}

/**
 * Get all active downloads
 * GET /api/download
 */
router.get('/', (req, res) => {
    const downloads = Array.from(activeDownloads.entries()).map(([id, download]) => ({
        id,
        ...download
    }));
    
    res.json({
        success: true,
        data: downloads,
        total: downloads.length
    });
});

module.exports = router;
