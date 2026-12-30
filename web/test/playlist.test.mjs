import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/playlist.ts", import.meta.url)), { configFile: false });
const { arrange, shuffle } = module;
const TRACKS = ["a", "b", "c", "d", "e"];

test("a ordem sorteada tem todas as faixas uma vez e não repete a última", () => {
  for (let i = 0; i < 500; i++) {
    const order = shuffle(TRACKS, "c");
    assert.deepEqual([...order].sort(), TRACKS);
    assert.notEqual(order[0], "c");
  }
});

test("qualquer faixa pode abrir, com chances parecidas", () => {
  const opened = Object.fromEntries(TRACKS.map((t) => [t, 0]));
  for (let i = 0; i < 5000; i++) opened[shuffle(TRACKS, null)[0]]++;
  for (const n of Object.values(opened)) assert.ok(n > 800 && n < 1200, JSON.stringify(opened));
});

test("uma lista de uma faixa só a repete", () => {
  assert.deepEqual(shuffle(["a"], "a"), ["a"]);
});

test("o tema da civilização abre a lista e volta a cada quatro faixas", () => {
  const tracks = [..."abcdefghi", "tema"];
  for (let i = 0; i < 200; i++) {
    const order = arrange(tracks, ["tema"], "c");
    assert.deepEqual(order.flatMap((t, at) => (t === "tema" ? [at] : [])), [0, 5, 10]);
    assert.deepEqual([...new Set(order)].sort(), [...tracks].sort());
    assert.equal(order.length, 12);
  }
});

test("o tema que acabou de tocar não se repete em seguida", () => {
  for (let i = 0; i < 200; i++) assert.notEqual(arrange([...TRACKS, "tema"], ["tema"], "tema")[0], "tema");
});

test("sem tema, a lista é a sorteada de sempre", () => {
  assert.deepEqual([...arrange(TRACKS, [], "a")].sort(), TRACKS);
  assert.deepEqual(arrange(["tema"], ["tema"], "tema"), ["tema"]);
});
