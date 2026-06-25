# Video Processing Pipeline

A production-grade video processing pipeline built for learning — modeled after how YouTube and Amazon handle video uploads at scale. Upload a video, get back multiple resolutions (360p, 720p, 1080p, 4K) asynchronously.

Built with Bun, TypeScript, Express, BullMQ, FFmpeg, MinIO, PostgreSQL, and Prometheus.

---

## How it works

```
Client
  └─> POST /upload  (multipart video file)
        ├─> Stream directly to MinIO/S3 (never fully buffered in RAM)
        ├─> Insert row in PostgreSQL  { status: "queued" }
        └─> Push job onto BullMQ/Redis queue
                └─> Worker process picks up job
                      ├─> Download raw video from MinIO
                      ├─> FFmpeg transcode → 360p, 720p, 1080p, 4K
                      ├─> Upload each output to MinIO
                      └─> Update PostgreSQL  { status: "ready", cdnUrls: {...} }

Client polls: GET /videos/:id/status  (Redis-cached, ~5ms response)
```

The HTTP server and the FFmpeg worker are **separate processes**. The API never calls FFmpeg — it only enqueues jobs and returns immediately. This is the core architectural decision that makes horizontal scaling possible.

---

## Tech stack

| Concern | Tool | Why |
|---|---|---|
| Runtime | Bun | Native TypeScript, fast startup, Node-compatible |
| HTTP | Express 5 | Familiar, battle-tested, good middleware ecosystem |
| Upload parsing | busboy | Streaming multipart — never buffers the full file in RAM |
| Object storage | MinIO (local) / S3 (prod) | Same S3 API, swap just the endpoint URL |
| Job queue | BullMQ + Redis | Persistent jobs, retries, concurrency control, dead-letter queue |
| Database | PostgreSQL + Drizzle ORM | Relational metadata, type-safe queries, SQL migrations |
| Transcoding | fluent-ffmpeg | Clean JS wrapper around the FFmpeg binary |
| Auth | jose (JWT) | Lightweight, no native bindings, Bun-compatible |
| Logging | pino | Structured JSON logs, negligible overhead |
| Metrics | prom-client | Prometheus-compatible `/metrics` endpoint |
| Config | zod | Schema-validated env vars — crashes at startup if misconfigured |

---

## Project structure

```
video-processing-pipeline/
├── index.ts                              # API server entry point
├── workers/
│   └── transcoder.worker.ts             # Worker process entry point (run separately)
│
├── src/
│   ├── config/
│   │   ├── env.ts                       # Zod-validated environment variables
│   │   ├── database.ts                  # Drizzle + PostgreSQL connection
│   │   ├── redis.ts                     # ioredis singleton
│   │   ├── storage.ts                   # S3/MinIO client
│   │   └── queue.ts                     # BullMQ queue definition
│   │
│   ├── db/
│   │   ├── schema.ts                    # Videos table definition
│   │   └── migrations/                  # Generated SQL migrations (drizzle-kit)
│   │
│   ├── services/
│   │   ├── upload/
│   │   │   ├── upload.service.ts        # Orchestrates: parse → store → enqueue
│   │   │   └── upload.router.ts         # POST /upload
│   │   ├── status/
│   │   │   ├── status.service.ts        # Redis-cached status lookup
│   │   │   └── status.router.ts         # GET /videos/:id/status
│   │   ├── processing/
│   │   │   ├── profiles.ts              # Output resolution/bitrate definitions
│   │   │   ├── transcoder.ts            # FFmpeg wrapper functions
│   │   │   └── worker.ts                # BullMQ worker — the transcoding logic
│   │   └── storage/
│   │       └── storage.service.ts       # S3 put/get/presigned URL helpers
│   │
│   ├── middleware/
│   │   ├── auth.ts                      # JWT verification
│   │   ├── rateLimiter.ts               # Redis sliding-window rate limiter
│   │   ├── errorHandler.ts              # Centralised Express error handler
│   │   └── requestLogger.ts             # Structured request/response logging
│   │
│   ├── types/
│   │   ├── job.types.ts                 # VideoJob, JobStatus
│   │   └── api.types.ts                 # Request/response shapes
│   │
│   └── utils/
│       ├── logger.ts                    # pino instance
│       └── metrics.ts                   # Prometheus counters, histograms, gauges
│
├── docker/
│   ├── docker-compose.yml               # MinIO + Redis + PostgreSQL + API + Worker
│   ├── Dockerfile.api                   # Image for the HTTP service
│   └── Dockerfile.worker                # Image for the transcoding workers (includes FFmpeg)
│
├── scripts/
│   └── migrate.ts                       # Applies Drizzle migrations
│
├── drizzle.config.ts
└── .env.example
```

