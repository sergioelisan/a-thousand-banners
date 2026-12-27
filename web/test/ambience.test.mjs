import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const kinds = [...(await read("../../data/buildings.ron")).matchAll(/^ {8}id: "(\w+)"/gm)].map((m) => m[1])
  .filter((kind) => kind !== "trading_post") // Soa como o Mercado.
  .sort();

test("toda construção tem o seu som, e todo som tem origem e licença registradas", async () => {
  assert.ok(kinds.length > 20, "construções não encontradas");
  const files = (await readdir(new URL("../src/ambience", import.meta.url))).sort();
  assert.deepEqual(files, kinds.map((kind) => `${kind}.opus`));
  const credits = await read("../../CREDITS.md");
  for (const file of files) assert.ok(credits.includes(`\`${file}\``), `${file} sem crédito`);
});
