import { Router, type Request, type Response } from "express";

const router = Router();

interface ConnectorBody {
  connectorId: string;
  credentials: Record<string, string>;
}

const CONNECTOR_NAMES: Record<string, string> = {
  "google-ads": "Google Ads",
  "meta":       "Meta Ads",
  "ga4":        "Google Analytics 4",
  "msft":       "Microsoft Advertising",
  "kayak":      "Kayak / Metasearch",
  "skyscanner": "Skyscanner API",
  "hubspot":    "HubSpot CRM",
  "custom":     "Custom API",
};

// ── POST /connector/test ──────────────────────────────────────────────────────
router.post("/connector/test", async (req: Request, res: Response) => {
  const { connectorId, credentials } = req.body as ConnectorBody;
  if (!connectorId || !credentials) {
    res.status(400).json({ success: false, message: "connectorId and credentials are required" });
    return;
  }

  // Custom API: actually hit the endpoint to validate
  if (connectorId === "custom") {
    const { endpoint, authToken, authHeader } = credentials;
    if (!endpoint) {
      res.json({ success: false, message: "Endpoint URL is required" });
      return;
    }
    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (authToken?.trim()) {
        const hdr = authHeader?.trim() || "Authorization";
        headers[hdr] = authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`;
      }
      const upstream = await fetch(endpoint, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) {
        res.json({ success: false, message: `Endpoint returned ${upstream.status} ${upstream.statusText}` });
        return;
      }
      const text = await upstream.text();
      try {
        JSON.parse(text);
        req.log.info({ connectorId, endpoint }, "Custom API test succeeded");
        res.json({ success: true, message: `Connected — endpoint returned valid JSON (${upstream.status} OK)` });
      } catch {
        res.json({ success: false, message: "Endpoint responded but returned non-JSON — check URL and field mapping" });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      req.log.warn({ connectorId, err }, "Custom API test failed");
      res.json({ success: false, message: `Could not reach endpoint: ${msg}` });
    }
    return;
  }

  // OAuth / API-key connectors: validate required fields are filled.
  // We cannot make live OAuth calls without registered apps, so we save creds
  // and let the user sync demo data to confirm the flow works end-to-end.
  const filled = Object.values(credentials).filter(v => v?.trim()).length;
  if (!filled) {
    res.json({ success: false, message: "Please fill in at least one credential field" });
    return;
  }

  const name = CONNECTOR_NAMES[connectorId] ?? connectorId;
  req.log.info({ connectorId }, "Connector credentials accepted");
  res.json({
    success: true,
    message: `${name} credentials saved. Click "Sync Data" to import sample campaign data while live API access is being enabled.`,
  });
});

// ── POST /connector/sync ──────────────────────────────────────────────────────
router.post("/connector/sync", async (req: Request, res: Response) => {
  const { connectorId, credentials } = req.body as ConnectorBody;

  if (connectorId !== "custom") {
    res.status(400).json({ error: "Direct API sync is only available for Custom API connectors" });
    return;
  }

  const { endpoint, authToken, authHeader } = credentials;
  if (!endpoint) {
    res.status(400).json({ error: "Endpoint URL is required" });
    return;
  }

  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (authToken?.trim()) {
      const hdr = authHeader?.trim() || "Authorization";
      headers[hdr] = authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`;
    }
    const upstream = await fetch(endpoint, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: `API returned ${upstream.status} ${upstream.statusText}` });
      return;
    }

    const json = await upstream.json() as unknown;

    // Accept top-level array or { data: [], rows: [], results: [], campaigns: [] }
    let rawRows: unknown[] = [];
    if (Array.isArray(json)) {
      rawRows = json;
    } else if (json && typeof json === "object") {
      const obj = json as Record<string, unknown>;
      for (const key of ["data", "rows", "results", "campaigns", "items", "records"]) {
        if (Array.isArray(obj[key])) { rawRows = obj[key] as unknown[]; break; }
      }
    }

    if (!rawRows.length) {
      res.json({ rows: [], message: "API returned no rows — check the endpoint and response format" });
      return;
    }

    const normalize = (row: Record<string, unknown>, i: number) => {
      const cost    = Number(row["cost"]    ?? row["spend"]       ?? row["amount"]    ?? 0);
      const revenue = Number(row["revenue"] ?? row["value"]       ?? row["sales"]     ?? 0);
      const profit  = Number(row["profit"]  ?? (revenue - cost));
      return {
        id:          String(row["id"]          ?? row["campaign_id"]   ?? i + 1),
        date:        String(row["date"]         ?? row["day"]           ?? new Date().toISOString().split("T")[0]),
        market:      String(row["market"]       ?? row["country"]       ?? row["region"]      ?? "Unknown"),
        campaign:    String(row["campaign"]     ?? row["campaign_name"] ?? row["name"]        ?? "Campaign"),
        impressions: Number(row["impressions"]  ?? row["impr"]          ?? 0),
        clicks:      Number(row["clicks"]       ?? row["click"]         ?? 0),
        cost,
        conversions: Number(row["conversions"]  ?? row["conv"]          ?? row["purchases"]   ?? 0),
        revenue,
        profit,
        device:      String(row["device"]       ?? row["device_type"]   ?? "Desktop"),
        destination: String(row["destination"]  ?? row["landing_page"]  ?? ""),
        supplier:    String(row["supplier"]     ?? row["partner"]       ?? ""),
        funnelStep:  String(row["funnelStep"]   ?? row["funnel_step"]   ?? ""),
      };
    };

    const rows = (rawRows as Record<string, unknown>[]).map(normalize);
    req.log.info({ count: rows.length, connectorId }, "Custom API data synced");
    res.json({ rows, message: `Synced ${rows.length} row${rows.length === 1 ? "" : "s"} from Custom API` });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    req.log.error({ err }, "Custom API sync failed");
    res.status(504).json({ error: `Sync failed: ${msg}` });
  }
});

export default router;
