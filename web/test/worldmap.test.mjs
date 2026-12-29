// O desenho do mapa-múndi (packaging/worldmap.mjs) e os setores das regras (data/world.ron) têm de contar a mesma história.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const drawing = JSON.parse(await readFile(new URL("../src/worldmap.json", import.meta.url), "utf8"));
const sim = await loadWasm(await readFile(await buildRules()));
sim.call("campaignNew", { nation: "roma", ai: "Normal", goal: 18, seed: 1 });
const { sectors } = sim.call("campaignView");

test("todo setor das regras está desenhado, e só eles", () => {
  assert.deepEqual(Object.keys(drawing.sectors).sort(), sectors.map((s) => s.id).sort());
  for (const [id, { at: [x, y], path }] of Object.entries(drawing.sectors)) {
    assert.ok(x > 0 && x < drawing.width && y > 0 && y < drawing.height, id);
    assert.match(path, /^M[\d.]+ [\d.]+L.*Z$/, id);
  }
});

test("setores que se tocam no desenho são vizinhos nas regras", () => {
  const neighbors = new Map(sectors.map((s) => [s.id, s.neighbors]));
  for (const pair of drawing.borders) {
    const [a, b] = pair.split(" ");
    assert.ok(neighbors.get(a).includes(b) && neighbors.get(b).includes(a), pair);
  }
});
