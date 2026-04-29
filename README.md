<p align="center"><img src="https://github.com/xdfkenny/music-app-lucida/blob/main/public/Astrahye%20Veylora.svg?raw=true" width="100%" /></p>

<h1 align="center">Combined Music App (Legacy)</h1>

<p align="center"><b>Legacy Node.js music search and download workflow for lucida.to integration. | Flujo heredado en Node.js para busqueda y descarga con lucida.to. | 基于 Node.js 的旧版 lucida.to 音乐搜索与下载流程。</b></p>

<p align="center"><a href="#overview">Overview</a> • <a href="#quick-start">Quick Start</a> • <a href="#architecture">Architecture</a> • <a href="#documentation">Documentation</a> • <a href="#scripts">Scripts</a> • <a href="#recommended-agent-workflow">Recommended Agent Workflow</a> • <a href="#folder-structure">Folder Structure</a> • <a href="#current-reality--caveats">Current Reality / Caveats</a></p>

---

## Overview

This repository is the **older implementation** of the Lucida music app stack. The actively maintained rewrite is here: [https://github.com/xdfkenny/LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0).

| Surface | Route | Description | Data Source |
|---|---|---|---|
| Search UI | `/` | Browser UI for searching songs/artists/albums and launching downloads. | `GET /search` (legacy) or `GET /api/search` |
| Download UI | `/download.html` | Download configuration page with options and progress polling. | `POST /lucidadw`, `GET /status/:id`, `GET /downloads` |
| Search API | `/api/search?q=` (legacy: `/search?q=`) | Scrapes lucida search results and normalizes metadata + cover URLs. | `https://lucida.to/search?service=tidal...` |
| Download API | `/api/download` (legacy: `/lucidadw`) | Creates and tracks async downloads with option flags. | `https://lucida.to` APIs via `services/lucida-downloader.js` |
| Status API | `/api/status`, `/api/status/:id`, `/api/status/stats` (legacy: `/status/...`) | Returns single download state, filtered list, and aggregate stats. | In-memory `Map` (`global.activeDownloads`) |
| Health API | `/api/health`, `/api/health/detailed`, `/api/health/ready`, `/api/health/live` (legacy: `/health`) | Service/liveness/readiness checks plus dependency checks. | Process metrics + filesystem + lucida reachability |
| Downloaded Files Listing | `/downloads` | Enumerates downloaded artist/album folders and track/cover files. | Local `downloads/` directory |

## Quick Start

```bash
# install
npm install

# run in development (nodemon)
npm run dev

# run production-style
npm run start

# build (no build script exists in this legacy repo)
npm run build || echo "No build script defined in package.json"

# optional: test lucida search scraping directly
node test_lucida.js "your query"
```

## Architecture

- Runtime: Node.js (CommonJS)
- Web framework: Express
- Client surface: Server-rendered static HTML pages in `public/`
- Parsing/scraping: Cheerio
- HTTP clients: Native `fetch` + Axios (inside downloader service)
- File operations: `fs`, `fs-extra`, `path`
- Validation/middleware: custom validators and global error/request middleware
- Download engine: `services/lucida-downloader.js` orchestrates lucida resolve/fetch/download flow

<p align="center"><img src="public\image.png" width="100%" /></p>

## Documentation

> Read these in order if you are onboarding to this legacy codebase.

### Core Docs

1. [README.md](README.md)
2. [src/app.js](src/app.js)
3. [routes/search.js](routes/search.js)
4. [routes/download.js](routes/download.js)
5. [services/lucida-downloader.js](services/lucida-downloader.js)

### Specialized Docs

- [routes/status.js](routes/status.js) for download metrics, filtering, and cleanup behavior
- [routes/health.js](routes/health.js) for detailed readiness/liveness checks
- [utils/validators.js](utils/validators.js) for request validation rules
- [bridge-server.js](bridge-server.js) for transitional/compat server behavior
- [test_lucida.js](test_lucida.js) for isolated scraping verification
- New-generation rewrite reference: [LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0)

## Scripts

| Command | Purpose |
|---|---|
| `npm run start` | Starts the app via `node bridge-server.js`. |
| `npm run dev` | Starts the app in watch mode via `nodemon bridge-server.js`. |

## Recommended Agent Workflow

1. Confirm dependency state with `npm install` and run baseline startup using `npm run dev`.
2. Validate core API behavior before edits: `GET /search?q=...`, `POST /lucidadw`, `GET /status/:id`, and `GET /health`.
3. Prefer working from modular entrypoints (`index.js -> src/app.js -> routes/*`) instead of patching legacy one-off servers first.
4. Keep endpoint compatibility intact when editing: `/api/*` and legacy routes (`/search`, `/lucidadw`, `/status`, `/health`).
5. Re-test with `node test_lucida.js "query"` when changing scraping/parsing logic.
6. If behavior differs from expected long-term direction, document the delta and check the maintained repo: [LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0).

## Folder Structure

```text
music-app-lucida/
├── config/                    # Runtime config constants (ports, lucida options, defaults)
├── controllers/               # Reserved for controller layer (currently minimal/placeholder)
├── downloads/                 # Local downloaded audio + cover output
├── middleware/                # Error handling and request logging middleware
├── public/                    # Frontend HTML/CSS/JS surfaces (search + download pages)
├── routes/                    # Modular API routes (search, download, status, health)
├── services/                  # Core lucida downloader implementation
├── src/                       # Main modular application class and route wiring
├── utils/                     # Validators and utility helpers
├── version-2.0+/              # Newer code drop/work area in this workspace
├── bridge-server.js           # Current npm start/dev entry target (legacy bridge behavior)
├── index.js                   # Modular entrypoint wrapper for src/app.js
├── scrape_server.js           # Older standalone scrape/download server variant
├── server.js                  # Older combined server variant
├── donwload_server.js         # Legacy downloader server file (note filename typo)
├── test_lucida.js             # CLI helper for lucida search scraping checks
├── package.json               # npm metadata, dependencies, and scripts
└── README.md                  # Project documentation
```

## Current Reality / Caveats

<details>
<summary>Operational caveats and maintenance risks</summary>

- **This repository is the old version.** The maintained rewrite is **[LucidaMusicEngine-2.0](https://github.com/xdfkenny/LucidaMusicEngine-2.0)**.
- **Multiple server implementations coexist** (`bridge-server.js`, `server.js`, `scrape_server.js`, `src/app.js`), which increases drift risk.
- npm scripts currently target **`bridge-server.js`**, not the modular `src/app.js` path by default.
- Download status is held in an **in-memory Map**; process restarts clear active state/history.
- The app depends on **external lucida.to HTML/API contracts**; selector or endpoint changes can break search/download flows.
- There is **no `build` script**, and there are **no test scripts** configured in `package.json`.
- There is **no explicit lint script** in `package.json`.
- Legacy route compatibility is intentional; removing `/search`, `/lucidadw`, `/status`, or `/health` can break existing clients.

</details>

<p align="center"><sub>Legacy README for xdfkenny/music-app-lucida. New development should target <a href="https://github.com/xdfkenny/LucidaMusicEngine-2.0">LucidaMusicEngine-2.0</a>. | Documento legado; usa el nuevo repositorio para trabajo activo. | 旧版仓库文档，建议迁移到新仓库继续开发。</sub></p>
