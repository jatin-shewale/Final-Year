import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, BriefcaseBusiness, Clock3, Globe2, Mail, MapPin, Phone, PhoneCall, RefreshCw, Search, Sparkles, Star, Target, UserRound } from 'lucide-react'
import { Badge, Button, EmptyState, GlassCard, LoadingState, useToast } from '../components/ui'
import { PageHeader } from '../components/shared/PageHeader'
import { businessDiscoveryService, type BusinessLead, type BusinessProfile, type BusinessResearch, type CompetitorAnalysis, type ScoreFactor } from '../services/businessDiscovery'
import { classifyApiError, type ApiFailure } from '../utils/apiErrors'
import { Priority, Score, WebsiteLink } from './BusinessLeadViews'

type DetailsState = 'loading' | 'success' | 'connection-required' | 'network-error' | 'server-error'
type DetailsTab = 'overview' | 'research' | 'competitors' | 'score' | 'activity'

const tabs: { id: DetailsTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'research', label: 'Research' },
  { id: 'competitors', label: 'Competitors' },
  { id: 'score', label: 'Lead Score' },
  { id: 'activity', label: 'Activity' },
]

export function StoredLeadDetailsPage() {
  const { leadId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const source = searchParams.get('source') || 'google'
  const [state, setState] = useState<DetailsState>(businessDiscoveryService.isConfigured ? 'loading' : 'connection-required')
  const [retry, setRetry] = useState(0)
  const [lead, setLead] = useState<BusinessLead | null>(null)
  const [profile, setProfile] = useState<BusinessProfile | null>(null)
  const [error, setError] = useState<ApiFailure | null>(null)
  const [tab, setTab] = useState<DetailsTab>('overview')
  const [researchResult, setResearchResult] = useState<BusinessResearch | null>(null)
  const [researchError, setResearchError] = useState('')
  const [researching, setResearching] = useState(false)
  const [competitors, setCompetitors] = useState<CompetitorAnalysis | null>(null)
  const [competitorsLoading, setCompetitorsLoading] = useState(false)
  const [competitorsError, setCompetitorsError] = useState('')
  const toast = useToast()

  useEffect(() => {
    let active = true
    if (!businessDiscoveryService.isConfigured) { setState('connection-required'); return () => { active = false } }
    setState('loading')
    setError(null)
    void businessDiscoveryService.details(leadId, source).then(result => {
      if (active) { setLead(result.lead); setProfile(result.profile); setState('success') }
    }).catch(cause => {
      if (active) { const failure = classifyApiError(cause); setError(failure); setState(failure.kind) }
    })
    return () => { active = false }
  }, [leadId, source, retry])

  async function runResearch() {
    if (!leadId || researching) return
    setTab('research')
    setResearching(true)
    setResearchError('')
    try {
      const result = await businessDiscoveryService.research(leadId)
      setResearchResult(result)
      toast.push({ title: 'Business research complete', description: `Research for ${lead?.name ?? 'this lead'} is ready.`, tone: 'success' })
    } catch (cause) {
      setResearchError(classifyApiError(cause).message)
      toast.push({ title: 'Business research failed', description: classifyApiError(cause).message, tone: 'error' })
    } finally { setResearching(false) }
  }

  async function loadCompetitors(refresh = false) {
    if (!leadId || competitorsLoading) return
    setCompetitorsLoading(true)
    setCompetitorsError('')
    try {
      setCompetitors(await businessDiscoveryService.competitors(leadId, refresh))
    } catch (cause) {
      setCompetitorsError(classifyApiError(cause).message)
    } finally { setCompetitorsLoading(false) }
  }

  useEffect(() => {
    if (tab === 'competitors' && !competitors && !competitorsLoading && !competitorsError) {
      void loadCompetitors()
    }
  }, [tab, competitors, competitorsLoading, competitorsError])

  if (state === 'loading') return <StoredLeadSkeleton />
  if (state !== 'success' || !lead) return <div className="stored-detail-page"><Link to="/leads" className="back-to-leads"><ArrowLeft size={15} /> Back to leads</Link><GlassCard className="business-state-card"><EmptyState icon={state === 'connection-required' ? Globe2 : Search} title={state === 'connection-required' ? 'Connect the discovery API' : 'Lead details unavailable'} description={state === 'connection-required' ? 'Set a trusted discovery API/BFF before loading stored business details.' : error?.message ?? 'This business could not be loaded.'} action={state !== 'connection-required' ? <Button variant="secondary" onClick={() => setRetry(value => value + 1)}>Try again</Button> : undefined} /></GlassCard></div>

  return <div className="stored-detail-page">
    <Link to="/leads" className="back-to-leads"><ArrowLeft size={15} /> Back to leads</Link>
    <PageHeader eyebrow={`${lead.source || 'SOURCE UNKNOWN'} · BUSINESS RECORD`} title={lead.name} description={lead.category || 'Category not returned by backend.'} actions={<div className="stored-detail-header-badges"><Priority value={lead.priority} />{lead.qualification_status && <Badge>{lead.qualification_status}</Badge>}<Button variant="secondary" loading={researching} disabled={researching} onClick={() => void runResearch()}><Sparkles size={14}/>{researching ? 'Researching…' : 'Run research'}</Button><Link className="button button-secondary" to={`/outreach?lead_id=${encodeURIComponent(lead.external_place_id || leadId)}`}><Mail size={14}/>Email</Link><Link className="button button-primary" to={`/calls?lead_id=${encodeURIComponent(lead.external_place_id || leadId)}`}><PhoneCall size={14}/>Call</Link></div>} />
    <nav className="stored-detail-tabs" role="tablist" aria-label="Lead details sections">{tabs.map(item => <button key={item.id} role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.label}</button>)}</nav>
    {tab === 'overview' && <Overview lead={lead} profile={profile} />}
    {tab === 'research' && <Research lead={lead} profile={profile} result={researchResult} error={researchError} researching={researching} onRun={() => void runResearch()} />}
    {tab === 'competitors' && <Competitors result={competitors} error={competitorsError} loading={competitorsLoading} onRefresh={() => void loadCompetitors(true)} />}
    {tab === 'score' && <ScoreDetails lead={lead} />}
    {tab === 'activity' && <FutureSection title="Lead activity is not available" description="The backend does not expose a lead activity timeline or created/updated timestamps." />}
  </div>
}

