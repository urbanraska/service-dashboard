import { shiftDate, type AcceptedRow } from './usage'

export const thresholds = {
  minDays: 5, errorPoints: 0.5, p95Percent: 25, p95Ms: 100
} as const

function totals(rows: readonly AcceptedRow[]) {
  const requests = rows.reduce((n, row) => n + row.requests, 0)
  const errors = rows.reduce((n, row) => n + row.errors, 0)
  return { requests, errors, errorRate: requests ? 100 * errors / requests : null }
}

export function median(values: readonly number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function baselineRate(history: AcceptedRow[]) {
  const valid = history.filter(row => row.requests > 0)
  return new Set(valid.map(row => row.date)).size >= thresholds.minDays
    ? totals(valid).errorRate : null
}

// Multiple regional percentiles cannot be combined into one service percentile.
function dailyP95(rows: AcceptedRow[]) {
  return rows.length === 1 ? rows[0].p95_ms : null
}

function compare(service: string, today: AcceptedRow[], history: AcceptedRow[], allErrors: number) {
  const current = totals(today)
  const baselineErrorRate = baselineRate(history)
  const errorPoints = current.errorRate !== null && baselineErrorRate !== null
    ? current.errorRate - baselineErrorRate : null

  const samples = [...new Set(history.map(row => row.date))]
    .map(date => dailyP95(history.filter(row => row.date === date)))
    .filter(value => value !== null)
  const baselineP95 = samples.length >= thresholds.minDays ? median(samples) : null
  const p95 = dailyP95(today)
  const changeMs = p95 !== null && baselineP95 !== null ? p95 - baselineP95 : null
  const changePercent = changeMs !== null && baselineP95
    ? 100 * changeMs / baselineP95 : null

  const reasons: ('reliability' | 'latency')[] = []
  // Allow for floating-point subtraction at the inclusive half-point boundary.
  if (errorPoints !== null && errorPoints >= thresholds.errorPoints - 1e-12) {
    reasons.push('reliability')
  }
  if (changePercent !== null && changePercent >= thresholds.p95Percent &&
      changeMs !== null && changeMs >= thresholds.p95Ms) {
    reasons.push('latency')
  }
  return {
    service, ...current, missing: !today.length,
    contribution: today.length && allErrors ? 100 * current.errors / allErrors : null,
    baselineErrorRate, errorPoints, p95, baselineP95, changeMs, changePercent, reasons
  }
}

export function metrics(rows: readonly AcceptedRow[], selected?: string) {
  const date = rows.reduce((last, row) => row.date > last ? row.date : last, '')
  if (!date) throw new Error('No usage data')
  const start = shiftDate(date, -7)
  const today = rows.filter(row => row.date === date)
  const history = rows.filter(row => row.date >= start && row.date < date)
  const allErrors = totals(today).errors
  const services = [...new Set(rows.map(row => row.service))].sort()
  if (selected !== undefined && !services.includes(selected)) throw new Error('Unknown service')

  const comparisons = services.map(service => compare(service,
    today.filter(row => row.service === service),
    history.filter(row => row.service === service), allErrors))
    .sort((a, b) => b.errors - a.errors)
  const warnings = comparisons.filter(item => item.reasons.length)
  const visible = comparisons.filter(item => selected === undefined || item.service === selected)
  const largestIncrease = visible.filter(item => (item.changePercent ?? 0) > 0)
    .sort((a, b) => b.changePercent! - a.changePercent!)[0] ?? null
  const inScope = (row: AcceptedRow) => selected === undefined || row.service === selected

  return {
    date, start, services, ...totals(today.filter(inScope)),
    baselineErrorRate: baselineRate(history.filter(inScope)),
    breakdown: visible, topContributor: visible.find(item => item.errors > 0) ?? null,
    largestIncrease, warnings,
    warningSummary: warnings.length ? warnings.map(item => item.service).join(', ') : 'Nothing urgent',
    insufficientHistory: comparisons.filter(item => item.errorPoints === null || item.changePercent === null)
      .map(item => item.service)
  }
}
