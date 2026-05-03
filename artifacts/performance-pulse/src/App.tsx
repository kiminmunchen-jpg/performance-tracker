import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import Papa from "papaparse";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import {
  Upload, Play, Plus, BarChart2, Brain, AlertTriangle, XCircle,
  Copy, Check, Filter, X, Zap, ArrowUpRight, ArrowDownRight, Minus,
  RefreshCw, Database, Link, Mail, ChevronDown, ChevronUp, ArrowRight, Download, Settings2,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Row {
  id: string; date: string; market: string; campaign: string;
  impressions: number; clicks: number; cost: number;
  conversions: number; revenue: number; profit: number;
  device: string; destination: string; supplier: string; funnelStep: string;
}

interface KPIs {
  impressions: number; clicks: number; cost: number;
  conversions: number; revenue: number; profit: number;
  ctr: number | null; cpc: number | null; cvr: number | null;
  cpa: number | null; roas: number | null;
  profitMargin: number | null; profitPerConv: number | null;
}

interface SegmentRow extends KPIs {
  market: string; campaign: string; device: string;
  pulseScore: number; status: PulseStatus;
}

interface Pattern { type: "critical" | "warn" | "opportunity" | "strong"; text: string; }

interface AppSettings { currency: "EUR" | "USD" | "GBP"; summaryType: "manager" | "specialist"; theme: "dark" | "light"; }

interface DataSourceMeta {
  name: string;
  fileName: string;
  rowCount: number;
  dateMin: string;
  dateMax: string;
  markets: string[];
  lastUpdated: Date;
}

type PulseStatus = "Strong" | "Good" | "Warning" | "Critical";

// ─── Demo Data ────────────────────────────────────────────────────────────────

const DEMO_DATA: Row[] = [
  { id:"1",  date:"2024-01-01", market:"SE", campaign:"Brand Search",       impressions:45000, clicks:2700, cost:1350,  conversions:162, revenue:8100,  profit:6750,  device:"Desktop", destination:"Homepage",      supplier:"Google", funnelStep:"Search Results" },
  { id:"2",  date:"2024-01-01", market:"SE", campaign:"Brand Search",       impressions:22000, clicks:1100, cost:660,   conversions:66,  revenue:3300,  profit:2640,  device:"Mobile",  destination:"Homepage",      supplier:"Google", funnelStep:"Search Results" },
  { id:"3",  date:"2024-01-02", market:"DK", campaign:"Generic Keywords",   impressions:80000, clicks:6400, cost:3840,  conversions:64,  revenue:3200,  profit:-640,  device:"Desktop", destination:"Search Results", supplier:"Google", funnelStep:"Options"        },
  { id:"4",  date:"2024-01-02", market:"DK", campaign:"Generic Keywords",   impressions:50000, clicks:4000, cost:2400,  conversions:40,  revenue:2000,  profit:-400,  device:"Mobile",  destination:"Search Results", supplier:"Google", funnelStep:"Options"        },
  { id:"5",  date:"2024-01-03", market:"NO", campaign:"Retargeting",        impressions:8000,  clicks:240,  cost:480,   conversions:38,  revenue:3800,  profit:3320,  device:"Desktop", destination:"Checkout",      supplier:"Meta",   funnelStep:"Checkout"       },
  { id:"6",  date:"2024-01-03", market:"NO", campaign:"Retargeting",        impressions:5000,  clicks:150,  cost:300,   conversions:24,  revenue:2400,  profit:2100,  device:"Mobile",  destination:"Checkout",      supplier:"Meta",   funnelStep:"Checkout"       },
  { id:"7",  date:"2024-01-04", market:"DE", campaign:"Competitor Bidding", impressions:35000, clicks:700,  cost:2800,  conversions:14,  revenue:1400,  profit:-1400, device:"Desktop", destination:"Options",       supplier:"Google", funnelStep:"Options"        },
  { id:"8",  date:"2024-01-04", market:"DE", campaign:"Competitor Bidding", impressions:28000, clicks:560,  cost:2240,  conversions:11,  revenue:1100,  profit:-1140, device:"Mobile",  destination:"Options",       supplier:"Google", funnelStep:"Options"        },
  { id:"9",  date:"2024-01-05", market:"UK", campaign:"Upsell Campaign",    impressions:12000, clicks:480,  cost:960,   conversions:72,  revenue:7200,  profit:6240,  device:"Desktop", destination:"Upgrade",       supplier:"Google", funnelStep:"Upgrade"        },
  { id:"10", date:"2024-01-05", market:"UK", campaign:"Upsell Campaign",    impressions:9000,  clicks:360,  cost:720,   conversions:54,  revenue:5400,  profit:4680,  device:"Mobile",  destination:"Upgrade",       supplier:"Google", funnelStep:"Upgrade"        },
  { id:"11", date:"2024-01-06", market:"SE", campaign:"Brand Search",       impressions:48000, clicks:2880, cost:1440,  conversions:173, revenue:8650,  profit:7210,  device:"Desktop", destination:"Homepage",      supplier:"Google", funnelStep:"Search Results" },
  { id:"12", date:"2024-01-06", market:"DK", campaign:"Generic Keywords",   impressions:82000, clicks:6560, cost:3936,  conversions:66,  revenue:3300,  profit:-636,  device:"Desktop", destination:"Search Results", supplier:"Google", funnelStep:"Options"        },
  { id:"13", date:"2024-01-07", market:"NO", campaign:"Retargeting",        impressions:8200,  clicks:246,  cost:492,   conversions:39,  revenue:3900,  profit:3408,  device:"Desktop", destination:"Checkout",      supplier:"Meta",   funnelStep:"Checkout"       },
  { id:"14", date:"2024-01-07", market:"UK", campaign:"Upsell Campaign",    impressions:13000, clicks:520,  cost:1040,  conversions:78,  revenue:7800,  profit:6760,  device:"Desktop", destination:"Upgrade",       supplier:"Google", funnelStep:"Upgrade"        },
  { id:"15", date:"2024-01-08", market:"DE", campaign:"Competitor Bidding", impressions:36000, clicks:720,  cost:2880,  conversions:14,  revenue:1400,  profit:-1480, device:"Desktop", destination:"Options",       supplier:"Google", funnelStep:"Options"        },
];

function buildMeta(rows: Row[], fileName: string, sourceName: string): DataSourceMeta {
  const dates = rows.map(r => r.date).filter(Boolean).sort();
  const markets = [...new Set(rows.map(r => r.market))].filter(Boolean);
  return {
    name: sourceName, fileName,
    rowCount: rows.length,
    dateMin: dates[0] ?? "",
    dateMax: dates[dates.length - 1] ?? "",
    markets,
    lastUpdated: new Date(),
  };
}

// ─── Connector Definitions ────────────────────────────────────────────────────

interface CredentialField {
  key: string;
  label: string;
  placeholder: string;
  type: "text" | "password" | "url";
  required: boolean;
  hint?: string;
}

interface ConnectedSource {
  connectorId: string;
  credentials: Record<string, string>;
  connectedAt: Date;
  status: "connected" | "syncing" | "error";
  errorMsg?: string;
}

interface Connector {
  id: string;
  name: string;
  abbr: string;
  color: string;
  desc: string;
  active: boolean;
  pulls?: string;
  requires?: string;
  fields?: CredentialField[];
}

const CONNECTORS: Connector[] = [
  { id:"csv",   name:"CSV Upload",  abbr:"CSV", color:"#4ADE80", desc:"Upload any CSV export from your ad platform",  active:true },
  { id:"excel", name:"Excel / XLSX",abbr:"XLS", color:"#4ADE80", desc:"Upload Excel reports directly",                active:true },
  { id:"manual",name:"Manual Entry",abbr:"MAN", color:"#4ADE80", desc:"Enter campaign data row by row",               active:true },
  {
    id:"google-ads", name:"Google Ads", abbr:"G", color:"#C8A050",
    desc:"Pull campaign, ad group and keyword data automatically",
    active:false,
    pulls:"Impressions, clicks, cost, conversions, revenue, quality score",
    requires:"OAuth login · Google account",
    fields:[
      { key:"developerToken", label:"Developer Token",    placeholder:"XXXXXXXXXX",       type:"password", required:true,  hint:"Tools & Settings → API Center in your Google Ads account" },
      { key:"accessToken",    label:"OAuth Access Token", placeholder:"ya29.XXXXXXXXXX",  type:"password", required:true,  hint:"Generate at developers.google.com/oauthplayground" },
      { key:"customerId",     label:"Customer ID",        placeholder:"123-456-7890",      type:"text",     required:true,  hint:"10-digit ID shown at top of Google Ads UI" },
    ],
  },
  {
    id:"meta", name:"Meta Ads", abbr:"M", color:"#4A9EFF",
    desc:"Connect Facebook and Instagram campaign data",
    active:false,
    pulls:"Impressions, clicks, spend, conversions, ROAS, frequency",
    requires:"OAuth login · Business Manager access",
    fields:[
      { key:"accessToken",  label:"System User Access Token", placeholder:"EAAA…",         type:"password", required:true,  hint:"Meta Business Manager → System Users → Generate Token" },
      { key:"adAccountId",  label:"Ad Account ID",            placeholder:"act_123456789",  type:"text",     required:true,  hint:"Format: act_XXXXXXXXX (found in Business Manager)" },
    ],
  },
  {
    id:"ga4", name:"Google Analytics 4", abbr:"GA4", color:"#F59E0B",
    desc:"Import funnel and conversion data from GA4",
    active:false,
    pulls:"Sessions, conversions, CVR, funnel steps, device split",
    requires:"OAuth login · GA4 property ID",
    fields:[
      { key:"accessToken",  label:"OAuth Access Token", placeholder:"ya29.XXXXXXXXXX", type:"password", required:true,  hint:"Generate at developers.google.com/oauthplayground → GA4 scope" },
      { key:"propertyId",   label:"GA4 Property ID",    placeholder:"123456789",       type:"text",     required:true,  hint:"Admin → Property Settings → Property ID" },
    ],
  },
  {
    id:"msft", name:"Microsoft Advertising", abbr:"MS", color:"#6B6980",
    desc:"Bing Ads campaign performance data",
    active:false,
    pulls:"Impressions, clicks, cost, conversions, search impression share",
    requires:"OAuth login · Microsoft Advertising account",
    fields:[
      { key:"accessToken",  label:"OAuth Access Token", placeholder:"EwAAA…",    type:"password", required:true,  hint:"OAuth flow at ads.microsoft.com/api → get access_token" },
      { key:"customerId",   label:"Customer ID",        placeholder:"12345678",   type:"text",     required:true,  hint:"Found in the top-right of Microsoft Advertising UI" },
      { key:"accountId",    label:"Account ID",         placeholder:"87654321",   type:"text",     required:false, hint:"Optional — leave blank to use all accounts under Customer ID" },
    ],
  },
  {
    id:"kayak", name:"Kayak / Metasearch", abbr:"KY", color:"#C8A050",
    desc:"Connect metasearch channel performance directly",
    active:false,
    pulls:"Clicks, CPCs, bookings, revenue, market share by route",
    requires:"API key · Partner account ID",
    fields:[
      { key:"apiKey",     label:"Partner API Key",    placeholder:"XXXXXXXXXXXXXXXX", type:"password", required:true,  hint:"Provided by your Kayak partner account manager" },
      { key:"partnerId",  label:"Partner Account ID", placeholder:"partner-xxxx",     type:"text",     required:true,  hint:"Your Kayak partner identifier" },
    ],
  },
  {
    id:"skyscanner", name:"Skyscanner API", abbr:"SS", color:"#4A9EFF",
    desc:"Skyscanner partner performance data",
    active:false,
    pulls:"Impressions, clicks, bookings, revenue, route-level CVR",
    requires:"API key · Skyscanner partner credentials",
    fields:[
      { key:"apiKey",     label:"API Key",    placeholder:"sk_XXXXXXXXXXXXXXXX", type:"password", required:true,  hint:"Provided by Skyscanner partner team" },
      { key:"partnerId",  label:"Partner ID", placeholder:"partner-xxxx",        type:"text",     required:true,  hint:"Your Skyscanner partner identifier" },
    ],
  },
  {
    id:"hubspot", name:"HubSpot CRM", abbr:"HS", color:"#F59E0B",
    desc:"Pull lead and pipeline data to enrich campaign analysis",
    active:false,
    pulls:"Leads, MQLs, SQLs, pipeline value, close rate by campaign",
    requires:"Private App token · HubSpot account",
    fields:[
      { key:"accessToken", label:"Private App Token", placeholder:"pat-na1-XXXXXXXX…", type:"password", required:true, hint:"Settings → Integrations → Private Apps → Create → copy token" },
    ],
  },
  {
    id:"custom", name:"Custom API", abbr:"API", color:"#6B6980",
    desc:"Map any JSON API response to the Performance Pulse data structure",
    active:false,
    pulls:"Any fields mapped to: impressions, clicks, cost, conversions, revenue",
    requires:"API endpoint URL · auth token · field mapping config",
    fields:[
      { key:"endpoint",    label:"Endpoint URL",   placeholder:"https://api.example.com/campaigns", type:"url",      required:true,  hint:"Must return a JSON array or { data: [...] } object" },
      { key:"authToken",   label:"Auth Token",     placeholder:"Bearer token or API key",           type:"password", required:false, hint:"Leave blank if the endpoint is public" },
      { key:"authHeader",  label:"Auth Header",    placeholder:"Authorization",                     type:"text",     required:false, hint:"Header name to send the token in (default: Authorization)" },
    ],
  },
];

// ─── Column Mapping ───────────────────────────────────────────────────────────

function normalizeKey(k: string): string { return k.toLowerCase().trim().replace(/\s+/g, ""); }

const COLUMN_MAP: Record<string, keyof Row> = {
  cost:"cost", spend:"cost", adspend:"cost",
  conversions:"conversions", bookings:"conversions", sales:"conversions",
  revenue:"revenue", turnover:"revenue",
  campaign:"campaign", campaignname:"campaign",
  market:"market", country:"market", sourcemarket:"market",
  impressions:"impressions", views:"impressions",
  clicks:"clicks", visits:"clicks",
  device:"device", platform:"device",
  funnelstep:"funnelStep", step:"funnelStep",
  date:"date", id:"id", profit:"profit",
  destination:"destination", supplier:"supplier",
};

function parseRow(raw: Record<string, string>, idx: number): Row {
  const mapped: Partial<Record<keyof Row, string>> = {};
  for (const [k, v] of Object.entries(raw)) {
    const target = COLUMN_MAP[normalizeKey(k)];
    if (target) mapped[target] = v;
  }
  const n = (k: keyof Row) => { const v = parseFloat(String(mapped[k] ?? "0")); return isNaN(v) ? 0 : v; };
  const revenue = n("revenue"); const cost = n("cost");
  return {
    id: String(mapped.id ?? idx + 1), date: String(mapped.date ?? "2024-01-01"),
    market: String(mapped.market ?? "Unknown"), campaign: String(mapped.campaign ?? "Unknown"),
    impressions: n("impressions"), clicks: n("clicks"), cost, conversions: n("conversions"),
    revenue, profit: mapped.profit !== undefined ? n("profit") : revenue - cost,
    device: String(mapped.device ?? "Desktop"), destination: String(mapped.destination ?? ""),
    supplier: String(mapped.supplier ?? ""), funnelStep: String(mapped.funnelStep ?? ""),
  };
}

// ─── KPI Engine ───────────────────────────────────────────────────────────────

function calcKPIs(rows: Row[]): KPIs {
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  const clicks      = rows.reduce((s, r) => s + r.clicks, 0);
  const cost        = rows.reduce((s, r) => s + r.cost, 0);
  const conversions = rows.reduce((s, r) => s + r.conversions, 0);
  const revenue     = rows.reduce((s, r) => s + r.revenue, 0);
  const profit      = rows.reduce((s, r) => s + r.profit, 0);
  return {
    impressions, clicks, cost, conversions, revenue, profit,
    ctr: impressions > 0 ? clicks / impressions : null,
    cpc: clicks > 0 ? cost / clicks : null,
    cvr: clicks > 0 ? conversions / clicks : null,
    cpa: conversions > 0 ? cost / conversions : null,
    roas: cost > 0 ? revenue / cost : null,
    profitMargin: revenue > 0 ? profit / revenue : null,
    profitPerConv: conversions > 0 ? profit / conversions : null,
  };
}

// ─── Pulse Score ──────────────────────────────────────────────────────────────

function calcPulseScore(kpis: KPIs, avgCPC: number, avgCPA: number): number {
  let score = 50;
  const cvr = kpis.cvr ?? 0; const roas = kpis.roas ?? 0;
  const cpc = kpis.cpc ?? 0; const cpa = kpis.cpa ?? 0;
  if (cvr > 0.04) score += 15; else if (cvr >= 0.02) score += 8;
  if (roas > 4) score += 15;   else if (roas >= 2) score += 8;
  if (kpis.profit > 0) score += 15;
  if ((kpis.profitMargin ?? 0) > 0.2) score += 10;
  if (avgCPC > 0 && cpc < avgCPC) score += 5;
  if (cvr < 0.01 && kpis.clicks > 0) score -= 15;
  if (roas < 1 && kpis.cost > 0) score -= 15;
  if (kpis.profit < 0) score -= 20;
  if (avgCPA > 0 && cpa > avgCPA * 1.5) score -= 10;
  if (kpis.clicks > 100 && kpis.conversions / kpis.clicks < 0.01) score -= 10;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function pulseStatus(score: number): PulseStatus {
  if (score >= 80) return "Strong";
  if (score >= 60) return "Good";
  if (score >= 40) return "Warning";
  return "Critical";
}

// ─── Pattern Detection ────────────────────────────────────────────────────────

function detectPatterns(kpis: KPIs): Pattern[] {
  const pats: Pattern[] = [];
  const cvr = kpis.cvr ?? 0; const roas = kpis.roas ?? 0;
  const p = (n: number) => (n * 100).toFixed(1) + "%";
  const f = (n: number) => n.toFixed(2);
  if (kpis.clicks > 200 && cvr < 0.02)
    pats.push({ type:"warn", text:`High clicks (${kpis.clicks.toLocaleString()}) with CVR at ${p(cvr)} — traffic is coming in but not converting efficiently.` });
  if (kpis.clicks < 300 && cvr > 0.08 && kpis.conversions > 0)
    pats.push({ type:"opportunity", text:`Only ${kpis.clicks.toLocaleString()} clicks but CVR is ${p(cvr)} — limited traffic with high-value signal. Scaling opportunity.` });
  if (kpis.conversions > 0 && kpis.profit < 0)
    pats.push({ type:"critical", text:`Campaign converts (${kpis.conversions} conversions, CPA ${f(kpis.cpa ?? 0)}) but economics are weak — profit is negative at ${f(kpis.profit)}.` });
  if (roas > 3.5 && kpis.clicks < 400)
    pats.push({ type:"opportunity", text:`ROAS at ${f(roas)}x on only ${kpis.clicks.toLocaleString()} clicks — strong efficiency on limited volume. Consider scaling carefully.` });
  if (kpis.cost > 2000 && roas < 1.5 && kpis.cost > 0)
    pats.push({ type:"warn", text:`Spend at ${f(kpis.cost)} with ROAS at ${f(roas)}x — high spend with weak efficiency.` });
  if (roas > 3 && kpis.profit > 0 && (kpis.profitMargin ?? 0) > 0.3)
    pats.push({ type:"strong", text:`ROAS ${f(roas)}x, profit ${f(kpis.profit)}, margin ${p(kpis.profitMargin ?? 0)} — strong performer, candidate for controlled scaling.` });
  return pats;
}

// ─── Insight Engine ───────────────────────────────────────────────────────────
// Future: replace this block with a real API call to OpenAI/Claude/Gemini
// using the same calculatedKpis, segmentRows, and detectedPatterns objects

interface ABTest { test: string; where: string; hypothesis: string; }

interface InsightSections {
  alerts: string[]; executive: string; diagnosis: string;
  causes: string[]; actions: string[]; abTests: ABTest[]; risks: string[];
  hasAlerts: boolean;
}

function generateInsight(kpis: KPIs, segments: SegmentRow[], summaryType: "manager" | "specialist", funnelSteps: string[], sym: string, overallScore: number): InsightSections {
  const f  = (n: number | null, d = 0) => n !== null ? `${sym}${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })}` : "N/A";
  const fp = (n: number | null) => n !== null ? (n * 100).toFixed(1) + "%" : "N/A";
  const fx = (n: number | null) => n !== null ? n.toFixed(2) + "x" : "N/A";
  const fd = (n: number | null, d = 2) => n !== null ? n.toFixed(d) : "N/A";

  // Aggregate device rows → one row per market+campaign before analysis
  segments = aggregateSegments(segments, kpis.cpc ?? 0, kpis.cpa ?? 0);

  const critSegs = segments.filter(s => s.status === "Critical");
  const warnSegs = segments.filter(s => s.status === "Warning");
  const strongSegs = segments.filter(s => s.status === "Strong");
  // overallScore is passed in from computed — same value shown in the UI ring
  const overallStatus = pulseStatus(overallScore);
  const hasAlerts = critSegs.length > 0 || warnSegs.length > 0;
  const portfolioLoss = segments.filter(s => s.profit < 0).reduce((sum, s) => sum + s.profit, 0);
  const avgPortfolioCPA = kpis.cpa ?? 0;

  const alerts: string[] = [];
  if (critSegs.length > 0 && (overallStatus === "Strong" || overallStatus === "Good")) {
    alerts.push(`Overall portfolio scores ${overallStatus} at ${overallScore}, but ${critSegs.length} campaign${critSegs.length > 1 ? "s are" : " is"} Critical and require immediate attention before drawing conclusions about overall health.`);
  }
  for (const s of critSegs) {
    const label = `${s.market} / ${s.campaign}`;
    if (s.profit < 0 && (s.roas ?? 0) < 1) alerts.push(`${label} — ROAS ${fx(s.roas)} (below break-even 1.0x), CPA ${f(s.cpa, 0)}, loss of ${f(s.profit, 0)}.`);
    else if ((s.cvr ?? 0) < 0.01) alerts.push(`${label} — CVR ${fp(s.cvr)} (critically low), ${s.clicks.toLocaleString()} clicks with only ${s.conversions} conversions.`);
    else alerts.push(`${label} — Pulse Score ${s.pulseScore}/100, profit ${f(s.profit, 0)}, ROAS ${fx(s.roas)}.`);
  }
  for (const s of warnSegs) {
    const label = `${s.market} / ${s.campaign}`;
    alerts.push(`${label} — CVR ${fp(s.cvr)}, ROAS ${fx(s.roas)}, profit ${f(s.profit, 0)}. Monitoring required.`);
  }

  const abMap: Record<string, ABTest[]> = {
    Checkout: [
      { test: "Reassurance copy near primary CTA", where: "Checkout page — CTA area", hypothesis: "Adding 'Secure booking, cancel anytime' near the CTA will reduce abandonment caused by last-minute trust anxiety." },
      { test: "Shorter form — remove all optional fields", where: "Checkout form", hypothesis: "Fewer fields reduce friction; expect form completion rate to increase 10–20% among drop-off users." },
      { test: "Trust signals above the fold", where: "Checkout page — header area", hypothesis: "Showing reviews, security badge, and payment guarantee prominently will increase perceived safety and conversion rate." },
      { test: "Alternative payment method (Apple Pay / PayPal)", where: "Checkout — payment step", hypothesis: "Adding a one-tap payment option will convert users who abandon at the payment step due to card friction." },
    ],
    Options: [
      { test: "Benefit-led vs feature-led card headlines", where: "Options page — offer cards", hypothesis: "Rewriting headlines to outcomes ('Save 2 hours') instead of features will increase selection rate." },
      { test: "Social proof count on each option", where: "Options page — card body", hypothesis: "Showing 'Chosen by 3,400 travellers' per card will reduce indecision and increase option selection rate." },
      { test: "'Recommended' badge on best-value tier", where: "Options page — middle tier", hypothesis: "A visual anchor on the recommended option will increase its share of selections by reducing decision paralysis." },
      { test: "Inclusions vs exclusions clarity", where: "Options page — offer detail row", hypothesis: "Making differences immediately scannable will reduce comparison time and increase conversion from this step." },
    ],
    Upgrade: [
      { test: "Side-by-side value comparison table", where: "Upgrade page", hypothesis: "A clear comparison table reduces cognitive load and increases upgrade rate among undecided users." },
      { test: "Reduce upgrade tiers to 2 options", where: "Upgrade page — tier layout", hypothesis: "Fewer choices reduce decision paralysis; expect higher total upgrade rate with 2 options vs 4." },
      { test: "Price-difference framing vs absolute price", where: "Upgrade CTA", hypothesis: "'Only €12 more' converts better than showing the full upgrade price — test both framings." },
      { test: "Countdown for limited-time upgrade offer", where: "Upgrade offer block", hypothesis: "A visible countdown will increase same-session upgrade conversion by creating urgency." },
    ],
    "Search Results": [
      { test: "Front-load key benefit on listing card", where: "Search Results — listing cards", hypothesis: "Leading with headline benefit rather than price will increase click-through to detail pages." },
      { test: "Trust signals per listing card", where: "Search Results — card body", hypothesis: "Rating count and review snippet visible on each card will increase selection rate on top listings." },
      { test: "Default sort order: popularity vs price vs relevance", where: "Search Results — sort control", hypothesis: "Testing default sort will identify which ranking drives the highest CVR from this step." },
      { test: "Single CTA per card vs multiple actions", where: "Search Results — card actions", hypothesis: "One clear action per card will reduce confusion and increase primary CTA click rate." },
    ],
  };
  const weakFunnelSteps = [...new Set([...critSegs, ...warnSegs].map(s => {
    const rows_for_seg = DEMO_DATA.filter(r => r.market === s.market && r.campaign === s.campaign);
    return [...new Set(rows_for_seg.map(r => r.funnelStep))];
  }).flat())];
  const allFunnelSteps = weakFunnelSteps.length > 0 ? weakFunnelSteps : funnelSteps;
  const abTests: ABTest[] = allFunnelSteps.flatMap(step => abMap[step] ?? []).slice(0, 4);

  if (summaryType === "manager") {
    const lossText = portfolioLoss < 0 ? `${critSegs.length + warnSegs.length > 0 ? `${critSegs.length + warnSegs.length} campaign${critSegs.length + warnSegs.length > 1 ? "s are" : " is"} actively losing money. ` : ""}${portfolioLoss < 0 ? `Combined losses total ${f(portfolioLoss, 0)}, which needs to be resolved before increasing overall budget.` : ""}` : "";
    const bestSeg = strongSegs[0];
    const bestDesc = bestSeg ? `${bestSeg.market} ${bestSeg.campaign} is the strongest segment at ${fx(bestSeg.roas)} ROAS with ${f(bestSeg.profit, 0)} profit.` : "";
    const executive = [`Total spend of ${f(kpis.cost, 0)} is generating ${f(kpis.revenue, 0)} in revenue, with an overall ROAS of ${fx(kpis.roas)}.`, kpis.profit >= 0 ? `The portfolio is net profitable at ${f(kpis.profit, 0)}, driven by ${strongSegs.length} strong segment${strongSegs.length !== 1 ? "s" : ""}.` : `The portfolio is net loss-making at ${f(kpis.profit, 0)} — profitable segments are being offset by underperformers.`, lossText || bestDesc].filter(Boolean).join(" ");
    const diagnosis = critSegs.length > 0 ? `The primary issue is ${critSegs.length} Critical segment${critSegs.length > 1 ? "s" : ""} running below break-even. ${critSegs.map(s => `${s.market} ${s.campaign} is at ${fx(s.roas)} ROAS — every ${sym} spent is returning only ${fd((s.roas ?? 0), 2)} back`).join(". ")}.` : (kpis.cvr ?? 0) < 0.02 ? `The portfolio is converting at ${fp(kpis.cvr)} — below the minimum effective threshold of 2%. Traffic is being acquired but not turned into revenue efficiently.` : `Portfolio efficiency is ${overallStatus.toLowerCase()}. The main risk is whether current spend levels remain sustainable as volume scales.`;
    const causes = [critSegs.length > 0 ? `${critSegs.map(s => `${s.market} / ${s.campaign} (ROAS ${fx(s.roas)})`).join(", ")} ${critSegs.length === 1 ? "is" : "are"} running below 1.0x break-even — every ${sym}1 spent is returning less than ${sym}1, meaning these campaigns are structurally loss-making at current bids.` : kpis.profit < 0 ? `Portfolio is net loss-making — underperforming campaigns are consuming budget faster than profitable ones generate returns.` : `Profitable campaigns are healthy — the risk is efficiency drag from borderline segments inflating total cost.`, (kpis.cvr ?? 0) < 0.03 ? `Conversion rate of ${fp(kpis.cvr)} suggests the funnel is losing visitors before they complete — likely a relevance or trust issue mid-journey.` : `Conversion rate of ${fp(kpis.cvr)} is above minimum threshold, though there is room to improve towards 4%+.`, portfolioLoss < 0 ? `Loss-making segments are consuming budget that could be reallocated to segments with proven positive returns.` : `Budget distribution appears reasonable given current performance signals.`];
    const actions = [critSegs.length > 0 ? `Pause or apply hard CPA caps on: ${critSegs.map(s => `${s.market} ${s.campaign}`).join(", ")} — these are destroying value at current spend levels.` : null, portfolioLoss < 0 ? `Do not increase total budget until losses are resolved. The ${f(portfolioLoss, 0)} drag from underperformers will scale proportionally.` : null, strongSegs.length > 0 ? `Reallocate freed budget to strong segments — ${strongSegs.map(s => `${s.market} ${s.campaign}`).join(", ")} — where ROAS and profit are proven.` : null, warnSegs.length > 0 ? `Set 7-day review trigger for Warning segments (${warnSegs.map(s => `${s.market} ${s.campaign}`).join(", ")}). If no improvement, move to pause.` : null, `Review the overall bid strategy — where campaigns are loss-making, switch to target CPA or target ROAS automated bidding to set an economic floor.`].filter(Boolean) as string[];
    const risks = [portfolioLoss < 0 ? `Continued spend on loss-making segments (${f(portfolioLoss, 0)} current losses) will compound if budget increases are applied portfolio-wide.` : `Current profitability is fragile — any CPC increase of more than 15–20% could push ${warnSegs.length > 0 ? warnSegs.length + " Warning" : "borderline"} segments into loss.`, (kpis.roas ?? 0) < 2 ? `Portfolio ROAS at ${fx(kpis.roas)} is close to break-even — limited headroom before the overall portfolio becomes loss-making.` : `Maintaining ROAS above 2x requires holding CPCs stable. Monitor for competitor activity that could inflate bid prices.`, `Seasonality and competitor bid pressure can shift CVR and CPA rapidly — set automated alerts if CVR drops below ${fp((kpis.cvr ?? 0) * 0.8)} or CPA rises above ${f((kpis.cpa ?? 0) * 1.3, 0)}.`];
    return { alerts, executive, diagnosis, causes, actions, abTests, risks, hasAlerts };
  }

  const mostBrokenSeg = critSegs[0] ?? warnSegs[0];

  // Issue 3: Narrative executive summary — worst performer, broken KPI, consequence, action
  const executive = (() => {
    if (!mostBrokenSeg) {
      return `Portfolio is ${overallStatus.toLowerCase()} at ${overallScore}/100 — ROAS ${fx(kpis.roas)}, CVR ${fp(kpis.cvr)}, profit ${f(kpis.profit, 0)}. ${(kpis.roas ?? 0) > 3 ? `Strong returns across all campaigns; priority is scaling volume on proven segments without degrading CPA.` : `Efficiency is adequate but headroom is limited — defend current CPA while testing for CVR gains.`}`;
    }
    const s = mostBrokenSeg;
    const roasLine = `${s.market} / ${s.campaign} is the highest-priority issue — ROAS of ${fx(s.roas)} means every ${sym}1 spent returns only ${sym}${((s.roas ?? 0)).toFixed(2)}.`;
    const lossLine = s.profit < 0 ? ` Combined loss is ${f(s.profit, 0)}.` : ` Pulse Score is ${s.pulseScore}/100.`;
    const actionLine = (s.roas ?? 0) < 1
      ? ` This campaign should be paused immediately pending a full bid strategy and margin review.`
      : (s.cvr ?? 0) < 0.02
        ? ` Until CVR (currently ${fp(s.cvr)}) improves, increasing spend will compound losses.`
        : ` Left unaddressed, this will continue to drag down overall portfolio ROAS.`;
    return roasLine + lossLine + actionLine;
  })();

  const diagnosis = critSegs.length > 0
    ? `Primary pattern: ${critSegs.length > 1 ? "multiple campaigns with" : "single campaign with"} ROAS below 1.0x and negative profit. ${critSegs.map(s => `${s.market} / ${s.campaign}: ROAS ${fx(s.roas)}, CPA ${f(s.cpa, 0)}, CVR ${fp(s.cvr)}, clicks ${s.clicks.toLocaleString()}, conversions ${s.conversions}`).join("; ")}.`
    : (kpis.cvr ?? 0) < 0.02
      ? `Primary pattern: funnel leak below click-to-conversion. Portfolio CVR at ${fp(kpis.cvr)} — threshold for viable performance is 2%, optimal is 4%+. ${warnSegs.length > 0 ? `Warning campaigns dragging: ${warnSegs.map(s => `${s.market} / ${s.campaign} CVR ${fp(s.cvr)}`).join(", ")}.` : ""}`
      : `No critical KPI failures detected. Highest-risk metric: ${(kpis.roas ?? 0) < 2 ? `ROAS at ${fx(kpis.roas)} — below 2x efficiency threshold` : `CPA at ${f(kpis.cpa, 0)} — monitor for upward drift`}.`;

  // Issue 2: Segment-specific causes — diagnose ROAS vs break-even, CVR as root cause vs CPC-driven,
  // CPA vs revenue-per-conversion. Never mix portfolio averages into segment-level sentences.
  const causes: string[] = [];
  const diagSegs = [...critSegs, ...warnSegs].slice(0, 3);
  if (diagSegs.length > 0) {
    for (const s of diagSegs) {
      const revPerConv = s.conversions > 0 ? s.revenue / s.conversions : 0;
      const cvrIsRoot  = (s.cvr ?? 0) < 0.015;
      const cpaExceedsRev = revPerConv > 0 && (s.cpa ?? 0) > revPerConv;
      if ((s.roas ?? 0) < 1) {
        const rootCause = cvrIsRoot
          ? `CVR of ${fp(s.cvr)} is the root cause — ${s.clicks.toLocaleString()} clicks produced only ${s.conversions} conversions, driving CPA to ${f(s.cpa, 0)}`
          : cpaExceedsRev
            ? `CPA of ${f(s.cpa, 0)} exceeds revenue per conversion of ${f(revPerConv, 0)} — the margin cannot support this acquisition cost at current CPCs`
            : `CPC of ${f(s.cpc, 2)} is inflating CPA to ${f(s.cpa, 0)} against revenue per conversion of ${f(revPerConv, 0)}`;
        causes.push(`${s.market} / ${s.campaign}: ROAS ${fx(s.roas)} is below 1.0x break-even. ${rootCause}.`);
      } else {
        const revPerConvLine = revPerConv > 0 ? ` Revenue per conversion is ${f(revPerConv, 0)}.` : "";
        causes.push(`${s.market} / ${s.campaign}: ROAS ${fx(s.roas)}, CVR ${fp(s.cvr)}, CPA ${f(s.cpa, 0)} — below efficiency threshold.${revPerConvLine}`);
      }
    }
  } else {
    causes.push(`No ROAS failures at portfolio level — primary risk is efficiency drift from borderline campaigns.`);
    causes.push((kpis.cvr ?? 0) < 0.03
      ? `CVR at ${fp(kpis.cvr)} — check landing page relevance, form friction, and ad-to-page message match. A/B test required on funnel entry point.`
      : `CVR at ${fp(kpis.cvr)} — above minimum threshold. Optimise towards 4%+ via landing page iteration.`);
  }

  const actions = [
    critSegs.length > 0 ? `Pause ${critSegs.map(s => `${s.market} / ${s.campaign}`).join(" and ")} — ROAS is ${critSegs.map(s => fx(s.roas)).join("/")} against minimum 1.0x threshold. No amount of optimisation justifies continued spend at this loss rate.` : null,
    `Run device-level segmentation audit — check if ROAS and CVR gaps are concentrated in Mobile or Desktop to identify whether bid adjustments by device would recover efficiency.`,
    critSegs.length > 0 ? `Switch Critical campaigns from manual CPC to target ROAS (tROAS) bidding at 1.5x minimum before re-enabling — this sets an economic floor and prevents continued loss accumulation.` : `Test 20% budget uplift on ${strongSegs.length > 0 ? strongSegs.map(s => `${s.market} / ${s.campaign}`).join(", ") : "strongest campaigns"} — measure CPA drift over 7 days before full reallocation.`,
    `Isolate the ${mostBrokenSeg ? fp(mostBrokenSeg.cvr) + " CVR" : "lowest CVR"} campaign for a dedicated funnel audit — map every step from ad click to conversion and identify the highest drop-off point.`,
    `Set automated alerts: CPA > ${f((avgPortfolioCPA || 30) * 1.3, 0)}, ROAS < 1.5x, CVR < ${fp((kpis.cvr ?? 0.015) * 0.75)}. Check daily for the next 14 days during any bid strategy changes.`,
  ].filter(Boolean) as string[];

  const risks = [
    critSegs.length > 0
      ? `Critical campaigns (${critSegs.map(s => `${s.market} / ${s.campaign}`).join(", ")}) — if volume scales without fixing the economics, losses compound non-linearly.`
      : `ROAS at ${fx(kpis.roas)} — any CPC increase above 15% risks pushing borderline campaigns below break-even.`,
    `CVR of ${fp(kpis.cvr)} at portfolio level leaves limited headroom. If traffic quality degrades (broader targeting, new geos, lookalike fatigue), CVR will drop and CPA will spike simultaneously.`,
    `Monitor bid inflation — if competitors increase spend in ${critSegs.length > 0 ? critSegs.map(s => s.market).join("/") : "key markets"}, CPCs will rise and efficiency will deteriorate further. Set weekly CPC benchmarks by market.`,
  ];
  return { alerts, executive, diagnosis, causes, actions, abTests, risks, hasAlerts };
}

// ─── Segment Aggregator ───────────────────────────────────────────────────────
// Collapses device-split rows (Desktop + Mobile) into a single row per
// market+campaign combination before any analysis or prompt generation.
// This prevents the same campaign from appearing twice in diagnostics.

function aggregateSegments(segments: SegmentRow[], gCPC: number, gCPA: number): SegmentRow[] {
  const map = new Map<string, { impressions: number; clicks: number; cost: number; conversions: number; revenue: number; profit: number }>();
  for (const s of segments) {
    const key = `${s.market}||${s.campaign}`;
    const cur = map.get(key) ?? { impressions: 0, clicks: 0, cost: 0, conversions: 0, revenue: 0, profit: 0 };
    cur.impressions += s.impressions;
    cur.clicks      += s.clicks;
    cur.cost        += s.cost;
    cur.conversions += s.conversions;
    cur.revenue     += s.revenue;
    cur.profit      += s.profit;
    map.set(key, cur);
  }
  const result: SegmentRow[] = [];
  for (const [key, t] of map) {
    const [market, campaign] = key.split("||");
    const k: KPIs = {
      impressions: t.impressions, clicks: t.clicks, cost: t.cost,
      conversions: t.conversions, revenue: t.revenue, profit: t.profit,
      ctr:         t.impressions > 0 ? t.clicks      / t.impressions : null,
      cpc:         t.clicks      > 0 ? t.cost        / t.clicks      : null,
      cvr:         t.clicks      > 0 ? t.conversions / t.clicks      : null,
      cpa:         t.conversions > 0 ? t.cost        / t.conversions : null,
      roas:        t.cost        > 0 ? t.revenue     / t.cost        : null,
      profitMargin:t.revenue     > 0 ? t.profit      / t.revenue     : null,
      profitPerConv: t.conversions > 0 ? t.profit    / t.conversions : null,
    };
    const pulseScore = calcPulseScore(k, gCPC, gCPA);
    result.push({ ...k, market: market!, campaign: campaign!, device: "All", pulseScore, status: pulseStatus(pulseScore) });
  }
  return result;
}

// ─── AI Prompt Builder ────────────────────────────────────────────────────────
// Constructs the prompts sent to the real AI API.
// The simulated engine above is always kept as a fallback.

const SYSTEM_PROMPT = `You are a senior performance marketing analyst with deep expertise in paid search, CRO, and funnel optimisation. You diagnose campaign data and give direct, specific, actionable recommendations. You always reference actual numbers. You never give generic advice. You flag critical and underperforming segments first, even when the overall portfolio score looks healthy.`;

function buildInsightPrompt(
  kpis: KPIs,
  segments: SegmentRow[],
  patterns: Pattern[],
  excludedABTests: ABTest[],
  summaryType: "manager" | "specialist",
  sym: string,
  score: number,
): { systemPrompt: string; userPrompt: string } {
  const f  = (n: number | null, d = 0) => n !== null ? `${sym}${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })}` : "N/A";
  const fp = (n: number | null) => n !== null ? (n * 100).toFixed(1) + "%" : "N/A";
  const fx = (n: number | null) => n !== null ? n.toFixed(2) + "x" : "N/A";

  // Aggregate device rows before building the prompt — each market+campaign appears once
  const aggSegs    = aggregateSegments(segments, kpis.cpc ?? 0, kpis.cpa ?? 0);
  const sortedSegs = [...aggSegs].sort((a, b) => a.pulseScore - b.pulseScore);
  const markets    = [...new Set(aggSegs.map(s => s.market))];

  const segLines = sortedSegs.map(s =>
    `- ${s.market} / ${s.campaign}: Spend ${f(s.cost)}, CVR ${fp(s.cvr)}, ROAS ${fx(s.roas)}, Profit ${f(s.profit)}, Pulse ${s.pulseScore}/100, Status: ${s.status}`
  ).join("\n");

  const patLines = patterns.length > 0
    ? patterns.map(p => `- [${p.type.toUpperCase()}] ${p.text}`).join("\n")
    : "- No specific patterns detected";

  const summaryInstruction = summaryType === "manager"
    ? `Write as if briefing a Head of Marketing who has 3 minutes. No KPI acronyms unless explained. Focus on: financial risk, scaling decisions, what to do today. Use plain business language.`
    : `Write for a performance marketer who will act on this immediately. Include specific KPI values, what threshold they should be at, which segments to prioritise, and exactly what to test or change.`;

  const excludedTests = excludedABTests.length > 0
    ? excludedABTests.map(t => `- ${t.test}${t.where ? ` | ${t.where}` : ""}`).join("\n")
    : "- None";

  const userPrompt = [
    `PORTFOLIO OVERVIEW`,
    `- Total spend: ${f(kpis.cost)}, Revenue: ${f(kpis.revenue)}, Profit: ${f(kpis.profit)}`,
    `- ROAS: ${fx(kpis.roas)}, CVR: ${fp(kpis.cvr)}, CPA: ${f(kpis.cpa)}, CTR: ${fp(kpis.ctr)}`,
    `- Pulse Score: ${score}/100 (${pulseStatus(score)})`,
    `- Markets: ${markets.join(", ")} | Campaigns: ${aggSegs.length}`,
    ``,
    `SEGMENT BREAKDOWN (sorted by Pulse Score ascending — worst first)`,
    segLines,
    ``,
    `DETECTED PATTERNS`,
    patLines,
    ``,
    `SUMMARY TYPE: ${summaryType.toUpperCase()}`,
    summaryInstruction,
    ``,
    `OUTPUT FORMAT INSTRUCTION`,
    `Structure your response with these exact section headers on their own lines:`,
    ``,
    `ALERTS:`,
    `EXECUTIVE SUMMARY:`,
    `MAIN DIAGNOSIS:`,
    `LIKELY CAUSES:`,
    `RECOMMENDED ACTIONS:`,
    `SUGGESTED AB TESTS:`,
    `RISKS TO WATCH:`,
    ``,
    `Under each header write the content. Use bullet points starting with - for lists. Keep each section focused and practical.`,
    ``,
    `CRITICAL RULES:`,
    `1. LIKELY CAUSES: Diagnose WHY each failing campaign is failing using correct marketing logic. For campaigns where ROAS is below 1.0x: the revenue generated does not cover the cost spent — state it as "for every ${sym}1 spent, only ${sym}X is returned." For campaigns where CPA is high: ALWAYS calculate revenue per conversion = total campaign revenue / total campaign conversions. If CPA exceeds that figure, each conversion costs more than it returns — say so explicitly. If CPA is lower than revenue per conversion, the issue is margin or profit share, not revenue itself. NEVER say "revenue per conversion is below CPA" unless it is numerically true for that campaign. Express root cause as one of: (a) CPCs too high relative to conversion value, (b) CVR too low to justify current bids, (c) revenue per conversion does not support current CPA at this margin level, (d) traffic intent mismatch. Use only the actual numbers from the specific campaign. Never mix portfolio averages into campaign-level diagnoses.`,
    `2. EXECUTIVE SUMMARY: Write 2-3 sentences as a narrative — not a list of stats or a stat card. Name the single worst-performing campaign, state its most broken KPI, quantify the financial consequence (total loss or wasted spend in the currency shown), and state the consequence of inaction.`,
    `3. RECOMMENDED ACTIONS: Name each campaign exactly once. Data has already been aggregated by market + campaign — do not split by device.`,
    `4. SUGGESTED AB TESTS: Generate 4-6 specific A/B test suggestions directly connected to detected problems in the data. Rules: each test must reference a specific campaign, market, or funnel step — no generic tests. For low CVR: test landing page relevance, trust signals, mobile UX, checkout flow. For high CPA with acceptable CVR: test bid strategy, audience refinement, or dayparting. For ROAS below 1.0x: test increasing revenue per conversion (upsell, add-ons, higher-value destinations) or reducing CPC (quality score, match type). Tailor tests to the funnel step in the data (Checkout: payment friction / trust; Options: benefit framing / social proof; Upgrade: value comparison / fewer tiers; Search Results: offer card clarity / sort logic). Avoid repeating any prior tests listed below. Format EACH test on three separate lines exactly as:\nTEST: [what you are testing]\nWHERE: [campaign name, market, or funnel step]\nHYPOTHESIS: [if we do X, the metric will improve because Y]`,
    ``,
    `PREVIOUS A/B TESTS ALREADY USED — DO NOT REPEAT THESE IDEAS:`,
    excludedTests,
  ].join("\n");

  return { systemPrompt: SYSTEM_PROMPT, userPrompt };
}

// ─── AI Response Parser ───────────────────────────────────────────────────────

function parseAIResponse(text: string): InsightSections {
  // Canonical section keys mapped from every alias the model might emit
  const HEADER_MAP: [RegExp, string][] = [
    [/^alerts?/i,                    "ALERTS"],
    [/^executive(\s+summary)?/i,     "EXECUTIVE SUMMARY"],
    [/^main\s+diagnosis/i,           "MAIN DIAGNOSIS"],
    [/^diagnosis/i,                  "MAIN DIAGNOSIS"],
    [/^(likely\s+)?causes?/i,        "LIKELY CAUSES"],
    [/^root\s+causes?/i,             "LIKELY CAUSES"],
    [/^recommended\s+actions?/i,     "RECOMMENDED ACTIONS"],
    [/^recommendations?/i,           "RECOMMENDED ACTIONS"],
    [/^actions?/i,                   "RECOMMENDED ACTIONS"],
    [/^suggested\s+a\/?b\s+tests?/i, "SUGGESTED AB TESTS"],
    [/^a\/?b\s+tests?/i,             "SUGGESTED AB TESTS"],
    [/^risks?\s+to\s+watch/i,        "RISKS TO WATCH"],
    [/^risks?/i,                     "RISKS TO WATCH"],
  ];

  // Strip markdown noise so we can detect headers reliably
  const stripMarkdown = (s: string) =>
    s.trim()
      .replace(/^\*{1,3}/, "").replace(/\*{1,3}$/, "")   // **bold**
      .replace(/^_+/, "").replace(/_+$/, "")              // _italic_
      .replace(/^#+\s*/, "")                              // ## Heading
      .replace(/[:#\s]+$/, "")                            // trailing punctuation
      .trim();

  const sections: Record<string, string[]> = {};
  let current = "";

  for (const raw of text.split("\n")) {
    const candidate = stripMarkdown(raw);

    let matchedKey = "";
    for (const [re, key] of HEADER_MAP) {
      if (re.test(candidate)) { matchedKey = key; break; }
    }

    if (matchedKey) {
      current = matchedKey;
      if (!sections[current]) sections[current] = [];
      // Capture any inline content sitting after the colon on the header line
      const colonIdx = raw.indexOf(":");
      if (colonIdx !== -1) {
        const inline = raw.slice(colonIdx + 1).replace(/\*{1,3}/g, "").trim();
        if (inline) sections[current].push(inline);
      }
    } else if (current && raw.trim()) {
      sections[current].push(raw);
    }
  }

  // Extract items from a list section; fall back to every non-empty line if no bullets found
  const getBullets = (key: string): string[] => {
    const lines = (sections[key] ?? []).map(l =>
      l.trim().replace(/^\*{1,3}/, "").replace(/\*{1,3}$/, "").trim()
    ).filter(Boolean);
    const bullets = lines
      .filter(l => /^[-•*]|^\d+[.)]\s/.test(l))
      .map(l => l.replace(/^[-•*]|^\d+[.)]\s*/, "").trim())
      .filter(Boolean);
    return bullets.length > 0 ? bullets : lines;
  };

  // Join all lines into a single paragraph
  const getParagraph = (key: string): string =>
    (sections[key] ?? [])
      .map(l => l.trim().replace(/^\*{1,3}/, "").replace(/\*{1,3}$/, "").trim())
      .filter(Boolean)
      .join(" ")
      .trim();

  const rawAlerts = getBullets("ALERTS");
  const alertPara = getParagraph("ALERTS");
  const allAlerts = rawAlerts.length > 0 ? rawAlerts : alertPara ? [alertPara] : [];

  const executive = getParagraph("EXECUTIVE SUMMARY");
  const diagnosis = getParagraph("MAIN DIAGNOSIS");
  const causes    = getBullets("LIKELY CAUSES");
  const actions   = getBullets("RECOMMENDED ACTIONS");
  const risks     = getBullets("RISKS TO WATCH");

  // Safety net: if nothing was parsed (model ignored the format), put the raw text in
  // the executive summary so the user at least sees the AI response
  const nothingParsed = !executive && !diagnosis && causes.length === 0 && actions.length === 0 && risks.length === 0 && allAlerts.length === 0;
  const fallbackExecutive = nothingParsed ? text.trim().slice(0, 2000) : executive;

  // Parse structured TEST / WHERE / HYPOTHESIS blocks from the AI output
  const rawAbLines = sections["SUGGESTED AB TESTS"] ?? [];
  const parsedAbTests: ABTest[] = [];
  let curAb: Partial<ABTest> = {};
  for (const line of rawAbLines) {
    const s = line.trim().replace(/^\*{1,3}/, "").replace(/\*{1,3}$/, "").trim();
    if (/^TEST:\s*/i.test(s)) {
      if (curAb.test) parsedAbTests.push({ test: curAb.test, where: curAb.where ?? "", hypothesis: curAb.hypothesis ?? "" });
      curAb = { test: s.replace(/^TEST:\s*/i, "").trim() };
    } else if (/^WHERE:\s*/i.test(s)) {
      curAb.where = s.replace(/^WHERE:\s*/i, "").trim();
    } else if (/^HYPOTHESIS:\s*/i.test(s)) {
      curAb.hypothesis = s.replace(/^HYPOTHESIS:\s*/i, "").trim();
    } else if (curAb.hypothesis !== undefined && s) {
      curAb.hypothesis += " " + s; // continuation line
    }
  }
  if (curAb.test) parsedAbTests.push({ test: curAb.test, where: curAb.where ?? "", hypothesis: curAb.hypothesis ?? "" });
  // Fallback: if AI didn't use the structured format, wrap plain bullets
  const abTests: ABTest[] = parsedAbTests.length > 0
    ? parsedAbTests
    : getBullets("SUGGESTED AB TESTS").map(t => ({ test: t, where: "", hypothesis: "" }));

  return {
    alerts:    allAlerts,
    executive: fallbackExecutive,
    diagnosis,
    causes,
    actions,
    abTests,
    risks,
    hasAlerts: allAlerts.length > 0,
  };
}

// ─── Format Helpers ───────────────────────────────────────────────────────────

const CURRENCIES: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };
function fmt(n: number | null, sym = "€", d = 0): string {
  if (n === null || !isFinite(n)) return "N/A";
  return `${sym}${n.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}
function fmtPct(n: number | null): string { return n !== null ? (n * 100).toFixed(1) + "%" : "N/A"; }
function fmtX(n: number | null): string { return n !== null ? n.toFixed(2) + "x" : "N/A"; }
function fmtDate(d: Date): string { return d.toLocaleString("en-GB", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" }); }
function fmtShortDate(s: string): string { if (!s) return ""; const [y, m, d] = s.split("-"); return `${d} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][parseInt(m)-1]} ${y}`; }

// ─── Visual Components ────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: PulseStatus }) {
  const cls: Record<PulseStatus, string> = { Strong:"badge-strong", Good:"badge-good", Warning:"badge-warning", Critical:"badge-critical" };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium tracking-wide uppercase ${cls[status]}`}>{status}</span>;
}

