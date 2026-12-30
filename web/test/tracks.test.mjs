import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/tracks.ts", import.meta.url)), { configFile: false });
const { ALL_TRACKS, TITLES } = module;

test("a tela Músicas tem todas as gravações do jogo, uma vez cada", async () => {
  const files = (await readdir(new URL("../src/music/", import.meta.url))).map((name) => name.replace(/\.opus$/, ""));
  assert.deepEqual([...ALL_TRACKS].sort(), files.sort());
});

test("os títulos são os de CREDITS.md", async () => {
  const text = await readFile(new URL("../../CREDITS.md", import.meta.url), "utf8");
  const listed = [...text.matchAll(/^\| \[([^\]]+)\]\(https:\/\/incompetech\.com[^)]+\).*`([^`]+)\.opus` \|$/gm)].map(([, title, file]) => [file, title]);
  assert.deepEqual(TITLES, Object.fromEntries(listed));
});
