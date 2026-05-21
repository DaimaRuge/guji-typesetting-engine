/**
 * Adapter that turns a {@link GujiSettings} block into a Vercel AI SDK
 * {@link LanguageModel}.
 *
 * Why two providers: OpenAI's wire protocol is now the de-facto baseline that
 * DeepSeek / GLM / Qwen / Moonshot / Gemini (in OpenAI-compat mode) / Ollama all
 * mimic. Pointing `@ai-sdk/openai` at the right `baseURL` is enough for almost
 * everything. Only Anthropic Claude needs its own SDK.
 */

import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";
import type { LlmSettings, VisionSettings } from "./settings";

export class MissingApiKeyError extends Error {
  constructor(public section: string) {
    super(`Missing API key for ${section}. Set it in /settings or via env.`);
  }
}

function buildOpenAi(s: { baseUrl?: string; apiKey?: string }) {
  if (!s.apiKey) throw new MissingApiKeyError("llm/vision");
  return createOpenAI({
    apiKey: s.apiKey,
    baseURL: s.baseUrl && s.baseUrl.length > 0 ? s.baseUrl : undefined,
    // Many compat servers send malformed CORS headers; just be permissive.
    compatibility: "compatible",
  });
}

function buildAnthropic(s: { baseUrl?: string; apiKey?: string }) {
  if (!s.apiKey) throw new MissingApiKeyError("llm/vision");
  return createAnthropic({
    apiKey: s.apiKey,
    baseURL: s.baseUrl && s.baseUrl.length > 0 ? s.baseUrl : undefined,
  });
}

export function getLlm(s: LlmSettings): LanguageModel {
  if (s.provider === "anthropic") {
    return buildAnthropic(s).languageModel(s.model);
  }
  return buildOpenAi(s).languageModel(s.model);
}

export function getVisionModel(s: VisionSettings): LanguageModel {
  // Aliases: every provider here actually exposes an OpenAI-compatible endpoint
  // for vision models. The user just supplies the right `baseUrl`. We still
  // keep `provider` separate so the settings UI can pre-fill recommended URLs.
  if (s.provider === "anthropic") {
    return buildAnthropic(s).languageModel(s.model);
  }
  return buildOpenAi({
    apiKey: s.apiKey,
    baseUrl: s.baseUrl || RECOMMENDED_VISION_BASE_URLS[s.provider],
  }).languageModel(s.model);
}

/** Suggested base URLs surfaced by the /settings page for each provider. */
export const RECOMMENDED_VISION_BASE_URLS: Record<VisionSettings["provider"], string | undefined> = {
  "openai-compat": undefined,
  anthropic: undefined,
  dashscope: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  glm: "https://open.bigmodel.cn/api/paas/v4",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
};

export const RECOMMENDED_LLM_BASE_URLS: Record<LlmSettings["provider"], string | undefined> = {
  "openai-compat": undefined,
  anthropic: undefined,
};

export async function testLlmConnection(s: LlmSettings): Promise<{ ok: boolean; message: string }> {
  try {
    const model = getLlm(s);
    const { generateText } = await import("ai");
    const r = await generateText({ model, prompt: "Reply with the single word: pong.", maxTokens: 10 });
    return { ok: true, message: `OK — model replied: ${r.text.trim().slice(0, 40)}` };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? String(e) };
  }
}

export async function testVisionConnection(s: VisionSettings): Promise<{ ok: boolean; message: string }> {
  try {
    const model = getVisionModel(s);
    const { generateText } = await import("ai");
    const r = await generateText({ model, prompt: "Reply with the single word: pong.", maxTokens: 10 });
    return { ok: true, message: `OK — model replied: ${r.text.trim().slice(0, 40)}` };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? String(e) };
  }
}