---

## Getting started

### Prerequisites

- [Bun](https://bun.sh) v1.3+
- [Docker](https://www.docker.com) (for PostgreSQL, Redis, MinIO)
- [FFmpeg](https://ffmpeg.org/download.html) installed on the machine running the worker

### 1. Install dependencies

```bash
bun install
```

### 2. Configure environment

```bash
cp .env.example .env
```

The defaults in `.env.example` work out of the box with the Docker Compose setup. No changes needed for local development.

### 3. Start infrastructure

```bash
cd docker && docker compose up postgres redis minio minio-init
```

This starts PostgreSQL, Redis, MinIO, and a one-shot container that creates the two S3 buckets (`raw-videos`, `processed-videos`).

### 4. Run database migrations

```bash
bun run db:migrate
```

### 5. Start the API server and worker

Open two terminals:

```bash
# Terminal 1 — HTTP API
bun run start

# Terminal 2 — Transcoding worker
bun run worker
```

The API is now running at `http://localhost:8000`.

---

## API reference

### `POST /upload`

Upload a video for processing. Requires a JWT bearer token.

**Request**
```
Content-Type: multipart/form-data
Authorization: Bearer <token>

Field name: video  (the video file)
```

**Response** `202 Accepted`
```json
{
  "videoId": "018f1a2b-3c4d-7e5f-8a9b-0c1d2e3f4a5b",
  "statusUrl": "/videos/018f1a2b-.../status"
}
```

---

### `GET /videos/:id/status`

Poll the processing status of a video. Response is Redis-cached for 10 seconds.

**Response** `200 OK`
```json
{
  "videoId": "018f1a2b-3c4d-7e5f-8a9b-0c1d2e3f4a5b",
  "status": "processing",
  "percent": 42,
  "cdnUrls": null,
  "error": null,
  "createdAt": "2026-06-26T10:00:00.000Z"
}
```

**Status values:**

| Status | Meaning |
|---|---|
| `uploaded` | File received, not yet queued |
| `queued` | Job is waiting in the BullMQ queue |
| `processing` | Worker is actively transcoding |
| `ready` | All profiles transcoded, `cdnUrls` is populated |
| `failed` | Transcoding failed, `error` contains the reason |

When `status` is `ready`:
```json
{
  "status": "ready",
  "percent": 100,
  "cdnUrls": {
    "360p":  "http://localhost:9000/processed-videos/...",
    "720p":  "http://localhost:9000/processed-videos/...",
    "1080p": "http://localhost:9000/processed-videos/...",
    "4k":    "http://localhost:9000/processed-videos/..."
  }
}
```

---

### `GET /health`

```json
{ "status": "ok", "timestamp": "2026-06-26T10:00:00.000Z" }
```

### `GET /metrics`

Prometheus metrics endpoint. Exposes:
- `video_uploads_total` — upload count by status (success/error)
- `video_processing_duration_seconds` — transcoding time per profile
- `transcode_queue_depth` — jobs waiting in queue
- `active_transcoding_workers` — currently busy worker slots

---

## Testing the full flow locally

### Generate a test JWT

The upload endpoint requires a JWT signed with your `JWT_SECRET`. For local dev:

```bash
bun -e "
import { SignJWT } from 'jose';
const secret = new TextEncoder().encode('dev-secret-change-in-production');
const token = await new SignJWT({})
  .setSubject('test-user-123')
  .setProtectedHeader({ alg: 'HS256' })
  .setExpirationTime('24h')
  .sign(secret);
console.log(token);
"
```

### Upload a video

```bash
curl -X POST http://localhost:8000/upload \
  -H "Authorization: Bearer <paste-token-here>" \
  -F "video=@/path/to/your/video.mp4"
```

### Poll until ready

```bash
VIDEO_ID="<videoId from upload response>"

watch -n 2 "curl -s http://localhost:8000/videos/$VIDEO_ID/status | jq ."
```

### Browse files in MinIO

Open the MinIO web console at `http://localhost:9001` and log in with `minioadmin` / `minioadmin`. You'll see the raw upload under `raw-videos/` and the transcoded outputs under `processed-videos/`.

---

## Available scripts

| Command | Description |
|---|---|
| `bun run start` | Start the HTTP API server |
| `bun run worker` | Start the transcoding worker process |
| `bun run db:generate` | Generate SQL migrations from schema changes |
| `bun run db:migrate` | Apply pending migrations to the database |
| `bun run db:studio` | Open Drizzle Studio (visual DB browser) |

---

## Output profiles

Every uploaded video is transcoded to all four profiles:

| Profile | Resolution | Video bitrate | Audio bitrate |
|---|---|---|---|
| 360p | 640×360 | 800k | 96k |
| 720p | 1280×720 | 2500k | 128k |
| 1080p | 1920×1080 | 5000k | 192k |
| 4K | 3840×2160 | 20000k | 256k |

To add or remove profiles, edit `src/services/processing/profiles.ts`.

---

## Scaling

### Phase 1 — 10,000 requests/second

The current architecture handles this tier. Scale by:
- Running multiple API containers behind a load balancer (they are stateless)
- Adding more worker containers (each handles `WORKER_CONCURRENCY` jobs in parallel)
- Redis and PostgreSQL scale vertically to this level without changes

### Phase 2 — 1,000,000 requests/second

At this tier three things change:

1. **Queue: BullMQ → Kafka.** Redis is single-threaded and in-memory. Kafka is a distributed commit log designed for millions of messages/second — linear scaling by adding partitions and brokers. The seam is `src/config/queue.ts`.

2. **Upload: proxy → presigned URLs.** Stop routing video bytes through the API server. Instead, return an S3 presigned PUT URL and let the client upload directly to S3. This removes the API server as a bandwidth bottleneck entirely.

3. **Workers: Docker Compose → Kubernetes + KEDA.** KEDA watches Kafka consumer lag and autoscales worker pods up and down in real time. During traffic spikes, worker count grows automatically; during quiet periods it shrinks back to zero.

---

## Architecture diagram

```
                          ┌─────────────────────────────────────────┐
                          │              API Server (index.ts)       │
 Client ──POST /upload──> │  rateLimiter → auth → upload.service    │
                          │    │ stream to S3  │ insert DB  │ enqueue│
                          └────┼──────────────┼────────────┼────────┘
                               │              │            │
                               v              v            v
                           MinIO/S3       PostgreSQL     Redis
                           (raw/)        (status:       (BullMQ
                                          queued)        queue)
                                                         │
                          ┌──────────────────────────────┘
                          │     Worker (transcoder.worker.ts)
                          │  download raw → FFmpeg → upload outputs
                          │       │                      │
                          │       v                      v
                          │   MinIO/S3               PostgreSQL
                          │  (processed/)           (status: ready
                          │                          cdnUrls: {...})
                          └──────────────────────────────────────────
                                                         │
                                                   Redis cache
                                                  (invalidated)

 Client ──GET /status──> API ──Redis cache hit──> { status, cdnUrls }
```
