// O jornal do Mapa-múndi: todo nome tem artigo, e a manchete é a notícia que mais importa ao jogador.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const { module } = await runnerImport(fileURLToPath(new URL("../src/gazette.ts", import.meta.url)), { configFile: false });
const { ARTICLES, editionOf } = module;
const sim = await loadWasm(await readFile(await buildRules()));
const { nations } = sim.call("data");
const nameOf = (id) => nations.find((n) => n.id === id).name;
const start = (seed = 1, nation = "roma") => {
  sim.call("campaignNew", { nation, ai: "Normal", goal: 18, seed });
  return sim.call("campaignView");
};
const event = (attacker, sector, defender, won, fell = false) => ({ attacker, sector, defender, won, fell });

test("toda civilização e todo setor têm artigo", () => {
  assert.deepEqual(Object.keys(ARTICLES.nations).sort(), nations.map((n) => n.id).sort());
  assert.deepEqual(Object.keys(ARTICLES.sectors).sort(), start().sectors.map((s) => s.id).sort());
});

test("sem ataques não há jornal", () => assert.equal(editionOf(start(), nameOf), null));

test("a notícia do jogador é a manchete, e as dos outros viram telegramas", () => {
  const events = [event("vikings", "britania", "inglaterra", true, true), event("roma", "iberia", null, true), event("china", "tibete", null, true), event("mali", "congo", null, false)];
  const edition = editionOf({ ...start(), turn: 5, owned: 2, events }, nameOf);
  assert.equal(edition.number, 4);
  assert.equal(edition.lead.sector, "iberia");
  assert.match(edition.lead.deck, /vencem os Lusitanos/);
  assert.match(edition.lead.text, /2 setores/);
  assert.deepEqual(edition.stories.map((s) => s.headline), ["Cai o império da Inglaterra"]);
  assert.deepEqual([edition.telegrams.map((t) => t.sector), edition.repelled], [["tibete"], 1]);
});

test("ameaça, derrota e vitória tomam a manchete", () => {
  const c = start();
  const lost = [event("grecia", "italia", "roma", true, true)];
  assert.equal(editionOf({ ...c, events: [event("mali", "congo", null, false)], threat: { attacker: "grecia", sector: "italia", holds: 60 } }, nameOf).lead.headline, "Inimigo às portas da Itália!");
  const fallen = editionOf({ ...c, events: lost, owned: 0, lost: true, winner: "grecia" }, nameOf);
  assert.deepEqual([fallen.lead.headline, fallen.stories.length], ["Cai o nosso império", 0]);
  assert.equal(editionOf({ ...c, events: lost.map((e) => ({ ...e, fell: false })), owned: 3, lost: true, winner: "grecia" }, nameOf).lead.headline, "O mundo da Grécia");
  assert.equal(editionOf({ ...c, events: [event("roma", "galia", "franca", true)], owned: 18, winner: "roma" }, nameOf).lead.headline, "O mundo é nosso!");
});

test("campanhas inteiras saem no jornal sem perder nenhuma conquista", () => {
  for (let seed = 0; seed < 12; seed++) {
    let c = start(seed, nations[seed * 2].id);
    for (let turn = 0; turn < 40 && !c.lost; turn++) {
      sim.call(c.threat ? "campaignGarrison" : "campaignPass");
      c = sim.call("campaignView");
      const { lead, stories, telegrams } = editionOf(c, nameOf);
      const told = [lead, ...stories, ...telegrams];
      for (const e of c.events.filter((e) => e.won)) assert.ok(told.some((t) => t.sector === e.sector), `${seed}/${turn} ${e.sector}`);
      assert.doesNotMatch(JSON.stringify(told), /undefined|null|\bde (o|a|os|as) |\bem (o|a|os|as) | {2}/);
    }
  }
});
