/**
 * IllustrationDetector node — asks the vision model to localise illustrations
 * within a 书叶 image and tag each as 'damaged' when restoration is needed.
 *
 * Output is a list of bbox+caption tuples; the IllustRestorer node consumes
 * the bboxes to crop the original image, then optionally repaints.
 */

import { generateObject } from "ai";
import { z } from "zod";
import { getVisionModel, MissingApiKeyError } from "@guji/providers";
import type { RecognizeState, IllustrationDetection } from "./state";

const SYSTEM_PROMPT = `你是古籍插图识别专家。任务：
1. 在书影上定位"插图"区域（线刻版画、配图、地图等，不含文字行）。
2. 对每个插图判断是否"破损/残缺"。
3. 输出 JSON：{ illustrations: [{ bbox:{left,top,right,bottom}, caption:"内容简述", damaged:bool }] }。
   坐标使用像素值（左上原点）。`;

const ZResult = z.object({
  illustrations: z
    .array(
      z.object({
        bbox: z.object({
          left: z.number(),
          top: z.number(),
          right: z.number(),
          bottom: z.number(),
        }),
        caption: z.string(),
        damaged: z.boolean().default(false),
      })
    )
    .default([]),
});

export async function illustDetectorNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "illust-detector", status: "started" as const, at }];
  if (state.input.options?.skipIllustration) {
    events.push({ node: "illust-detector", status: "fallback", message: "skipped by option", at: Date.now() });
    return { illustrations: [], events };
  }
  const imgs = state.input.images ?? [];
  if (imgs.length === 0) {
    events.push({ node: "illust-detector", status: "fallback", message: "no image", at: Date.now() });
    return { illustrations: [], events };
  }
  try {
    const model = getVisionModel(state.settings.vision);
    // Use only the first leaf — repeated leaves are typically same page layout.
    const img = imgs[0]!;
    const { object } = await generateObject({
      model,
      schema: ZResult,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "请在该书影中标注插图区域。" },
            { type: "image", image: `data:${img.mime};base64,${img.data}` },
          ],
        },
      ],
    });
    const list: IllustrationDetection[] = object.illustrations;
    events.push({ node: "illust-detector", status: "ok", message: `${list.length} illustrations`, at: Date.now() });
    return { illustrations: list, events };
  } catch (e: any) {
    const fb = e instanceof MissingApiKeyError;
    events.push({
      node: "illust-detector",
      status: fb ? "fallback" : "error",
      message: e?.message ?? String(e),
      at: Date.now(),
    });
    return { illustrations: [], events };
  }
}