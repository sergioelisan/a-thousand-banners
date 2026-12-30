// O alerta de ataque: um aviso por luta, só do que acontece fora da tela.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const { module } = await runnerImport(fileURLToPath(new URL("../src/attacks.ts", import.meta.url)), { configFile: false });
const { createLookout, QUIET } = module;

/** Partida de mentira: `hit` golpeia o jogador 0 e devolve os avisos; a tela vai até x = 50. */
function match() {
  const lookout = createLookout();
  const state = { tick: 0, world: 1, camera: 0, fog: false, buildings: [{ owner: 0, tile: [100, 100], footprint: 4, city: 7 }] };
  const update = (combat = []) => lookout.update({
    snap: { tick: state.tick, combat, buildings: state.buildings }, me: 0, world: state.world,
    visible: () => !state.fog, onScreen: (x) => Math.abs(x - state.camera) < 50,
  });
  const hit = (x, y, { ticks = 20, owner = 1, victim = 0 } = {}) => {
    state.tick += ticks;
    return update([{ tick: state.tick, owner, victim, from: [x + 1, y], to: [x, y] }]);
  };
  update();
  return { state, lookout, update, hit };
}

test("cada luta fora da tela avisa uma vez, e outra em outro lugar avisa também", () => {
  const { hit, lookout } = match();
  assert.equal(hit(80, 80).length, 1);
  for (let i = 0; i < 100; i++) assert.equal(hit(80 + (i % 5), 80).length, 0);
  assert.equal(hit(80, 200).length, 1);
  assert.equal(lookout.attacks.length, 2);
  assert.equal(lookout.attacks[0].by, 1);
});

test("depois de uma pausa, um novo golpe é outro ataque", () => {
  const { hit, lookout, state, update } = match();
  hit(80, 80);
  state.tick += QUIET;
  update();
  assert.equal(lookout.attacks.length, 0);
  assert.equal(hit(80, 80).length, 1);
});

test("o que está na tela não avisa, nem depois que a câmera sai, mas passa a ter marca", () => {
  const { hit, lookout, state, update } = match();
  assert.equal(hit(10, 10).length, 0);
  assert.equal(lookout.attacks[0].hidden, false);
  state.camera = 500;
  update();
  assert.equal(lookout.attacks[0].hidden, true);
  assert.equal(hit(10, 10).length, 0);
});

test("a luta que chega ao centro da cidade avisa de novo, uma vez só", () => {
  const { hit } = match();
  assert.deepEqual(hit(96, 100).map((a) => a.prey), ["units"]);
  assert.deepEqual(hit(102, 102).map((a) => [a.prey, a.city]), [["city", 7]]);
  assert.equal(hit(96, 100).length, 0);
  assert.equal(hit(102, 102).length, 0);
});

test("golpes dos outros, do próprio jogador, de saves antigos e repetidos não contam", () => {
  const { hit, state, update, lookout } = match();
  assert.equal(hit(80, 80, { owner: 0, victim: 1 }).length, 0);
  assert.equal(hit(80, 80, { owner: 2, victim: 1 }).length, 0);
  assert.equal(hit(80, 80, { victim: null }).length, 0);
  assert.equal(lookout.attacks.length, 0);
  // O mesmo golpe fica no estado por vários ticks.
  hit(80, 80);
  const { last } = lookout.attacks[0];
  const old = { tick: state.tick, owner: 1, victim: 0, from: [81, 80], to: [80, 80] };
  state.tick += 5;
  update([old]);
  assert.equal(lookout.attacks[0].last, last);
  // Partida carregada no meio de um golpe.
  state.world = 2;
  assert.equal(update([{ ...old, tick: state.tick }]).length, 0);
  assert.equal(lookout.attacks.length, 0);
});

test("quem ataca de dentro da névoa não é revelado", () => {
  const { hit, state, lookout } = match();
  state.fog = true;
  hit(80, 80);
  assert.equal(lookout.attacks[0].by, null);
});

test("numa partida de verdade, a cidade atacada é reconhecida e os avisos são poucos", async () => {
  const sim = await loadWasm(await readFile(await buildRules()));
  sim.call("newMatch", { seed: 8718, map: "Passes", size: "Small", nations: ["china", "grecia"], ai: "Hard", watch: true });
  // Qual dos dois será atacado em casa depende das regras de combate: acompanha ambos e confere o que perdeu.
  const sides = [0, 1].map((me) => ({ me, lookout: createLookout(), news: [], hits: 0 }));
  let snap;
  do {
    sim.call("step", { commands: [], ticks: 5 });
    snap = sim.call("snapshot");
    for (const side of sides) {
      side.hits += snap.combat.filter((e) => e.victim === side.me && e.tick > snap.tick - 5).length;
      side.news.push(...side.lookout.update({ snap, me: side.me, world: 1, visible: () => true, onScreen: () => false }).map((a) => a.prey));
    }
  } while (snap.winner === null && snap.tick < 90 * 1200);
  assert.notEqual(snap.winner, null, "a partida não terminou");
  const { news, hits } = sides.find(({ me }) => me !== snap.winner);
  assert.ok(news.includes("units") && news.includes("city"), `avisos: ${news}`);
  assert.ok(news.length < 90 && news.length < hits / 10, `${news.length} avisos para ${hits} golpes`);
});
