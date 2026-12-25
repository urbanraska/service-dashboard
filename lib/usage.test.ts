import { expect, it } from 'vitest'
import input from '../service-usage.json'
import { cleanUsage } from './usage'

const sample = { date: '2026-01-01', service: 'worker', region: 'east',
  requests: 100, errors: 2, cost_usd: 3, p95_ms: 100 }

it('sorts without mutating input, finds calendar gaps and removes exact duplicates', () => {
  const later = { ...sample, date: '2026-01-03' }
  const source = Object.freeze([later, sample, { ...sample }])
  const { rows, issues } = cleanUsage(source)
  expect(rows).toEqual([sample, later])
  expect(issues).toEqual([
    { reason: 'duplicate', row: sample },
    { reason: 'missing-day', row: { date: '2026-01-02', region: 'east', service: 'worker' } }
  ])
})

it('quarantines only the case collision on the same day and region in either order', () => {
  const clash = { ...sample, service: 'Worker', requests: 999 }
  const other = { ...clash, region: 'west' }
  const data = [clash, sample, other, { ...sample, date: '2026-01-02' }]
  for (const order of [data, [...data].reverse()]) {
    const { rows, issues } = cleanUsage(order)
    expect(issues.filter(i => i.reason === 'case-conflict')).toEqual([{ reason: 'case-conflict', row: clash }])
    expect(rows).toHaveLength(3)
    expect(rows).toContainEqual(sample)
    expect(rows).toContainEqual({ ...other, service: 'worker' })
  }
})

it('keeps the original excluded values and retains valid fields', () => {
  const row = Object.freeze({ ...sample, cost_usd: -9, p95_ms: null })
  const result = cleanUsage([row])
  expect(result.rows).toEqual([{ ...row, cost_usd: null }])
  expect(result.issues).toEqual([{ reason: 'missing-p95', row }, { reason: 'negative-cost', row }])
  expect(row.cost_usd).toBe(-9)
})

it('reconciles the source even when reversed', () => {
  const result = cleanUsage(input)
  expect(cleanUsage([...input].reverse())).toEqual(result)
  expect(result.sourceCount).toBe(241)
  expect(result.rows).toHaveLength(239)
  expect(result.issues.map(i => i.reason).sort()).toEqual(
    ['case-conflict', 'duplicate', 'missing-day', 'missing-p95', 'missing-p95', 'negative-cost'])
  expect(result.issues).toContainEqual({ reason: 'missing-day',
    row: { date: '2026-10-19', service: 'web-gateway', region: 'ap-south-1' } })
})