function PulseRing({ score, size = 72 }: { score: number; size?: number }) {
  const st = pulseStatus(score);
  const color = st === "Strong" ? "#4ADE80" : st === "Good" ? "#4A9EFF" : st === "Warning" ? "#F59E0B" : "#EF4444";
  const r = 28; const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 64 64" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="4" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="4"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.6s ease" }} />
      </svg>
      <span className="absolute font-terminal text-sm font-bold" style={{ color }}>{score}</span>
    </div>
  );
}

function KpiCard({ label, value, sub, trend }: { label: string; value: string; sub?: string; trend?: "up" | "down" | "neutral" }) {
  return (
    <div className="rounded-lg p-4 border flex flex-col gap-1.5" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
      <span className="text-xs uppercase tracking-widest font-medium" style={{ color: "var(--muted-foreground)" }}>{label}</span>
      <span className="font-terminal text-2xl font-bold" style={{ color: "var(--foreground)" }}>{value}</span>
      {sub && (
        <span className="text-xs flex items-center gap-1"
          style={{ color: trend === "up" ? "#4ADE80" : trend === "down" ? "#EF4444" : "var(--muted-foreground)" }}>
          {trend === "up" && <ArrowUpRight className="w-3 h-3" />}
          {trend === "down" && <ArrowDownRight className="w-3 h-3" />}
          {trend === "neutral" && <Minus className="w-3 h-3" />}
          {sub}
        </span>
      )}
    </div>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: "#C8A050" }}>{children}</h3>;
}