function Overview({ lead, profile }: { lead: BusinessLead; profile: BusinessProfile | null }) {
  const emails = Array.from(new Set([lead.email, ...lead.contact_emails, profile?.email].filter((value): value is string => Boolean(value)))).slice(0, 3)
  const phones = Array.from(new Set([lead.phone, profile?.phone].filter((value): value is string => Boolean(value)))).slice(0, 3)
  const socialLinks = Object.entries(profile?.social_links ?? lead.social_links).filter(([, value]) => isWebUrl(value))
  return <div className="stored-detail-grid">
    <div className="stored-detail-main">
      <GlassCard className="stored-info-card"><CardHeading icon={<BriefcaseBusiness size={17} />} title="Business identity" /><div className="stored-info-grid"><Info label="Business name" value={lead.name} /><Info label="Category" value={lead.category} /><Info label="Address" value={lead.address} icon={<MapPin size={13} />} /><div className="stored-info-item"><span>Website</span><WebsiteLink value={lead.website} /></div><Info label="Website status" value={lead.website_status} /><Info label="Discovery source" value={lead.source} /></div>
        {lead.description && <div className="stored-description"><h3>Business description</h3><p>{lead.description}</p></div>}
      </GlassCard>
      <GlassCard className="stored-info-card"><CardHeading icon={<UserRound size={17} />} title="Available contact details" />
        {phones.length ? <div className="stored-contact-list">{phones.map(phone => <a key={phone} href={`tel:${phone}`}><Phone size={14} />{phone}</a>)}</div> : <p className="stored-muted">No phone number was returned.</p>}
        {emails.length ? <div className="stored-contact-list">{emails.map(email => <a key={email} href={`mailto:${email}`}><span>@</span>{email}</a>)}</div> : <p className="stored-muted">No email address was returned.</p>}
        {lead.contact_person && <Info label="Contact person" value={lead.contact_person} />}
      </GlassCard>
      <GlassCard className="stored-info-card"><CardHeading icon={<Globe2 size={17} />} title="Online presence" />{socialLinks.length ? <div className="stored-social-links">{socialLinks.map(([network, url]) => <a key={network} href={url} target="_blank" rel="noreferrer">{network}<ArrowUpRight size={13} /></a>)}</div> : <p className="stored-muted">No social links were returned.</p>}</GlassCard>
    </div>
    <aside className="stored-detail-aside"><GlassCard className="stored-score-card"><CardHeading icon={<Target size={17} />} title="Lead quality" /><div className="stored-quality-row"><span>Lead score</span><Score value={lead.lead_score} /></div><div className="stored-quality-row"><span>Priority</span><Priority value={lead.priority} /></div><div className="stored-quality-row"><span>Qualification</span><strong>{lead.qualification_status || 'Not returned'}</strong></div><div className="stored-quality-row"><span>Rating</span><strong>{lead.rating === null ? 'Not returned' : <><Star size={13} fill="currentColor" /> {lead.rating.toFixed(1)}</>}</strong></div></GlassCard>
      <GlassCard className="stored-score-card"><CardHeading icon={<Sparkles size={17} />} title="Processing status" /><div className="stored-quality-row"><span>Website research</span><strong>{lead.scrape_status || 'Not returned'}</strong></div><div className="stored-quality-row"><span>Contact extraction</span><strong>{lead.contact_extraction_status || 'Not returned'}</strong></div><div className="stored-quality-row"><span>Profile research</span><strong>{profile?.profile_extraction_status || 'No profile returned'}</strong></div></GlassCard>
    </aside>
  </div>
}

