// Added by Op BOREAL (2026-12-27): memory and heat guards for the benchmark.
import * as assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  AI_BENCHMARK_HEADROOM_BYTES,
  AI_BENCHMARK_MIN_TOTAL_BYTES,
  AI_BENCHMARK_MODEL_RAM_BYTES,
  COOL_DOWN_START_C,
  COOL_DOWN_TARGET_C,
  TOO_HOT_C,
  aiMemoryVerdict,
  cooledEnough,
  gb,
  parseMemoryPressure,
  pressureTooHigh,
  PRESSURE_FULL_STOP,
  PRESSURE_SOME_STOP,
  thermalAction,
} from '../../app/boreal/benchmark_guard.js'

const GIB = 1024 * 1024 * 1024
const NEED_FREE = AI_BENCHMARK_MODEL_RAM_BYTES + AI_BENCHMARK_HEADROOM_BYTES

test('the 14 GB test laptop with about 7 GB free does not load the model (2026-12-27)', () => {
  const v = aiMemoryVerdict(14 * GIB, 7 * GIB)
  assert.equal(v.ok, false)
  assert.equal(v.ok === false && v.reason, 'available')
  assert.equal(aiMemoryVerdict(14 * GIB, 10 * GIB).ok, true)
})

test('an 8 GB laptop with most of its memory in use does not load the model', () => {
  const v = aiMemoryVerdict(7.6 * GIB, 2.5 * GIB)
  assert.equal(v.ok, false)
  assert.equal(v.ok === false && v.reason, 'total')
})

test('a 16 GB machine with enough free memory loads the model', () => {
  assert.deepEqual(aiMemoryVerdict(16 * GIB, 12 * GIB), { ok: true })
})

test('a 16 GB machine with too little free memory right now does not', () => {
  const v = aiMemoryVerdict(16 * GIB, 4 * GIB)
  assert.equal(v.ok, false)
  if (!v.ok) {
    assert.equal(v.reason, 'available')
    assert.equal(v.needBytes, NEED_FREE)
    assert.equal(v.haveBytes, 4 * GIB)
  }
})

test('the early check looks at the machine size only', () => {
  assert.deepEqual(aiMemoryVerdict(16 * GIB, 1 * GIB, { checkAvailable: false }), { ok: true })
  assert.equal(aiMemoryVerdict(4 * GIB, 1 * GIB, { checkAvailable: false }).ok, false)
})

test('the size limit leaves room beside the model', () => {
  assert.ok(AI_BENCHMARK_MIN_TOTAL_BYTES > NEED_FREE)
  assert.equal(aiMemoryVerdict(AI_BENCHMARK_MIN_TOTAL_BYTES, NEED_FREE).ok, true)
  assert.equal(aiMemoryVerdict(AI_BENCHMARK_MIN_TOTAL_BYTES - 1, NEED_FREE).ok, false)
})

test('unknown memory numbers never block', () => {
  for (const n of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(aiMemoryVerdict(n, n), { ok: true }, `blocked on ${n}`)
  }
})

test('heat: go when cool or unknown, wait when hot, stop only if still hot after waiting', () => {
  assert.equal(thermalAction(null), 'go')
  assert.equal(thermalAction(undefined), 'go')
  assert.equal(thermalAction(0), 'go')
  assert.equal(thermalAction(COOL_DOWN_START_C - 1), 'go')
  assert.equal(thermalAction(COOL_DOWN_START_C), 'cool_down')
  assert.equal(thermalAction(TOO_HOT_C + 3), 'cool_down')
  assert.equal(thermalAction(TOO_HOT_C - 1, true), 'go')
  assert.equal(thermalAction(TOO_HOT_C, true), 'stop')
  assert.equal(thermalAction(null, true), 'go')
})

test('a cool-down ends below the target, or when the sensor goes quiet', () => {
  assert.equal(cooledEnough(COOL_DOWN_TARGET_C - 1), true)
  assert.equal(cooledEnough(COOL_DOWN_TARGET_C), false)
  assert.equal(cooledEnough(null), true)
})

test('gb formats with one decimal', () => {
  assert.equal(gb(7 * GIB), '7.0')
  assert.equal(gb(2.54 * GIB), '2.5')
})

const PSI_CALM = 'some avg10=0.12 avg60=0.40 avg300=0.10 total=123\nfull avg10=0.00 avg60=0.10 avg300=0.02 total=45\n'

test('memory pressure: parses /proc/pressure/memory', () => {
  assert.deepEqual(parseMemoryPressure(PSI_CALM), { someAvg10: 0.12, fullAvg10: 0 })
  assert.deepEqual(parseMemoryPressure('some avg10=3.50 avg60=1 avg300=0 total=9'), { someAvg10: 3.5, fullAvg10: null })
  assert.equal(parseMemoryPressure(''), null)
  assert.equal(parseMemoryPressure(null), null)
  assert.equal(parseMemoryPressure('not psi'), null)
})

test('memory pressure: stops well before systemd-oomd (50% for 20 s)', () => {
  assert.ok(PRESSURE_SOME_STOP < 50)
  assert.equal(pressureTooHigh(parseMemoryPressure(PSI_CALM)), false)
  assert.equal(pressureTooHigh({ someAvg10: PRESSURE_SOME_STOP, fullAvg10: 0 }), true)
  assert.equal(pressureTooHigh({ someAvg10: 5, fullAvg10: PRESSURE_FULL_STOP }), true)
  assert.equal(pressureTooHigh({ someAvg10: 5, fullAvg10: null }), false)
  assert.equal(pressureTooHigh(null), false)
})
