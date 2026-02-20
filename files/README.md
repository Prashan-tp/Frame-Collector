# VideoFrameDB 🎞️

A full-stack Node.js + React + PostgreSQL application for managing continuous video frame ingestion with a priority queue, Redis cache, and cursor-based pagination grid.

## Architecture

```
┌─────────────────────────────────────────────────┐
│                   React Client                  │
│  VideoUploader → FrameGrid (cursor pagination)  │
│  QueueMonitor ← WebSocket (real-time updates)   │
└─────────────────┬───────────────────────────────┘
                  │ HTTP + WebSocket
┌─────────────────▼───────────────────────────────┐
│               Express Server                    │
│  ┌───────────┐  ┌──────────────┐  ┌──────────┐  │
│  │  REST API │  │ Frame Queue  │  │  WS Hub  │  │
│  │ /videos   │  │ (in-memory + │  │ broadcast│  │
│  │ /frames   │  │  DB backed)  │  │ events   │  │
│  └───────────┘  └──────────────┘  └──────────┘  │
│  ┌────────────────────────────────────────────┐  │
│  │          Cache Layer                       │  │
│  │  Redis (primary) → LRU Memory (fallback)   │  │
│  └────────────────────────────────────────────┘  │
└──────────┬───────────────────┬──────────────────┘
           │                   │
    ┌──────▼──────┐    ┌───────▼──────┐
    │  PostgreSQL │    │    Redis     │
    │  - videos   │    │  - frame     │
    │  - frames   │    │    cache     │
    │  - queue    │    │  - page      │
    └─────────────┘    └──────────────┘
```

## Quick Start

### 1. Start services

```bash
docker-compose up -d
```

### 2. Install & start server

```bash
cd server
npm install
npm run dev
```

### 3. Install & start client

```bash
cd client
npm install
npm start
```

Open http://localhost:3000

## Key Features

### Queue System
- **In-memory priority queue** for immediate processing
- **PostgreSQL-backed persistence** — survives restarts
- **Configurable concurrency** (default: 4 parallel workers)
- **Auto-retry** with max attempts
- **Real-time WebSocket events** for queue progress

### Caching
- **Redis** (primary) with configurable TTL
- **LRU memory cache** fallback when Redis unavailable
- **Pattern-based invalidation** when new frames arrive
- **Thumbnail caching** (24hr TTL)
- Cache hit indicators in the UI

### Cursor Pagination
- Cursor-based (not offset) — consistent results during live inserts
- Bidirectional navigation (next/prev)
- Page history stack for back navigation
- Adjustable page size (default: 24 frames)

### Video Frame Processing
- Frame extraction via browser Canvas API
- Thumbnail generation server-side via **sharp** (200px wide)
- Batch upload API for efficiency
- Full-frame storage in PostgreSQL BYTEA

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/videos` | Create video entry |
| GET | `/api/videos` | List all videos |
| POST | `/api/videos/:id/frames` | Queue single frame |
| POST | `/api/videos/:id/frames/batch` | Queue frame batch |
| GET | `/api/videos/:id/frames` | Get paginated frames |
| GET | `/api/videos/:id/frames/:fid/thumbnail` | Get thumbnail |
| GET | `/api/videos/:id/frames/:fid/image` | Get full frame |
| GET | `/api/videos/:id/queue` | Queue stats |
| POST | `/api/demo/generate` | Generate demo frames |

### Cursor Pagination Query Params
- `cursor` — last seen frame ID (omit for first page)
- `limit` — page size (default: 24, max: 100)
- `direction` — `next` or `prev`

## Environment Variables

```env
PORT=4000
PG_HOST=localhost
PG_PORT=5432
PG_USER=frameuser
PG_PASSWORD=framepass
PG_DATABASE=framedb
REDIS_URL=redis://localhost:6379
QUEUE_CONCURRENCY=4     # parallel frame processors
CACHE_TTL_SECONDS=300   # default cache TTL
MAX_FRAME_CACHE=500     # in-memory cache max entries
```
