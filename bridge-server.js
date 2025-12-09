const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs-extra');
const cheerio = require('cheerio');

// Import the original download functionality
const LucidaDownloader = require('./services/lucida-downloader');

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
fs.ensureDirSync(downloadsDir);

// Bridge search functionality - use original scrape server logic
app.get('/search', async (req, res) => {
    try {
        const query = req.query.q;
        
        if (!query) {
            return res.status(400).json({ 
                success: false, 
                error: 'Query parameter is required' 
            });
        }
        console.log('Bridge: Searching for:', query);
        
        // Use the original scrape server's search endpoint logic
        const searchUrl = `https://lucida.to/search?service=tidal&country=US&query=${encodeURIComponent(query)}`;
        
        let fetchResponse;
        let retryCount = 0;
        const maxRetries = 3;
        
        // Retry logic for failed requests
        while (retryCount < maxRetries) {
            try {
                fetchResponse = await fetch(searchUrl, {
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
                        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
                        "Accept-Language": "en-US,en;q=0.5",
                        "Accept-Encoding": "gzip, deflate, br",
                        "Connection": "keep-alive",
                        "Upgrade-Insecure-Requests": "1",
                        "Cache-Control": "no-cache",
                        "Pragma": "no-cache"
                    },
                    timeout: 15000 // 15 second timeout
                });
                
                if (fetchResponse.ok) {
                    break; // Success, exit retry loop
                }
                
                retryCount++;
                console.log(`Bridge: Search attempt ${retryCount} failed with status ${fetchResponse.status}`);
                
                if (retryCount < maxRetries) {
                    // Wait before retrying (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, retryCount - 1)));
                }
                
            } catch (fetchError) {
                retryCount++;
                console.log(`Bridge: Search attempt ${retryCount} error:`, fetchError.message);
                
                if (retryCount >= maxRetries) {
                    throw fetchError;
                }
                
                // Wait before retrying
                await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, retryCount - 1)));
            }
        }

        if (!fetchResponse || !fetchResponse.ok) {
            throw new Error(`Fetch failed after ${maxRetries} attempts: ${fetchResponse?.status} ${fetchResponse?.statusText}`);
        }

        const html = await fetchResponse.text();
        
        // Check if we got a proper HTML response
        if (!html.includes('<html') && !html.includes('search-result')) {
            throw new Error('Invalid HTML response from lucida.to');
        }
        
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

        console.log(`Bridge: Found ${results.length} results for "${query}"`);
        
        const responseData = { success: true, query: query, results };
        res.json(responseData);
        
    } catch (error) {
        console.error('Bridge search error:', error);
        
        // Provide more specific error messages
        let errorMessage = 'Failed to search for songs';
        if (error.message.includes('timeout')) {
            errorMessage = 'Search request timed out. Please try again.';
        } else if (error.message.includes('500')) {
            errorMessage = 'Search service is temporarily unavailable. Please try again later.';
        } else if (error.message.includes('ENOTFOUND')) {
            errorMessage = 'Unable to connect to search service. Please check your internet connection.';
        } else {
            errorMessage = `Search error: ${error.message}`;
        }
        
        res.status(500).json({ 
            success: false, 
            error: errorMessage 
        });
    }
});

// Bridge download functionality - use original download server logic
app.post('/lucidadw', async (req, res) => {
    const { url, title, artist, options } = req.body;
    
    if (!url) {
        return res.status(400).json({ 
            success: false, 
            error: 'Download URL is required' 
        });
    }

    // If options are provided, start the download immediately
    if (options) {
        const downloadId = Date.now().toString();
        
        try {
            // Create downloader with options (same as original download server)
            const downloaderOptions = {
                outputPath: downloadsDir,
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
                title,
                artist,
                status: 'starting',
                progress: 0,
                message: 'Initializing download...',
                startTime: Date.now()
            });

            // Start download in background (same as original download server)
            startDownload(downloadId, downloader, url);
            
            res.json({ 
                success: true, 
                downloadId,
                message: 'Download started',
                redirectUrl: `/download.html?id=${downloadId}`
            });
            
        } catch (error) {
            console.error('Bridge: Error starting download:', error);
            res.status(500).json({ error: error.message });
        }
    } else {
        // If no options, just create a temp ID for the download page
        const tempId = Date.now().toString();
        
        // Store basic info without starting download
        activeDownloads.set(tempId, {
            url,
            title,
            artist,
            status: 'pending',
            progress: 0,
            message: 'Waiting for user configuration...',
            startTime: Date.now()
        });
        
        res.json({ 
            success: true, 
            downloadId: tempId,
            message: 'Download page ready',
            redirectUrl: `/download.html?id=${tempId}`
        });
    }
});

// Get download status
app.get('/status/:downloadId', (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download) {
        return res.status(404).json({ error: 'Download not found' });
    }
    
    res.json(download);
});

// Get download file - serve the downloaded file
app.get('/download-file/:downloadId', async (req, res) => {
    const { downloadId } = req.params;
    const download = activeDownloads.get(downloadId);
    
    if (!download || download.status !== 'completed' || !download.result) {
        return res.status(404).json({ error: 'Download file not available' });
    }
    
    try {
        // If we have the album path, redirect to lucida.to with the original URL
        // This preserves the original behavior of opening lucida.to
        const lucidaUrl = `https://lucida.to/?url=${encodeURIComponent(download.url)}&country=US`;
        
        console.log(`Bridge: Redirecting to lucida.to: ${lucidaUrl}`);
        
        res.redirect(302, lucidaUrl);
    } catch (error) {
        console.error('Bridge: Error serving file:', error);
        res.status(500).json({ error: 'Failed to serve file' });
    }
});

// Get downloads list endpoint
app.get('/downloads', async (req, res) => {
    try {
        if (!await fs.pathExists(downloadsDir)) {
            return res.json([]);
        }

        const artists = await fs.readdir(downloadsDir);
        const downloadsList = [];

        for (const artist of artists) {
            const artistPath = path.join(downloadsDir, artist);
            const stats = await fs.stat(artistPath);
            
            if (stats.isDirectory()) {
                const albums = await fs.readdir(artistPath);
                const albumList = [];

                for (const album of albums) {
                    const albumPath = path.join(artistPath, album);
                    const albumStats = await fs.stat(albumPath);
                    
                    if (albumStats.isDirectory()) {
                        const files = await fs.readdir(albumPath);
                        albumList.push({
                            name: album,
                            files: files
                        });
                    }
                }

                downloadsList.push({
                    name: artist,
                    albums: albumList
                });
            }
        }

        res.json(downloadsList);
    } catch (error) {
        console.error('Error reading downloads:', error);
        res.status(500).json({ error: 'Failed to read downloads directory' });
    }
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        message: 'Bridge Music App is running'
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

// Start download function (same as original download server)
async function startDownload(downloadId, downloader, url) {
    const download = activeDownloads.get(downloadId);
    const originalLog = console.log;
    
    try {
        // Override console.log to capture progress (same as original)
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
        console.error(`Bridge: Download ${downloadId} failed:`, error);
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

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Bridge: Unhandled error:', error);
    res.status(500).json({ 
        success: false, 
        error: 'Internal server error' 
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🎵 Bridge Music App running on http://localhost:${PORT}`);
    console.log(`📁 Downloads directory: ${downloadsDir}`);
    console.log(`🔍 Search endpoint: GET /search?q=<query>`);
    console.log(`⬇️  Download endpoint: POST /lucidadw`);
    console.log(`📊 Status endpoint: GET /status/:downloadId`);
    console.log(`❤️  Health check: GET /health`);
});

module.exports = app;
