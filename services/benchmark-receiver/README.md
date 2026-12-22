# Op BOREAL benchmark service

Receives benchmark results that Op BOREAL nodes choose to share, stores them in Postgres, and serves them to the benchmarks page on opboreal.ca and its admin.

- Nodes send a result only when the owner has switched sharing on in Settings > Benchmark and pressed Share. The dashboard shows the exact submission first (`admin/app/boreal/benchmark_share.ts`).
- The service stores no IP addresses. The client address is used in memory for rate limits and then dropped.
- `node_id` is a random value made on each node, so one node's runs can be grouped. It is never shown publicly.
- Scores are recomputed here from the measurements (`src/score.js`, NOMAD's Score v2 formula), not taken from the node.
- No NOMAD service is involved. NOMAD's leaderboard is a separate, hidden option on the node (`BOREAL_NOMAD_LEADERBOARD`).

## Deploying on Coolify

Status: not deployed. Nothing here has been created on any server.

1. Add a PostgreSQL 16 database resource in the same Coolify project. Keep it on the internal network (no public port). Note its internal connection URL.
2. Add an application from the Op BOREAL repository, Dockerfile build pack, base directory `/services/benchmark-receiver`, Dockerfile `Dockerfile`, port 3000.
3. Domain: `https://benchmarks.opboreal.ca` (the address nodes use by default, `BOREAL_BENCHMARK_URL`). Add the DNS record for it.
4. Environment variables:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the internal Postgres URL from step 1 |
| `ADMIN_TOKEN` | a random secret of 32 characters or more (for example `openssl rand -hex 32`); the website's admin uses it server-side only |
| `TRUST_PROXY` | `1` (Coolify's proxy sets `X-Forwarded-For`) |
| `CORS_ORIGINS` | `https://opboreal.ca,https://www.opboreal.ca` (default) |
| `LIMIT_PER_ADDRESS_PER_HOUR` | `10` (default) |
| `LIMIT_PER_NODE_PER_DAY` | `20` (default) |

5. Health check path: `/healthz`. The schema is created on first start.
6. Back up the database with Coolify's scheduled backups.

The server's location decides where the results are kept. Use a Canadian server.

## API

All responses are JSON. Public endpoints may be called from the browser on opboreal.ca; the admin endpoints are for the website's server only.

### Nodes

`POST /api/v1/results` with the submission (`schema_version` 1, fields in `src/validate.js`).

- `201 { success, id, score, rank, total }`: stored. `rank` is its place among visible results of the same type (1 is best).
- `400 { success: false, error }`: refused, with the reason.
- `409`: the same run was already shared.
- `413`: body over 16 KB. `429`: rate limit.

### Public (the benchmarks page)

- `GET /api/v1/results?type=full|system&sort=score|recent&limit=50&offset=0&q=text` returns `{ total, results }`. `q` searches CPU, GPU, Builder Tag and label. Featured results come first. Hidden results are left out.
- `GET /api/v1/results/:id` returns one visible result.
- `GET /api/v1/stats` returns `{ total, by_type: { full|system: { count, median_score, top_score } } }`.

Public fields: `id, received_at, ran_at, benchmark_type, score, boreal_version, benchmark_version, cpu_model, cpu_cores, cpu_threads, cpu_architecture, ram_gb, disk_type, gpu_model, gpu_compute_detected, os_name, os_version, run_environment, storage_path_type, cpu_events_single, cpu_events_multi, memory_ops_per_sec, disk_read_mb_per_sec, disk_write_mb_per_sec, ai_tokens_per_second, ai_time_to_first_token_ms, ai_model, ollama_version, builder_tag, label, featured`.

### Admin (header `Authorization: Bearer <ADMIN_TOKEN>`)

- `GET /api/v1/admin/results` (same query as public, plus `include_hidden=1`) adds `node_id, hidden, admin_note, client_score, updated_at`.
- `GET /api/v1/admin/results/:id`
- `PATCH /api/v1/admin/results/:id` with any of `hidden, featured, label, admin_note, builder_tag, cpu_model, gpu_model`. Scores and measurements can't be edited, only hidden or deleted.
- `DELETE /api/v1/admin/results/:id`

## Scores

Full benchmarks use NOMAD's Score v2 over six channels (AI speed, CPU multi and single thread, memory, disk read and write). System benchmarks, from nodes without AI, use the five system channels with their weights scaled to sum to 1. NOMAD's Reference Build scores 1000 on both, so Op BOREAL and NOMAD scores for the same machine match. List full and system results separately; they measure different things.

## Tests

```
npm install
npm test                                   # validation and score tests
TEST_DATABASE_URL=postgres://... npm test  # also the API against a throwaway Postgres database (it drops and recreates the table)
```