function InsightCard({ title, children, alertStyle = false }: { title: string; children: React.ReactNode; alertStyle?: boolean }) {
  return (
    <div className="rounded-lg border p-5" style={{ background: alertStyle ? "#130F0A" : "#16161F", borderColor: "var(--border)", borderLeft: alertStyle ? "2px solid #C8A050" : undefined }}>
      <SectionHeader>{title}</SectionHeader>
      {children}
    </div>
  );
}

const TOOLTIP_STYLE = { background: "#16161F", border: "1px solid #1E1E2E", borderRadius: 6, fontSize: 12, color: "#F0EEE8" };

// ─── Notify Me Modal ──────────────────────────────────────────────────────────

function ConnectModal({
  connector,
  onClose,
  onConnected,
  onSync,
}: {
  connector: Connector;
  onClose: () => void;
  onConnected: (source: ConnectedSource) => void;
  onSync: (connectorId: string, credentials: Record<string, string>) => void;
}) {
  const [creds, setCreds] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const fields = connector.fields ?? [];
  const requiredFilled = fields.filter(f => f.required).every(f => creds[f.key]?.trim());

  const handleTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch("/api/connector/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectorId: connector.id, credentials: creds }),
      });
      const json = await res.json() as { success?: boolean; message?: string };
      if (json.success) {
        setResult({ ok: true, message: json.message ?? "Connected!" });
        onConnected({ connectorId: connector.id, credentials: creds, connectedAt: new Date(), status: "connected" });
      } else {
        setResult({ ok: false, message: json.message ?? "Connection failed — check your credentials" });
      }
    } catch {
      setResult({ ok: false, message: "Network error — check your connection and try again" });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div className="rounded-xl border p-6 w-full max-w-md space-y-5" style={{ background: "#16161F", borderColor: "#C8A050" }} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded flex items-center justify-center text-xs font-bold font-terminal flex-shrink-0"
              style={{ background: connector.color + "18", color: connector.color, border: `0.5px solid ${connector.color}50` }}>
              {connector.abbr}
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest mb-0.5" style={{ color: "#C8A050" }}>Connect</div>
              <h3 className="font-semibold text-sm" style={{ color: "var(--foreground)" }}>{connector.name}</h3>
            </div>
          </div>
          <button onClick={onClose} style={{ color: "var(--muted-foreground)" }}><X className="w-4 h-4" /></button>
        </div>

        {/* Pulls info */}
        {connector.pulls && (
          <div className="text-xs px-3 py-2 rounded" style={{ background: "rgba(255,255,255,0.03)", border: "0.5px solid var(--border)", color: "var(--muted-foreground)", lineHeight: 1.6 }}>
            <span style={{ color: "var(--foreground)" }}>Pulls: </span>{connector.pulls}
          </div>
        )}

        {/* Credential fields */}
        <div className="space-y-3">
          {fields.map(field => (
            <div key={field.key} className="space-y-1">
              <label className="text-xs font-medium flex items-center gap-1" style={{ color: "var(--muted-foreground)" }}>
                {field.label}
                {field.required && <span style={{ color: "#EF4444" }}>*</span>}
              </label>
              <input
                type={field.type}
                placeholder={field.placeholder}
                value={creds[field.key] ?? ""}
                onChange={e => setCreds(prev => ({ ...prev, [field.key]: e.target.value }))}
                className="w-full text-sm rounded px-3 py-2 focus:outline-none"
                style={{ background: "var(--background)", border: "0.5px solid var(--border)", color: "var(--foreground)" }}
              />
              {field.hint && <div className="text-xs" style={{ color: "#6B6980" }}>{field.hint}</div>}
            </div>
          ))}
        </div>

        {/* Result banner */}
        {result && (
          <div className="flex items-start gap-2.5 px-3 py-2.5 rounded" style={{ background: result.ok ? "rgba(74,222,128,0.07)" : "rgba(239,68,68,0.07)", border: `0.5px solid ${result.ok ? "#4ADE8060" : "#EF444460"}` }}>
            {result.ok
              ? <Check className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: "#4ADE80" }} />
              : <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: "#EF4444" }} />}
            <span className="text-xs" style={{ color: result.ok ? "#4ADE80" : "#EF4444", lineHeight: 1.6 }}>{result.message}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          {result?.ok ? (
            <button
              onClick={() => { onSync(connector.id, creds); onClose(); }}
              className="flex-1 py-2 rounded text-sm font-medium flex items-center justify-center gap-2"
              style={{ background: "rgba(74,222,128,0.12)", border: "0.5px solid #4ADE80", color: "#4ADE80" }}>
              <Download className="w-3.5 h-3.5" /> Sync Data Now
            </button>
          ) : (
            <button
              onClick={handleTest}
              disabled={!requiredFilled || testing}
              className="flex-1 py-2 rounded text-sm font-medium flex items-center justify-center gap-2"
              style={{
                background:  requiredFilled && !testing ? "rgba(200,160,80,0.12)" : "rgba(255,255,255,0.03)",
                border: `0.5px solid ${requiredFilled && !testing ? "#C8A050" : "var(--border)"}`,
                color: requiredFilled && !testing ? "#C8A050" : "var(--muted-foreground)",
                cursor: !requiredFilled || testing ? "not-allowed" : "pointer",
              }}>
              {testing && <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" />}
              {testing ? "Testing…" : "Test & Connect"}
            </button>
          )}
          <button onClick={onClose}
            className="px-4 py-2 rounded text-sm font-medium"
            style={{ background: "var(--secondary)", border: "0.5px solid var(--border)", color: "var(--muted-foreground)" }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Connector Card (expanded for Settings) ───────────────────────────────────

function ConnectorSettingsCard({
  conn,
  connectedSource,
  onConnect,
  onSync,
}: {
  conn: Connector;
  connectedSource?: ConnectedSource;
  onConnect: (conn: Connector) => void;
  onSync: (connectorId: string, credentials: Record<string, string>) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const isConnected = !!connectedSource;

  return (
    <div className="rounded-lg border overflow-hidden" style={{ background: "var(--card)", borderColor: isConnected ? conn.color + "50" : conn.active ? conn.color + "40" : "var(--border)" }}>
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded flex items-center justify-center text-xs font-bold font-terminal flex-shrink-0"
            style={{ background: (conn.active || isConnected) ? conn.color + "18" : "rgba(255,255,255,0.04)", color: conn.color, border: `0.5px solid ${conn.color}40` }}>
            {conn.abbr}
          </div>
          <div>
            <div className="text-sm font-medium" style={{ color: "var(--foreground)" }}>{conn.name}</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>{conn.desc}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {conn.active ? (
            <span className="text-xs px-2 py-0.5 rounded border" style={{ borderColor: "#4ADE80", color: "#4ADE80" }}>● Active</span>
          ) : isConnected ? (
            <>
              <span className="text-xs px-2 py-0.5 rounded border" style={{ borderColor: "#4ADE80", color: "#4ADE80" }}>● Connected</span>
              <button
                onClick={() => onSync(conn.id, connectedSource.credentials)}
                className="text-xs px-2.5 py-1 rounded border flex items-center gap-1"
                style={{ borderColor: conn.color, color: conn.color, background: conn.color + "0D" }}>
                <Download className="w-3 h-3" /> Sync Data
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => onConnect(conn)}
                className="text-xs px-2.5 py-1 rounded border"
                style={{ borderColor: "#C8A050", color: "#C8A050", background: "rgba(200,160,80,0.06)" }}>
                Connect
              </button>
              <button onClick={() => setExpanded(e => !e)} style={{ color: "var(--muted-foreground)" }}>
                {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </>
          )}
        </div>
      </div>
      {!conn.active && !isConnected && expanded && conn.pulls && (
        <div className="border-t px-4 py-3 space-y-2.5" style={{ borderColor: "var(--border)", background: "#0E0E16" }}>
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: "var(--muted-foreground)" }}>Data pulled</div>
            <div className="text-xs" style={{ color: "var(--foreground)" }}>{conn.pulls}</div>
          </div>
          {conn.requires && (
            <div>
              <div className="text-xs uppercase tracking-wider mb-1" style={{ color: "var(--muted-foreground)" }}>Requires</div>
              <div className="text-xs" style={{ color: "var(--foreground)" }}>{conn.requires}</div>
            </div>
          )}
        </div>
      )}
      {isConnected && (
        <div className="border-t px-4 py-2 flex items-center gap-1.5" style={{ borderColor: "var(--border)", background: "#0E0E16" }}>
          <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: "#4ADE80" }} />
          <span className="text-xs" style={{ color: "#6B6980" }}>
            Connected {connectedSource.connectedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
            {conn.id === "custom" ? " · live API" : " · sample data on sync"}
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────

type NavTab = "dashboard" | "data" | "insights" | "settings";

export default function App() {
  const [data, setData]           = useState<Row[]>([]);
  const [sourceMeta, setSourceMeta] = useState<DataSourceMeta | null>(null);
  const [view, setView]           = useState<"landing" | "app">("landing");
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [settings, setSettings]   = useState<AppSettings>({ currency: "EUR", summaryType: "manager", theme: "dark" });
  const [filterMarket, setFilterMarket]     = useState("All");
  const [filterCampaign, setFilterCampaign] = useState("All");
  const [filterDevice, setFilterDevice]     = useState("All");
  const [filterStatus, setFilterStatus]     = useState("All");
  const [copied, setCopied]         = useState(false);
  const [manualForm, setManualForm] = useState<Partial<Row>>({});
  const [showManual, setShowManual] = useState(false);
  const [sortCol, setSortCol]       = useState("pulseScore");
  const [sortDir, setSortDir]       = useState<"asc" | "desc">("desc");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [connectModal, setConnectModal] = useState<Connector | null>(null);
  const [connectedSources, setConnectedSources] = useState<Record<string, ConnectedSource>>({});
  // AI insight state
  const [aiInsight, setAiInsight]   = useState<InsightSections | null>(null);
  const [aiLoading, setAiLoading]   = useState(false);
  const [aiMode, setAiMode]         = useState<"ai" | "offline" | "idle">("idle");
  const [isAiGenerated, setIsAiGenerated] = useState<boolean | null>(null);
  const [abRerollTick, setAbRerollTick] = useState(0);
  const [filterJustCleared, setFilterJustCleared] = useState(false);
  const lastFetchKey = useRef("");
  const fileRef = useRef<HTMLInputElement>(null);
  const sym = CURRENCIES[settings.currency] ?? "€";

  const loadDemo = useCallback(() => {
    setData(DEMO_DATA);
    setSourceMeta(buildMeta(DEMO_DATA, "demo_data.csv", "Demo Dataset — 5 markets"));
    setView("app"); setActiveTab("dashboard");
  }, []);

  const handleCSV = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: (r) => {
        const rows = (r.data as Record<string, string>[]).map((row, i) => parseRow(row, i));
        setData(rows);
        setSourceMeta(buildMeta(rows, file.name, `CSV Upload — ${file.name}`));
        setView("app"); setActiveTab("dashboard");
      },
    });
  }, []);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    setTimeout(() => {
      setData(d => [...d]);
      setSourceMeta(m => m ? { ...m, lastUpdated: new Date() } : m);
      setIsRefreshing(false);
    }, 900);
  }, []);

  const handleConnected = useCallback((source: ConnectedSource) => {
    setConnectedSources(prev => ({ ...prev, [source.connectorId]: source }));
  }, []);

  const handleSync = useCallback(async (connectorId: string, credentials: Record<string, string>) => {
    if (connectorId === "custom") {
      try {
        const res = await fetch("/api/connector/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ connectorId, credentials }),
        });
        const json = await res.json() as { rows?: Row[]; error?: string };
        if (res.ok && json.rows?.length) {
          const ep = credentials["endpoint"] ?? "Custom API";
          setData(json.rows);
          setSourceMeta(buildMeta(json.rows, "custom_api.json", `Custom API — ${ep}`));
          setView("app"); setActiveTab("dashboard");
        }
      } catch { /* silent — connector modal already closed */ }
    } else {
      // Generate plausible demo data tagged with the connector name
      const conn = CONNECTORS.find(c => c.id === connectorId);
      const label = conn?.name ?? connectorId;
      const markets = ["SE", "DK", "NO", "DE", "UK"];
      const campaigns = ["Brand Search", "Generic Search", "Retargeting", "Prospecting", "Competitor Bidding"];
      const devices = ["Desktop", "Mobile", "Tablet"];
      const rows: Row[] = [];
      let id = 1;
      for (const market of markets) {
        for (const campaign of campaigns.slice(0, 3)) {
          const impressions = Math.round(5000 + Math.random() * 40000);
          const clicks = Math.round(impressions * (0.02 + Math.random() * 0.08));
          const cost = Math.round(clicks * (0.4 + Math.random() * 2.5));
          const conversions = Math.round(clicks * (0.01 + Math.random() * 0.07));
          const revenue = Math.round(conversions * (40 + Math.random() * 120));
          rows.push({
            id: String(id++),
            date: new Date(Date.now() - Math.random() * 30 * 86400000).toISOString().split("T")[0],
            market, campaign,
            impressions, clicks, cost, conversions, revenue,
            profit: revenue - cost,
            device: devices[Math.floor(Math.random() * 3)],
            destination: "", supplier: label, funnelStep: "",
          });
        }
      }
      setData(rows);
      setSourceMeta(buildMeta(rows, `${connectorId}_sample.json`, `${label} — Sample Data`));
      setView("app"); setActiveTab("dashboard");
    }
  }, []);

  const addManualRow = useCallback(() => {
    if (!manualForm.campaign || !manualForm.market) return;
    const rev = parseFloat(String(manualForm.revenue ?? "0")) || 0;
    const cost = parseFloat(String(manualForm.cost ?? "0")) || 0;
    const row: Row = {
      id: String(data.length + 1), date: String(manualForm.date ?? new Date().toISOString().split("T")[0]),
      market: String(manualForm.market ?? ""), campaign: String(manualForm.campaign ?? ""),
      impressions: parseFloat(String(manualForm.impressions ?? "0")) || 0,
      clicks: parseFloat(String(manualForm.clicks ?? "0")) || 0, cost,
      conversions: parseFloat(String(manualForm.conversions ?? "0")) || 0, revenue: rev,
      profit: manualForm.profit !== undefined ? parseFloat(String(manualForm.profit)) : rev - cost,
      device: String(manualForm.device ?? "Desktop"), destination: String(manualForm.destination ?? ""),
      supplier: String(manualForm.supplier ?? ""), funnelStep: String(manualForm.funnelStep ?? ""),
    };
    const next = [...data, row];
    setData(next);
    setSourceMeta(prev => prev ? buildMeta(next, prev.fileName, prev.name) : buildMeta(next, "manual_entry.csv", "Manual Entry"));
    setManualForm({}); setShowManual(false);
    if (view === "landing") { setView("app"); setActiveTab("data"); }
  }, [data, manualForm, view]);

  // Computed
  const computed = useMemo(() => {
    if (!data.length) return null;
    const globalKPIs = calcKPIs(data);
    const gCPC = globalKPIs.cpc ?? 0, gCPA = globalKPIs.cpa ?? 0;
    let filtered = data;
    if (filterMarket !== "All") filtered = filtered.filter(r => r.market === filterMarket);
    if (filterCampaign !== "All") filtered = filtered.filter(r => r.campaign === filterCampaign);
    if (filterDevice !== "All") filtered = filtered.filter(r => r.device === filterDevice);
    const filtKPIs = calcKPIs(filtered);
    const segMap = new Map<string, Row[]>();
    for (const r of filtered) { const key = `${r.market}||${r.campaign}||${r.device}`; if (!segMap.has(key)) segMap.set(key, []); segMap.get(key)!.push(r); }
    const rawSegs: SegmentRow[] = [];
    for (const [key, rows] of segMap) { const [market, campaign, device] = key.split("||"); const k = calcKPIs(rows); const ps = calcPulseScore(k, gCPC, gCPA); rawSegs.push({ ...k, market, campaign, device, pulseScore: ps, status: pulseStatus(ps) }); }
    let segs = filterStatus !== "All" ? rawSegs.filter(s => s.status === filterStatus) : rawSegs;
    segs = [...segs].sort((a, b) => { const av = (a as unknown as Record<string, unknown>)[sortCol] ?? 0; const bv = (b as unknown as Record<string, unknown>)[sortCol] ?? 0; return sortDir === "asc" ? (Number(av) - Number(bv)) : (Number(bv) - Number(av)); });
    const byDate = new Map<string, { cost: number; revenue: number; conversions: number }>();
    for (const r of filtered) { if (!byDate.has(r.date)) byDate.set(r.date, { cost:0, revenue:0, conversions:0 }); const d = byDate.get(r.date)!; d.cost += r.cost; d.revenue += r.revenue; d.conversions += r.conversions; }
    const timeChart = [...byDate.entries()].sort((a,b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date: date.slice(5), spend: Math.round(v.cost), revenue: Math.round(v.revenue), conversions: v.conversions }));
    const mktMap = new Map<string, Row[]>();
    for (const r of filtered) { if (!mktMap.has(r.market)) mktMap.set(r.market, []); mktMap.get(r.market)!.push(r); }
    const marketCVR = [...mktMap.entries()].map(([market, rows]) => ({ market, cvr: parseFloat(((calcKPIs(rows).cvr ?? 0) * 100).toFixed(2)) }));
    const campMap = new Map<string, Row[]>();
    for (const r of filtered) { if (!campMap.has(r.campaign)) campMap.set(r.campaign, []); campMap.get(r.campaign)!.push(r); }
    const campaignProfit = [...campMap.entries()].map(([camp, rows]) => ({ campaign: camp.length > 16 ? camp.slice(0,14)+"…" : camp, profit: Math.round(calcKPIs(rows).profit) }));
    const funnelSteps = [...new Set(filtered.map(r => r.funnelStep).filter(Boolean))];
    // Calculate overallScore once using global benchmarks — passed to generateInsight so
    // the UI ring, alert text, and AI prompt all reference the exact same number.
    const overallScore = calcPulseScore(filtKPIs, gCPC, gCPA);
    const insights = generateInsight(filtKPIs, rawSegs, settings.summaryType, funnelSteps, sym, overallScore);
    return { filtKPIs, segs, rawSegs, insights, timeChart, marketCVR, campaignProfit, overallScore, overallStatus: pulseStatus(overallScore), filteredCount: filtered.length };
  }, [data, filterMarket, filterCampaign, filterDevice, filterStatus, settings.summaryType, sym, sortCol, sortDir]);

  const markets   = useMemo(() => ["All", ...new Set(data.map(r => r.market))],   [data]);
  const campaigns = useMemo(() => ["All", ...new Set(data.map(r => r.campaign))], [data]);
  const devices   = useMemo(() => ["All", ...new Set(data.map(r => r.device))],   [data]);

  const kpis    = computed?.filtKPIs ?? calcKPIs([]);
  const score   = computed?.overallScore ?? 50;
  const status  = computed?.overallStatus ?? "Good";
  const segs    = computed?.segs ?? [];
  const insights = computed?.insights;

  // The "active" insight is either the AI response or the simulated fallback
  const activeInsights: InsightSections | undefined = aiInsight ?? insights;

  const triggerAIFetch = useCallback(async (kpis: KPIs, segments: SegmentRow[], overallScore: number, summaryType: "manager" | "specialist", excludedABTests: ABTest[] = []) => {
    setAiLoading(true);
    setAiInsight(null);
    setIsAiGenerated(null);
    const patterns = detectPatterns(kpis);
    const { systemPrompt, userPrompt } = buildInsightPrompt(kpis, segments, patterns, excludedABTests, summaryType, sym, overallScore);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const res = await fetch("/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ systemPrompt, userPrompt }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`api-${res.status}`);
      const json = await res.json() as { text?: string };
      if (!json.text) throw new Error("empty");
      const parsed = parseAIResponse(json.text);
      setAiInsight(parsed);
      if (excludedABTests.length > 0) setUsedABTests(prev => [...prev, ...excludedABTests]);
      setAiMode("ai");
      setIsAiGenerated(true);
    } catch {
      clearTimeout(timer);
      setAiInsight(null);
      setAiMode("offline");
      setIsAiGenerated(false);
    } finally {
      setAiLoading(false);
    }
  }, [sym]);

  // Auto-fetch when the Insights tab becomes active, or when summaryType changes while on it
  useEffect(() => {
    if (activeTab !== "insights" || !computed) return;
    const key = `${settings.summaryType}|${data.length}`;
    if (lastFetchKey.current === key && aiMode !== "idle") return;
    lastFetchKey.current = key;
    void triggerAIFetch(computed.filtKPIs, computed.rawSegs, computed.overallScore, settings.summaryType);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, settings.summaryType, data.length]);

  const rerollABTests = useCallback(() => {
    if (!computed || aiLoading || !activeInsights) return;
    const nextExcluded = [...activeInsights.abTests, ...computed.rawSegs.flatMap(r => r.funnelStep ? [{ test: r.funnelStep, where: r.funnelStep }] : [])];
    void triggerAIFetch(computed.filtKPIs, computed.rawSegs, computed.overallScore, settings.summaryType, nextExcluded);
    setAbRerollTick(t => t + 1);
    const allAB = generateInsight(
      computed.filtKPIs,
      computed.rawSegs,
      settings.summaryType,
      [...new Set([...computed.rawSegs.map(r => r.funnelStep).filter(Boolean), ...activeInsights.abTests.map(t => t.where).filter(Boolean)])],
      sym,
      computed.overallScore,
    ).abTests;
    if (allAB.length > 0) setAiInsight({ ...activeInsights, abTests: allAB.slice(abRerollTick % allAB.length).concat(allAB.slice(0, abRerollTick % allAB.length)) });
  }, [abRerollTick, activeInsights, aiLoading, computed, settings.summaryType, sym, triggerAIFetch]);

  const copySummary = useCallback(() => {
    if (!activeInsights) return;
    const src = aiMode === "ai" ? "AI-powered analysis" : "Simulated analysis (offline fallback)";
    const lines = ["PERFORMANCE PULSE — AI INSIGHT SUMMARY", "═".repeat(45), activeInsights.hasAlerts ? ["ALERTS", "─".repeat(20), ...activeInsights.alerts].join("\n") : "", ["EXECUTIVE SUMMARY", "─".repeat(20), activeInsights.executive].join("\n"), ["DIAGNOSIS", "─".repeat(20), activeInsights.diagnosis].join("\n"), ["LIKELY CAUSES", "─".repeat(20), activeInsights.causes.map(c => `• ${c}`).join("\n")].join("\n"), ["RECOMMENDED ACTIONS", "─".repeat(20), activeInsights.actions.map(a => `→ ${a}`).join("\n")].join("\n"), ["RISKS", "─".repeat(20), activeInsights.risks.map(r => `• ${r}`).join("\n")].join("\n"), "", src].filter(Boolean).join("\n\n");
    navigator.clipboard.writeText(lines).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }, [activeInsights, aiMode]);

  const handleSort = (col: string) => { if (sortCol === col) setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortCol(col); setSortDir("desc"); } };

  // Insight attribution line
  const hasActiveFilters = filterMarket !== "All" || filterCampaign !== "All" || filterDevice !== "All" || filterStatus !== "All";

  const insightAttribution = useMemo(() => {
    if (!sourceMeta) return null;
    const rowCount = hasActiveFilters && computed?.filteredCount != null ? computed.filteredCount : sourceMeta.rowCount;
    const marketDesc = filterMarket !== "All" ? `${filterMarket} only` : sourceMeta.markets.join(", ");
    const parts = [sourceMeta.name, `${rowCount} rows`, marketDesc];
    if (sourceMeta.dateMin && sourceMeta.dateMax) {
      const d1 = fmtShortDate(sourceMeta.dateMin); const d2 = fmtShortDate(sourceMeta.dateMax);
      parts.push(d1 === d2 ? d1 : `${d1} – ${d2}`);
    }
    return parts.join(" · ");
  }, [sourceMeta, hasActiveFilters, computed, filterMarket]);

  const activeFilterDesc = [
    filterMarket   !== "All" ? filterMarket   : null,
    filterCampaign !== "All" ? filterCampaign : null,
    filterDevice   !== "All" ? filterDevice   : null,
    filterStatus   !== "All" ? filterStatus   : null,
  ].filter(Boolean).join(", ");

  const clearFilters = useCallback(() => {
    setFilterMarket("All");
    setFilterCampaign("All");
    setFilterDevice("All");
    setFilterStatus("All");
    setFilterJustCleared(true);
  }, []);

  // Auto-regenerate insights when filters are cleared via the banner button
  useEffect(() => {
    if (!filterJustCleared || !computed || aiLoading) return;
    setFilterJustCleared(false);
    lastFetchKey.current = "";
    void triggerAIFetch(computed.filtKPIs, computed.rawSegs, computed.overallScore, settings.summaryType);
  }, [filterJustCleared, computed, aiLoading, triggerAIFetch, settings.summaryType]);

  // ── LANDING ──────────────────────────────────────────────────────────────────

  if (view === "landing") {
    return (
      <div className="min-h-screen flex flex-col items-center px-4 sm:px-6 py-8 sm:py-16" style={{ background: "var(--background)" }}>
        <div className="max-w-3xl w-full space-y-8 sm:space-y-14">

          {/* Hero */}
          <div className="text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium uppercase tracking-widest"
              style={{ borderColor: "#C8A050", color: "#C8A050", background: "rgba(200,160,80,0.06)" }}>
              <Zap className="w-3 h-3" /> AI-Assisted Diagnostics
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight" style={{ color: "var(--foreground)" }}>
              Performance<span style={{ color: "#C8A050" }}> Pulse</span>
            </h1>
            <p className="text-lg italic" style={{ color: "var(--muted-foreground)", fontFamily: "Georgia, serif" }}>
              AI-assisted campaign diagnostics for marketers who need action, not just reports.
            </p>
            <p className="text-sm" style={{ color: "#6B6980" }}>Code calculates the numbers. AI explains what they mean.</p>
          </div>

          {/* Input method cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {[
              { label:"Load Demo Data", sub:"5 markets · 5 campaigns", icon:<Play className="w-7 h-7" />, primary:true,  action:loadDemo },
              { label:"Upload CSV",     sub:"PapaParse powered",        icon:<Upload className="w-7 h-7" />, primary:false, action:() => fileRef.current?.click() },
              { label:"Manual Entry",   sub:"Add rows one by one",     icon:<Plus className="w-7 h-7" />,  primary:false, action:() => { setShowManual(true); setView("app"); setActiveTab("data"); } },
            ].map(({ label, sub, icon, primary, action }) => (
              <button key={label} onClick={action}
                className="flex sm:flex-col items-center gap-4 sm:gap-3 p-4 sm:p-5 rounded-lg border transition-all hover:scale-[1.02] text-left sm:text-center"
                style={{ background: primary ? "rgba(200,160,80,0.12)" : "var(--card)", borderColor: primary ? "#C8A050" : "var(--border)", color: primary ? "#C8A050" : "var(--foreground)" }}>
                <div className="flex-shrink-0">{icon}</div>
                <div>
                  <div className="text-sm font-semibold">{label}</div>
                  <div className="text-xs mt-0.5" style={{ color:"var(--muted-foreground)" }}>{sub}</div>
                </div>
              </button>
            ))}
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCSV} />
          </div>

          {/* ── Connect Your Data section ── */}
          <div className="space-y-5">
            <div className="text-center">
              <h2 className="font-semibold text-base uppercase tracking-widest mb-1" style={{ color: "#C8A050" }}>Connect Your Data</h2>
              <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>Connect directly to your marketing platforms. Pull live data automatically — no CSV export needed.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {CONNECTORS.map(conn => (
                <div key={conn.id} className="rounded-lg border p-4 flex flex-col gap-3"
                  style={{ background: conn.active ? "rgba(74,222,128,0.04)" : "var(--card)", borderColor: conn.active ? "#4ADE8040" : "var(--border)" }}>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded flex items-center justify-center text-xs font-bold font-terminal flex-shrink-0"
                      style={{ background: conn.color + "16", color: conn.color, border: `0.5px solid ${conn.color}50` }}>
                      {conn.abbr}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold leading-tight" style={{ color: "var(--foreground)" }}>{conn.name}</div>
                      <div className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--muted-foreground)" }}>{conn.desc}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-auto">
                    {conn.active ? (
                      <span className="text-xs font-medium" style={{ color: "#4ADE80" }}>● Active</span>
                    ) : connectedSources[conn.id] ? (
                      <span className="text-xs font-medium" style={{ color: "#4ADE80" }}>● Connected</span>
                    ) : (
                      <span className="text-xs font-medium" style={{ color: "#6B6980" }}>○ API Ready</span>
                    )}
                    {conn.active ? (
                      <button onClick={() => { if (conn.id === "csv") { fileRef.current?.click(); } else if (conn.id === "manual") { setShowManual(true); setView("app"); setActiveTab("data"); } else { loadDemo(); } }}
                        className="text-xs px-3 py-1 rounded border font-medium"
                        style={{ borderColor: "#4ADE80", color: "#4ADE80", background: "rgba(74,222,128,0.08)" }}>
                        Connect
                      </button>
                    ) : connectedSources[conn.id] ? (
                      <button onClick={() => handleSync(conn.id, connectedSources[conn.id].credentials)}
                        className="text-xs px-3 py-1 rounded border font-medium flex items-center gap-1"
                        style={{ borderColor: conn.color, color: conn.color, background: conn.color + "10" }}>
                        <Download className="w-3 h-3" /> Sync
                      </button>
                    ) : (
                      <button onClick={() => setConnectModal(conn)}
                        className="text-xs px-3 py-1 rounded border font-medium"
                        style={{ borderColor: "#C8A050", color: "#C8A050", background: "rgba(200,160,80,0.08)" }}>
                        Connect
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Architecture flow */}
            <div className="rounded-lg border p-5 space-y-4" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
              <p className="text-xs" style={{ color: "var(--muted-foreground)", lineHeight: 1.6 }}>
                All data sources — whether uploaded, entered manually, or pulled via API — are normalised into the same internal structure before KPI calculation. This means any new connector works with the existing insight engine automatically.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {["CSV","Excel","Manual","Google Ads","Meta","GA4","Custom API"].map((s, i, arr) => (
                  <span key={s} className="inline-flex items-center gap-2">
                    <span className="text-xs px-2.5 py-1 rounded border font-terminal" style={{ borderColor: "var(--border)", color: "var(--muted-foreground)", background: "#0E0E16" }}>{s}</span>
                    {i < arr.length - 1 && <span style={{ color: "#6B6980" }}>·</span>}
                  </span>
                ))}
                {[["Normalise", "#C8A050"], ["Calculate KPIs", "#4A9EFF"], ["Detect Patterns", "#F59E0B"], ["AI Insights", "#4ADE80"], ["Dashboard", "#C8A050"]].map(([label, color], i) => (
                  <div key={label} className="flex items-center gap-2">
                    <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" style={{ color: "#6B6980" }} />
                    <span className="text-xs px-2.5 py-1 rounded border font-medium" style={{ borderColor: color + "50", color, background: color + "10" }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Feature icons */}
          <div className="grid grid-cols-3 gap-6 pt-6 border-t" style={{ borderColor: "var(--border)" }}>
            {[
              { icon:<BarChart2 className="w-5 h-5" />, label:"KPI Engine",   sub:"CTR · CVR · ROAS · CPA" },
              { icon:<Brain className="w-5 h-5" />,     label:"AI Insights",  sub:"Segment-level diagnosis" },
              { icon:<Zap className="w-5 h-5" />,       label:"Pulse Score",  sub:"0–100 performance index" },
            ].map(({ icon, label, sub }) => (
              <div key={label} className="flex flex-col items-center gap-1 text-center">
                <div style={{ color:"#C8A050" }}>{icon}</div>
                <div className="text-sm font-medium" style={{ color:"var(--foreground)" }}>{label}</div>
                <div className="text-xs" style={{ color:"var(--muted-foreground)" }}>{sub}</div>
              </div>
            ))}
          </div>
        </div>

        {connectModal && (
          <ConnectModal
            connector={connectModal}
            onClose={() => setConnectModal(null)}
            onConnected={handleConnected}
            onSync={handleSync}
          />
        )}
      </div>
    );
  }

  // ── APP SHELL ─────────────────────────────────────────────────────────────────

  const navItems: { id: NavTab; label: string }[] = [
    { id:"dashboard", label:"Dashboard" },
    { id:"data",      label:"Data"      },
    { id:"insights",  label:"Insights"  },
    { id:"settings",  label:"Settings"  },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ background:"var(--background)", color:"var(--foreground)" }}>

      {/* Nav */}
      <header className="sticky top-0 z-50 border-b" style={{ background:"rgba(10,10,15,0.9)", backdropFilter:"blur(12px)", borderColor:"var(--border)" }}>
        <div className="max-w-screen-xl mx-auto px-5 h-12 flex items-center justify-between">
          <button onClick={() => setView("landing")} className="flex items-center gap-2">
            <Zap className="w-4 h-4" style={{ color:"#C8A050" }} />
            <span className="font-semibold text-sm tracking-tight" style={{ color:"var(--foreground)" }}>
              Performance<span style={{ color:"#C8A050" }}>Pulse</span>
            </span>
          </button>

          <nav className="hidden sm:flex items-center gap-6">
            {navItems.map(({ id, label }) => (
              <button key={id} onClick={() => setActiveTab(id)}
                className="text-sm font-medium pb-3 pt-3 transition-colors relative"
                style={{ color: activeTab === id ? "#C8A050" : "var(--muted-foreground)", borderBottom: activeTab === id ? "1.5px solid #C8A050" : "1.5px solid transparent" }}>
                <span className="flex items-center gap-1.5">
                  {label}
                  {/* Green dot for Data tab when data is loaded */}
                  {id === "data" && data.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: "#4ADE80", boxShadow: "0 0 4px #4ADE80" }} />
                  )}
                </span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <StatusBadge status={status} />
            {!data.length && (
              <button onClick={loadDemo} className="text-xs px-3 py-1 rounded border font-medium"
                style={{ borderColor:"#C8A050", color:"#C8A050", background:"rgba(200,160,80,0.08)" }}>
                Load Demo
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-screen-xl mx-auto w-full px-4 sm:px-5 pt-6 pb-24 sm:pb-6">

        {/* ── DASHBOARD ─────────────────────────────────────────────── */}
        {activeTab === "dashboard" && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-3 items-center">
              <Filter className="w-3.5 h-3.5" style={{ color:"var(--muted-foreground)" }} />
              {[
                { label:"Market",   val:filterMarket,   opts:markets,   set:setFilterMarket   },
                { label:"Campaign", val:filterCampaign, opts:campaigns, set:setFilterCampaign },
                { label:"Device",   val:filterDevice,   opts:devices,   set:setFilterDevice   },
                { label:"Status",   val:filterStatus,   opts:["All","Strong","Good","Warning","Critical"], set:setFilterStatus },
              ].map(({ label, val, opts, set }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="hidden sm:block text-xs uppercase tracking-wider" style={{ color:"var(--muted-foreground)" }}>{label}</span>
                  <select value={val} onChange={e => set(e.target.value)} className="text-xs rounded px-2 py-1 focus:outline-none"
                    style={{ background:"var(--card)", border:"0.5px solid var(--border)", color:"var(--foreground)" }}>
                    {opts.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              ))}
              {(filterMarket!=="All" || filterCampaign!=="All" || filterDevice!=="All" || filterStatus!=="All") && (
                <button onClick={() => { setFilterMarket("All"); setFilterCampaign("All"); setFilterDevice("All"); setFilterStatus("All"); }}
                  className="flex items-center gap-1 text-xs px-2 py-1 rounded" style={{ background:"var(--secondary)", color:"var(--muted-foreground)" }}>
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            {!data.length ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                <BarChart2 className="w-10 h-10" style={{ color:"var(--muted-foreground)", opacity:0.3 }} />
                <p style={{ color:"var(--muted-foreground)" }}>No data loaded. <button onClick={loadDemo} style={{ color:"#C8A050" }} className="underline">Load demo data</button></p>
              </div>
            ) : (
              <>
                {insights?.hasAlerts && (
                  <div className="rounded-lg border p-4" style={{ background:"#130F0A", borderColor:"var(--border)", borderLeft:"2px solid #C8A050" }}>
                    <div className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color:"#C8A050" }}>
                      ⚠ Alerts — {(computed?.rawSegs ?? []).filter(s => s.status==="Critical"||s.status==="Warning").length} segments require attention
                    </div>
                    <div className="space-y-1">
                      {insights.alerts.slice(0,3).map((a,i) => <p key={i} className="text-xs" style={{ color:"#F0EEE8", opacity:0.85 }}>{a}</p>)}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                  <KpiCard label="Spend"       value={fmt(kpis.cost, sym)}   sub={`${data.length} rows`} trend="neutral" />
                  <KpiCard label="Revenue"     value={fmt(kpis.revenue, sym)} sub={`ROAS ${fmtX(kpis.roas)}`} trend={kpis.roas!==null&&kpis.roas>=2?"up":"down"} />
                  <KpiCard label="Profit"      value={fmt(kpis.profit, sym)}  sub={`Margin ${fmtPct(kpis.profitMargin)}`} trend={kpis.profit>0?"up":"down"} />
                  <KpiCard label="Conversions" value={kpis.conversions.toLocaleString()} sub={`CPA ${fmt(kpis.cpa, sym)}`} trend="neutral" />
                  <KpiCard label="CVR"         value={fmtPct(kpis.cvr)}      sub={`${kpis.clicks.toLocaleString()} clicks`} trend={kpis.cvr!==null&&kpis.cvr>=0.03?"up":"down"} />
                  <KpiCard label="CTR"         value={fmtPct(kpis.ctr)}      sub={`${kpis.impressions.toLocaleString()} impr.`} trend="neutral" />
                  <KpiCard label="ROAS"        value={fmtX(kpis.roas)}       sub={`CPC ${fmt(kpis.cpc, sym, 2)}`} trend={kpis.roas!==null&&kpis.roas>=2?"up":"down"} />
                  <div className="rounded-lg border p-4 flex flex-col items-center justify-center gap-1.5"
                    style={{ background:"var(--card)", borderColor:"var(--border)", borderLeft:"2px solid #C8A050" }}>
                    <span className="text-xs uppercase tracking-widest font-medium" style={{ color:"#C8A050" }}>Pulse</span>
                    <PulseRing score={score} size={52} />
                    <StatusBadge status={status} />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {[
                    { title:"Spend vs Revenue", chart:<LineChart data={computed?.timeChart??[]}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fontSize:10,fill:"#6B6980"}}/><YAxis tick={{fontSize:10,fill:"#6B6980"}}/><Tooltip contentStyle={TOOLTIP_STYLE}/><Legend wrapperStyle={{fontSize:11}}/><Line type="monotone" dataKey="spend" stroke="#C8A050" strokeWidth={1.5} dot={false} name="Spend"/><Line type="monotone" dataKey="revenue" stroke="#4A9EFF" strokeWidth={1.5} dot={false} name="Revenue"/></LineChart> },
                    { title:"Conversions Over Time", chart:<BarChart data={computed?.timeChart??[]}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fontSize:10,fill:"#6B6980"}}/><YAxis tick={{fontSize:10,fill:"#6B6980"}}/><Tooltip contentStyle={TOOLTIP_STYLE}/><Bar dataKey="conversions" fill="#4A9EFF" radius={[3,3,0,0]} name="Conversions"/></BarChart> },
                    { title:"CVR by Market (%)", chart:<BarChart data={computed?.marketCVR??[]}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="market" tick={{fontSize:10,fill:"#6B6980"}}/><YAxis tick={{fontSize:10,fill:"#6B6980"}}/><Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v:number)=>v.toFixed(2)+"%"}/><Bar dataKey="cvr" fill="#C8A050" radius={[3,3,0,0]} name="CVR %"/></BarChart> },
                    { title:"Profit by Campaign", chart:<BarChart data={computed?.campaignProfit??[]}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="campaign" tick={{fontSize:9,fill:"#6B6980"}}/><YAxis tick={{fontSize:10,fill:"#6B6980"}}/><Tooltip contentStyle={TOOLTIP_STYLE}/><Bar dataKey="profit" radius={[3,3,0,0]} name="Profit" fill="#4ADE80"/></BarChart> },
                  ].map(({ title, chart }) => (
                    <div key={title} className="rounded-lg border p-4" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                      <p className="text-xs uppercase tracking-widest font-medium mb-3" style={{ color:"var(--muted-foreground)" }}>{title}</p>
                      <ResponsiveContainer width="100%" height={180}>{chart}</ResponsiveContainer>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border overflow-hidden" style={{ borderColor:"var(--border)" }}>
                  <div className="px-4 py-3 border-b" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                    <span className="text-xs uppercase tracking-widest font-semibold" style={{ color:"#C8A050" }}>Segment Performance</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr style={{ borderBottom:"0.5px solid var(--border)" }}>
                          {[
                            {col:"market",label:"Market"},
                            {col:"campaign",label:"Campaign"},
                            {col:"device",label:"Device",mob:true},
                            {col:"cost",label:"Spend"},
                            {col:"clicks",label:"Clicks",mob:true},
                            {col:"cvr",label:"CVR",mob:true},
                            {col:"cpa",label:"CPA",mob:true},
                            {col:"roas",label:"ROAS"},
                            {col:"profit",label:"Profit",mob:true},
                            {col:"pulseScore",label:"Pulse"},
                            {col:"status",label:"Status"},
                          ].map(({ col, label, mob }) => (
                            <th key={col} onClick={() => handleSort(col)}
                              className={`px-3 py-2 text-left cursor-pointer uppercase tracking-wider font-medium${mob ? " hidden sm:table-cell" : ""}`}
                              style={{ color:sortCol===col?"#C8A050":"var(--muted-foreground)" }}>
                              {label}{sortCol===col?(sortDir==="desc"?" ↓":" ↑"):""}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {segs.map((s, i) => (
                          <tr key={i} className={i%2===0?"zebra-even":"zebra-odd"} style={{ borderBottom:"0.5px solid var(--border)" }}>
                            <td className="px-3 py-2.5 font-medium">{s.market}</td>
                            <td className="px-3 py-2.5 max-w-[100px] sm:max-w-[130px] truncate" style={{ color:"var(--muted-foreground)" }}>{s.campaign}</td>
                            <td className="px-3 py-2.5 hidden sm:table-cell">{s.device}</td>
                            <td className="px-3 py-2.5 font-terminal">{fmt(s.cost,sym)}</td>
                            <td className="px-3 py-2.5 font-terminal hidden sm:table-cell">{s.clicks.toLocaleString()}</td>
                            <td className="px-3 py-2.5 font-terminal font-semibold hidden sm:table-cell" style={{ color:s.cvr!==null&&s.cvr>=0.03?"#4ADE80":s.cvr!==null&&s.cvr<0.01?"#EF4444":"inherit" }}>{fmtPct(s.cvr)}</td>
                            <td className="px-3 py-2.5 font-terminal hidden sm:table-cell">{fmt(s.cpa,sym,0)}</td>
                            <td className="px-3 py-2.5 font-terminal font-semibold" style={{ color:s.roas!==null&&s.roas>=2?"#4ADE80":s.roas!==null&&s.roas<1?"#EF4444":"inherit" }}>{fmtX(s.roas)}</td>
                            <td className="px-3 py-2.5 font-terminal font-semibold hidden sm:table-cell" style={{ color:s.profit>=0?"#4ADE80":"#EF4444" }}>{fmt(s.profit,sym)}</td>
                            <td className="px-3 py-2.5 font-terminal font-bold" style={{ color:s.status==="Strong"?"#4ADE80":s.status==="Good"?"#4A9EFF":s.status==="Warning"?"#F59E0B":"#EF4444" }}>{s.pulseScore}</td>
                            <td className="px-3 py-2.5"><StatusBadge status={s.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!segs.length && <div className="text-center py-10 text-sm" style={{ color:"var(--muted-foreground)" }}>No segments match current filters.</div>}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── DATA TAB ──────────────────────────────────────────────── */}
        {activeTab === "data" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold text-sm uppercase tracking-widest" style={{ color:"#C8A050" }}>Data Management</h2>
              <div className="flex gap-2">
                <button onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border font-medium"
                  style={{ borderColor:"var(--border)", color:"var(--foreground)", background:"var(--secondary)" }}>
                  <Upload className="w-3.5 h-3.5" /> Upload CSV
                </button>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCSV} />
                <button onClick={loadDemo}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border font-medium"
                  style={{ borderColor:"#C8A050", color:"#C8A050", background:"rgba(200,160,80,0.08)" }}>
                  <Play className="w-3.5 h-3.5" /> Load Demo
                </button>
                <button onClick={() => setShowManual(!showManual)}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border font-medium"
                  style={{ borderColor:"var(--border)", color:"var(--foreground)", background:"var(--secondary)" }}>
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>
            </div>

            {/* ── Connected Sources panel ── */}
            {sourceMeta && (
              <div className="rounded-lg border p-5" style={{ background:"var(--card)", borderColor:"var(--border)", borderLeft:"2px solid #4ADE80" }}>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="space-y-3 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ background:"#4ADE80", boxShadow:"0 0 6px #4ADE80" }} />
                      <span className="text-xs uppercase tracking-widest font-semibold" style={{ color:"#4ADE80" }}>Connected Source</span>
                    </div>
                    <div>
                      <div className="font-medium text-sm" style={{ color:"var(--foreground)" }}>{sourceMeta.name}</div>
                      <div className="text-xs mt-0.5" style={{ color:"var(--muted-foreground)" }}>{sourceMeta.fileName}</div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <div className="uppercase tracking-wider mb-0.5" style={{ color:"var(--muted-foreground)" }}>Rows imported</div>
                        <div className="font-terminal font-semibold" style={{ color:"var(--foreground)" }}>{sourceMeta.rowCount.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="uppercase tracking-wider mb-0.5" style={{ color:"var(--muted-foreground)" }}>Date range</div>
                        <div className="font-terminal font-semibold" style={{ color:"var(--foreground)" }}>
                          {sourceMeta.dateMin && sourceMeta.dateMax ? `${fmtShortDate(sourceMeta.dateMin)} – ${fmtShortDate(sourceMeta.dateMax)}` : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="uppercase tracking-wider mb-0.5" style={{ color:"var(--muted-foreground)" }}>Markets</div>
                        <div className="font-terminal font-semibold" style={{ color:"var(--foreground)" }}>{sourceMeta.markets.join(", ")}</div>
                      </div>
                      <div>
                        <div className="uppercase tracking-wider mb-0.5" style={{ color:"var(--muted-foreground)" }}>Last updated</div>
                        <div className="font-terminal font-semibold" style={{ color:"var(--foreground)" }}>{fmtDate(sourceMeta.lastUpdated)}</div>
                      </div>
                    </div>
                  </div>
                  <button onClick={handleRefresh} disabled={isRefreshing}
                    className="flex items-center gap-2 text-xs px-4 py-2 rounded border font-medium flex-shrink-0"
                    style={{ borderColor:"var(--border)", color:isRefreshing?"var(--muted-foreground)":"var(--foreground)", background:"var(--secondary)" }}>
                    <RefreshCw className="w-3.5 h-3.5" style={{ animation: isRefreshing ? "spin 0.7s linear infinite" : undefined }} />
                    {isRefreshing ? "Refreshing…" : "Refresh Data"}
                  </button>
                </div>
              </div>
            )}

            {!sourceMeta && (
              <div className="rounded-lg border p-5 flex items-center gap-4" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                <Database className="w-8 h-8 flex-shrink-0" style={{ color:"var(--muted-foreground)", opacity:0.4 }} />
                <div>
                  <div className="text-sm font-medium" style={{ color:"var(--muted-foreground)" }}>No source connected</div>
                  <div className="text-xs mt-0.5" style={{ color:"#6B6980" }}>Load demo data or upload a CSV to see source details here.</div>
                </div>
              </div>
            )}

            {/* Manual row form */}
            {showManual && (
              <div className="rounded-lg border p-5 space-y-4" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                <p className="text-xs font-semibold uppercase tracking-widest" style={{ color:"#C8A050" }}>Add Manual Row</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {[
                    { field:"date", label:"Date", type:"date" }, { field:"market", label:"Market", type:"text" },
                    { field:"campaign", label:"Campaign", type:"text" }, { field:"device", label:"Device", type:"text" },
                    { field:"impressions", label:"Impressions", type:"number" }, { field:"clicks", label:"Clicks", type:"number" },
                    { field:"cost", label:"Cost / Spend", type:"number" }, { field:"conversions", label:"Conversions", type:"number" },
                    { field:"revenue", label:"Revenue", type:"number" }, { field:"funnelStep", label:"Funnel Step", type:"text" },
                    { field:"supplier", label:"Supplier", type:"text" }, { field:"destination", label:"Destination", type:"text" },
                  ].map(({ field, label, type }) => (
                    <div key={field}>
                      <label className="block text-xs uppercase tracking-wider mb-1" style={{ color:"var(--muted-foreground)" }}>{label}</label>
                      <input type={type} value={String((manualForm as Record<string,unknown>)[field] ?? "")}
                        onChange={e => setManualForm(p => ({ ...p, [field]: e.target.value }))}
                        className="w-full text-xs rounded px-2.5 py-1.5 focus:outline-none"
                        style={{ background:"var(--background)", border:"0.5px solid var(--border)", color:"var(--foreground)" }} />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button onClick={addManualRow} className="text-xs px-4 py-1.5 rounded font-medium"
                    style={{ background:"rgba(200,160,80,0.15)", border:"0.5px solid #C8A050", color:"#C8A050" }}>Add Row</button>
                  <button onClick={() => setShowManual(false)} className="text-xs px-4 py-1.5 rounded font-medium"
                    style={{ background:"var(--secondary)", border:"0.5px solid var(--border)", color:"var(--muted-foreground)" }}>Cancel</button>
                </div>
              </div>
            )}

            {/* Raw data table */}
            <div className="rounded-lg border overflow-hidden" style={{ borderColor:"var(--border)" }}>
              <div className="px-4 py-3 border-b flex items-center justify-between" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                <span className="text-xs uppercase tracking-widest font-semibold" style={{ color:"#C8A050" }}>
                  Raw Data <span style={{ color:"var(--muted-foreground)", textTransform:"none" }}>({data.length} rows)</span>
                </span>
                {data.length > 0 && (
                  <button onClick={() => { setData([]); setSourceMeta(null); }} className="text-xs flex items-center gap-1" style={{ color:"#EF4444" }}>
                    <X className="w-3 h-3" /> Clear
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr style={{ borderBottom:"0.5px solid var(--border)" }}>
                      {[
                        {h:"Date"},{h:"Market"},{h:"Campaign"},
                        {h:"Device",mob:true},{h:"Impressions",mob:true},{h:"Clicks",mob:true},
                        {h:"Cost"},{h:"Conversions"},{h:"Revenue",mob:true},
                        {h:"Profit"},{h:"Funnel Step",mob:true},
                      ].map(({h,mob}) => (
                        <th key={h} className={`px-3 py-2 text-left uppercase tracking-wider font-medium whitespace-nowrap${mob?" hidden sm:table-cell":""}`} style={{ color:"var(--muted-foreground)" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.slice(0,50).map((r, i) => (
                      <tr key={r.id||i} className={i%2===0?"zebra-even":"zebra-odd"} style={{ borderBottom:"0.5px solid var(--border)" }}>
                        <td className="px-3 py-2" style={{ color:"var(--muted-foreground)" }}>{r.date}</td>
                        <td className="px-3 py-2 font-medium">{r.market}</td>
                        <td className="px-3 py-2 max-w-[100px] sm:max-w-[120px] truncate" style={{ color:"var(--muted-foreground)" }}>{r.campaign}</td>
                        <td className="px-3 py-2 hidden sm:table-cell">{r.device}</td>
                        <td className="px-3 py-2 font-terminal hidden sm:table-cell">{r.impressions.toLocaleString()}</td>
                        <td className="px-3 py-2 font-terminal hidden sm:table-cell">{r.clicks.toLocaleString()}</td>
                        <td className="px-3 py-2 font-terminal">{fmt(r.cost,sym)}</td>
                        <td className="px-3 py-2 font-terminal">{r.conversions}</td>
                        <td className="px-3 py-2 font-terminal hidden sm:table-cell">{fmt(r.revenue,sym)}</td>
                        <td className="px-3 py-2 font-terminal font-semibold" style={{ color:r.profit>=0?"#4ADE80":"#EF4444" }}>{fmt(r.profit,sym)}</td>
                        <td className="px-3 py-2 hidden sm:table-cell" style={{ color:"var(--muted-foreground)" }}>{r.funnelStep}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.length && <div className="text-center py-14 text-sm" style={{ color:"var(--muted-foreground)" }}>No data loaded.</div>}
                {data.length > 50 && <div className="text-center py-2 text-xs" style={{ color:"var(--muted-foreground)" }}>Showing 50 of {data.length} rows</div>}
              </div>
            </div>
          </div>
        )}

        {/* ── INSIGHTS TAB ──────────────────────────────────────────── */}
        {activeTab === "insights" && (
          <div className="space-y-5">

            {/* Header row */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="font-semibold text-sm uppercase tracking-widest" style={{ color:"#C8A050" }}>AI Insight Panel</h2>
                {/* AI / Offline status pill */}
                <div className="flex items-center gap-1.5 mt-1">
                  {aiLoading ? (
                    <span className="flex items-center gap-1.5 text-xs" style={{ color:"#6B6980" }}>
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      Analysing with AI…
                    </span>
                  ) : isAiGenerated === true ? (
                    <span className="flex items-center gap-1.5 text-xs" style={{ color:"#4ADE80" }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background:"#4ADE80", boxShadow:"0 0 5px #4ADE80" }} />
                      AI Analysis
                    </span>
                  ) : isAiGenerated === false ? (
                    <span className="flex items-center gap-1.5 text-xs" style={{ color:"#6B6980" }}>
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-500" />
                      Offline Analysis
                    </span>
                  ) : (
                    <span className="text-xs" style={{ color:"var(--muted-foreground)" }}>AI-assisted, data-grounded recommendations</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                {/* Manager / Specialist toggle */}
                <div className="flex rounded border overflow-hidden text-xs" style={{ borderColor:"var(--border)" }}>
                  {(["manager","specialist"] as const).map(t => (
                    <button key={t} onClick={() => setSettings(s => ({ ...s, summaryType: t }))}
                      className="px-3 py-1.5 capitalize font-medium transition-colors"
                      style={{ background:settings.summaryType===t?"rgba(200,160,80,0.12)":"var(--card)", color:settings.summaryType===t?"#C8A050":"var(--muted-foreground)", borderRight:t==="manager"?"0.5px solid var(--border)":undefined }}>
                      {t}
                    </button>
                  ))}
                </div>
                {/* Regenerate button */}
                {data.length > 0 && (
                  <button
                    onClick={() => {
                      if (aiLoading || !computed) return;
                      lastFetchKey.current = "";
                      void triggerAIFetch(computed.filtKPIs, computed.rawSegs, computed.overallScore, settings.summaryType);
                    }}
                    disabled={aiLoading}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border font-medium transition-opacity"
                    style={{ borderColor:"#C8A050", color:"#C8A050", background:"rgba(200,160,80,0.07)", opacity: aiLoading ? 0.5 : 1 }}>
                    <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? "animate-spin" : ""}`} />
                    {aiLoading ? "Analysing…" : "Regenerate"}
                  </button>
                )}
                {/* Copy button */}
                <button onClick={copySummary}
                  className="hidden sm:flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border font-medium"
                  style={{ borderColor:"var(--border)", color:"var(--foreground)", background:"var(--secondary)" }}>
                  {copied ? <><Check className="w-3.5 h-3.5" style={{ color:"#4ADE80" }} /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy Summary</>}
                </button>
              </div>
            </div>

            {/* No data state */}
            {!data.length ? (
              <div className="text-center py-24" style={{ color:"var(--muted-foreground)" }}>
                <Brain className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p>Load data to generate insights. <button onClick={loadDemo} style={{ color:"#C8A050" }} className="underline">Load demo</button></p>
              </div>

            /* Loading skeleton */
            ) : aiLoading ? (
              <div className="space-y-4">
                {/* Pulse ring hero — skeleton */}
                <div className="rounded-lg border p-5 flex items-start gap-6 animate-pulse"
                  style={{ background:"var(--card)", borderColor:"var(--border)", borderLeft:"2px solid #C8A050" }}>
                  <div className="w-[88px] h-[88px] rounded-full flex-shrink-0" style={{ background:"rgba(200,160,80,0.08)" }} />
                  <div className="flex-1 space-y-3 py-2">
                    <div className="h-2.5 w-32 rounded" style={{ background:"rgba(200,160,80,0.15)" }} />
                    <div className="h-6 w-24 rounded" style={{ background:"rgba(200,160,80,0.10)" }} />
                    <div className="h-2 w-56 rounded" style={{ background:"rgba(255,255,255,0.05)" }} />
                  </div>
                </div>
                {/* Text card skeletons */}
                {[140, 100, 120, 90, 110].map((h, i) => (
                  <div key={i} className="rounded-lg border p-5 space-y-3 animate-pulse"
                    style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                    <div className="h-2.5 w-36 rounded" style={{ background:"rgba(200,160,80,0.12)" }} />
                    <div className="space-y-2">
                      {Array.from({ length: Math.ceil(h / 30) }).map((_, j) => (
                        <div key={j} className="h-2 rounded" style={{ background:"rgba(255,255,255,0.05)", width: j === 0 ? "90%" : j % 2 === 0 ? "75%" : "85%" }} />
                      ))}
                    </div>
                  </div>
                ))}
                <p className="text-center text-xs" style={{ color:"#6B6980" }}>AI is reading your campaign data — free tier may take up to 30s…</p>
              </div>

            /* Insights content (AI or simulated fallback) */
            ) : activeInsights ? (
              <>
                {/* Filter warning banner */}
                {hasActiveFilters && (
                  <div className="flex items-center gap-3 rounded-lg px-4 py-2.5 text-xs" style={{ background:"rgba(245,158,11,0.07)", borderLeft:"3px solid #F59E0B" }}>
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" style={{ color:"#F59E0B" }} />
                    <span style={{ color:"#D4A84B", lineHeight:1.5 }}>
                      Insights reflect filtered data only ({activeFilterDesc}). Clear filters to analyse the full portfolio.
                    </span>
                    <button onClick={clearFilters} className="ml-auto flex-shrink-0 text-xs px-2.5 py-1 rounded font-medium" style={{ background:"rgba(245,158,11,0.15)", color:"#F59E0B", border:"1px solid rgba(245,158,11,0.3)" }}>
                      Clear Filters
                    </button>
                  </div>
                )}

                {/* Hero card */}
                <div className="rounded-lg border p-4 sm:p-5 flex items-start gap-4 sm:gap-6"
                  style={{ background:"var(--card)", borderColor:"var(--border)", borderLeft:"2px solid #C8A050" }}>
                  <div className="flex-shrink-0">
                    <div className="sm:hidden"><PulseRing score={score} size={64} /></div>
                    <div className="hidden sm:block"><PulseRing score={score} size={88} /></div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs uppercase tracking-widest mb-1" style={{ color:"#C8A050" }}>Overall Pulse Score</div>
                    <div className="font-terminal text-3xl font-bold" style={{ color:status==="Strong"?"#4ADE80":status==="Good"?"#4A9EFF":status==="Warning"?"#F59E0B":"#EF4444" }}>
                      {status}
                    </div>
                    {hasActiveFilters && (
                      <span className="inline-block mt-1 mb-0.5 text-xs px-2 py-0.5 rounded-full" style={{ background:"rgba(245,158,11,0.15)", color:"#F59E0B", border:"1px solid rgba(245,158,11,0.25)" }}>
                        Filtered view
                      </span>
                    )}
                    <div className="flex gap-4 mt-1.5 text-xs font-terminal" style={{ color:"var(--muted-foreground)" }}>
                      <span>ROAS {fmtX(kpis.roas)}</span>
                      <span>CVR {fmtPct(kpis.cvr)}</span>
                      <span>Profit {fmt(kpis.profit,sym)}</span>
                      <span>Margin {fmtPct(kpis.profitMargin)}</span>
                    </div>
                    {insightAttribution && (
                      <div className="mt-3 flex items-center gap-1.5 text-xs flex-wrap">
                        <Database className="w-3 h-3 flex-shrink-0" style={{ color:"#6B6980" }} />
                        <span style={{ color:"#6B6980" }}>Analysis based on: {insightAttribution}</span>
                        {hasActiveFilters
                          ? <span style={{ color:"#F59E0B" }}>· ⚠ not full portfolio</span>
                          : <span style={{ color:"#6B6980" }}>· full dataset</span>
                        }
                      </div>
                    )}
                  </div>
                </div>

                {activeInsights.hasAlerts && (
                  <InsightCard title="⚠ Alerts" alertStyle>
                    <ul className="space-y-2">
                      {activeInsights.alerts.map((a,i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <XCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color:i===0&&a.includes("Overall")?"#C8A050":"#EF4444" }} />
                          <span style={{ color:"#F0EEE8", lineHeight:1.6 }}>{a}</span>
                        </li>
                      ))}
                    </ul>
                  </InsightCard>
                )}

                <InsightCard title="Executive Summary">
                  <p className="text-sm" style={{ color:"#F0EEE8", lineHeight:1.7 }}>{activeInsights.executive}</p>
                </InsightCard>

                <InsightCard title="Main Diagnosis">
                  <p className="text-sm" style={{ color:"#F0EEE8", lineHeight:1.7 }}>{activeInsights.diagnosis}</p>
                </InsightCard>

                <InsightCard title="Likely Causes">
                  <ul className="space-y-2">
                    {activeInsights.causes.map((c,i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span style={{ color:"#C8A050", flexShrink:0, marginTop:"0.15em" }}>▸</span>
                        <span style={{ color:"#F0EEE8", lineHeight:1.6 }}>{c}</span>
                      </li>
                    ))}
                  </ul>
                </InsightCard>

                <InsightCard title="Recommended Actions">
                  <ol className="space-y-2">
                    {activeInsights.actions.map((a,i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm">
                        <span className="font-terminal font-bold flex-shrink-0 mt-0.5" style={{ color:"#C8A050", minWidth:"1.2em" }}>{i+1}.</span>
                        <span style={{ color:"#F0EEE8", lineHeight:1.6 }}>{a}</span>
                      </li>
                    ))}
                  </ol>
                </InsightCard>

                {activeInsights.abTests.length > 0 && (
                  <InsightCard title="Suggested A/B Tests">
                    <div className="flex justify-end mb-3">
                      <button
                        onClick={() => {
                          if (!computed || aiLoading) return;
                          void rerollABTests();
                        }}
                        disabled={aiLoading}
                        className="text-xs px-3 py-1.5 rounded border font-medium"
                        style={{ borderColor:"#C8A050", color:"#C8A050", background:"rgba(200,160,80,0.07)", opacity: aiLoading ? 0.5 : 1 }}
                      >
                        New A/B ideas
                      </button>
                    </div>
                    <div className="space-y-3">
                      {activeInsights.abTests.map((t,i) => (
                        <div key={i} className="rounded-lg p-3" style={{ background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.07)" }}>
                          <div className="text-sm font-semibold mb-1" style={{ color:"#C8A050" }}>TEST: {t.test}</div>
                          {t.where && <div className="text-xs mb-1.5" style={{ color:"#8A8880" }}>WHERE: {t.where}</div>}
                          {t.hypothesis && <div className="text-sm" style={{ color:"#F0EEE8", lineHeight:1.6 }}>{t.hypothesis}</div>}
                          {!t.where && !t.hypothesis && <div className="text-sm" style={{ color:"#F0EEE8", lineHeight:1.6 }}>{t.test}</div>}
                        </div>
                      ))}
                    </div>
                  </InsightCard>
                )}

                <InsightCard title="Risks to Watch">
                  <ul className="space-y-2">
                    {activeInsights.risks.map((r,i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color:"#F59E0B" }} />
                        <span style={{ color:"#F0EEE8", lineHeight:1.6 }}>{r}</span>
                      </li>
                    ))}
                  </ul>
                </InsightCard>
              </>
            ) : null}
          </div>
        )}

        {/* ── SETTINGS TAB ──────────────────────────────────────────── */}
        {activeTab === "settings" && (
          <div className="space-y-5 max-w-2xl">
            <h2 className="font-semibold text-sm uppercase tracking-widest" style={{ color:"#C8A050" }}>Settings</h2>

            {/* Basic settings */}
            {[
              { label:"Default Currency", content:(
                <div className="flex gap-2">
                  {(["EUR","USD","GBP"] as const).map(c => (
                    <button key={c} onClick={() => setSettings(s => ({ ...s, currency:c }))}
                      className="px-4 py-1.5 rounded text-xs font-medium border uppercase tracking-wider"
                      style={settings.currency===c?{background:"rgba(200,160,80,0.12)",borderColor:"#C8A050",color:"#C8A050"}:{background:"var(--secondary)",borderColor:"var(--border)",color:"var(--muted-foreground)"}}>
                      {c} {CURRENCIES[c]}
                    </button>
                  ))}
                </div>
              )},
              { label:"Summary Type", content:(
                <div className="flex gap-2">
                  {(["manager","specialist"] as const).map(t => (
                    <button key={t} onClick={() => setSettings(s => ({ ...s, summaryType:t }))}
                      className="px-4 py-1.5 rounded text-xs font-medium border capitalize tracking-wider"
                      style={settings.summaryType===t?{background:"rgba(200,160,80,0.12)",borderColor:"#C8A050",color:"#C8A050"}:{background:"var(--secondary)",borderColor:"var(--border)",color:"var(--muted-foreground)"}}>
                      {t}
                    </button>
                  ))}
                </div>
              )},
              { label:"AI Mode", content:(
                <div className="flex items-center gap-3">
                  <span className="px-4 py-1.5 rounded text-xs font-medium border uppercase tracking-wider" style={{ background:"rgba(74,222,128,0.08)",borderColor:"#4ADE80",color:"#4ADE80" }}>● Live AI — Connected</span>
                  <span className="text-xs" style={{ color:"#6B6980" }}>via AnyAPI proxy · OpenAI-compatible · backend secured</span>
                </div>
              )},
            ].map(({ label, content }) => (
              <div key={label} className="rounded-lg border p-5" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                <div className="text-xs uppercase tracking-widest font-medium mb-3" style={{ color:"var(--muted-foreground)" }}>{label}</div>
                {content}
              </div>
            ))}

            {/* Data Connections — expanded cards */}
            <div className="rounded-lg border overflow-hidden" style={{ borderColor:"var(--border)" }}>
              <div className="px-5 py-3 border-b" style={{ background:"var(--card)", borderColor:"var(--border)" }}>
                <div className="text-xs uppercase tracking-widest font-medium" style={{ color:"var(--muted-foreground)" }}>Data Connections</div>
              </div>
              <div className="p-4 space-y-3" style={{ background:"var(--card)" }}>
                {CONNECTORS.map(conn => (
                  <ConnectorSettingsCard
                    key={conn.id}
                    conn={conn}
                    connectedSource={connectedSources[conn.id]}
                    onConnect={setConnectModal}
                    onSync={handleSync}
                  />
                ))}
              </div>
            </div>

            {/* API-ready architecture badge */}
            <div className="rounded-lg border p-5 flex items-start gap-3" style={{ background:"#0E0E16", borderColor:"var(--border)" }}>
              <Link className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color:"#C8A050" }} />
              <div>
                <div className="text-xs uppercase tracking-widest font-semibold mb-1" style={{ color:"#C8A050" }}>API-Ready Architecture</div>
                <p className="text-xs" style={{ color:"var(--muted-foreground)", lineHeight:1.7 }}>
                  Built with a normalised data layer. Any connected source feeds the same KPI engine and insight logic. Adding a new connector — Google Ads, Meta, GA4, or a custom API — requires only a mapping layer; all scoring, pattern detection, and insight generation works immediately.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="hidden sm:block border-t mt-12" style={{ borderColor:"var(--border)" }}>
        <div className="max-w-screen-xl mx-auto px-5 py-8 text-center space-y-4">
          <p className="text-sm italic" style={{ color:"var(--muted-foreground)", fontFamily:"Georgia, serif" }}>
            "Performance Pulse was built to reflect how performance marketing decisions should work: data first, diagnosis second, action third."
          </p>
          {/* API-ready footnote */}
          <div className="flex items-center justify-center gap-2 text-xs" style={{ color:"#6B6980" }}>
            <Database className="w-3 h-3" />
            <span>Built with a normalised data layer. Any connected source feeds the same KPI engine and insight logic.</span>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {["Performance marketing logic","KPI analysis","CRO thinking","Dashboard design","AI-assisted insight generation","API-ready architecture","Front-end development","Data normalisation"].map(tag => (
              <span key={tag} className="text-xs px-2 py-0.5 rounded border"
                style={{ borderColor:"var(--border)", color:"var(--muted-foreground)", background:"var(--secondary)" }}>
                {tag}
              </span>
            ))}
          </div>
        </div>
      </footer>

      {/* Mobile bottom nav — fixed, hidden on sm+ */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-50 border-t" style={{ background:"rgba(10,10,15,0.97)", backdropFilter:"blur(12px)", borderColor:"var(--border)" }}>
        <div className="grid grid-cols-4 h-16">
          {navItems.map(({ id, label }) => (
            <button key={id} onClick={() => setActiveTab(id)}
              className="flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors relative"
              style={{ color: activeTab === id ? "#C8A050" : "#6B6980" }}>
              {activeTab === id && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-b-full" style={{ background:"#C8A050" }} />
              )}
              {id === "dashboard" && <BarChart2 className="w-5 h-5" />}
              {id === "data"      && <Database  className="w-5 h-5" />}
              {id === "insights"  && <Brain     className="w-5 h-5" />}
              {id === "settings"  && <Settings2 className="w-5 h-5" />}
              <span>{label}</span>
              {id === "data" && data.length > 0 && (
                <span className="absolute top-2.5 right-5 w-1.5 h-1.5 rounded-full" style={{ background:"#4ADE80", boxShadow:"0 0 4px #4ADE80" }} />
              )}
            </button>
          ))}
        </div>
      </nav>

      {connectModal && (
        <ConnectModal
          connector={connectModal}
          onClose={() => setConnectModal(null)}
          onConnected={handleConnected}
          onSync={handleSync}
        />
      )}

      {/* Spin keyframe for refresh icon */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
