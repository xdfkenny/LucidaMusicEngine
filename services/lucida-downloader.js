const axios = require('axios');
const fs = require('fs-extra');
const path = require('path');
const cheerio = require('cheerio');
const JSON5 = require('json5');

class LucidaDownloader {
    constructor(options = {}) {
        this.country = options.country || 'auto';
        this.metadata = options.metadata !== false;
        this.private = options.private || false;
        this.outputPath = options.outputPath || './downloads';
        this.forceDownload = options.forceDownload || false;
        this.groupSingles = options.groupSingles || false;
        this.flattenDirectories = options.flattenDirectories || false;
        this.albumYear = options.albumYear || null; // 'append' or 'prepend'
        this.skipTracks = options.skipTracks || false;
        this.skipCover = options.skipCover || false;
        this.progressCallback = options.progressCallback || null;
        
        this.client = axios.create({
            timeout: 30000,
            headers: {
                'User-Agent': options.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
    }

    sanitizeFileName(name) {
        return name.replace(/[\\/:*?"<>|]/g, '_');
    }

    parseEnclosedValue(text, startMarker, endMarker) {
        const startIndex = text.indexOf(startMarker);
        if (startIndex === -1) throw new Error(`${startMarker} not found`);
        
        const start = startIndex + startMarker.length;
        const endIndex = text.indexOf(endMarker, start);
        if (endIndex === -1) throw new Error(`${endMarker} not found`);
        
        return text.substring(start, endIndex);
    }

    formatTrackStem(track, trackNumber, trackCount, isGroupedSingle) {
        if (isGroupedSingle) {
            return this.sanitizeFileName(track.title);
        }

        let trackNumberStr = '';
        if (trackNumber) {
            const padding = Math.floor(Math.log10(trackCount)) + 1;
            trackNumberStr = `${trackNumber.toString().padStart(padding, '0')}. `;
        }

        const artist = track.artists.length > 0 
            ? `${this.sanitizeFileName(track.artists[0].name)} - ` 
            : '';

        return `${trackNumberStr}${artist}${this.sanitizeFileName(track.title)}`;
    }

    async resolveAlbum(url) {
        try {
            const response = await this.client.get('https://lucida.to/', {
                params: {
                    url: url,
                    country: this.country
                }
            });

            const html = response.data;
            
            // Check for errors in HTML
            const errors = [
                "An error occured trying to process your request.",
                "Message: \"Cannot contact any valid server\"",
                "An error occurred. Had an issue getting that item, try again."
            ];
            
            for (const error of errors) {
                if (html.includes(error)) {
                    throw new Error(`Server error: ${error}`);
                }
            }

            // Parse the JSON data from HTML - use the exact same pattern as Rust code
            let jsonData;
            
            try {
                // This matches the Rust code's parse_enclosed_value function exactly
                jsonData = this.parseEnclosedValue(
                    html,
                    ',{\"type\":\"data\",\"data\":',
                    ',\"uses\":{\"url\":1}}];\n'
                );
            } catch (e) {
                // Try with single quotes
                try {
                    jsonData = this.parseEnclosedValue(
                        html,
                        ',{"type":"data","data":',
                        ',\"uses\":{\"url\":1}}];\n'
                    );
                } catch (e2) {
                    // Final fallback - look for the pattern more loosely
                    const startMarker = ',{"type":"data","data":';
                    const startIndex = html.indexOf(startMarker);
                    if (startIndex === -1) {
                        throw new Error('Could not find data pattern in HTML response');
                    }
                    
                    const start = startIndex + startMarker.length;
                    const endMarker = ',"uses":{"url":1}}]';
                    const endIndex = html.indexOf(endMarker, start);
                    if (endIndex === -1) {
                        throw new Error('Could not find end of data pattern in HTML response');
                    }
                    
                    jsonData = html.substring(start, endIndex);
                }
            }
            
            // Use JSON5 to parse the data (like the original Rust code)
            if (jsonData) {
                try {
                    // First try to fix common JSON issues
                    let fixedJsonData = jsonData
                        // Fix trailing commas
                        .replace(/,(\s*[}\]])/g, '$1')
                        // Fix unquoted property names
                        .replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":')
                        // Fix single quotes in values (but not in property names)
                        .replace(/:\s*'/g, ': "')
                        .replace(/'\s*([,}])/g, '"$1')
                        // Escape double quotes within string values
                        .replace(/:\s*"([^"]*)"([,}])/g, (match, content, separator) => {
                            const escaped = content.replace(/"/g, '\\"');
                            return ': "' + escaped + '"' + separator;
                        });
                    
                    console.log('Attempting to parse JSON data...');
                    
                    return JSON5.parse(fixedJsonData);
                } catch (parseError) {
                    console.error('JSON5 parse error:', parseError.message);
                    
                    // Try a more robust approach - use regex to extract the actual JSON
                    try {
                        // Look for the start and end of the actual JSON object
                        const jsonMatch = jsonData.match(/^\s*(\{.*\})\s*$/);
                        if (jsonMatch) {
                            const cleanedJson = jsonMatch[1]
                                .replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":')
                                .replace(/:\s*'/g, ': "')
                                .replace(/'\s*([,}])/g, '"$1');
                            
                            console.log('Trying regex-based extraction...');
                            return JSON5.parse(cleanedJson);
                        }
                    } catch (secondError) {
                        console.error('Regex extraction failed:', secondError.message);
                    }
                    
                    throw new Error(`Failed to parse JSON: ${parseError.message}`);
                }
            } else {
                throw new Error('Could not extract JSON data from HTML response');
            }
        } catch (error) {
            console.error('Error resolving album:', error.message);
            throw error;
        }
    }

    async requestTrackDownload(track, tokenExpiry) {
        try {
            const response = await this.client.post(
                'https://lucida.to/api/load?url=%2Fapi%2Ffetch%2Fstream%2Fv2',
                {
                    account: {
                        id: this.country,
                        type: "country"
                    },
                    compat: false,
                    downscale: "original",
                    handoff: true,
                    metadata: this.metadata,
                    private: this.private,
                    token: {
                        expiry: tokenExpiry,
                        primary: track.csrf,
                        secondary: track.csrf_fallback || null
                    },
                    upload: { enabled: false },
                    url: track.url
                }
            );

            if (response.data.error) {
                throw new Error(response.data.error);
            }

            return response.data;
        } catch (error) {
            console.error('Error requesting track download:', error.message);
            throw error;
        }
    }

    async getTrackDownloadStatus(stream) {
        try {
            const response = await this.client.get(
                `https://${stream.server}.lucida.to/api/fetch/request/${stream.handoff}`
            );
            return response.data;
        } catch (error) {
            console.error('Error getting track download status:', error.message);
            throw error;
        }
    }

    async downloadTrackFile(stream, filePath) {
        try {
            const response = await this.client.get(
                `https://${stream.server}.lucida.to/api/fetch/request/${stream.handoff}/download`,
                { responseType: 'stream' }
            );

            const writer = fs.createWriteStream(filePath);
            response.data.pipe(writer);

            return new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });
        } catch (error) {
            console.error('Error downloading track file:', error.message);
            throw error;
        }
    }

    async downloadAlbumCover(url, coverPath) {
        try {
            const response = await this.client.get(url, { responseType: 'stream' });
            const writer = fs.createWriteStream(coverPath);
            response.data.pipe(writer);

            return new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });
        } catch (error) {
            console.error('Error downloading album cover:', error.message);
            throw error;
        }
    }

    async downloadTrack(track, trackNumber, trackCount, albumPath, tokenExpiry, isGroupedSingle = false) {
        try {
            const fileStem = this.formatTrackStem(track, trackNumber, trackCount, isGroupedSingle);
            const filePath = path.join(albumPath, `${fileStem}.flac`);
            const partPath = `${filePath}.part`;

            // Check if file already exists
            if (!this.forceDownload && await fs.pathExists(filePath)) {
                console.log(`Track ${track.title} is already downloaded`);
                return;
            }

            console.log(`Downloading track: ${track.title}`);

            // Request track download
            const stream = await this.requestTrackDownload(track, tokenExpiry);

            // Wait for processing to complete
            let lastStatus = null;
            let lastStatusTime = Date.now();
            
            while (true) {
                const status = await this.getTrackDownloadStatus(stream);
                
                if (status.status !== lastStatus?.status || status.message !== lastStatus?.message) {
                    console.log(`Download status: ${status.status}: ${status.message.replace('{item}', track.title)}`);
                    lastStatus = status;
                    lastStatusTime = Date.now();
                } else if (Date.now() - lastStatusTime > 30000) {
                    console.log('Status stuck for 30 seconds, retrying...');
                    break; // Retry the whole process
                }

                if (status.status === 'completed') {
                    break;
                }

                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            // Download the actual file
            await this.downloadTrackFile(stream, partPath);
            await fs.move(partPath, filePath);
            
            console.log(`Successfully downloaded: ${track.title}`);
        } catch (error) {
            console.error(`Error downloading track ${track.title}:`, error.message);
            throw error;
        }
    }

    async downloadAlbum(url) {
        try {
            console.log(`Resolving album: ${url}`);
            
            if (this.progressCallback) {
                this.progressCallback(5, 'Resolving album information...');
            }
            
            const pageData = await this.resolveAlbum(url);
            
            if (this.progressCallback) {
                this.progressCallback(10, 'Album resolved, preparing download...');
            }
            
            const album = this.createAlbumInfo(pageData.info, pageData.token);
            
            console.log(`Downloading album: ${album.artist_name} - ${album.title} with ${album.track_count} tracks`);

            const isGroupedSingle = this.groupSingles && 
                album.track_count === 1 && 
                album.tracks.every(track => track.track.title === album.title);

            // Create album directory
            const albumPath = await this.createAlbumDirectory(album, isGroupedSingle);
            await fs.ensureDir(albumPath);

            if (this.progressCallback) {
                this.progressCallback(15, 'Directory structure created...');
            }

            // Download tracks
            if (!this.skipTracks) {
                const tracks = [...album.tracks].reverse(); // Reverse to match Rust logic
                const totalTracks = tracks.length;
                
                for (let i = 0; i < tracks.length; i++) {
                    const [trackNumber, track] = tracks[i];
                    const trackProgress = 20 + (i / totalTracks) * 60; // 20-80% for tracks
                    
                    if (this.progressCallback) {
                        this.progressCallback(trackProgress, `Downloading track ${i + 1}/${totalTracks}: ${track.title}`);
                    }
                    
                    await this.downloadTrack(
                        track, 
                        trackNumber, 
                        album.track_count, 
                        albumPath, 
                        pageData.token_expiry,
                        isGroupedSingle
                    );
                }
            }

            // Download cover
            if (!this.skipCover && !isGroupedSingle) {
                if (this.progressCallback) {
                    this.progressCallback(85, 'Downloading album cover...');
                }
                await this.downloadAlbumCoverFile(album, albumPath);
            }

            if (this.progressCallback) {
                this.progressCallback(95, 'Finalizing download...');
            }

            return { success: true, albumPath };
        } catch (error) {
            console.error('Error downloading album:', error.message);
            throw error;
        }
    }

    createAlbumInfo(info, token) {
        console.log('Creating album info from:', JSON.stringify(info, null, 2));
        
        if (info.type === 'album') {
            // Handle missing or empty artists array
            const artists = info.artists || [];
            const artistName = artists.length > 0 ? artists[artists.length - 1].name : 'Unknown';
            
            // Handle missing or empty cover_artwork array
            const coverArtwork = info.cover_artwork || [];
            const coverUrl = coverArtwork.length > 0 ? coverArtwork[coverArtwork.length - 1].url : '';
            
            // Handle missing or empty tracks array
            const tracks = info.tracks || [];
            
            return {
                title: info.title || 'Unknown Album',
                release_year: info.release_date ? new Date(info.release_date).getFullYear() : new Date().getFullYear(),
                cover_artwork_url: coverUrl,
                artist_name: artistName,
                tracks: tracks.map((track, i) => [i + 1, { ...track, csrf: token }]),
                track_count: info.track_count || tracks.length
            };
        } else if (info.type === 'track') {
            const album = info.album || {};
            
            // Handle missing artists in both track and album
            const albumArtists = album.artists || [];
            const trackArtists = info.artists || [];
            const artistName = albumArtists.length > 0 ? 
                albumArtists[albumArtists.length - 1].name : 
                (trackArtists.length > 0 ? trackArtists[trackArtists.length - 1].name : 'Unknown');
            
            // Handle missing cover_artwork - Tidal uses coverArtwork, Qobuz uses cover_artwork
            const albumCoverArtwork = album.coverArtwork || album.cover_artwork || [];
            const coverUrl = albumCoverArtwork.length > 0 ? 
                (albumCoverArtwork[albumCoverArtwork.length - 1].url || '') : '';
            
            return {
                title: album.title || info.title || 'Unknown Track',
                release_year: album.release_date ? new Date(album.release_date).getFullYear() : new Date().getFullYear(),
                cover_artwork_url: coverUrl,
                artist_name: artistName,
                tracks: [[null, { ...info, csrf: token }]],
                track_count: album.track_count || 1
            };
        } else {
            throw new Error(`Unknown info type: ${info.type}`);
        }
    }

    async createAlbumDirectory(album, isGroupedSingle) {
        const sanitizedArtistName = this.sanitizeFileName(album.artist_name);
        
        let albumDirectory;
        if (isGroupedSingle) {
            albumDirectory = 'Singles';
        } else {
            const sanitizedAlbumTitle = this.sanitizeFileName(album.title);
            
            if (this.albumYear === 'append') {
                albumDirectory = `${sanitizedAlbumTitle} (${album.release_year})`;
            } else if (this.albumYear === 'prepend') {
                albumDirectory = `(${album.release_year}) ${sanitizedAlbumTitle}`;
            } else {
                albumDirectory = sanitizedAlbumTitle;
            }
        }

        const pathParts = this.flattenDirectories 
            ? [`${sanitizedArtistName} - ${albumDirectory}`]
            : [sanitizedArtistName, albumDirectory];

        return path.join(this.outputPath, ...pathParts);
    }

    async downloadAlbumCoverFile(album, albumPath) {
        const coverPath = path.join(albumPath, 'cover.jpg');
        
        if (!this.forceDownload && await fs.pathExists(coverPath)) {
            console.log(`${album.title} album cover is already downloaded`);
            return;
        }

        console.log(`Downloading ${album.title} album cover`);

        let url = album.cover_artwork_url;
        // For Qobuz, get the original quality image
        if (url.includes('qobuz')) {
            const strippedUrl = url.replace('.jpg', '');
            const lastUnderscore = strippedUrl.lastIndexOf('_');
            url = `${strippedUrl.substring(0, lastUnderscore + 1)}org.jpg`;
        }

        const partPath = path.join(albumPath, 'cover.jpg.part');
        await this.downloadAlbumCover(url, partPath);
        await fs.move(partPath, coverPath);
    }
}

module.exports = LucidaDownloader;
