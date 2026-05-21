import {
  loadSettingsFromDisk,
  saveSettingsToDisk,
  redactSettings,
  ZGujiSettings,
  resolveSettings,
} from "@guji/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  // Use resolveSettings so env-var-supplied keys also show up (redacted).
  const s = resolveSettings();
  return new Response(JSON.stringify({ settings: redactSettings(s) }), {
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    // If a section field is a redacted "***xxxx" mask, retain the on-disk value.
    const current = loadSettingsFromDisk();
    for (const k of ["llm", "vision", "ocr", "imageGen"] as const) {
      const cur: any = current[k];
      const inc: any = body[k] ?? {};
      for (const field of ["apiKey", "secretKey"]) {
        if (typeof inc[field] === "string" && inc[field].startsWith("***")) {
          inc[field] = cur[field];
        }
      }
      body[k] = { ...cur, ...inc };
    }
    const parsed = ZGujiSettings.parse(body);
    saveSettingsToDisk(parsed);
    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: e?.message ?? String(e) }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}