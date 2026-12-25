export type UsageRow = {
  date: string
  service: string
  region: string
  requests: number
  errors: number
  p95_ms: number | null
  cost_usd: number
}

export type AcceptedRow = Omit<UsageRow, 'cost_usd'> & { cost_usd: number | null }
type Identity = Pick<UsageRow, 'date' | 'service' | 'region'>
export type Issue =
  | { reason: 'duplicate' | 'case-conflict' | 'missing-p95' | 'negative-cost', row: UsageRow }
  | { reason: 'missing-day', row: Identity }

export function shiftDate(date: string, days: number) {
  const time = new Date(date + 'T00:00:00Z')
  time.setUTCDate(time.getUTCDate() + days)
  return time.toISOString().slice(0, 10)
}

function validate(row: UsageRow) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || shiftDate(row.date, 0) !== row.date ||
      !row.service.trim() || !row.region.trim() ||
      !Number.isSafeInteger(row.requests) || row.requests < 0 ||
      !Number.isSafeInteger(row.errors) || row.errors < 0 ||
      (row.p95_ms !== null && (!Number.isFinite(row.p95_ms) || row.p95_ms < 0)) ||
      !Number.isFinite(row.cost_usd)) {
    throw new Error('Invalid usage row: ' + JSON.stringify(row))
  }
}

const key = ({ date, region, service }: Identity) =>
  JSON.stringify([date, region, service.toLowerCase()])

export function cleanUsage(input: readonly UsageRow[]) {
  const issues: Issue[] = []
  const rows: AcceptedRow[] = []
  const unique = new Map<string, UsageRow>()
  const counts = new Map<string, number>()
  const groups = new Map<string, UsageRow[]>()

  for (const row of input) {
    validate(row)
    const id = JSON.stringify([key(row), row.service, row.requests, row.errors, row.p95_ms, row.cost_usd])
    if (unique.has(id)) {
      issues.push({ reason: 'duplicate', row })
      continue
    }
    unique.set(id, row)
    counts.set(row.service, (counts.get(row.service) ?? 0) + 1)
    const group = groups.get(key(row)) ?? []
    group.push(row)
    groups.set(key(row), group)
  }

  // Prefer the most frequent spelling, then lowercase, then lexical order.
  const spellings = [...counts.keys()].sort((a, b) =>
    counts.get(b)! - counts.get(a)! ||
    Number(a !== a.toLowerCase()) - Number(b !== b.toLowerCase()) ||
    a.localeCompare(b))
  const names = new Map<string, string>()
  for (const name of spellings) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name)
  }

  const expected = new Map<string, Pick<Identity, 'service' | 'region'>>()
  for (const group of groups.values()) {
    const preferred = spellings.find(name => group.some(r => r.service === name))!
    for (const row of group) {
      if (row.service !== preferred) {
        issues.push({ reason: 'case-conflict', row })
        continue
      }
      const service = names.get(row.service.toLowerCase())!
      const region = row.region
      expected.set(JSON.stringify([service, region]), { service, region })
      if (row.p95_ms === null) issues.push({ reason: 'missing-p95', row })
      if (row.cost_usd < 0) issues.push({ reason: 'negative-cost', row })
      rows.push({ ...row, service, cost_usd: row.cost_usd < 0 ? null : row.cost_usd })
    }
  }

  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service))
  const last = rows.at(-1)?.date
  if (last) {
    for (let date = rows[0].date; date <= last; date = shiftDate(date, 1)) {
      for (const identity of expected.values()) {
        const row = { ...identity, date }
        if (!groups.has(key(row))) issues.push({ reason: 'missing-day', row })
      }
    }
  }
  issues.sort((a, b) => a.row.date.localeCompare(b.row.date))
  return { rows, issues, sourceCount: input.length }
}
