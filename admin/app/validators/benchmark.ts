import vine from '@vinejs/vine'

export const runBenchmarkValidator = vine.compile(
  vine.object({
    benchmark_type: vine.enum(['full', 'system', 'ai']).optional(),
  })
)

export const submitBenchmarkValidator = vine.compile(
  vine.object({
    benchmark_id: vine.string().optional(),
    // Op BOREAL: 'boreal' (default) or 'nomad' (only when BOREAL_NOMAD_LEADERBOARD is on).
    target: vine.enum(['boreal', 'nomad']).optional(),
    anonymous: vine.boolean().optional(),
  })
)

// Op BOREAL: show what sharing one result would send.
export const previewBenchmarkShareValidator = vine.compile(
  vine.object({
    benchmark_id: vine.string(),
    anonymous: vine.boolean().optional(),
  })
)
