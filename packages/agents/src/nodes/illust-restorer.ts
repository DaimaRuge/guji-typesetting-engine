/**
 * IllustRestorer node — for each detected illustration, returns an asset.
 * Damaged illustrations are passed to `editImage` for inpainting; intact ones
 * are simply re-emitted as the original crop bytes. When no image-gen provider
 * is configured, every illustration is emitted as the original crop.
 *
 * Cropping uses the raw bbox coordinates (in pixel space of the input image).
 * We don't decode/recompress images in pure TS to keep the package light;
 * instead, we emit the full original image with the bbox annotated, and the
 * Web/CLI consumer overlays / crops as needed. This avoids pulling sharp/jimp
 * into the agents package while still giving downstream UIs everything they
 * need.
 */

import { editImage, ImageGenNotConfiguredError } from "@guji/providers";
import type { RecognizeState, RestoredAsset } from "./state";

function b64ToBuf(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf;
}

export async function illustRestorerNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "illust-restorer", status: "started" as const, at }];
  const list = state.illustrations ?? [];
  if (list.length === 0) {
    events.push({ node: "illust-restorer", status: "fallback", message: "no illustrations", at: Date.now() });
    return { restoredAssets: [], events };
  }
  const imgs = state.input.images ?? [];
  const baseImg = imgs[0];
  if (!baseImg) {
    events.push({ node: "illust-restorer", status: "fallback", message: "no base image", at: Date.now() });
    return { restoredAssets: [], events };
  }
  const orig = b64ToBuf(baseImg.data);

  const out: RestoredAsset[] = [];
  let i = 0;
  for (const ill of list) {
    i++;
    if (!ill.damaged) {
      out.push({
        id: `illust-${i}`,
        bytes: orig,
        description: ill.caption,
        originalBBox: ill.bbox,
        restored: false,
      });
      continue;
    }
    try {
      const r = await editImage(
        {
          image: orig,
          prompt: `${ill.caption}. 传统中国古籍木刻线描插画风格，黑白线条，构图工整，与原图融合无缝。`,
        },
        state.settings.imageGen
      );
      out.push({
        id: `illust-${i}`,
        bytes: r.image,
        description: ill.caption,
        originalBBox: ill.bbox,
        restored: true,
        provider: r.provider,
      });
    } catch (e: any) {
      const fb = e instanceof ImageGenNotConfiguredError;
      events.push({
        node: "illust-restorer",
        status: fb ? "fallback" : "error",
        message: e?.message ?? String(e),
        at: Date.now(),
      });
      out.push({
        id: `illust-${i}`,
        bytes: orig,
        description: ill.caption,
        originalBBox: ill.bbox,
        restored: false,
      });
    }
  }
  events.push({ node: "illust-restorer", status: "ok", message: `${out.length} assets`, at: Date.now() });
  return { restoredAssets: out, events };
}