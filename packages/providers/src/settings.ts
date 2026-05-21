/**
 * Central settings / API key store for Guji.
 *
 * Resolution order (highest first):
 *   1. Explicit value passed in code
 *   2. Environment variables (`GUJI_LLM_API_KEY`, `GUJI_VISION_BASE_URL`, ...)
 *   3. `~/.guji/settings.json` on disk (Node only)
 *   4. Defaults declared here
 *
 * All settings are validated by Zod so we never crash deep inside a vendor SDK.
 */

import { z } from "zod";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const ZLlmSettings = z.object({
  provider: z.enum(["openai-compat", "anthropic"]).default("openai-compat"),
  baseUrl: z.string().url().or(z.literal("")).optional(),
  apiKey: z.string().optional(),
  model: z.string().default("gpt-4o-mini"),
});

export const ZVisionSettings = z.object({
  provider: z.enum(["openai-compat", "anthropic", "dashscope", "glm", "gemini"]).default("openai-compat"),
  baseUrl: z.string().url().or(z.literal("")).optional(),
  apiKey: z.string().optional(),
  model: z.string().default("gpt-4o-mini"),
});

export const ZOcrSettings = z.object({
  provider: z.enum(["none", "baidu", "aliyun", "azure-di"]).default("none"),
  baseUrl: z.string().url().or(z.literal("")).optional(),
  apiKey: z.string().optional(),
  secretKey: z.string().optional(),
  endpoint: z.string().optional(),
  region: z.string().optional(),
});

export const ZImageGenSettings = z.object({
  provider: z.enum(["none", "openai-image", "qwen-image-edit", "flux"]).default("none"),
  baseUrl: z.string().url().or(z.literal("")).optional(),
  apiKey: z.string().optional(),
  model: z.string().default("gpt-image-1"),
});

export const ZGujiSettings = z.object({
  llm: ZLlmSettings.default({}),
  vision: ZVisionSettings.default({}),
  ocr: ZOcrSettings.default({}),
  imageGen: ZImageGenSettings.default({}),
});

export type LlmSettings = z.infer<typeof ZLlmSettings>;
export type VisionSettings = z.infer<typeof ZVisionSettings>;
export type OcrSettings = z.infer<typeof ZOcrSettings>;
export type ImageGenSettings = z.infer<typeof ZImageGenSettings>;
export type GujiSettings = z.infer<typeof ZGujiSettings>;

const ENV = {
  llm: {
    provider: "GUJI_LLM_PROVIDER",
    baseUrl: "GUJI_LLM_BASE_URL",
    apiKey: "GUJI_LLM_API_KEY",
    model: "GUJI_LLM_MODEL",
  },
  vision: {
    provider: "GUJI_VISION_PROVIDER",
    baseUrl: "GUJI_VISION_BASE_URL",
    apiKey: "GUJI_VISION_API_KEY",
    model: "GUJI_VISION_MODEL",
  },
  ocr: {
    provider: "GUJI_OCR_PROVIDER",
    baseUrl: "GUJI_OCR_BASE_URL",
    apiKey: "GUJI_OCR_API_KEY",
    secretKey: "GUJI_OCR_SECRET_KEY",
    endpoint: "GUJI_OCR_ENDPOINT",
    region: "GUJI_OCR_REGION",
  },
  imageGen: {
    provider: "GUJI_IMAGE_PROVIDER",
    baseUrl: "GUJI_IMAGE_BASE_URL",
    apiKey: "GUJI_IMAGE_API_KEY",
    model: "GUJI_IMAGE_MODEL",
  },
} as const;

export function defaultSettingsPath(): string {
  return join(homedir(), ".guji", "settings.json");
}

export function loadSettingsFromDisk(path: string = defaultSettingsPath()): GujiSettings {
  if (!existsSync(path)) return ZGujiSettings.parse({});
  try {
    const raw = JSON.parse(readFileSync(path, "utf-8"));
    return ZGujiSettings.parse(raw);
  } catch {
    return ZGujiSettings.parse({});
  }
}

export function saveSettingsToDisk(s: GujiSettings, path: string = defaultSettingsPath()): void {
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const safe: any = ZGujiSettings.parse(s);
  writeFileSync(path, JSON.stringify(safe, null, 2), "utf-8");
}

function applyEnv<T extends Record<string, any>>(section: T, map: Record<string, string>): T {
  const out: any = { ...section };
  for (const [k, envName] of Object.entries(map)) {
    const v = process.env[envName];
    if (v != null && v !== "") out[k] = v;
  }
  return out;
}

/**
 * Resolve settings using the documented priority order.
 *
 * @param explicit Optional overrides (typically from a per-request body).
 * @param diskPath Override the settings file location (test injection).
 */
export function resolveSettings(
  explicit?: Partial<GujiSettings>,
  diskPath?: string
): GujiSettings {
  const onDisk = loadSettingsFromDisk(diskPath);
  const merged: any = ZGujiSettings.parse({
    llm: { ...onDisk.llm, ...(explicit?.llm ?? {}) },
    vision: { ...onDisk.vision, ...(explicit?.vision ?? {}) },
    ocr: { ...onDisk.ocr, ...(explicit?.ocr ?? {}) },
    imageGen: { ...onDisk.imageGen, ...(explicit?.imageGen ?? {}) },
  });
  // Env overrides have the lowest priority among "supplied" sources except defaults
  // so that user-provided per-request settings always win.
  merged.llm = applyEnv(merged.llm, ENV.llm);
  merged.vision = applyEnv(merged.vision, ENV.vision);
  merged.ocr = applyEnv(merged.ocr, ENV.ocr);
  merged.imageGen = applyEnv(merged.imageGen, ENV.imageGen);
  // Re-apply explicit on top so an HTTP-body apiKey wins over a stray env var.
  if (explicit) {
    if (explicit.llm) merged.llm = { ...merged.llm, ...explicit.llm };
    if (explicit.vision) merged.vision = { ...merged.vision, ...explicit.vision };
    if (explicit.ocr) merged.ocr = { ...merged.ocr, ...explicit.ocr };
    if (explicit.imageGen) merged.imageGen = { ...merged.imageGen, ...explicit.imageGen };
  }
  return ZGujiSettings.parse(merged);
}

/** Redact sensitive fields for logging / API responses. */
export function redactSettings(s: GujiSettings): GujiSettings {
  const mask = (v?: string) => (v && v.length > 4 ? `***${v.slice(-4)}` : v ? "***" : "");
  return {
    llm: { ...s.llm, apiKey: mask(s.llm.apiKey) },
    vision: { ...s.vision, apiKey: mask(s.vision.apiKey) },
    ocr: { ...s.ocr, apiKey: mask(s.ocr.apiKey), secretKey: mask(s.ocr.secretKey) },
    imageGen: { ...s.imageGen, apiKey: mask(s.imageGen.apiKey) },
  };
}