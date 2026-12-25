'use client'

import { useEffect, useState } from 'react'
import type { Report } from './api/usage/route'

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const date = (iso: string) => dateFormat.format(new Date(iso))
const number = (n: number) => n.toLocaleString('en-US')
const percent = (n: number | null) => n === null ? '—' : n.toFixed(2) + '%'
const delta = (n: number | null, unit = '%') => n === null ? '—' :
  n.toLocaleString('en-US', { signDisplay: 'exceptZero', maximumFractionDigits: 2 }) + unit
const ms = (n: number | null) => n === null ? '—' : number(n) + ' ms'

const icons = {
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  alert: 'M12 3 2 21h20L12 3Zm0 6v5m0 3v.2',
  rate: 'M5 19 19 5M7 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6M17 14a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  share: 'M10 3a9 9 0 1 0 11 11H10ZM14 2v8h8a9 9 0 0 0-8-8Z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2',
  check: 'M3 12l6 6L21 6'
}

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>
}

function Banner({ data }: { data: Report }) {
  const { warnings, thresholds: rule, insufficientHistory } = data
  return <section className={warnings.length ? 'banner warning' : 'banner clear'} aria-label="Global service warnings">
    <Icon name={warnings.length ? 'alert' : 'check'} />
    <div>
      <h2>{warnings.length ? 'Needs attention · ' + data.warningSummary : 'Nothing urgent'}</h2>
      {warnings.map(row => <p key={row.service}>
        {warnings.length > 1 && <strong>{row.service} · </strong>}
        {row.reasons.includes('reliability') && <span>Error rate {percent(row.errorRate)} vs {percent(row.baselineErrorRate)} ({delta(row.errorPoints, ' pp')})</span>}
        {row.reasons.includes('latency') && <span>P95 {ms(row.p95)} vs {ms(row.baselineP95)} ({delta(row.changePercent)})</span>}
      </p>)}
      {!!insufficientHistory.length && <p>Incomplete comparisons for {insufficientHistory.join(', ')}</p>}
      <details><summary>Warning rule for all services</summary>
        <p>Flag a service if its error rate rises by at least {rule.errorPoints} percentage points over its weighted baseline,
          or if P95 rises by at least {rule.p95Percent}% and {rule.p95Ms} ms over its median.
          Each comparison needs {rule.minDays} valid days in the preceding 7 days.</p>
      </details>
    </div>
  </section>
}

function Cards({ data }: { data: Report }) {
  const { contributor, latency, selected } = data
  return <section className="cards" aria-label="Key metrics">
    <article>
      <h2><Icon name="rate" />Error rate</h2>
      <strong>{percent(data.errorRate)}</strong>
      <p>vs {percent(data.baselineErrorRate)} weighted baseline</p>
    </article>
    <article>
      <h2><Icon name="share" />{selected ? 'Share of all errors' : 'Top error contributor'}</h2>
      <strong>{percent(contributor?.contribution ?? null)}</strong>
      <p>{contributor ? contributor.service + ' · ' + number(contributor.errors) + ' errors' : 'No recorded errors'}</p>
    </article>
    <article>
      <h2><Icon name="clock" />{selected ? 'P95 change' : 'Largest P95 increase'}</h2>
      <strong>{delta(latency?.changePercent ?? null)}</strong>
      <p>{latency && data.hasLatencyComparison
        ? latency.service + ' · ' + ms(latency.p95) + ' vs ' + ms(latency.baselineP95)
        : data.hasLatencyComparison ? 'No P95 increases' : 'Insufficient data'}</p>
    </article>
  </section>
}

function Breakdown({ data }: { data: Report }) {
  return <section className="panel">
    <h2>Service breakdown</h2>
    <div className="scroll"><table aria-label="Service breakdown">
      <thead><tr><th>Service</th><th>Requests</th><th>Errors</th><th>Error rate</th>
        <th>P95</th><th>7-day median</th><th>P95 change</th></tr></thead>
      <tbody>{data.breakdown.map(row => <tr key={row.service} className={row.reasons.length ? 'flag' : ''}>
        <th scope="row">{row.service}{!!row.reasons.length && <small>Attention</small>}</th>
        <td>{row.missing ? '—' : number(row.requests)}</td><td>{row.missing ? '—' : number(row.errors)}</td>
        <td>{percent(row.errorRate)}</td><td>{ms(row.p95)}</td><td>{ms(row.baselineP95)}</td>
        <td>{delta(row.changePercent)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}

const handling = {
  'case-conflict': 'Quarantined · casing conflict',
  'missing-day': 'Missing service-day',
  'negative-cost': 'Negative cost excluded',
  'missing-p95': 'Null P95 excluded',
  duplicate: 'Duplicate removed'
}

function Quality({ quality }: { quality: Report['quality'] }) {
  return <details className="panel quality">
    <summary>Data quality <span>All services · {quality.sourceCount} source rows · {quality.accepted} accepted · {quality.issues.length} issues</span></summary>
    <div className="scroll"><table aria-label="Original affected records">
      <thead><tr><th>Date</th><th>Service</th><th>Region</th><th>Requests</th><th>Errors</th>
        <th>P95 (ms)</th><th>Cost (USD)</th><th>Handling</th></tr></thead>
      <tbody>{quality.issues.map(({ row, reason }, index) => <tr key={index}>
        <td>{date(row.date)}</td><td>{row.service}</td><td>{row.region}</td>
        {'requests' in row ? <>
          <td>{number(row.requests)}</td><td>{number(row.errors)}</td>
          <td>{row.p95_ms ?? 'null'}</td><td>{row.cost_usd.toFixed(2)}</td>
        </> : <td colSpan={4}>No source record</td>}
        <td>{handling[reason]}</td>
      </tr>)}</tbody>
    </table></div>
  </details>
}

export default function Page() {
  const [service, setService] = useState('')
  const [data, setData] = useState<Report | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const query = service ? '?service=' + encodeURIComponent(service) : ''
        const response = await fetch('/api/usage' + query, { signal })
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Request failed')
        if (!signal.aborted) setData(body)
      } catch (err) {
        if (!signal.aborted) setError(err instanceof Error ? err.message : 'Request failed')
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    load()
    return () => controller.abort()
  }, [service])

  return <main>
    <header>
      <div><h1><i><Icon name="pulse" /></i>Service health</h1>
        {data && <p>{date(data.date)} <span>Baseline {date(data.start)} – {date(data.end)}</span></p>}
      </div>
      <label>Service <select value={service} onChange={event => {
        setLoading(true)
        setError('')
        setService(event.target.value)
      }}>
        <option value="">All services</option>
        {data?.services.map(name => <option key={name}>{name}</option>)}
      </select></label>
    </header>
    {loading ? <p role="status">Loading service data…</p> :
      error ? <p role="alert">Could not load service data. {error} Reload the page to retry.</p> :
      data && <>
        <Banner data={data} />
        <Cards data={data} />
        <Breakdown data={data} />
        <Quality quality={data.quality} />
      </>}
  </main>
}
