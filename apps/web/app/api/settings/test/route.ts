import { NextRequest } from "next/server";
import {
  testLlmConnection,
  testVisionConnection,
  testOcrConnection,
  testImageGenConnection,
  ZLlmSettings,
  ZVisionSettings,
  ZOcrSettings,
  ZImageGenSettings,
  loadSettingsFromDisk,
} from "@guji/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const section = req.nextUrl.searchParams.get("section") ?? "llm";
  let body: any;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const cur: any = loadSettingsFromDisk();
  for (const f of ["apiKey", "secretKey"]) {
    if (typeof body[f] === "string" && body[f].startsWith("***")) {
      body[f] = cur[section]?.[f];
    }
  }
  try {
    if (section === "llm") {
      const s = ZLlmSettings.parse(body);
      const r = await testLlmConnection(s);
      return Response.json(r);
    }
    if (section === "vision") {
      const s = ZVisionSettings.parse(body);
      const r = await testVisionConnection(s);
      return Response.json(r);
    }
    if (section === "ocr") {
      const s = ZOcrSettings.parse(body);
      const r = await testOcrConnection(s);
      return Response.json(r);
    }
    if (section === "imageGen") {
      const s = ZImageGenSettings.parse(body);
      const r = await testImageGenConnection(s);
      return Response.json(r);
    }
    return Response.json({ ok: false, message: `Unknown section ${section}` }, { status: 400 });
  } catch (e: any) {
    return Response.json({ ok: false, message: e?.message ?? String(e) }, { status: 400 });
  }
}