import { expect, it } from 'vitest'
import input from '../service-usage.json'
import { cleanUsage, shiftDate } from './usage'
import { median, metrics } from './metrics'

function series(service = 'alpha', errors = 3, latency = 400, baseline = 400) {
  return Array.from({ length: 8 }, (_, i) => ({
    date: shiftDate('2026-01-26', i), region: 'east', service, requests: 1000,
    errors: i === 7 ? errors : 3, p95_ms: i === 7 ? latency : baseline, cost_usd: 1
  }))
}

it('finds odd and even medians', () => {
  expect(median([100, 1, 2])).toBe(2)
  expect(median([40, 10, 20, 30])).toBe(25)
})

it('weights requests and excludes today and dates older than seven days', () => {
  const rows = series()
  rows[0].requests = 4000
  rows.push({ ...rows[0], date: '2026-01-25', errors: 2000 })
  const result = metrics(rows.reverse())
  expect(result.date).toBe('2026-02-02')
  expect(result.baselineErrorRate).toBeCloseTo(0.21)
  expect(result.errorRate).toBeCloseTo(0.3)
})

it('flags both inclusive boundaries independently and keeps warnings global', () => {
  const result = metrics([...series('a', 8), ...series('b', 3, 500)], 'b')
  expect(result.warnings.map(w => w.reasons)).toEqual([['reliability'], ['latency']])
  expect(result.breakdown).toHaveLength(1)
  expect(result.breakdown[0].contribution).toBeCloseTo(300 / 11)
  expect(result.largestIncrease?.changePercent).toBe(25)
})

it('requires both absolute and relative increases for latency warnings', () => {
  const result = metrics([...series('a', 3, 70, 50), ...series('b', 3, 2200, 2000)])
  expect(result.warningSummary).toBe('Nothing urgent')
  expect(result.warnings).toEqual([])
  expect(metrics(series('a', 3, 300)).largestIncrease).toBeNull()
})

it('requires five valid days per metric and tolerates null latency', () => {
  const rows = series('a', 8, 600)
  const missing = { ...rows[0], p95_ms: null }
  const result = metrics([missing, ...rows.slice(3)])
  expect(result.warnings[0].reasons).toEqual(['reliability'])
  expect(result.insufficientHistory).toEqual(['a'])
  expect(metrics(rows.slice(2)).warnings[0].reasons).toEqual(['reliability', 'latency'])
  expect(metrics(rows.slice(3)).warnings).toEqual([])
})

it('handles zero denominators', () => {
  const rows = series().map(row => ({ ...row, requests: 0, errors: 0, p95_ms: 0 }))
  const result = metrics(rows)
  expect(result.errorRate).toBeNull()
  expect(result.breakdown[0].changePercent).toBeNull()
  expect(result.topContributor).toBeNull()
})

it('matches the supplied data and identifies the sole warning', () => {
  const result = metrics(cleanUsage(input).rows)
  expect(result.services).toHaveLength(8)
  expect(result.date).toBe('2026-10-30')
  expect(result.requests).toBe(1693167)
  expect(result.errors).toBe(12884)
  expect(result.topContributor?.service).toBe('search')
  expect(result.largestIncrease).toMatchObject({ service: 'search', p95: 1389, baselineP95: 1019 })
  expect(result.warnings).toHaveLength(1)
  expect(result.warnings[0]).toMatchObject({ service: 'search', reasons: ['reliability', 'latency'] })
})