function Research({ lead, profile, result, error, researching, onRun }: { lead: BusinessLead; profile: BusinessProfile | null; result: BusinessResearch | null; error: string; researching: boolean; onRun: () => void }) {
  const services = Array.from(new Set([...(lead.services ?? []), ...(profile?.services ?? [])]))
  const products = profile?.products ?? []
  const targets = profile?.target_customers ?? []
  const researchStatus = profile?.profile_extraction_status || lead.scrape_status || lead.contact_extraction_status || 'not researched'
  const researchedAt = typeof lead.extraction_metadata?.researched_at === 'string' ? lead.extraction_metadata.researched_at : null
  return <div className="stored-research-grid">
    <GlassCard className="stored-info-card"><div className="stored-card-heading"><span><Search size={17}/></span><h2>Research summary</h2><Button variant="secondary" size="sm" disabled={researching} onClick={onRun}><Sparkles size={13}/>{researching ? 'Researching…' : 'Run business research'}</Button></div>{researching && <LoadingState label="Researching this business"/>}{error && <p className="inline-error" role="alert">{error}</p>}<p className="stored-research-copy">{result?.business_summary || profile?.about_info || profile?.description || lead.description || 'No business summary was returned.'}</p><div className="stored-research-meta"><Info label="Research status" value={researching ? 'running' : result ? 'complete' : researchStatus} /><Info label="Last researched" value={result?.researched_at ? new Date(result.researched_at).toLocaleString() : researchedAt} /><Info label="Extraction source" value={profile?.extraction_source} /><Info label="Profile status" value={profile?.profile_extraction_status} /><Info label="Contact page" value={lead.contact_page_url} /><Info label="About page" value={lead.about_page_url} /></div>{result && <div className="stored-research-output"><Info label="Target audience" value={result.target_audience}/><Info label="Ideal customer profile" value={result.ideal_customer_profile}/><Info label="Decision maker" value={result.decision_maker_identification}/><ListCard title="Sales opportunities" values={result.sales_opportunities}/><ListCard title="Pain points" values={result.pain_points}/><ListCard title="Products and services" values={result.products_services}/><ListCard title="Strengths" values={result.swot.strengths}/><ListCard title="Weaknesses" values={result.swot.weaknesses}/><ListCard title="Opportunities" values={result.swot.opportunities}/><ListCard title="Threats" values={result.swot.threats}/><ListCard title="Verified facts" values={result.provided_facts}/><ListCard title="Reasonable inferences" values={result.reasonable_inferences}/><ListCard title="Information still needed" values={result.missing_information}/></div>}</GlassCard>
    {result?.web_findings.length ? <ListCard title="Public web findings" values={result.web_findings} /> : null}
    {result?.research_sources.length ? <div className="stored-info-card"><CardHeading icon={<Search size={17} />} title="Research sources" /><ul className="research-source-list">{result.research_sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a></li>)}</ul></div> : null}
    <ListCard title="Services" values={services} />
    <ListCard title="Products" values={products} />
    <ListCard title="Target customers" values={targets} />
    <GlassCard className="stored-info-card"><CardHeading icon={<Clock3 size={17} />} title="Operating hours" /><p className="stored-muted">{displayObject(result?.operating_hours ?? lead.operating_hours ?? profile?.operating_hours) || 'Not returned by the backend.'}</p></GlassCard>
  </div>
}

