import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const { module } = await runnerImport(fileURLToPath(new URL("../src/saves.ts", import.meta.url)), { configFile: false });
const { byNewest, placeOf, playTime, savedWhen, suggestName, summarize } = module;
const wasm = await readFile(await buildRules());

test("a ficha feita ao salvar é a mesma que se tira do arquivo", async () => {
  const sim = await loadWasm(wasm);
  const data = sim.call("data");
  sim.call("newMatch", { seed: 42, map: "Archipelago", nations: ["roma", "grecia"], ai: "Normal" });
  sim.call("step", { ticks: 50, commands: [] });
  const saved = summarize(data, { ...sim.call("snapshot"), campaign: null });
  assert.deepEqual(summarize(data, sim.call("describe", { ron: sim.call("save") })), saved);
  assert.deepEqual([saved.nation, saved.tick, saved.rivals, saved.map.kind], ["roma", 50, ["Grécia"], "Archipelago"]);
});

test("uma batalha do Mapa-múndi traz o turno, o setor e o povo que o defende", async () => {
  const sim = await loadWasm(wasm);
  const data = sim.call("data");
  sim.call("campaignNew", { nation: "roma", ai: "Normal", goal: data.campaignGoals[0], seed: 1 });
  const sector = sim.call("campaignView").sectors.find((s) => s.invadable);
  sim.call("campaignInvade", { sector: sector.id });
  const info = summarize(data, sim.call("describe", { ron: sim.call("save"), campaign: sim.call("campaignSave") }));
  assert.deepEqual(info.campaign, { nation: "roma", turn: 1, sector: sector.id, defending: false, fought: 0 });
  assert.deepEqual(info.rivals, [data.nations.find((n) => n.id === sector.owner)?.name ?? sector.people]);
  assert.equal(placeOf(data, info, (id) => data.sectorNames[id]), `Invasão: ${sector.name}`);
});

test("nomes repetidos ganham número", () => {
  assert.equal(suggestName("Roma", "Deserto", []), "Roma, Deserto");
  assert.equal(suggestName("Roma", "Deserto", ["Roma, Deserto", "Roma, Deserto (2)"]), "Roma, Deserto (3)");
  assert.equal(suggestName("Roma", "", []), "Roma");
});

test("tempo de jogo, data e ordem", () => {
  assert.deepEqual([600, 20 * 60 * 12, 20 * 60 * 65].map(playTime), ["menos de 1 min", "12 min", "1h05"]);
  const now = new Date(2026, 11, 29, 14, 0).getTime();
  assert.equal(savedWhen(new Date(2026, 11, 29, 1, 4).getTime(), now), "hoje, 1h04");
  assert.equal(savedWhen(new Date(2026, 11, 28, 23, 59).getTime(), now), "ontem, 23h59");
  assert.equal(savedWhen(new Date(2026, 11, 27, 1, 4).getTime(), now), "27 de dezembro de 2026, 1h04");
  assert.deepEqual([{ savedAt: null }, { savedAt: 1 }, { savedAt: 2 }].sort(byNewest).map((s) => s.savedAt), [2, 1, null]);
});
