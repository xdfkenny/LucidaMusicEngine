const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const cheerio = require('cheerio');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Store active downloads for progress tracking
const activeDownloads = new Map();

// Create downloads directory
const downloadsDir = path.join(__dirname, 'downloads');
if (!fsSync.existsSync(downloadsDir)) {
    fsSync.mkdirSync(downloadsDir, { recursive: true });
}

// Search endpoint - scrape songs from lucida.to
app.get('/search', async (req, res) => {
    const query = req.query.q;
    
    if (!query) {
        return res.status(400).json({ 
            success: false, 
            error: 'Query parameter is required' 
        });
    }

    try {
        const url = `https://lucida.to/search?service=tidal&country=US&query=${encodeURIComponent(query)}`;
        
        console.log('Fetching:', url);
        
        const fetchResponse = await fetch(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
            }
        });

        if (!fetchResponse.ok) {
            throw new Error(`Fetch failed: ${fetchResponse.status} ${fetchResponse.statusText}`);
        }

        const html = await fetchResponse.text();
        const $ = cheerio.load(html);

        const results = [];

        $(".search-result-track").each((i, el) => {
            const title = $(el).find("h1").text().trim();
            const artist = $(el).find("h2").text().trim();

            const raw = $(el).find(".metadata a").attr("href");
            if (!raw) return;

            const encoded = raw.replace("/?url=", "");
            let tidalUrl = encoded ? decodeURIComponent(encoded) : null;

            // Extract cover image URL
            let cover = null;

            const img = $(el).find('img').first();
            if (img && img.attr) {
                cover = img.attr('src') || img.attr('data-src') || img.attr('data-original') || null;
            }

            if (!cover) {
                const styleEl = $(el).find('[style]').filter((i, e) => ($(e).attr('style') || '').includes('background-image')).first();
                if (styleEl && styleEl.attr) {
                    const style = styleEl.attr('style') || '';
                    const m = style.match(/url\(['"]?(.*?)['"]?\)/);
                    if (m) cover = m[1];
                }
            }

            if (!cover) {
                const maybe = $(el).find('[src*="resources.tidal.com"], [data-src*="resources.tidal.com"]').first();
                if (maybe && maybe.attr) cover = maybe.attr('src') || maybe.attr('data-src') || null;
            }

            // Normalize to high-res
            if (cover) {
                if (cover.includes('/api/load?url=')) {
                    try {
                        const after = cover.split('/api/load?url=')[1];
                        const decodedOnce = decodeURIComponent(after);
                        const urlParamIdx = decodedOnce.indexOf('url=');
                        if (urlParamIdx !== -1) {
                            const encodedFinal = decodedOnce.substring(urlParamIdx + 4);
                            const finalUrl = decodeURIComponent(encodedFinal);
                            cover = finalUrl;
                        } else {
                            cover = decodedOnce;
                        }
                    } catch (err) {
                        // ignore and continue with original cover
                    }
                }

                cover = cover.replace(/(\d+x\d+)(\.(jpg|png))/i, '1280x1280$2');
            }

            results.push({ title, artist, url: tidalUrl, cover });
        });

        const responseData = { success: true, query: query, results };
        res.json(responseData);
        
    } catch (error) {
        console.error('Search error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to search for songs' 
        });
    }
});


// New Lucida download endpoint - actually downloads music
const LucidaDownloader = require('./lucida-downloader');

app.post('/lucidadw', async (req, res) => {
    const { url, options } = req.body;
    
    if (!url) {
        return res.status(400).json({ 
            success: false, 
            error: 'Download URL is required' 
        });
    }

    // Create download ID for tracking
    const downloadId = Date.now().toString();
    
    // Store download info
    activeDownloads.set(downloadId, {
        url,
        options: options || {},
        status: 'pending',
        progress: 0,
        message: 'Initializing download...',
        startTime: Date.now()
    });

    // Start download in background
    startLucidaDownload(downloadId, url, options || {});
    
    res.json({ 
        success: true, 
        downloadId,
        message: 'Download started'
    });
});

async function startLucidaDownload(downloadId, url, options) {
    try {
        const download = activeDownloads.get(downloadId);
        if (!download) return;

        download.status = 'processing';
        download.progress = 5;
        download.message = 'Setting up downloader...';

        // Configure lucida downloader with user options
        const downloaderOptions = {
            country: options.country || 'auto',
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
                // Update download progress
                const currentDownload = activeDownloads.get(downloadId);
                if (currentDownload) {
                    currentDownload.progress = Math.min(95, Math.max(5, progress));
                    currentDownload.message = message;
                }
            }
        };

        const downloader = new LucidaDownloader(downloaderOptions);

        download.progress = 10;
        download.message = 'Resolving album information...';

        // Download the album
        const result = await downloader.downloadAlbum(url);
        
        download.progress = 100;
        download.status = 'completed';
        download.message = `Download completed successfully! Saved to: ${result.albumPath}`;
        download.endTime = Date.now();
        
        console.log(`Download ${downloadId} completed:`, result);
        
    } catch (error) {
        console.error(`Download ${downloadId} failed:`, error);
        const download = activeDownloads.get(downloadId);
        if (download) {
            download.status = 'error';
            download.message = `Download failed: ${error.message}`;
            download.endTime = Date.now();
        }
    }
}

// Get download status
app.get('/status/:downloadId', (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ error: 'Download not found' });
    }
    
    res.json(download);
});

// Get downloaded albums list
app.get('/downloads', async (req, res) => {
    try {
        const downloadsDir = path.join(__dirname, 'downloads');
        
        if (!fsSync.existsSync(downloadsDir)) {
            return res.json([]);
        }

        const artistDirs = await fs.readdir(downloadsDir);
        const downloads = [];

        for (const artistDir of artistDirs) {
            const artistPath = path.join(downloadsDir, artistDir);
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

// Get download file - redirect to lucida.to with the URL
app.get('/download-file/:downloadId', async (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ error: 'Download not found' });
    }
    
    // Redirect to lucida.to with the original URL
    const lucidaUrl = `https://lucida.to/?url=${encodeURIComponent(download.url)}&country=US`;
    
    console.log(`Redirecting to: ${lucidaUrl}`);
    
    res.redirect(302, lucidaUrl);
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        message: 'Combined Music App is running'
    });
});

// Serve the main search page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve the download page
app.get('/download.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'download.html'));
});

// Clean up old downloads periodically
setInterval(() => {
    const now = Date.now();
    for (const [id, download] of activeDownloads.entries()) {
        if (download.endTime && (now - download.endTime) > 3600000) { // 1 hour
            activeDownloads.delete(id);
        }
    }
}, 300000); // Check every 5 minutes

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Unhandled error:', error);
    res.status(500).json({ 
        success: false, 
        error: 'Internal server error' 
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🎵 Combined Music App running on http://localhost:${PORT}`);
    console.log(`📁 Downloads directory: ${downloadsDir}`);
    console.log(`🔍 Search endpoint: GET /search?q=<query>`);
    console.log(`⬇️  Download endpoint: POST /download`);
    console.log(`📊 Status endpoint: GET /status/:downloadId`);
    console.log(`❤️  Health check: GET /health`);
});

module.exports = app;
