---
name: guji-page-binding-layout
description: Identify, explain, describe, or generate traditional Chinese rare-book page-layout and binding-layout information. Use when working with guji/古籍, Chinese classical book pages, xianzhuang/线装, version bibliography, page diagrams, layout terms such as 版框、界行、天头、地脚、版心、书口、鱼尾、象鼻、书耳、行款, or binding structure terms such as 书签、书衣、书名叶、书脑、书脊、书首、书脚、书根.
---

# Guji Page And Binding Layout

## Overview

Use this skill to analyze or produce descriptions of traditional Chinese book page layout and binding structure. Prefer precise Chinese terminology, and add English glosses only when useful for the user's audience.

This skill is based on the attached source document `古籍的书页版式与装订版式.pdf`. For exact term definitions and naming conventions, read `references/terminology.md`.

## Workflow

1. Determine the user's task type:
   - **Identify**: label parts of a page, image, catalog record, or diagram.
   - **Explain**: define terms or compare related terms.
   - **Describe**: write a bibliographic, museum, design, or teaching description.
   - **Generate**: create a layout specification, diagram plan, prompt, or checklist.
2. Read `references/terminology.md` when the task depends on exact terms, distinctions, or a complete checklist.
3. Separate **书页版式** from **装订版式/外部结构**:
   - 书页版式 concerns the printed/written leaf: frame, column rules, margins, center fold, fish-tail marks, line count, title positions, and similar features.
   - 装订版式 concerns the bound book object: title slip, cover, title leaf, sewing margin, spine, head, foot, and root marks.
4. When describing a concrete item, report observable evidence first and uncertainty second. Do not invent features that are not visible or stated.
5. When generating design guidance, preserve functional logic: 版心/鱼尾 guide folding, 界行 organizes vertical text, 行款 records half-leaf rows and characters, 书脑 reserves space for sewing.

## Output Patterns

### Term explanation

Use concise entries:

```text
版心：又称叶心或心，位于一叶两半叶之间、通常无正文的一行；常刻鱼尾、口线、书名、卷数、页码等，用作折叶和检索依据。
```

### Bibliographic layout note

Use this compact order when enough information is available:

```text
版式：四周双边，半叶十行二十字，小字双行同正文；白口，单鱼尾，版心镌书名、卷次、叶码。
装帧：线装，书衣左上贴书签，书脑处订线，书脚题书名及册次。
```

### Checklist for images or diagrams

Check page layout first:

```text
版框、界行、天头、地脚、版心、书口、鱼尾、象鼻、书耳、墨钉、书牌、大题、小题、行款、朱丝栏/乌丝栏
```

Then check binding structure:

```text
书签、书衣、书名叶、护叶/扉叶、书脑、书脊、书首/书头、书脚、书根
```

## Style Guidance

- Prefer the original Chinese terms for scholarly or cataloging work.
- Use `半叶 x 行 x 字` for 行款 when describing traditional page format; mention `小字双行每行 x 字` only when visible or specified.
- Distinguish 书口 from 版心 by context: in the printed block it corresponds to the center fold/版心; in a bound book it is the openable fore edge.
- Treat 鱼尾、象鼻、黑口、白口 as related center-fold/版口 features; explain them together when users are confused.
- For teaching outputs, group terms spatially: outer margins, frame and columns, center fold, title/metadata marks, binding parts.
