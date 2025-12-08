const express = require('express');
const config = require('../config/config');

const router = express.Router();

// Store active downloads (shared with download route)
// In a real app, this would be in a database or Redis
const activeDownloads = global.activeDownloads || new Map();
if (!global.activeDownloads) {
    global.activeDownloads = activeDownloads;
}

/**
 * Get download status by ID
 * GET /api/status/:downloadId
 */
router.get('/:downloadId', (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ 
            success: false,
            error: 'Download not found',
            message: `No download found with ID: ${downloadId}`
        });
    }
    
    res.json({
        success: true,
        data: {
            id: downloadId,
            url: download.url,
            status: download.status,
            progress: download.progress,
            message: download.message,
            startTime: download.startTime,
            endTime: download.endTime,
            albumPath: download.albumPath,
            error: download.error,
            options: download.options
        }
    });
});

/**
 * Get all downloads with optional filtering
 * GET /api/status
 */
router.get('/', (req, res) => {
    const { status, limit = 50 } = req.query;
    
    let downloads = Array.from(activeDownloads.entries()).map(([id, download]) => ({
        id,
        url: download.url,
        status: download.status,
        progress: download.progress,
        message: download.message,
        startTime: download.startTime,
        endTime: download.endTime,
        albumPath: download.albumPath,
        error: download.error
    }));
    
    // Filter by status if provided
    if (status) {
        downloads = downloads.filter(download => download.status === status);
    }
    
    // Sort by start time (newest first)
    downloads.sort((a, b) => b.startTime - a.startTime);
    
    // Apply limit
    if (limit > 0) {
        downloads = downloads.slice(0, parseInt(limit));
    }
    
    // Calculate statistics
    const stats = {
        total: downloads.length,
        pending: downloads.filter(d => d.status === 'pending').length,
        processing: downloads.filter(d => d.status === 'processing').length,
        completed: downloads.filter(d => d.status === 'completed').length,
        error: downloads.filter(d => d.status === 'error').length,
        cancelled: downloads.filter(d => d.status === 'cancelled').length
    };
    
    res.json({
        success: true,
        data: {
            downloads,
            stats,
            total: downloads.length
        }
    });
});

/**
 * Get download statistics
 * GET /api/status/stats
 */
router.get('/stats', (req, res) => {
    const downloads = Array.from(activeDownloads.values());
    
    const stats = {
        total: downloads.length,
        pending: downloads.filter(d => d.status === 'pending').length,
        processing: downloads.filter(d => d.status === 'processing').length,
        completed: downloads.filter(d => d.status === 'completed').length,
        error: downloads.filter(d => d.status === 'error').length,
        cancelled: downloads.filter(d => d.status === 'cancelled').length,
        averageProcessingTime: calculateAverageProcessingTime(downloads),
        successRate: calculateSuccessRate(downloads)
    };
    
    res.json({
        success: true,
        data: stats
    });
});

/**
 * Clean up old/finished downloads
 * DELETE /api/status/cleanup
 */
router.delete('/cleanup', (req, res) => {
    const { olderThan = 3600000 } = req.query; // Default 1 hour
    const cutoffTime = Date.now() - parseInt(olderThan);
    
    let cleanedCount = 0;
    
    for (const [id, download] of activeDownloads.entries()) {
        const shouldCleanup = (
            (download.endTime && download.endTime < cutoffTime) ||
            (download.status === 'completed' && download.endTime) ||
            (download.status === 'error' && download.endTime) ||
            (download.status === 'cancelled' && download.endTime)
        );
        
        if (shouldCleanup) {
            activeDownloads.delete(id);
            cleanedCount++;
        }
    }
    
    console.log(`🧹 Cleaned up ${cleanedCount} old downloads`);
    
    res.json({
        success: true,
        message: `Cleaned up ${cleanedCount} old downloads`,
        cleanedCount
    });
});

/**
 * Calculate average processing time for completed downloads
 */
function calculateAverageProcessingTime(downloads) {
    const completedDownloads = downloads.filter(d => 
        d.status === 'completed' && d.startTime && d.endTime
    );
    
    if (completedDownloads.length === 0) return 0;
    
    const totalTime = completedDownloads.reduce((sum, download) => 
        sum + (download.endTime - download.startTime), 0
    );
    
    return Math.round(totalTime / completedDownloads.length / 1000); // Return in seconds
}

/**
 * Calculate success rate (excluding cancelled downloads)
 */
function calculateSuccessRate(downloads) {
    const finishedDownloads = downloads.filter(d => 
        ['completed', 'error'].includes(d.status)
    );
    
    if (finishedDownloads.length === 0) return 100; // No failures yet
    
    const successfulDownloads = finishedDownloads.filter(d => d.status === 'completed');
    
    return Math.round((successfulDownloads.length / finishedDownloads.length) * 100);
}

module.exports = router;