function Competitors({ result, error, loading, onRefresh }: { result: CompetitorAnalysis | null; error: string; loading: boolean; onRefresh: () => void }) {
  return <div className="stored-research-grid">
    <GlassCard className="stored-info-card">
      <div className="stored-card-heading"><span><Search size={17}/></span><h2>Nearby competitors</h2><Button variant="secondary" size="sm" loading={loading} disabled={loading} onClick={onRefresh}><RefreshCw size={13}/>{loading ? 'Searching…' : 'Refresh search'}</Button></div>
      <p className="stored-research-copy">{result?.comparison_summary || 'Search Google Places for businesses in the same category and location.'}</p>
      {loading && <LoadingState label="Finding nearby competitors"/>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {result && <div className="stored-research-meta"><Info label="Search category" value={result.category}/><Info label="Search location" value={result.location}/><Info label="Maximum distance" value={result.radius_meters ? `${result.radius_meters / 1000} km` : null}/><Info label="Data source" value={result.source}/><Info label="Last searched" value={result.researched_at ? new Date(result.researched_at).toLocaleString() : null}/></div>}
      {result?.message && <p className="stored-muted">{result.message}</p>}
      {result?.competitors.map(item => <article className="stored-info-card competitor-card" key={`${item.name}-${item.address ?? ''}`}>
        <div className="stored-card-heading"><span><Target size={16}/></span><h2>{item.name}</h2></div>
        <div className={`competitor-rating${item.rating === null ? ' is-unrated' : ''}`} aria-label={item.rating === null ? 'No Google rating available' : `Google rating ${item.rating.toFixed(1)}${item.review_count !== null ? ` from ${item.review_count} reviews` : ''}`}>
          <span className="competitor-rating-star"><Star size={19} fill={item.rating === null ? 'none' : 'currentColor'} /></span>
          <span className="competitor-rating-score">{item.rating === null ? '—' : item.rating.toFixed(1)}</span>
          <span className="competitor-rating-label">Google rating</span>
          {item.review_count !== null && <span className="competitor-review-count">{item.review_count.toLocaleString()} reviews</span>}
          {item.rating === null && <span className="competitor-review-count">No rating available</span>}
        </div>
        {item.category && <Info label="Category" value={item.category}/>}
        {item.distance_meters !== null && <Info label="Distance" value={`${(item.distance_meters / 1000).toFixed(1)} km`}/>}
        {item.address && <Info label="Address" value={item.address} icon={<MapPin size={13}/>}/>}
        {item.website && <Info label="Website" value={item.website}/>}
        {item.source_url && <a className="stored-social-links" href={item.source_url} target="_blank" rel="noreferrer">View source <ArrowUpRight size={13}/></a>}
      </article>)}
      {result?.status === 'no_results' && <p className="stored-muted">No competitor listings were returned. You can refresh to search again.</p>}
    </GlassCard>
  </div>
}

function ScoreDetails({ lead }: { lead: BusinessLead }) {
  const breakdown = lead.score_breakdown ?? {}
  const dimensions = Object.entries(breakdown.dimensions ?? {})
  const factors = dimensions.flatMap(([dimensionName, dimension]) =>
    Object.entries(dimension.factors).map(([name, factor]) => ({ dimensionName, name, factor })),
  )
  const strengths = [...factors]
    .filter(({ factor }) => factor.earned_points > 0 && factor.maximum_points > 0)
    .sort((a, b) => (b.factor.earned_points / b.factor.maximum_points) - (a.factor.earned_points / a.factor.maximum_points) || b.factor.earned_points - a.factor.earned_points)
    .slice(0, 3)
  const gaps = [...factors]
    .filter(({ factor }) => factor.maximum_points > 0 && factor.earned_points < factor.maximum_points)
    .sort((a, b) => (a.factor.earned_points / a.factor.maximum_points) - (b.factor.earned_points / b.factor.maximum_points) || b.factor.maximum_points - a.factor.maximum_points)
    .slice(0, 3)
  return <div className="stored-score-stack">
    <GlassCard className="stored-info-card score-overview-card">
      <CardHeading icon={<Target size={17} />} title="Lead score" />
      <div className="score-overview-summary">
        <Score value={lead.lead_score} />
        <div className="score-overview-status">{lead.qualification_status && <Badge>{lead.qualification_status}</Badge>}<Priority value={lead.priority} /></div>
        <p>Evidence coverage: {Math.round(breakdown.evidence_coverage_percent ?? breakdown.assessable_points ?? 0)}% · {breakdown.assessable_points ?? 0}/{breakdown.maximum_points ?? 100} points assessed</p>
      </div>
      {dimensions.length ? <div className="score-insights-grid">
        <ScoreInsightList title="Strong signals" items={strengths} tone="positive" empty="No scored strengths were returned." />
        <ScoreInsightList title="Gaps to review" items={gaps} tone="attention" empty="No score gaps were returned." />
      </div> : <p className="stored-muted">This saved lead has no score breakdown. Run lead discovery again to refresh it.</p>}
    </GlassCard>
    {dimensions.length > 0 && <details className="score-category-details">
      <summary>Show category breakdown</summary>
      <div className="score-category-list">{dimensions.map(([name, dimension]) => {
        const ratio = dimension.assessable_points ? Math.min(100, Math.max(0, dimension.earned_points / dimension.assessable_points * 100)) : 0
        return <div className="score-category-row" key={name}>
          <div className="score-category-label"><strong>{formatScoreLabel(name)}</strong><span>{dimension.earned_points}/{dimension.assessable_points} pts</span></div>
          <div className="score-category-track" aria-label={`${Math.round(ratio)} percent`}><span style={{ width: `${ratio}%` }} /></div>
        </div>
      })}</div>
    </details>}
  </div>
}

function ScoreInsightList({ title, items, tone, empty }: {
  title: string
  items: { name: string; factor: ScoreFactor }[]
  tone: 'positive' | 'attention'
  empty: string
}) {
  return <section className={`score-insight-list ${tone}`}>
    <h3>{title}</h3>
    {items.length ? items.map(({ name, factor }) => {
      const detail = tone === 'positive'
        ? factor.evidence_used.map(item => conciseEvidence(item.value)).find(Boolean)
        : factor.missing_or_unavailable.map(conciseEvidence).find(Boolean) || 'More verified information could improve this factor.'
      return <div className="score-insight-item" key={name}>
        <div><strong>{formatScoreLabel(name)}</strong><span>{factor.earned_points}/{factor.maximum_points} pts</span></div>
        {detail && <p>{detail}</p>}
      </div>
    }) : <p className="stored-muted">{empty}</p>}
  </section>
}

function conciseEvidence(value: string) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized) return ''
  if (normalized.length <= 120) return normalized
  const useful = normalized.split(/;|\n|(?<=[.!?])\s+/)
    .map(part => part.trim())
    .filter(part => part.length >= 28 && !/@|https?:\/\/|copyright|all rights reserved|portfolio|contact us|home|help/i.test(part))
    .sort((a, b) => Math.abs(a.length - 90) - Math.abs(b.length - 90))[0]
  const excerpt = useful || normalized
  return `${excerpt.slice(0, 117).trimEnd()}…`
}

