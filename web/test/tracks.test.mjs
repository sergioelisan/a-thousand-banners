import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/tracks.ts", import.meta.url)), { configFile: false });
const { ALL_TRACKS, SCENES, THEMES, TITLES } = module;

test("a tela Músicas tem todas as gravações do jogo, uma vez cada", async () => {
  const files = (await readdir(new URL("../src/music/", import.meta.url))).map((name) => name.replace(/\.opus$/, ""));
  assert.deepEqual([...ALL_TRACKS].sort(), files.sort());
});

test("os títulos são os de CREDITS.md", async () => {
  const text = await readFile(new URL("../../CREDITS.md", import.meta.url), "utf8");
  const listed = [...text.matchAll(/^\| \[([^\]]+)\]\(https:\/\/(?:incompetech|www\.scottbuckley)\.com[^)]+\) \|.*`([^`]+)\.opus` \|$/gm)].map(([, title, file]) => [file, title]);
  const own = [...text.matchAll(/^\| ([^|[`]+) \| [^|]+ \| [^|]+ \| `([^`]+)\.opus` \|$/gm)].map(([, title, file]) => [file, title]);
  assert.deepEqual(TITLES, Object.fromEntries([...own, ...listed]));
});

test("os temas são de civilizações que existem e tocam em listas sorteadas", async () => {
  const nations = await readFile(new URL("../../data/nations.ron", import.meta.url), "utf8");
  const shuffled = Object.values(SCENES).filter((s) => s.shuffled).flatMap((s) => s.tracks);
  for (const [track, ids] of Object.entries(THEMES)) {
    assert.ok(shuffled.includes(track), track);
    for (const id of ids) assert.ok(nations.includes(`id: "${id}"`), id);
  }
});
