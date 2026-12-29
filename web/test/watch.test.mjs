// "Ver a IA jogando": a IA joga pelos dois, e o narrador comenta a partida até o fim.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const { module } = await runnerImport(fileURLToPath(new URL("../src/narrator.ts", import.meta.url)), { configFile: false });
const { createNarrator, nextComment } = module;
const rules = readFileSync(await buildRules());

test("a partida assistida termina, e os comentários contam a guerra do começo ao fim", async () => {
  const sim = await loadWasm(rules);
  sim.call("newMatch", { seed: 8718, map: "Passes", size: "Small", nations: ["china", "grecia"], ai: "Hard", watch: true });
  const data = sim.call("data");
  const narrator = createNarrator(data);
  const comments = [];
  let snap;
  do {
    snap = sim.call("snapshot");
    comments.push(...narrator.observe(snap));
    sim.call("step", { commands: [], ticks: 10 });
  } while (snap.winner === null && snap.tick < 90 * 1200);
  assert.notEqual(snap.winner, null, "ninguém venceu em 90 minutos");
  assert.match(comments[0].title, /^China contra Grécia$/);
  for (const what of [/em obras$/, /nova cidade/, /pesquisa pronta/, /na Era Clássica$/, /ataque a/, /a capital caiu$/]) {
    assert.ok(comments.some((c) => what.test(c.title)), `sem comentário: ${what}`);
  }
  assert.equal(comments.filter((c) => c.weight === 4).length, 1);
  assert.match(comments.find((c) => c.weight === 4).title, /^Vitória: /);
  for (const { title, text, spot, owner } of comments) {
    assert.doesNotMatch(title + text, /undefined|NaN|null|\[object/);
    // O painel do celular tem lugar para umas seis linhas.
    assert.ok(text.length <= 210 && title.length <= 60, `comprido demais: ${title}: ${text}`);
    assert.ok(owner === null || snap.players.some((p) => p.id === owner));
    assert.ok(!spot || (spot[0] >= 0 && spot[0] < snap.width && spot[1] >= 0 && spot[1] < snap.height));
  }
  // Uma explicação de construção só se conta uma vez.
  const works = comments.filter((c) => c.title.endsWith("em obras")).map((c) => c.text);
  assert.equal(new Set(works).size, works.length);
});

test("o mais importante vem antes, o que esperou demais sai, e depois do fim nada mais se conta", () => {
  const comment = (tick, weight) => ({ tick, weight, owner: 0, title: "", text: "", spot: null });
  const queue = [comment(0, 1), comment(90, 1), comment(95, 3), comment(80, 2)];
  assert.equal(nextComment(queue, 100, 50).weight, 3);
  assert.equal(queue.length, 2);
  queue.push(comment(100, 4));
  assert.equal(nextComment(queue, 1e6, 50).weight, 4);
  assert.equal(queue.length, 0);
  assert.equal(nextComment(queue, 100, 50), undefined);
});
