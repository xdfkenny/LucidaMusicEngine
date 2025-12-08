#!/usr/bin/env node
// Adapted from the user's Nuxt handler to a standalone Node script
// Usage: node test_lucida.js "query"

const cheerio = require("cheerio");

async function main() {
  const q = process.argv[2];
  if (!q) {
    console.error("Usage: node test_lucida.js \"query\"");
    process.exit(1);
  }

  const url = `https://lucida.to/search?service=tidal&country=US&query=${encodeURIComponent(q)}`;

  console.log("Fetching:", url);

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT; Win64; x64)"
    }
  });

  if (!res.ok) {
    console.error("Fetch failed:", res.status, res.statusText);
    process.exit(2);
  }

  const html = await res.text();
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

  console.log(JSON.stringify({ success: true, query: q, results }, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(99);
});
