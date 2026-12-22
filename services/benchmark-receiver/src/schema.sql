-- Op BOREAL benchmark service schema. Applied at start; every statement is safe to rerun.
-- Raise the comment's version when a change is added, and add changes below, never edit above.
-- schema 1 (2026-12-22)

CREATE TABLE IF NOT EXISTS benchmark_results (
  id                         uuid PRIMARY KEY,
  received_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),

  -- From the node (see src/validate.js)
  schema_version             integer NOT NULL,
  node_id                    text NOT NULL,
  boreal_version             text NOT NULL,
  benchmark_version          text NOT NULL,
  benchmark_type             text NOT NULL CHECK (benchmark_type IN ('full', 'system')),
  ran_at                     timestamptz,

  cpu_model                  text NOT NULL,
  cpu_cores                  integer NOT NULL,
  cpu_threads                integer NOT NULL,
  cpu_architecture           text,
  ram_gb                     integer NOT NULL,
  disk_type                  text NOT NULL,
  gpu_model                  text,
  gpu_compute_detected       boolean,
  os_name                    text,
  os_version                 text,
  run_environment            text,
  storage_path_type          text,

  cpu_events_single          double precision NOT NULL,
  cpu_events_multi           double precision NOT NULL,
  cpu_benchmark_threads      integer NOT NULL,
  cpu_total_events           double precision NOT NULL,
  cpu_total_time             double precision NOT NULL,
  memory_ops_per_sec         double precision NOT NULL,
  memory_threads             integer NOT NULL,
  disk_read_mb_per_sec       double precision NOT NULL,
  disk_write_mb_per_sec      double precision NOT NULL,
  ai_tokens_per_second       double precision,
  ai_time_to_first_token_ms  double precision,
  ai_model                   text,

  sysbench_digest            text NOT NULL,
  ollama_version             text,
  client_score               double precision,
  builder_tag                text,

  -- Computed here (src/score.js)
  score                      double precision NOT NULL,

  -- Set by admins
  hidden                     boolean NOT NULL DEFAULT false,
  featured                   boolean NOT NULL DEFAULT false,
  label                      text,
  admin_note                 text
);

-- One row per run: the same node can't send the same run twice.
CREATE UNIQUE INDEX IF NOT EXISTS benchmark_results_one_per_run
  ON benchmark_results (node_id, benchmark_type, ran_at);

CREATE INDEX IF NOT EXISTS benchmark_results_public
  ON benchmark_results (benchmark_type, score DESC) WHERE NOT hidden;

CREATE INDEX IF NOT EXISTS benchmark_results_received
  ON benchmark_results (received_at DESC);
