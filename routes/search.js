const express = require('express');
const cheerio = require('cheerio');
const config = require('../config/config');
const { validateSearchQuery } = require('../utils/validators');

const router = express.Router();

/**
 * Search for music via lucida.to
 * GET /api/search?q=<query>
 */
router.get('/', async (req, res) => {
    const query = req.query.q;
    
    // Validate query
    const validation = validateSearchQuery(query);
    if (!validation.isValid) {
        return res.status(400).json({
            success: false,
            error: validation.error
        });
    }

    try {
        console.log(`🔍 Searching for: "${query}"`);
        
        const searchUrl = `${config.LUCIDA.BASE_URL}/search?service=tidal&country=US&query=${encodeURIComponent(query)}`;
        
        const fetchResponse = await fetch(searchUrl, {
            headers: {
                'User-Agent': config.LUCIDA.USER_AGENT
            }
        });

        if (!fetchResponse.ok) {
            throw new Error(`Search failed: ${fetchResponse.status} ${fetchResponse.statusText}`);
        }

        const html = await fetchResponse.text();
        const $ = cheerio.load(html);
        const results = [];

        // Parse search results
        $(".search-result-track").each((i, el) => {
            const title = $(el).find("h1").text().trim();
            const artist = $(el).find("h2").text().trim();
            const raw = $(el).find(".metadata a").attr("href");
            
            if (!raw) return;

            const encoded = raw.replace("/?url=", "");
            let tidalUrl = encoded ? decodeURIComponent(encoded) : null;

            // Extract cover image URL
            let cover = extractCoverImage($, el);
            
            // Normalize to high-res
            if (cover) {
                cover = normalizeImageUrl(cover);
            }

            results.push({ 
                title, 
                artist, 
                url: tidalUrl, 
                cover 
            });
        });

        const responseData = { 
            success: true, 
            query: query, 
            results,
            total: results.length
        };
        
        console.log(`✅ Found ${results.length} results for "${query}"`);
        res.json(responseData);
        
    } catch (error) {
        console.error('❌ Search error:', error.message);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to search for music',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * Extract cover image URL from search result element
 */
function extractCoverImage($, el) {
    let cover = null;

    // Try img src first
    const img = $(el).find('img').first();
    if (img && img.attr) {
        cover = img.attr('src') || img.attr('data-src') || img.attr('data-original') || null;
    }

    // Fallback to style background-image
    if (!cover) {
        const styleEl = $(el).find('[style]').filter((i, e) => ($(e).attr('style') || '').includes('background-image')).first();
        if (styleEl && styleEl.attr) {
            const style = styleEl.attr('style') || '';
            const m = style.match(/url\(['"]?(.*?)['"]?\)/);
            if (m) cover = m[1];
        }
    }

    // Another fallback for Tidal resources
    if (!cover) {
        const maybe = $(el).find('[src*="resources.tidal.com"], [data-src*="resources.tidal.com"]').first();
        if (maybe && maybe.attr) cover = maybe.attr('src') || maybe.attr('data-src') || null;
    }

    return cover;
}

/**
 * Normalize image URL to high resolution
 */
function normalizeImageUrl(cover) {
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

    // Normalize to high-res (1280x1280)
    return cover.replace(/(\d+x\d+)(\.(jpg|png))/i, '1280x1280$2');
}

module.exports = router;
