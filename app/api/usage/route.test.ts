import { expect, it } from 'vitest'
import { GET } from './route'

const request = (query = '') => GET(new Request('http://localhost/api/usage' + query))

it('returns the report and original data quality values', async () => {
  const response = request()
  expect(response.status).toBe(200)
  const data = await response.json()
  expect(data.breakdown).toHaveLength(8)
  expect(data.quality.issues).toContainEqual(expect.objectContaining({
    reason: 'negative-cost', row: expect.objectContaining({ cost_usd: -130.28 })
  }))
  expect(data.end).toBe('2026-10-29')
})

it('filters the cards and table but preserves global alerts and totals for contribution', async () => {
  const data = await request('?service=auth-api').json()
  expect(data.breakdown).toHaveLength(1)
  expect(data.contributor.contribution).toBeCloseTo(43900 / 12884)
  expect(data.latency.changePercent).toBeCloseTo(-9.474)
  expect(data.warnings[0].service).toBe('search')
})

it('returns a clear 400 for an unknown service', async () => {
  const response = request('?service=bogus')
  expect(response.status).toBe(400)
  expect((await response.json()).error).toContain('Unknown service "bogus"')
})
