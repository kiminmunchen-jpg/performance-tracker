import { Router, type Request, type Response } from "express";

const router = Router();

const ANYAPI_BASE = "https://api.anyapi.ai/v1/chat/completions";

router.post("/insights", async (req: Request, res: Response) => {
  const apiKey = process.env["ANYAPI_API_KEY"];
  const model  = process.env["ANYAPI_VISION_MODEL"];

  if (!apiKey || !model) {
    res.status(503).json({ error: "AI service not configured — missing ANYAPI_API_KEY or ANYAPI_VISION_MODEL" });
    return;
  }

  const { systemPrompt, userPrompt } = req.body as { systemPrompt?: string; userPrompt?: string };

  if (!systemPrompt || !userPrompt) {
    res.status(400).json({ error: "systemPrompt and userPrompt are required" });
    return;
  }

  try {
    const upstream = await fetch(ANYAPI_BASE, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userPrompt   },
        ],
        max_tokens: 1400,
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(22000),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      req.log.error({ status: upstream.status, detail }, "AnyAPI upstream error");
      res.status(502).json({ error: "AI API returned an error", status: upstream.status });
      return;
    }

    const json = await upstream.json() as { choices?: { message?: { content?: string } }[] };
    const text = json.choices?.[0]?.message?.content ?? "";
    // Log the first 300 chars so we can verify the model's response format
    req.log.info({ responsePreview: text.slice(0, 300) }, "AI response received");
    res.json({ text });
  } catch (err) {
    req.log.error({ err }, "AI API call failed");
    res.status(504).json({ error: "AI API timeout or network error" });
  }
});

export default router;
