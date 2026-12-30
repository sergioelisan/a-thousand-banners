import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/credits.ts", import.meta.url)), { configFile: false });
const text = await readFile(new URL("../../CREDITS.md", import.meta.url), "utf8");
const [music, sounds, libraries] = module.parseCredits(text);
const urls = (section) => section.credits.flatMap((c) => c.works.map((w) => w.url));

test("a tela de créditos mostra todas as músicas e gravações de CREDITS.md, uma vez cada", () => {
  const listed = (pattern) => [...new Set(text.match(pattern))].sort();
  assert.deepEqual(urls(music).filter(Boolean).sort(), listed(/https:\/\/(?:incompetech\.com\/music|www\.scottbuckley\.com\.au\/library)\/[^)]+/g));
  assert.deepEqual(urls(sounds).sort(), listed(/https:\/\/commons\.wikimedia\.org\/wiki\/[^)]+/g));
  assert.equal(libraries.credits.flatMap((c) => c.works).length, 3);
});

test("todo crédito tem autor e licença, com link quando ela é Creative Commons", () => {
  for (const { author, license, licenseUrl } of [music, sounds, libraries].flatMap((s) => s.credits)) {
    assert.ok(author && !/[[\]|]/.test(author), `autor inválido: ${author}`);
    if (/CC|Creative/.test(license)) assert.match(licenseUrl, /^https:\/\/creativecommons\.org\//);
    else assert.match(license, /^(domínio público|obra original do jogo|SIL Open Font License 1\.1|MIT)$/);
  }
  assert.ok(sounds.credits.some((c) => c.author === "Kerry Raymond" && c.license === "CC BY-SA 3.0"));
});
