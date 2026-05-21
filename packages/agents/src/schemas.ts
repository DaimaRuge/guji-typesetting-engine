/**
 * Zod schemas mirroring the @guji/core IR types, used by Agents to constrain
 * LLM output via `generateObject`. We keep them tight enough to be useful but
 * permissive enough to evolve without breaking few-shots.
 */

import { z } from "zod";

export const ZInlineText = z.object({
  t: z.literal("text"),
  s: z.string(),
});

export const ZInlineNote = z.object({
  t: z.literal("note"),
  kind: z.enum(["jijie", "suoyin", "zhengyi", "jiao", "yi", "custom"]),
  inner: z.array(z.any()),
});

export const ZInlineMark = z.object({
  t: z.literal("mark"),
  n: z.number().int(),
  style: z.enum(["circle", "square"]).default("circle"),
});

export const ZInlineGword = z.object({
  t: z.literal("gword"),
  id: z.string(),
});

export const ZInlinePunc = z.object({
  t: z.literal("punc"),
  ch: z.string().length(1),
  halfBracket: z.boolean().optional(),
});

export const ZInline: z.ZodType<any> = z.lazy(() =>
  z.union([ZInlineText, ZInlineNote, ZInlineMark, ZInlineGword, ZInlinePunc])
);

export const ZBlockPara = z.object({
  kind: z.literal("para"),
  lines: z.array(z.array(ZInline)),
  indent: z.number().optional(),
});

export const ZBlockHeading = z.object({
  kind: z.literal("heading"),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  text: z.array(ZInline),
});

export const ZBlock = z.union([ZBlockPara, ZBlockHeading]);

export const ZDocument = z.object({
  meta: z.object({
    title: z.string(),
    volume: z.string().optional(),
    sourceEdition: z.string().optional(),
  }),
  body: z.array(ZBlock),
});

export const ZSkillSelection = z.object({
  skillId: z.string(),
  rationale: z.string(),
  overrides: z
    .object({
      layout: z
        .object({
          columnsPerHalfLeaf: z.number().int().optional(),
          charsPerColumn: z.number().int().optional(),
        })
        .optional(),
      fonts: z
        .object({
          main: z.object({ size: z.number() }).optional(),
        })
        .optional(),
    })
    .optional(),
});

export const ZSkillAuthored = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  direction: z.enum(["vertical", "horizontal"]),
  page: z.object({
    size: z.tuple([z.union([z.number(), z.string()]), z.union([z.number(), z.string()])]),
    margin: z.object({
      top: z.number(),
      bottom: z.number(),
      inner: z.number(),
      outer: z.number(),
    }),
  }),
  layout: z.object({
    columnsPerHalfLeaf: z.number().int(),
    charsPerColumn: z.number().int(),
    noteStyle: z.enum(["double-line-small", "single-line-small", "modern-footnote"]),
  }),
  fonts: z.object({
    mainSize: z.number(),
    noteSize: z.number(),
  }),
});
