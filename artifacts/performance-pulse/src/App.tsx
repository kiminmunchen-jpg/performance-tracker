import { useState, useMemo, useCallback, useRef } from "react";
import Papa from "papaparse";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, RadialBarChart, RadialBar
} from "recharts";
import {
  Upload, Play, Plus, BarChart2, Database, Brain, Settings,
  TrendingUp, TrendingDown, AlertTriangle, CheckCircle, XCircle,
  Copy, Check, ChevronDown, ChevronUp, Filter, X, Zap, ArrowUpRight,
  ArrowDownRight, Minus
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Row {
  id: string;
  date: string;
  market: string;
  campaign: string;
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  revenue: number;
  profit: number;
  device: string;
  destination: string;
  supplier: string;
  funnelStep: string;
}

interface KPIs {
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  revenue: number;
  profit: number;
  ctr: number | null;
  cpc: number | null;
  cvr: number | null;
  cpa: number | null;
  roas: number | null;
  profitMargin: number | null;
  profitPerConv: number | null;
}

interface SegmentRow extends KPIs {
  market: string;
  campaign: string;
  device: string;
  pulseScore: number;
  status: string;
}

interface Pattern {
  type: string;
  text: string;
}

interface Settings {
  currency: "EUR" | "USD" | "GBP";
  summaryType: "manager" | "specialist";
  theme: "dark" | "light" | "system";
}

// ─── Demo Data ────────────────────────────────────────────────────────────────

const DEMO_DATA: Row[] = [
  { id:"1", date:"2024-01-01", market:"SE", campaign:"Brand Search", impressions:45000, clicks:2700, cost:1350, conversions:162, revenue:8100, profit:6750, device:"Desktop", destination:"Homepage", supplier:"Google", funnelStep:"Search Results" },
  { id:"2", date:"2024-01-01", market:"SE", campaign:"Brand Search", impressions:22000, clicks:1100, cost:660, conversions:66, revenue:3300, profit:2640, device:"Mobile", destination:"Homepage", supplier:"Google", funnelStep:"Search Results" },
  { id:"3", date:"2024-01-02", market:"DK", campaign:"Generic Keywords", impressions:80000, clicks:6400, cost:3840, conversions:64, revenue:3200, profit:-640, device:"Desktop", destination:"Search Results", supplier:"Google", funnelStep:"Options" },
  { id:"4", date:"2024-01-02", market:"DK", campaign:"Generic Keywords", impressions:50000, clicks:4000, cost:2400, conversions:40, revenue:2000, profit:-400, device:"Mobile", destination:"Search Results", supplier:"Google", funnelStep:"Options" },
  { id:"5", date:"2024-01-03", market:"NO", campaign:"Retargeting", impressions:8000, clicks:240, cost:480, conversions:38, revenue:3800, profit:3320, device:"Desktop", destination:"Checkout", supplier:"Meta", funnelStep:"Checkout" },
  { id:"6", date:"2024-01-03", market:"NO", campaign:"Retargeting", impressions:5000, clicks:150, cost:300, conversions:24, revenue:2400, profit:2100, device:"Mobile", destination:"Checkout", supplier:"Meta", funnelStep:"Checkout" },
  { id:"7", date:"2024-01-04", market:"DE", campaign:"Competitor Bidding", impressions:35000, clicks:700, cost:2800, conversions:14, revenue:1400, profit:-1400, device:"Desktop", destination:"Options", supplier:"Google", funnelStep:"Options" },
  { id:"8", date:"2024-01-04", market:"DE", campaign:"Competitor Bidding", impressions:28000, clicks:560, cost:2240, conversions:11, revenue:1100, profit:-1140, device:"Mobile", destination:"Options", supplier:"Google", funnelStep:"Options" },
  { id:"9", date:"2024-01-05", market:"UK", campaign:"Upsell Campaign", impressions:12000, clicks:480, cost:960, conversions:72, revenue:7200, profit:6240, device:"Desktop", destination:"Upgrade", supplier:"Google", funnelStep:"Upgrade" },
  { id:"10", date:"2024-01-05", market:"UK", campaign:"Upsell Campaign", impressions:9000, clicks:360, cost:720, conversions:54, revenue:5400, profit:4680, device:"Mobile", destination:"Upgrade", supplier:"Google", funnelStep:"Upgrade" },
  { id:"11", date:"2024-01-06", market:"SE", campaign:"Brand Search", impressions:48000, clicks:2880, cost:1440, conversions:173, revenue:8650, profit:7210, device:"Desktop", destination:"Homepage", supplier:"Google", funnelStep:"Search Results" },
  { id:"12", date:"2024-01-06", market:"DK", campaign:"Generic Keywords", impressions:82000, clicks:6560, cost:3936, conversions:66, revenue:3300, profit:-636, device:"Desktop", destination:"Search Results", supplier:"Google", funnelStep:"Options" },
  { id:"13", date:"2024-01-07", market:"NO", campaign:"Retargeting", impressions:8200, clicks:246, cost:492, conversions:39, revenue:3900, profit:3408, device:"Desktop", destination:"Checkout", supplier:"Meta", funnelStep:"Checkout" },
  { id:"14", date:"2024-01-07", market:"UK", campaign:"Upsell Campaign", impressions:13000, clicks:520, cost:1040, conversions:78, revenue:7800, profit:6760, device:"Desktop", destination:"Upgrade", supplier:"Google", funnelStep:"Upgrade" },
  { id:"15", date:"2024-01-08", market:"DE", campaign:"Competitor Bidding", impressions:36000, clicks:720, cost:2880, conversions:14, revenue:1400, profit:-1480, device:"Desktop", destination:"Options", supplier:"Google", funnelStep:"Options" },
];

// ─── Column Mapping ───────────────────────────────────────────────────────────

function normalizeKey(k: string): string {
  return k.toLowerCase().trim().replace(/\s+/g,"");
}

const COLUMN_MAP: Record<string, keyof Row> = {
  cost: "cost", spend: "cost", adspend: "cost",
  conversions: "conversions", bookings: "conversions", sales: "conversions",
  revenue: "revenue", turnover: "revenue",
  campaign: "campaign", campaignname: "campaign",
  market: "market", country: "market", sourcemarket: "market",
  impressions: "impressions", views: "impressions",
  clicks: "clicks", visits: "clicks",
  device: "device", platform: "device",
  funnelstep: "funnelStep", funnelstep2: "funnelStep", step: "funnelStep",
  date: "date", id: "id", profit: "profit",
  destination: "destination", supplier: "supplier",
};

function parseRow(raw: Record<string, string>, idx: number): Row {
  const mapped: Partial<Row> & Record<string, string|number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const nk = normalizeKey(k);
    const target = COLUMN_MAP[nk];
    if (target) (mapped as Record<string, string|number>)[target] = v;
  }
  const n = (k: keyof Row) => {
    const val = parseFloat(String(mapped[k] ?? "0"));
    return isNaN(val) ? 0 : val;
  };
  const impressions = n("impressions");
  const clicks = n("clicks");
  const cost = n("cost");
  const conversions = n("conversions");
  const revenue = n("revenue");
  const profit = mapped.profit !== undefined ? n("profit") : revenue - cost;
  return {
    id: String(mapped.id ?? idx + 1),
    date: String(mapped.date ?? "2024-01-01"),
    market: String(mapped.market ?? "Unknown"),
    campaign: String(mapped.campaign ?? "Unknown"),
    impressions, clicks, cost, conversions, revenue, profit,
    device: String(mapped.device ?? "Desktop"),
    destination: String(mapped.destination ?? ""),
    supplier: String(mapped.supplier ?? ""),
    funnelStep: String(mapped.funnelStep ?? ""),
  };
}

