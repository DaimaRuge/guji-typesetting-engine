/**
 * Built-in古籍版式 Skill catalog. Each Skill is shipped as a YAML file under
 * `./catalog/*.yaml`. This module loads them all and exposes a typed map.
 */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSkillYaml, type Skill } from "@guji/core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG_DIR = join(__dirname, "catalog");

function loadAll(): Record<string, Skill> {
  const map: Record<string, Skill> = {};
  const files = readdirSync(CATALOG_DIR).filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"));
  for (const f of files) {
    const src = readFileSync(join(CATALOG_DIR, f), "utf-8");
    const skill = parseSkillYaml(src);
    map[skill.id] = skill;
  }
  return map;
}

let _cache: Record<string, Skill> | null = null;

export function getAllSkills(): Record<string, Skill> {
  if (!_cache) _cache = loadAll();
  return _cache;
}

export function getSkill(id: string): Skill {
  const all = getAllSkills();
  const s = all[id];
  if (!s) throw new Error(`Skill not found: ${id}. Available: ${Object.keys(all).join(", ")}`);
  return s;
}

export function listSkills(): { id: string; name: string; description?: string }[] {
  return Object.values(getAllSkills()).map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
  }));
}