function formatScoreLabel(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase())
}

function ListCard({ title, values }: { title: string; values: string[] }) {
  return <GlassCard className="stored-info-card"><CardHeading icon={<Sparkles size={17} />} title={title} />{values.length ? <ul className="stored-value-list">{values.map(value => <li key={value}>{value}</li>)}</ul> : <p className="stored-muted">No {title.toLowerCase()} were returned.</p>}</GlassCard>
}

function FutureSection({ title, description }: { title: string; description: string }) {
  return <GlassCard className="stored-future-state"><EmptyState icon={Sparkles} title={title} description={description} /></GlassCard>
}

function CardHeading({ icon, title }: { icon: React.ReactNode; title: string }) {
  return <header className="stored-card-heading"><span>{icon}</span><h2>{title}</h2></header>
}

function Info({ label, value, icon }: { label: string; value: string | null | undefined; icon?: React.ReactNode }) {
  return <div className="stored-info-item"><span>{icon}{label}</span><strong>{value || 'Not returned'}</strong></div>
}

function isWebUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' } catch { return false }
}

function displayObject(value: string | Record<string, unknown> | null | undefined) {
  if (!value) return ''
  if (typeof value === 'string') return value
  return Object.entries(value).map(([key, item]) => `${key}: ${String(item)}`).join(' · ')
}

function StoredLeadSkeleton() {
  return <div className="stored-detail-page"><Link to="/leads" className="back-to-leads"><ArrowLeft size={15} /> Back to leads</Link><GlassCard className="stored-loading-card"><LoadingState label="Loading business record" /><div className="stored-skeleton-grid">{Array.from({ length: 5 }, (_, index) => <span key={index} className="skeleton" />)}</div></GlassCard></div>
}
