const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs').promises;
const cheerio = require('cheerio');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Search endpoint - integrated test_lucida.js functionality
app.get('/search', async (req, res) => {
    const query = req.query.q;
    
    if (!query) {
        return res.status(400).json({ 
            success: false, 
            error: 'Query parameter is required' 
        });
    }

    try {
        // Direct search implementation (from test_lucida.js)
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

            // Try to extract cover image URL from common places
            let cover = null;

            // 1) <img> tag
            const img = $(el).find('img').first();
            if (img && img.attr) {
                cover = img.attr('src') || img.attr('data-src') || img.attr('data-original') || null;
            }

            // 2) style="background-image: url(...)"
            if (!cover) {
                const styleEl = $(el).find('[style]').filter((i, e) => ($(e).attr('style') || '').includes('background-image')).first();
                if (styleEl && styleEl.attr) {
                    const style = styleEl.attr('style') || '';
                    const m = style.match(/url\(['"]?(.*?)['"]?\)/);
                    if (m) cover = m[1];
                }
            }

            // 3) fallback: any attribute that looks like an image
            if (!cover) {
                const maybe = $(el).find('[src*="resources.tidal.com"], [data-src*="resources.tidal.com"]').first();
                if (maybe && maybe.attr) cover = maybe.attr('src') || maybe.attr('data-src') || null;
            }

            // Normalize to high-res if the URL contains a size segment like 300x300.jpg
            if (cover) {
                // If the site uses a proxy path (lucida), try to decode to the real resources.tidal.com URL
                if (cover.includes('/api/load?url=')) {
                    try {
                        const after = cover.split('/api/load?url=')[1];
                        const decodedOnce = decodeURIComponent(after); // -> /api/proxy?url=https%3A%2F%2Fresources...
                        const urlParamIdx = decodedOnce.indexOf('url=');
                        if (urlParamIdx !== -1) {
                            const encodedFinal = decodedOnce.substring(urlParamIdx + 4);
                            const finalUrl = decodeURIComponent(encodedFinal);
                            cover = finalUrl;
                        } else {
                            // fallback to the decoded string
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

// Download endpoint - implements lucida.to API for direct downloads
app.post('/download', async (req, res) => {
    console.log('Received request body:', req.body);
    
    const { url, title, artist } = req.body;
    
    if (!url) {
        return res.status(400).json({ 
            success: false, 
            error: 'Download URL is required' 
        });
    }

    try {
        // Try to use lucida CLI first if available
        console.log('Checking if lucida CLI is available...');
        try {
            const { spawn } = require('child_process');
            const fs = require('fs');
            const path = require('path');
            
            // Create a temporary directory for downloads
            const tempDir = path.join(__dirname, 'temp_downloads');
            if (!fs.existsSync(tempDir)) {
                fs.mkdirSync(tempDir, { recursive: true });
            }
            
            console.log('Attempting to download using lucida CLI...');
            
            // Try to find lucida executable in common locations
            const possiblePaths = [
                path.join('lucida-downloader-main', 'target', 'release', 'lucida.exe'),
                path.join('lucida-downloader-main', 'target', 'release', 'lucida'),
                'lucida.exe',
                'lucida'
            ];
            
            let lucidaPath = null;
            for (const possiblePath of possiblePaths) {
                if (fs.existsSync(possiblePath)) {
                    lucidaPath = possiblePath;
                    break;
                }
            }
            
            if (lucidaPath) {
                console.log(`Found lucida at: ${lucidaPath}`);
                
                // Spawn lucida process
                const lucidaProcess = spawn(lucidaPath, [url], {
                    cwd: tempDir,
                    stdio: ['pipe', 'pipe', 'pipe']
                });
                
                let output = '';
                let errorOutput = '';
                
                lucidaProcess.stdout.on('data', (data) => {
                    output += data.toString();
                    console.log('Lucida output:', data.toString().trim());
                });
                
                lucidaProcess.stderr.on('data', (data) => {
                    errorOutput += data.toString();
                    console.log('Lucida error:', data.toString().trim());
                });
                
                lucidaProcess.on('close', async (code) => {
                    if (code === 0) {
                        console.log('Lucida download completed successfully');
                        
                        // Find the downloaded file
                        const files = fs.readdirSync(tempDir);
                        const audioFiles = files.filter(file => 
                            file.endsWith('.flac') || 
                            file.endsWith('.mp3') || 
                            file.endsWith('.wav') || 
                            file.endsWith('.m4a')
                        );
                        
                        if (audioFiles.length > 0) {
                            const downloadedFile = path.join(tempDir, audioFiles[0]);
                            console.log(`Serving downloaded file: ${downloadedFile}`);
                            
                            // Serve the file
                            res.setHeader('Content-Type', 'application/octet-stream');
                            res.setHeader('Content-Disposition', `attachment; filename="${audioFiles[0]}"`);
                            
                            const fileStream = fs.createReadStream(downloadedFile);
                            fileStream.pipe(res);
                            
                            // Clean up after sending
                            fileStream.on('end', () => {
                                try {
                                    fs.unlinkSync(downloadedFile);
                                } catch (err) {
                                    console.log('Error cleaning up file:', err.message);
                                }
                            });
                        } else {
                            console.log('No audio files found after lucida download, falling back to web scraping');
                            return fallbackToWebScraping();
                        }
                    } else {
                        console.log(`Lucida failed with code ${code}, falling back to web scraping`);
                        console.log('Error output:', errorOutput);
                        return fallbackToWebScraping();
                    }
                });
                
                lucidaProcess.on('error', (err) => {
                    console.log('Error running lucida:', err.message);
                    return fallbackToWebScraping();
                });
                
                // Set a timeout for the lucida process
                const timeout = setTimeout(() => {
                    lucidaProcess.kill();
                    console.log('Lucida process timed out, falling back to web scraping');
                    return fallbackToWebScraping();
                }, 120000); // 2 minutes timeout
                
                lucidaProcess.on('close', () => {
                    clearTimeout(timeout);
                });
                
                return; // Wait for the process to complete
            } else {
                console.log('Lucida CLI not found, falling back to web scraping');
                return fallbackToWebScraping();
            }
        } catch (cliError) {
            console.log('Error checking lucida CLI:', cliError.message);
            return fallbackToWebScraping();
        }
        
        async function fallbackToWebScraping() {
            try {
                // Original web scraping implementation
                console.log('Step 1: Resolving track/album info from lucida.to');
            
                const resolveUrl = `https://lucida.to/?url=${encodeURIComponent(url)}&country=US`;
                const resolveResponse = await fetch(resolveUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                    }
                });

                if (!resolveResponse.ok) {
                    throw new Error(`Failed to resolve track: ${resolveResponse.status} ${resolveResponse.statusText}`);
                }

                const html = await resolveResponse.text();
                const $ = cheerio.load(html);

                // Extract the JSON data from the page (similar to Rust implementation)
                let pageData = null;
                try {
                    // Look for the JSON data in script tags - it's in a SvelteKit data array
                    $('script').each((i, elem) => {
                        const scriptContent = $(elem).html();
                        if (scriptContent && scriptContent.includes('const data =')) {
                            const dataMatch = scriptContent.match(/const data = (\[.+?\]);/s);
                            if (dataMatch) {
                                try {
                                    // Clean up the JSON string before parsing
                                    let jsonString = dataMatch[1];
                                    // Remove any trailing semicolons and clean up
                                    jsonString = jsonString.replace(/;$/, '').trim();
                                    
                                    const dataArray = JSON.parse(jsonString);
                                    // Find the data object with type "data"
                                    const dataObj = dataArray.find(item => item.type === "data");
                                    if (dataObj && dataObj.data) {
                                        pageData = dataObj.data;
                                        return false; // break the loop
                                    }
                                } catch (e) {
                                    console.log('Failed to parse JSON data:', e.message);
                                    console.log('JSON string was:', dataMatch[1].substring(0, 200) + '...');
                                }
                            }
                        }
                    });
                } catch (error) {
                    console.log('Error extracting page data:', error.message);
                }

                if (!pageData) {
                    console.log('Could not extract page data, falling back to redirect method');
                    return fallbackRedirect(res, url, title, artist);
                }

                console.log('Step 2: Extracting track information');
                
                // Extract track information based on whether it's a track or album
                let trackInfo = null;
                if (pageData.info.type === 'track') {
                    trackInfo = pageData.info;
                } else if (pageData.info.type === 'album' && pageData.info.tracks && pageData.info.tracks.length > 0) {
                    // For albums, use the first track (or we could let user choose)
                    trackInfo = pageData.info.tracks[0];
                }

                if (!trackInfo) {
                    console.log('No track information found, falling back to redirect method');
                    return fallbackRedirect(res, url, title, artist);
                }

                console.log('Step 3: Requesting track download from lucida.to API');
                
                // Step 3: Request track download (mimicking the Rust implementation)
                const downloadRequest = {
                    account: {
                        id: "US",
                        type: "country"
                    },
                    compat: false,
                    downscale: "original",
                    handoff: true,
                    metadata: true,
                    private: false,
                    token: {
                        expiry: pageData.tokenExpiry,
                        primary: trackInfo.csrf,
                        secondary: trackInfo.csrfFallback || null
                    },
                    upload: { enabled: false },
                    url: trackInfo.url
                };

                const downloadResponse = await fetch('https://lucida.to/api/load?url=%2Fapi%2Ffetch%2Fstream%2Fv2', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Referer': resolveUrl
                    },
                    body: JSON.stringify(downloadRequest)
                });

                if (!downloadResponse.ok) {
                    throw new Error(`Failed to request download: ${downloadResponse.status} ${downloadResponse.statusText}`);
                }

                const downloadResult = await downloadResponse.json();
                
                if (downloadResult.error) {
                    throw new Error(`Download API error: ${downloadResult.error}`);
                }

                console.log('Step 4: Checking download status');
                
                // Step 4: Check download status
                const statusUrl = `https://${downloadResult.server}.lucida.to/api/fetch/request/${downloadResult.handoff}`;
                let status = 'pending';
                let attempts = 0;
                const maxAttempts = 30;

                while (status !== 'completed' && attempts < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
                    
                    const statusResponse = await fetch(statusUrl, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                            'Referer': resolveUrl
                        }
                    });

                    if (statusResponse.ok) {
                        const statusData = await statusResponse.json();
                        status = statusData.status;
                        console.log(`Download status: ${status} - ${statusData.message}`);
                        
                        if (status === 'error') {
                            throw new Error(`Download failed: ${statusData.message}`);
                        }
                    }
                    
                    attempts++;
                }

                if (status !== 'completed') {
                    console.log('Download taking too long, falling back to redirect method');
                    return fallbackRedirect(res, url, title, artist);
                }

                console.log('Step 5: Downloading the actual audio file');
                
                // Step 5: Download the actual audio file
                const downloadUrl = `https://${downloadResult.server}.lucida.to/api/fetch/request/${downloadResult.handoff}/download`;
                const audioResponse = await fetch(downloadUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Referer': resolveUrl
                    }
                });

                if (!audioResponse.ok) {
                    throw new Error(`Failed to download audio: ${audioResponse.status} ${audioResponse.statusText}`);
                }

                // Get the content type and set appropriate headers
                const contentType = audioResponse.headers.get('content-type') || 'audio/flac';
                const filename = `${sanitizeFilename(title || 'track')} - ${sanitizeFilename(artist || 'artist')}.flac`;

                res.setHeader('Content-Type', contentType);
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                
                // Stream the audio file directly to the client
                audioResponse.body.pipe(res);
                
                console.log('Download completed successfully!');
                
            } catch (error) {
                console.error('Download error:', error.message);
                console.log('Falling back to redirect method due to error');
                fallbackRedirect(res, url, title, artist);
            }
        }
});

// Fallback redirect method
function fallbackRedirect(res, url, title, artist) {
    const lucidaUrl = `https://lucida.to/?url=${encodeURIComponent(url)}`;
    
    const redirectHtml = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Downloading ${title} - ${artist}</title>
        <style>
            * { 
                margin: 0; 
                padding: 0; 
                box-sizing: border-box; 
            }
            body { 
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white; 
                min-height: 100vh; 
                display: flex; 
                align-items: center; 
                justify-content: center;
                text-align: center;
            }
            .container { 
                max-width: 600px; 
                margin: 20px; 
                padding: 40px;
                background: rgba(255,255,255,0.1);
                border-radius: 20px;
                backdrop-filter: blur(10px);
                box-shadow: 0 8px 32px rgba(0,0,0,0.3);
                border: 1px solid rgba(255,255,255,0.2);
            }
            .icon { 
                font-size: 4rem; 
                margin-bottom: 20px;
                animation: bounce 2s infinite;
            }
            @keyframes bounce {
                0%, 20%, 50%, 80%, 100% { transform: translateY(0); }
                40% { transform: translateY(-10px); }
                60% { transform: translateY(-5px); }
            }
            h1 { 
                color: #fff; 
                margin-bottom: 15px; 
                font-size: 2rem;
                font-weight: 600;
            }
            .song-info { 
                background: rgba(255,255,255,0.1); 
                padding: 20px; 
                border-radius: 10px; 
                margin: 20px 0;
            }
            .song-title { 
                font-size: 1.2rem; 
                font-weight: 600; 
                color: #ffd700;
                margin-bottom: 8px;
            }
            .song-artist { 
                font-size: 1rem; 
                color: #e0e0e0;
                margin-bottom: 20px;
            }
            .btn { 
                display: inline-block; 
                padding: 15px 30px; 
                background: linear-gradient(45deg, #ff6b6b, #ff5252); 
                color: white; 
                text-decoration: none; 
                border-radius: 25px; 
                margin: 10px;
                font-weight: 600;
                transition: all 0.3s ease;
                border: none;
                cursor: pointer;
                font-size: 1rem;
            }
            .btn:hover { 
                background: linear-gradient(45deg, #ff5252, #ff3838); 
                transform: translateY(-2px);
                box-shadow: 0 5px 15px rgba(255,107,107,0.4);
            }
            .btn-primary { 
                background: linear-gradient(45deg, #4CAF50, #45a049);
            }
            .btn-primary:hover { 
                background: linear-gradient(45deg, #45a049, #3d8b40);
            }
            .countdown { 
                font-size: 1.2rem; 
                margin: 20px 0;
                color: #ffd700;
            }
            .instructions { 
                margin-top: 20px; 
                font-size: 0.9rem; 
                color: #e0e0e0;
                line-height: 1.5;
            }
            .progress-bar {
                width: 100%;
                height: 4px;
                background: rgba(255,255,255,0.2);
                border-radius: 2px;
                overflow: hidden;
                margin: 20px 0;
            }
            .progress-fill {
                height: 100%;
                background: linear-gradient(90deg, #4CAF50, #45a049);
                width: 0%;
                animation: progress 3s ease-in-out;
            }
            @keyframes progress {
                0% { width: 0%; }
                100% { width: 100%; }
            }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="icon">🎵</div>
            <h1>Preparing Your Download</h1>
            
            <div class="song-info">
                <div class="song-title">${title}</div>
                <div class="song-artist">by ${artist}</div>
            </div>
            
            <div class="countdown" id="countdown">Redirecting in 3 seconds...</div>
            
            <div class="progress-bar">
                <div class="progress-fill" id="progress"></div>
            </div>
            
            <a href="${lucidaUrl}" target="_blank" class="btn btn-primary">
                Download Now
            </a>
            
            <button onclick="window.open('${lucidaUrl}', '_blank')" class="btn">
                Open in New Tab
            </button>
            
            <div class="instructions">
                <p><strong>🎵 ${title}</strong> by ${artist}</p>
                <p>You will be redirected to lucida.to where you can download the high-quality audio file.</p>
                <p><small>💡 Tip: The download will start automatically on lucida.to. Look for the download button on that page.</small></p>
            </div>
        </div>
        
        <script>
            let countdown = 3;
            const countdownEl = document.getElementById('countdown');
            const progressEl = document.getElementById('progress');
            
            const timer = setInterval(() => {
                countdown--;
                countdownEl.textContent = \`Redirecting in \${countdown} seconds...\`;
                
                if (countdown <= 0) {
                    clearInterval(timer);
                    countdownEl.textContent = 'Opening download page...';
                    progressEl.style.width = '100%';
                    
                    // Open lucida.to in new tab
                    window.open('${lucidaUrl}', '_blank');
                    
                    // Also redirect current tab
                    setTimeout(() => {
                        window.location.href = '${lucidaUrl}';
                    }, 500);
                }
            }, 1000);
            
            // Animate progress bar
            setTimeout(() => {
                progressEl.style.width = '100%';
            }, 100);
        </script>
    </body>
    </html>`;
    
    res.setHeader('Content-Type', 'text/html');
    res.send(redirectHtml);
}


// Helper function to sanitize filenames
function sanitizeFilename(filename) {
    if (!filename) return 'unknown';
    return filename
        .replace(/[<>:"/\\|?*]/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 100); // Limit length
}

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        message: 'Song Search & Download API is running'
    });
});

// Serve the main page for any other routes
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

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
    console.log(`🎵 Song Search & Download server running on http://localhost:${PORT}`);
    console.log(`📁 Serving static files from: ${path.join(__dirname, 'public')}`);
    console.log(`🔍 Search endpoint: GET /search?q=<query>`);
    console.log(`⬇️  Download endpoint: POST /download`);
    console.log(`❤️  Health check: GET /health`);
});

module.exports = app;
