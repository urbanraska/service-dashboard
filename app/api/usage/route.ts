import source from '../../../service-usage.json'
import { cleanUsage, shiftDate } from '../../../lib/usage'
import { metrics, thresholds } from '../../../lib/metrics'

const { rows, issues, sourceCount } = cleanUsage(source)
const services = new Set(rows.map(row => row.service))

function report(selected?: string) {
  const data = metrics(rows, selected)
  return {
    ...data,
    selected: selected ?? null,
    end: shiftDate(data.date, -1),
    thresholds,
    contributor: selected ? data.breakdown[0] : data.topContributor,
    latency: selected ? data.breakdown[0] : data.largestIncrease,
    hasLatencyComparison: data.breakdown.some(row => row.changePercent !== null),
    quality: { sourceCount, accepted: rows.length, issues }
  }
}

export type Report = ReturnType<typeof report>

export function GET(request: Request) {
  const selected = new URL(request.url).searchParams.get('service') ?? undefined
  if (selected !== undefined && !services.has(selected)) {
    return Response.json({ error: 'Unknown service "' + selected + '". Choose a listed service or omit the service parameter.',
      services: [...services].sort() }, { status: 400 })
  }
  return Response.json(report(selected))
}