// ─── KPI Calculations ─────────────────────────────────────────────────────────

function calcKPIs(rows: Row[]): KPIs {
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  const clicks = rows.reduce((s, r) => s + r.clicks, 0);
  const cost = rows.reduce((s, r) => s + r.cost, 0);
  const conversions = rows.reduce((s, r) => s + r.conversions, 0);
  const revenue = rows.reduce((s, r) => s + r.revenue, 0);
  const profit = rows.reduce((s, r) => s + r.profit, 0);
  return {
    impressions,
    clicks,
    cost,
    conversions,
    revenue,
    profit,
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
  const cvr = kpis.cvr ?? 0;
  const roas = kpis.roas ?? 0;
  const profit = kpis.profit;
  const profitMargin = kpis.profitMargin ?? 0;
  const cpc = kpis.cpc ?? 0;
  const cpa = kpis.cpa ?? 0;
  const clicks = kpis.clicks;
  const conversions = kpis.conversions;

  if (cvr > 0.04) score += 15;
  else if (cvr >= 0.02) score += 8;
  if (roas > 4) score += 15;
  else if (roas >= 2) score += 8;
  if (profit > 0) score += 15;
  if (profitMargin > 0.2) score += 10;
  if (avgCPC > 0 && cpc < avgCPC) score += 5;

  if (cvr < 0.01 && clicks > 0) score -= 15;
  if (roas < 1 && kpis.cost > 0) score -= 15;
  if (profit < 0) score -= 20;
  if (avgCPA > 0 && cpa > avgCPA * 1.5) score -= 10;
  if (clicks > 100 && conversions / clicks < 0.01) score -= 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

function pulseStatus(score: number): string {
  if (score >= 80) return "Strong";
  if (score >= 60) return "Good";
  if (score >= 40) return "Warning";
  return "Critical";
}

function statusColor(status: string): string {
  switch (status) {
    case "Strong": return "text-emerald-400";
    case "Good": return "text-blue-400";
    case "Warning": return "text-amber-400";
    case "Critical": return "text-red-400";
    default: return "text-slate-400";
  }
}

function statusBg(status: string): string {
  switch (status) {
    case "Strong": return "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
    case "Good": return "bg-blue-500/10 text-blue-400 border border-blue-500/20";
    case "Warning": return "bg-amber-500/10 text-amber-400 border border-amber-500/20";
    case "Critical": return "bg-red-500/10 text-red-400 border border-red-500/20";
    default: return "bg-slate-500/10 text-slate-400 border border-slate-500/20";
  }
}

// ─── Pattern Detection ────────────────────────────────────────────────────────

function detectPatterns(kpis: KPIs): Pattern[] {
  const patterns: Pattern[] = [];
  const cvr = kpis.cvr ?? 0;
  const roas = kpis.roas ?? 0;
  const clicks = kpis.clicks;
  const conversions = kpis.conversions;
  const profit = kpis.profit;
  const cost = kpis.cost;

  const pct = (n: number) => (n * 100).toFixed(1) + "%";
  const fmt = (n: number) => n.toFixed(2);

  if (clicks > 200 && cvr < 0.02) {
    patterns.push({ type: "warn", text: `High clicks (${clicks.toLocaleString()}) but low CVR (${pct(cvr)}) — traffic is coming in but not converting efficiently.` });
  }
  if (clicks < 300 && cvr > 0.08 && conversions > 0) {
    patterns.push({ type: "opportunity", text: `Limited traffic (${clicks.toLocaleString()} clicks) but strong CVR (${pct(cvr)}) — high value signal with scaling potential.` });
  }
  if (conversions > 0 && profit < 0) {
    const cpa = kpis.cpa ?? 0;
    patterns.push({ type: "critical", text: `Campaign converts (${conversions} conversions, CPA €${fmt(cpa)}) but economics are weak — profit is negative at €${fmt(profit)}.` });
  }
  if (roas > 3.5 && clicks < 400) {
    patterns.push({ type: "opportunity", text: `Strong ROAS of ${fmt(roas)}x on limited traffic (${clicks.toLocaleString()} clicks) — efficiency signal, consider scaling carefully.` });
  }
  if (cost > 2000 && roas < 1.5 && cost > 0) {
    patterns.push({ type: "warn", text: `High spend (€${cost.toLocaleString()}) with weak ROAS (${fmt(roas)}x) — spend increasing faster than performance.` });
  }
  if (roas > 3 && profit > 0 && (kpis.profitMargin ?? 0) > 0.3) {
    patterns.push({ type: "strong", text: `Strong ROAS (${fmt(roas)}x), positive profit (€${fmt(profit)}), solid margins (${pct(kpis.profitMargin ?? 0)}) — candidate for controlled scaling.` });
  }
  return patterns;
}

// ─── Insight Engine ───────────────────────────────────────────────────────────

// Future: replace this block with a real API call to OpenAI/Claude/Gemini
// using the same calculatedKpis and detectedPatterns objects

function generateInsight(kpis: KPIs, patterns: Pattern[], summaryType: "manager" | "specialist", funnelSteps: string[], currency: string): Record<string, string> {
  const fmt = (n: number) => `${currency}${n.toFixed(0)}`;
  const pct = (n: number | null) => n !== null ? (n * 100).toFixed(1) + "%" : "N/A";
  const fmtD = (n: number | null) => n !== null ? n.toFixed(2) : "N/A";
  const cvr = kpis.cvr ?? 0;
  const roas = kpis.roas ?? 0;
  const cpa = kpis.cpa ?? 0;
  const status = pulseStatus(calcPulseScore(kpis, kpis.cpc ?? 0, cpa));
  const hasCritical = patterns.some(p => p.type === "critical");
  const hasOpportunity = patterns.some(p => p.type === "opportunity");

  const abTests: Record<string, string[]> = {
    Checkout: ["Reassurance text near CTA (e.g. 'Secure booking, cancel anytime')", "Shorter form — remove optional fields", "Trust signals: reviews, security badges, guarantees", "Payment method clarity and variety"],
    Options: ["Benefit-led copy over feature-led", "Social proof: '2,400 travellers chose this option'", "'Recommended' badge on best-value option", "Highlight what's included vs excluded clearly"],
    Upgrade: ["Clearer value comparison table", "Reduce number of upgrade tiers shown", "Emphasise the price difference, not the absolute price", "Add urgency signal for upgrade deadline"],
    "Search Results": ["Test clearer offer cards with key benefits upfront", "Add trust signals (rating, reviews count) to listings", "Test sorting logic: popularity vs. price vs. relevance", "Simplify the visual hierarchy — fewer competing CTAs"],
  };

  const uniqueSteps = [...new Set(funnelSteps.filter(Boolean))];
  const abList = uniqueSteps.flatMap(s => abTests[s] ?? []).slice(0, 4);

  if (summaryType === "manager") {
    return {
      executive: `Overall performance is ${status.toLowerCase()}. Spend of ${fmt(kpis.cost)} is generating ${fmt(kpis.revenue)} in revenue (ROAS ${fmtD(kpis.roas)}x). ${kpis.profit > 0 ? `The portfolio is profitable at ${fmt(kpis.profit)}.` : `The portfolio is currently loss-making at ${fmt(kpis.profit)}.`}`,
      diagnosis: hasCritical
        ? `One or more campaigns are converting but losing money — the economics need urgent review before scaling.`
        : hasOpportunity
        ? `There are scaling opportunities where efficiency is strong but volume is low.`
        : `Performance is ${status.toLowerCase()}. ${roas > 2 ? "ROAS is healthy." : "ROAS needs improvement."} ${cvr > 0.03 ? "Conversion rates are solid." : "Conversion rates are below target."}`,
      causes: kpis.profit < 0
        ? `Revenue per conversion may be too low for the current cost levels. CPA of ${fmt(cpa)} against average revenue suggests the pricing or offer structure needs review.`
        : cvr < 0.02
        ? `Low CVR (${pct(kpis.cvr)}) is the primary drag. The funnel is losing most visitors before they convert — likely a relevance or UX issue in the mid-funnel.`
        : `Efficiency looks reasonable. Main risk is whether current spend levels are sustainable as scale increases.`,
      actions: hasCritical
        ? `1. Pause or cap spend on loss-making campaigns. 2. Review bid strategy — move from clicks to target CPA/ROAS. 3. Validate offer economics before resuming.`
        : hasOpportunity
        ? `1. Increase budget allocation to high-ROAS, low-traffic segments. 2. Expand audience targeting on strong performers. 3. Run incrementality test before scaling.`
        : `1. Maintain current allocation on Strong/Good segments. 2. Set clear pause triggers for Warning/Critical segments. 3. Review budget pacing weekly.`,
      abTests: abList.length > 0 ? abList.join(" · ") : "No specific funnel step data available for targeted A/B recommendations.",
      risks: `${roas < 1.5 ? "ROAS is close to break-even — any increase in CPC could push spend efficiency negative. " : ""}${cvr < 0.02 ? "CVR is low — if traffic quality declines further, CPA will spike. " : ""}Watch for seasonality effects and competitor bid changes.`,
    };
  } else {
    return {
      executive: `Spend: ${fmt(kpis.cost)} | Revenue: ${fmt(kpis.revenue)} | ROAS: ${fmtD(kpis.roas)}x | CVR: ${pct(kpis.cvr)} | CPA: ${fmt(cpa)} | Profit: ${fmt(kpis.profit)} | Margin: ${pct(kpis.profitMargin)} | Pulse: ${calcPulseScore(kpis, kpis.cpc ?? 0, cpa)}/100`,
      diagnosis: `Primary KPI issue: ${cvr < 0.02 ? `CVR at ${pct(kpis.cvr)} — clicks are not converting. Funnel leak likely between click and conversion page.` : roas < 2 ? `ROAS at ${fmtD(kpis.roas)}x — revenue generation per spend unit is below target threshold of 2x.` : `KPI profile looks healthy. CVR ${pct(kpis.cvr)}, ROAS ${fmtD(kpis.roas)}x, CPA ${fmt(cpa)}.`}`,
      causes: `${cvr < 0.02 ? `CVR gap (target >3%, actual ${pct(kpis.cvr)}): likely causes are poor message-match between ad and landing page, or friction in the mid-funnel step. ` : ""}${cpa > 50 ? `CPA of ${fmt(cpa)} is elevated — check bid strategies and audience overlap. ` : ""}${roas < 1.5 ? `ROAS below 1.5x (actual ${fmtD(kpis.roas)}x): revenue per booking is not covering acquisition cost at current CPCs. ` : ""}${kpis.profit > 0 ? `Profit positive at ${fmt(kpis.profit)} — margin at ${pct(kpis.profitMargin)}.` : `Profit negative (${fmt(kpis.profit)}) — CPA vs. revenue per conversion misaligned.`}`,
      actions: `1. Segment by device and market — identify if CVR gap is concentrated. 2. ${cvr < 0.02 ? "Audit the funnel step with highest drop-off rate." : "Maintain bids on high-ROAS segments."} 3. ${roas < 2 ? "Review bid caps — target CPA mode may outperform manual CPCs." : "Test budget uplift on best segments in 20% increments."} 4. Run frequency analysis to rule out ad fatigue on Meta placements.`,
      abTests: abList.length > 0 ? abList.join(" · ") : "Load data with funnelStep column to get targeted test recommendations.",
      risks: `CTR: ${pct(kpis.ctr)} | CPC: ${fmt(kpis.cpc ?? 0)} | Watch: ${cpa > 40 ? "CPA trending high — monitor daily. " : ""}${(kpis.profitMargin ?? 0) < 0.1 ? "Thin margins — any CPC increase will push to loss. " : ""}${cvr < 0.015 ? "CVR critically low — pause if no improvement within 7 days. " : ""}Benchmark CTR/CVR against vertical norms weekly.`,
    };
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────────

const CURRENCIES: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };

function fmt(n: number | null, prefix = "€", decimals = 0): string {
  if (n === null) return "N/A";
  if (!isFinite(n)) return "N/A";
  return `${prefix}${n.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

function fmtPct(n: number | null): string {
  if (n === null) return "N/A";
  return (n * 100).toFixed(1) + "%";
}

function fmtX(n: number | null): string {
  if (n === null) return "N/A";
  return n.toFixed(2) + "x";
}

// ─── Components ───────────────────────────────────────────────────────────────

function Badge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${statusBg(status)}`}>
      {status}
    </span>
  );
}

function PulseRing({ score, size = 80 }: { score: number; size?: number }) {
  const status = pulseStatus(score);
  const color = status === "Strong" ? "#10b981" : status === "Good" ? "#60a5fa" : status === "Warning" ? "#f59e0b" : "#f87171";
  const circumference = 2 * Math.PI * 28;
  const dashOffset = circumference * (1 - score / 100);
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 64 64" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
        <circle cx="32" cy="32" r="28" fill="none" stroke={color} strokeWidth="5"
          strokeDasharray={circumference} strokeDashoffset={dashOffset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.5s ease" }} />
      </svg>
      <span className="absolute text-sm font-bold" style={{ color }}>{score}</span>
    </div>
  );
}

function KpiCard({ label, value, sub, trend }: { label: string; value: string; sub?: string; trend?: "up" | "down" | "neutral" }) {
  return (
    <div className="bg-card rounded-xl p-4 border border-border/50 flex flex-col gap-1">
      <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{label}</span>
      <span className="text-2xl font-bold text-foreground">{value}</span>
      {sub && (
        <span className={`text-xs flex items-center gap-1 ${trend === "up" ? "text-emerald-400" : trend === "down" ? "text-red-400" : "text-muted-foreground"}`}>
          {trend === "up" && <ArrowUpRight className="w-3 h-3" />}
          {trend === "down" && <ArrowDownRight className="w-3 h-3" />}
          {trend === "neutral" && <Minus className="w-3 h-3" />}
          {sub}
        </span>
      )}
    </div>
  );
}

function PatternIcon({ type }: { type: string }) {
  if (type === "strong") return <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />;
  if (type === "critical") return <XCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />;
  if (type === "opportunity") return <Zap className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />;
  return <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />;
}

// ─── Main App ─────────────────────────────────────────────────────────────────

type NavTab = "dashboard" | "data" | "insights" | "settings";

export default function App() {
  const [data, setData] = useState<Row[]>([]);
  const [view, setView] = useState<"landing" | "app">("landing");
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [settings, setSettings] = useState<Settings>({ currency: "EUR", summaryType: "manager", theme: "dark" });
  const [filterMarket, setFilterMarket] = useState("All");
  const [filterCampaign, setFilterCampaign] = useState("All");
  const [filterDevice, setFilterDevice] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [copied, setCopied] = useState(false);
  const [manualForm, setManualForm] = useState<Partial<Row>>({});
  const [showManual, setShowManual] = useState(false);
  const [sortCol, setSortCol] = useState<string>("pulseScore");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const fileRef = useRef<HTMLInputElement>(null);
  const sym = CURRENCIES[settings.currency] ?? "€";

  const loadDemo = useCallback(() => {
    setData(DEMO_DATA);
    setView("app");
    setActiveTab("dashboard");
  }, []);

  const handleCSV = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = (results.data as Record<string, string>[]).map((r, i) => parseRow(r, i));
        setData(rows);
        setView("app");
        setActiveTab("dashboard");
      },
    });
  }, []);

  const addManualRow = useCallback(() => {
    if (!manualForm.campaign || !manualForm.market) return;
    const idx = data.length;
    const revenue = parseFloat(String(manualForm.revenue ?? "0")) || 0;
    const cost = parseFloat(String(manualForm.cost ?? "0")) || 0;
    const row: Row = {
      id: String(idx + 1),
      date: String(manualForm.date ?? new Date().toISOString().split("T")[0]),
      market: String(manualForm.market ?? ""),
      campaign: String(manualForm.campaign ?? ""),
      impressions: parseFloat(String(manualForm.impressions ?? "0")) || 0,
      clicks: parseFloat(String(manualForm.clicks ?? "0")) || 0,
      cost,
      conversions: parseFloat(String(manualForm.conversions ?? "0")) || 0,
      revenue,
      profit: manualForm.profit !== undefined ? parseFloat(String(manualForm.profit)) : revenue - cost,
      device: String(manualForm.device ?? "Desktop"),
      destination: String(manualForm.destination ?? ""),
      supplier: String(manualForm.supplier ?? ""),
      funnelStep: String(manualForm.funnelStep ?? ""),
    };
    setData(prev => [...prev, row]);
    setManualForm({});
    setShowManual(false);
    if (view === "landing") { setView("app"); setActiveTab("data"); }
  }, [data, manualForm, view]);

  // Compute filtered & enriched data
  const { filteredRows, allKPIs, segments, patterns, insights, timeChart, marketCVR, campaignProfit, avgCPC, avgCPA } = useMemo(() => {
    if (data.length === 0) {
      return { filteredRows: [], allKPIs: calcKPIs([]), segments: [], patterns: [], insights: {}, timeChart: [], marketCVR: [], campaignProfit: [], avgCPC: 0, avgCPA: 0 };
    }

    const globalKPIs = calcKPIs(data);
    const globalCPC = globalKPIs.cpc ?? 0;
    const globalCPA = globalKPIs.cpa ?? 0;

    // Segments for filter options
    const markets = [...new Set(data.map(r => r.market))];
    const campaigns = [...new Set(data.map(r => r.campaign))];
    const devices = [...new Set(data.map(r => r.device))];

    // Apply filters
    let filtered = data;
    if (filterMarket !== "All") filtered = filtered.filter(r => r.market === filterMarket);
    if (filterCampaign !== "All") filtered = filtered.filter(r => r.campaign === filterCampaign);
    if (filterDevice !== "All") filtered = filtered.filter(r => r.device === filterDevice);

    const filteredKPIs = calcKPIs(filtered);

    // Segment table: group by market + campaign + device
    type SKey = string;
    const segMap = new Map<SKey, Row[]>();
    for (const r of filtered) {
      const key = `${r.market}||${r.campaign}||${r.device}`;
      if (!segMap.has(key)) segMap.set(key, []);
      segMap.get(key)!.push(r);
    }
    const segs: SegmentRow[] = [];
    for (const [key, rows] of segMap) {
      const [market, campaign, device] = key.split("||");
      const k = calcKPIs(rows);
      const ps = calcPulseScore(k, globalCPC, globalCPA);
      const st = pulseStatus(ps);
      segs.push({ ...k, market, campaign, device, pulseScore: ps, status: st });
    }

    // Apply status filter
    let segsFiltered = segs;
    if (filterStatus !== "All") segsFiltered = segs.filter(s => s.status === filterStatus);

    // Sort
    const sorted = [...segsFiltered].sort((a, b) => {
      const av = (a as Record<string, unknown>)[sortCol];
      const bv = (b as Record<string, unknown>)[sortCol];
      const an = typeof av === "number" ? av : 0;
      const bn = typeof bv === "number" ? bv : 0;
      return sortDir === "asc" ? an - bn : bn - an;
    });

    // Time series chart
    const byDate = new Map<string, { cost: number; revenue: number; conversions: number }>();
    for (const r of filtered) {
      if (!byDate.has(r.date)) byDate.set(r.date, { cost: 0, revenue: 0, conversions: 0 });
      const d = byDate.get(r.date)!;
      d.cost += r.cost; d.revenue += r.revenue; d.conversions += r.conversions;
    }
    const timeChart = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({
      date: date.slice(5), spend: Math.round(v.cost), revenue: Math.round(v.revenue), conversions: v.conversions,
    }));

    // CVR by market
    const mktMap = new Map<string, Row[]>();
    for (const r of filtered) {
      if (!mktMap.has(r.market)) mktMap.set(r.market, []);
      mktMap.get(r.market)!.push(r);
    }
    const marketCVR = [...mktMap.entries()].map(([mkt, rows]) => {
      const k = calcKPIs(rows);
      return { market: mkt, cvr: k.cvr !== null ? parseFloat((k.cvr * 100).toFixed(2)) : 0 };
    });

    // Profit by campaign
    const campMap = new Map<string, Row[]>();
    for (const r of filtered) {
      if (!campMap.has(r.campaign)) campMap.set(r.campaign, []);
      campMap.get(r.campaign)!.push(r);
    }
    const campaignProfit = [...campMap.entries()].map(([camp, rows]) => {
      const k = calcKPIs(rows);
      return { campaign: camp.length > 16 ? camp.slice(0, 14) + "…" : camp, profit: Math.round(k.profit) };
    });

    const pats = detectPatterns(filteredKPIs);
    const funnelSteps = [...new Set(filtered.map(r => r.funnelStep).filter(Boolean))];
    const ins = generateInsight(filteredKPIs, pats, settings.summaryType, funnelSteps, sym);

    return {
      filteredRows: filtered,
      allKPIs: filteredKPIs,
      segments: sorted,
      patterns: pats,
      insights: ins,
      timeChart,
      marketCVR,
      campaignProfit,
      avgCPC: globalCPC,
      avgCPA: globalCPA,
      _markets: markets,
      _campaigns: campaigns,
      _devices: devices,
    } as ReturnType<typeof computeAll>;
  }, [data, filterMarket, filterCampaign, filterDevice, filterStatus, settings.summaryType, settings.currency, sortCol, sortDir, sym]);

  // Extract options for filters
  const markets = useMemo(() => ["All", ...new Set(data.map(r => r.market))], [data]);
  const campaigns = useMemo(() => ["All", ...new Set(data.map(r => r.campaign))], [data]);
  const devices = useMemo(() => ["All", ...new Set(data.map(r => r.device))], [data]);

  const overallScore = useMemo(() => calcPulseScore(allKPIs, avgCPC, avgCPA), [allKPIs, avgCPC, avgCPA]);
  const overallStatus = pulseStatus(overallScore);

  const copySummary = useCallback(() => {
    const text = [
      "PERFORMANCE PULSE SUMMARY",
      "─".repeat(40),
      `Executive: ${insights.executive ?? ""}`,
      `Diagnosis: ${insights.diagnosis ?? ""}`,
      `Actions: ${insights.actions ?? ""}`,
      `Risks: ${insights.risks ?? ""}`,
      "",
      "AI-assisted, data-grounded recommendations",
    ].join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [insights]);

  const handleSort = (col: string) => {
    if (sortCol === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortCol(col); setSortDir("desc"); }
  };

  const SortIcon = ({ col }: { col: string }) =>
    sortCol === col ? (sortDir === "desc" ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />) : null;

  // ── Landing ────────────────────────────────────────────────────────────────

  if (view === "landing") {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6">
        <div className="max-w-2xl w-full text-center space-y-8">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-medium mb-2">
              <Zap className="w-3.5 h-3.5" /> AI-Assisted Diagnostics
            </div>
            <h1 className="text-5xl font-extrabold tracking-tight text-foreground">
              Performance<span className="text-primary"> Pulse</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-lg mx-auto">
              AI-assisted campaign diagnostics for marketers who need action, not just reports.
            </p>
            <p className="text-sm text-muted-foreground/70 italic">
              Code calculates the numbers. AI explains what they mean.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button onClick={loadDemo} className="flex flex-col items-center gap-3 p-6 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-all shadow-lg hover:shadow-primary/25 hover:scale-[1.02]">
              <Play className="w-8 h-8" />
              <div>
                <div className="font-semibold text-sm">Load Demo Data</div>
                <div className="text-xs opacity-75 mt-0.5">5 markets · 5 campaigns</div>
              </div>
            </button>
            <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-3 p-6 rounded-xl bg-card border border-border hover:border-primary/50 transition-all hover:scale-[1.02]">
              <Upload className="w-8 h-8 text-primary" />
              <div>
                <div className="font-semibold text-sm">Upload CSV</div>
                <div className="text-xs text-muted-foreground mt-0.5">PapaParse powered</div>
              </div>
              <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCSV} />
            </button>
            <button onClick={() => { setShowManual(true); setView("app"); setActiveTab("data"); }} className="flex flex-col items-center gap-3 p-6 rounded-xl bg-card border border-border hover:border-primary/50 transition-all hover:scale-[1.02]">
              <Plus className="w-8 h-8 text-primary" />
              <div>
                <div className="font-semibold text-sm">Manual Entry</div>
                <div className="text-xs text-muted-foreground mt-0.5">Add rows manually</div>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-4 border-t border-border/50">
            {[
              { icon: <BarChart2 className="w-5 h-5" />, label: "KPI Engine", sub: "CTR · CVR · ROAS · CPA" },
              { icon: <Brain className="w-5 h-5" />, label: "AI Insights", sub: "Pattern detection & diagnosis" },
              { icon: <Zap className="w-5 h-5" />, label: "Pulse Score", sub: "0–100 performance index" },
            ].map(({ icon, label, sub }) => (
              <div key={label} className="flex flex-col items-center gap-1 text-center">
                <div className="text-primary">{icon}</div>
                <div className="text-sm font-medium text-foreground">{label}</div>
                <div className="text-xs text-muted-foreground">{sub}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── App Shell ──────────────────────────────────────────────────────────────

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: "dashboard", label: "Dashboard", icon: <BarChart2 className="w-4 h-4" /> },
    { id: "data", label: "Data", icon: <Database className="w-4 h-4" /> },
    { id: "insights", label: "Insights", icon: <Brain className="w-4 h-4" /> },
    { id: "settings", label: "Settings", icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className={`min-h-screen bg-background text-foreground flex flex-col ${settings.theme === "light" ? "light" : ""}`}>
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-screen-xl mx-auto px-4 h-14 flex items-center justify-between">
          <button onClick={() => setView("landing")} className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            <span className="font-bold text-sm tracking-tight">Performance<span className="text-primary">Pulse</span></span>
          </button>
          <nav className="flex items-center gap-1">
            {navItems.map(({ id, label, icon }) => (
              <button key={id} onClick={() => setActiveTab(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${activeTab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`}>
                {icon} <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Badge status={overallStatus} />
            {data.length === 0 && (
              <button onClick={loadDemo} className="text-xs px-2 py-1 rounded-md bg-primary text-primary-foreground">Load Demo</button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-screen-xl mx-auto w-full px-4 py-6">

        {/* ── DASHBOARD ─────────────────────────────────────────── */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* Filters */}
            <div className="flex flex-wrap gap-3 items-center">
              <Filter className="w-4 h-4 text-muted-foreground" />
              {[
                { label: "Market", val: filterMarket, opts: markets, set: setFilterMarket },
                { label: "Campaign", val: filterCampaign, opts: campaigns, set: setFilterCampaign },
                { label: "Device", val: filterDevice, opts: devices, set: setFilterDevice },
                { label: "Status", val: filterStatus, opts: ["All","Strong","Good","Warning","Critical"], set: setFilterStatus },
              ].map(({ label, val, opts, set }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">{label}:</span>
                  <select value={val} onChange={e => set(e.target.value)}
                    className="text-xs bg-card border border-border rounded-md px-2 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary">
                    {opts.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              ))}
              {(filterMarket !== "All" || filterCampaign !== "All" || filterDevice !== "All" || filterStatus !== "All") && (
                <button onClick={() => { setFilterMarket("All"); setFilterCampaign("All"); setFilterDevice("All"); setFilterStatus("All"); }}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md bg-secondary">
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            {data.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
                <BarChart2 className="w-12 h-12 text-muted-foreground/40" />
                <p className="text-muted-foreground">No data loaded. <button onClick={loadDemo} className="text-primary underline">Load demo data</button> to get started.</p>
              </div>
            ) : (
              <>
                {/* KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                  <KpiCard label="Spend" value={fmt(allKPIs.cost, sym)} sub={`${filteredRows.length} rows`} trend="neutral" />
                  <KpiCard label="Revenue" value={fmt(allKPIs.revenue, sym)} sub={`ROAS ${fmtX(allKPIs.roas)}`} trend={allKPIs.roas !== null && allKPIs.roas >= 2 ? "up" : "down"} />
                  <KpiCard label="Profit" value={fmt(allKPIs.profit, sym)} sub={`Margin ${fmtPct(allKPIs.profitMargin)}`} trend={allKPIs.profit > 0 ? "up" : "down"} />
                  <KpiCard label="Conversions" value={allKPIs.conversions.toLocaleString()} sub={`CPA ${fmt(allKPIs.cpa, sym)}`} trend="neutral" />
                  <KpiCard label="CVR" value={fmtPct(allKPIs.cvr)} sub={`${allKPIs.clicks.toLocaleString()} clicks`} trend={allKPIs.cvr !== null && allKPIs.cvr >= 0.03 ? "up" : "down"} />
                  <KpiCard label="CTR" value={fmtPct(allKPIs.ctr)} sub={`${allKPIs.impressions.toLocaleString()} impr.`} trend="neutral" />
                  <KpiCard label="ROAS" value={fmtX(allKPIs.roas)} sub={`CPC ${fmt(allKPIs.cpc, sym, 2)}`} trend={allKPIs.roas !== null && allKPIs.roas >= 2 ? "up" : "down"} />
                  <div className="bg-card rounded-xl p-4 border border-border/50 flex flex-col items-center justify-center gap-1">
                    <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Pulse Score</span>
                    <PulseRing score={overallScore} size={56} />
                    <Badge status={overallStatus} />
                  </div>
                </div>

                {/* Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-card rounded-xl border border-border/50 p-4">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-4">Spend vs Revenue Over Time</h3>
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={timeChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Line type="monotone" dataKey="spend" stroke="#60a5fa" strokeWidth={2} dot={false} name="Spend" />
                        <Line type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2} dot={false} name="Revenue" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-card rounded-xl border border-border/50 p-4">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-4">Conversions Over Time</h3>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={timeChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                        <Bar dataKey="conversions" fill="#60a5fa" radius={[4, 4, 0, 0]} name="Conversions" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-card rounded-xl border border-border/50 p-4">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-4">CVR by Market (%)</h3>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={marketCVR}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="market" tick={{ fontSize: 11, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} formatter={(v: number) => v.toFixed(2) + "%"} />
                        <Bar dataKey="cvr" fill="#10b981" radius={[4, 4, 0, 0]} name="CVR %" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-card rounded-xl border border-border/50 p-4">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-4">Profit by Campaign</h3>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={campaignProfit}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="campaign" tick={{ fontSize: 10, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                        <Bar dataKey="profit" radius={[4, 4, 0, 0]} name="Profit"
                          fill="#10b981"
                          /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
                          label={false}
                        >
                          {campaignProfit.map((entry, index) => (
                            <rect key={index} fill={entry.profit >= 0 ? "#10b981" : "#f87171"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Segment Table */}
                <div className="bg-card rounded-xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50">
                    <h3 className="font-semibold text-sm">Segment Performance</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/50">
                          {[
                            { col: "market", label: "Market" },
                            { col: "campaign", label: "Campaign" },
                            { col: "device", label: "Device" },
                            { col: "cost", label: "Spend" },
                            { col: "clicks", label: "Clicks" },
                            { col: "cvr", label: "CVR" },
                            { col: "cpa", label: "CPA" },
                            { col: "roas", label: "ROAS" },
                            { col: "profit", label: "Profit" },
                            { col: "pulseScore", label: "Pulse" },
                            { col: "status", label: "Status" },
                          ].map(({ col, label }) => (
                            <th key={col} onClick={() => handleSort(col)}
                              className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider cursor-pointer hover:text-foreground">
                              <span className="flex items-center gap-1">{label}<SortIcon col={col} /></span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {segments.map((s, i) => (
                          <tr key={i} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                            <td className="px-3 py-2.5 font-medium">{s.market}</td>
                            <td className="px-3 py-2.5 text-muted-foreground max-w-[150px] truncate">{s.campaign}</td>
                            <td className="px-3 py-2.5">{s.device}</td>
                            <td className="px-3 py-2.5">{fmt(s.cost, sym)}</td>
                            <td className="px-3 py-2.5">{s.clicks.toLocaleString()}</td>
                            <td className={`px-3 py-2.5 font-medium ${s.cvr !== null && s.cvr >= 0.03 ? "text-emerald-400" : s.cvr !== null && s.cvr < 0.01 ? "text-red-400" : ""}`}>{fmtPct(s.cvr)}</td>
                            <td className="px-3 py-2.5">{fmt(s.cpa, sym, 2)}</td>
                            <td className={`px-3 py-2.5 font-medium ${s.roas !== null && s.roas >= 2 ? "text-emerald-400" : s.roas !== null && s.roas < 1 ? "text-red-400" : ""}`}>{fmtX(s.roas)}</td>
                            <td className={`px-3 py-2.5 font-medium ${s.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmt(s.profit, sym)}</td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="w-12 h-1.5 bg-secondary rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full ${s.status === "Strong" ? "bg-emerald-400" : s.status === "Good" ? "bg-blue-400" : s.status === "Warning" ? "bg-amber-400" : "bg-red-400"}`}
                                    style={{ width: `${s.pulseScore}%` }} />
                                </div>
                                <span className="text-xs font-semibold">{s.pulseScore}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5"><Badge status={s.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {segments.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground text-sm">No segments match current filters.</div>
                    )}
                  </div>
                </div>

                {/* Patterns */}
                {patterns.length > 0 && (
                  <div className="bg-card rounded-xl border border-border/50 p-4 space-y-2">
                    <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><Brain className="w-4 h-4 text-primary" /> Detected Patterns</h3>
                    {patterns.map((p, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm py-1.5 border-b border-border/30 last:border-0">
                        <PatternIcon type={p.type} />
                        <span className="text-muted-foreground">{p.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── DATA TAB ──────────────────────────────────────────── */}
        {activeTab === "data" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Data Management</h2>
              <div className="flex gap-2">
                <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground transition-colors">
                  <Upload className="w-4 h-4" /> Upload CSV
                </button>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCSV} />
                <button onClick={loadDemo} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                  <Play className="w-4 h-4" /> Load Demo
                </button>
                <button onClick={() => setShowManual(!showManual)} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground transition-colors">
                  <Plus className="w-4 h-4" /> Add Row
                </button>
              </div>
            </div>

            {showManual && (
              <div className="bg-card rounded-xl border border-border p-4 space-y-4">
                <h3 className="font-semibold text-sm">Add Manual Row</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {[
                    { field: "date", label: "Date", type: "date" },
                    { field: "market", label: "Market", type: "text" },
                    { field: "campaign", label: "Campaign", type: "text" },
                    { field: "device", label: "Device", type: "text" },
                    { field: "impressions", label: "Impressions", type: "number" },
                    { field: "clicks", label: "Clicks", type: "number" },
                    { field: "cost", label: "Cost/Spend", type: "number" },
                    { field: "conversions", label: "Conversions", type: "number" },
                    { field: "revenue", label: "Revenue", type: "number" },
                    { field: "funnelStep", label: "Funnel Step", type: "text" },
                    { field: "supplier", label: "Supplier", type: "text" },
                    { field: "destination", label: "Destination", type: "text" },
                  ].map(({ field, label, type }) => (
                    <div key={field}>
                      <label className="block text-xs text-muted-foreground mb-1">{label}</label>
                      <input type={type} value={String((manualForm as Record<string, unknown>)[field] ?? "")}
                        onChange={e => setManualForm(p => ({ ...p, [field]: e.target.value }))}
                        className="w-full text-sm bg-background border border-border rounded-lg px-3 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary" />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-2">
                  <button onClick={addManualRow} className="text-sm px-4 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">Add Row</button>
                  <button onClick={() => setShowManual(false)} className="text-sm px-4 py-1.5 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 transition-colors">Cancel</button>
                </div>
              </div>
            )}

            <div className="bg-card rounded-xl border border-border/50 overflow-hidden">
              <div className="p-4 border-b border-border/50 flex items-center justify-between">
                <h3 className="font-semibold text-sm">Raw Data <span className="text-muted-foreground font-normal">({data.length} rows)</span></h3>
                {data.length > 0 && (
                  <button onClick={() => setData([])} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1">
                    <X className="w-3 h-3" /> Clear Data
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/50">
                      {["Date", "Market", "Campaign", "Device", "Impressions", "Clicks", "Cost", "Conversions", "Revenue", "Profit", "Funnel Step"].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.slice(0, 50).map((r, i) => (
                      <tr key={r.id || i} className="border-b border-border/20 hover:bg-secondary/20">
                        <td className="px-3 py-2 text-muted-foreground">{r.date}</td>
                        <td className="px-3 py-2 font-medium">{r.market}</td>
                        <td className="px-3 py-2 max-w-[120px] truncate text-muted-foreground">{r.campaign}</td>
                        <td className="px-3 py-2">{r.device}</td>
                        <td className="px-3 py-2">{r.impressions.toLocaleString()}</td>
                        <td className="px-3 py-2">{r.clicks.toLocaleString()}</td>
                        <td className="px-3 py-2">{fmt(r.cost, sym)}</td>
                        <td className="px-3 py-2">{r.conversions}</td>
                        <td className="px-3 py-2">{fmt(r.revenue, sym)}</td>
                        <td className={`px-3 py-2 font-medium ${r.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmt(r.profit, sym)}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.funnelStep}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.length === 0 && <div className="text-center py-12 text-muted-foreground text-sm">No data loaded yet.</div>}
                {data.length > 50 && <div className="text-center py-2 text-xs text-muted-foreground">Showing 50 of {data.length} rows</div>}
              </div>
            </div>
          </div>
        )}

        {/* ── INSIGHTS TAB ──────────────────────────────────────── */}
        {activeTab === "insights" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="font-semibold">AI Insight Panel</h2>
                <p className="text-xs text-muted-foreground mt-0.5">AI-assisted, data-grounded recommendations</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex rounded-lg border border-border overflow-hidden text-sm">
                  {(["manager", "specialist"] as const).map(t => (
                    <button key={t} onClick={() => setSettings(s => ({ ...s, summaryType: t }))}
                      className={`px-3 py-1.5 capitalize transition-colors ${settings.summaryType === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                      {t}
                    </button>
                  ))}
                </div>
                <button onClick={copySummary} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground transition-colors">
                  {copied ? <><Check className="w-4 h-4 text-emerald-400" /> Copied</> : <><Copy className="w-4 h-4" /> Copy Summary</>}
                </button>
              </div>
            </div>

            <div className="text-xs text-muted-foreground/60 italic px-1">
              The app calculates the KPIs first, then uses insight logic to explain what the numbers mean.
            </div>

            {data.length === 0 ? (
              <div className="text-center py-20 text-muted-foreground">
                <Brain className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Load data to generate insights. <button onClick={loadDemo} className="text-primary underline">Load demo</button></p>
              </div>
            ) : (
              <>
                {/* Pulse Summary */}
                <div className="bg-card rounded-xl border border-border/50 p-6 flex items-center gap-6">
                  <PulseRing score={overallScore} size={96} />
                  <div>
                    <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Overall Pulse Score</div>
                    <div className={`text-3xl font-bold ${statusColor(overallStatus)}`}>{overallStatus}</div>
                    <div className="flex gap-4 mt-2 text-sm text-muted-foreground">
                      <span>ROAS {fmtX(allKPIs.roas)}</span>
                      <span>CVR {fmtPct(allKPIs.cvr)}</span>
                      <span>Profit {fmt(allKPIs.profit, sym)}</span>
                    </div>
                  </div>
                </div>

                {/* Insight Sections */}
                {[
                  { key: "executive", label: "Executive Summary", icon: <BarChart2 className="w-4 h-4" /> },
                  { key: "diagnosis", label: "Main Diagnosis", icon: <Brain className="w-4 h-4" /> },
                  { key: "causes", label: "Likely Causes", icon: <AlertTriangle className="w-4 h-4 text-amber-400" /> },
                  { key: "actions", label: "Recommended Actions", icon: <TrendingUp className="w-4 h-4 text-emerald-400" /> },
                  { key: "abTests", label: "Suggested A/B Tests", icon: <Zap className="w-4 h-4 text-blue-400" /> },
                  { key: "risks", label: "Risks to Watch", icon: <TrendingDown className="w-4 h-4 text-red-400" /> },
                ].map(({ key, label, icon }) => (
                  <div key={key} className="bg-card rounded-xl border border-border/50 p-5">
                    <h3 className="font-semibold text-sm flex items-center gap-2 mb-3">{icon} {label}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{(insights as Record<string, string>)[key] ?? "—"}</p>
                  </div>
                ))}

                {/* Patterns */}
                {patterns.length > 0 && (
                  <div className="bg-card rounded-xl border border-border/50 p-5">
                    <h3 className="font-semibold text-sm flex items-center gap-2 mb-3"><Brain className="w-4 h-4" /> Detected Patterns</h3>
                    <div className="space-y-2">
                      {patterns.map((p, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm">
                          <PatternIcon type={p.type} />
                          <span className="text-muted-foreground">{p.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── SETTINGS TAB ──────────────────────────────────────── */}
        {activeTab === "settings" && (
          <div className="space-y-6 max-w-2xl">
            <h2 className="font-semibold">Settings</h2>

            {[
              {
                label: "Default Currency",
                content: (
                  <div className="flex gap-2">
                    {(["EUR", "USD", "GBP"] as const).map(c => (
                      <button key={c} onClick={() => setSettings(s => ({ ...s, currency: c }))}
                        className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${settings.currency === c ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                        {c} {CURRENCIES[c]}
                      </button>
                    ))}
                  </div>
                ),
              },
              {
                label: "Summary Type Default",
                content: (
                  <div className="flex gap-2">
                    {(["manager", "specialist"] as const).map(t => (
                      <button key={t} onClick={() => setSettings(s => ({ ...s, summaryType: t }))}
                        className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors capitalize ${settings.summaryType === t ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                ),
              },
              {
                label: "Theme",
                content: (
                  <div className="flex gap-2">
                    {(["dark", "light", "system"] as const).map(t => (
                      <button key={t} onClick={() => setSettings(s => ({ ...s, theme: t }))}
                        className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors capitalize ${settings.theme === t ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                ),
              },
              {
                label: "AI Mode",
                content: (
                  <div className="flex gap-2">
                    <button className="px-4 py-2 rounded-lg text-sm font-medium border bg-primary text-primary-foreground border-primary">Simulated (Active)</button>
                    <button className="px-4 py-2 rounded-lg text-sm font-medium border border-border text-muted-foreground cursor-not-allowed opacity-50">Real API (Coming Soon)</button>
                  </div>
                ),
              },
              {
                label: "AI Provider",
                content: (
                  <div className="flex gap-2">
                    {["OpenAI", "Claude", "Gemini"].map(p => (
                      <button key={p} className="px-4 py-2 rounded-lg text-sm font-medium border border-border text-muted-foreground cursor-not-allowed opacity-50">{p} (Soon)</button>
                    ))}
                  </div>
                ),
              },
              {
                label: "Data Connections",
                content: (
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: "CSV", active: true }, { name: "Excel", active: true }, { name: "Manual", active: true },
                      { name: "Google Ads", active: false }, { name: "Meta Ads", active: false }, { name: "GA4", active: false }, { name: "CRM", active: false },
                    ].map(({ name, active }) => (
                      <span key={name} className={`px-3 py-1.5 rounded-full text-xs font-medium border ${active ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "border-border text-muted-foreground opacity-50"}`}>
                        {name} {active ? "● Active" : "○ Coming Soon"}
                      </span>
                    ))}
                  </div>
                ),
              },
            ].map(({ label, content }) => (
              <div key={label} className="bg-card rounded-xl border border-border/50 p-5">
                <div className="text-sm font-medium text-muted-foreground mb-3">{label}</div>
                {content}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Portfolio Footer */}
      <footer className="border-t border-border/50 mt-12">
        <div className="max-w-screen-xl mx-auto px-4 py-8">
          <div className="text-center space-y-3">
            <p className="text-sm text-muted-foreground italic max-w-xl mx-auto">
              "Performance Pulse was built to reflect how performance marketing decisions should work: data first, diagnosis second, action third."
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {["Performance marketing logic", "KPI analysis", "CRO thinking", "Dashboard design", "AI-assisted insight generation", "API-ready architecture", "Front-end development", "Data normalisation"].map(tag => (
                <span key={tag} className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border/50">{tag}</span>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

// Silence unused type warning
type computeAll = {
  filteredRows: Row[]; allKPIs: KPIs; segments: SegmentRow[]; patterns: Pattern[];
  insights: Record<string, string>; timeChart: { date: string; spend: number; revenue: number; conversions: number }[];
  marketCVR: { market: string; cvr: number }[]; campaignProfit: { campaign: string; profit: number }[];
  avgCPC: number; avgCPA: number; _markets: string[]; _campaigns: string[]; _devices: string[];
};
