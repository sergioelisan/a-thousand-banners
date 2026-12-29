import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";
import { buildRules } from "../rules.js";
import { loadWasm } from "../src/wasm.js";

const { module } = await runnerImport(fileURLToPath(new URL("../src/manual.ts", import.meta.url)), { configFile: false });
const sim = await loadWasm(await readFile(await buildRules()));
const data = sim.call("data");
const chapters = module.manual(data);
const blocks = chapters.flatMap((c) => c.blocks);
const entries = blocks.flatMap((b) => b.entries ?? []);
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("todo ícone e toda imagem do manual existem, e nenhuma imagem sobra", async () => {
  const icons = await read("../src/icons.ts");
  for (const icon of [...chapters.map((c) => c.icon), ...entries.flatMap((e) => e.icon ?? [])]) {
    assert.match(icons, new RegExp(`^  "?${icon}"?:`, "m"), `sem ícone: ${icon}`);
  }
  const folder = new URL("../src/manual/", import.meta.url);
  const files = (await readdir(folder)).sort();
  const used = new Set([...blocks, ...entries].flatMap((b) => (b.image ? [`${b.image}.webp`] : [])));
  assert.deepEqual(files, [...used].sort());
  const sizes = await Promise.all(files.map(async (f) => (await stat(new URL(f, folder))).size));
  assert.ok(sizes.reduce((a, b) => a + b) < 1_500_000, "imagens pesadas demais para o celular");
});

test("os textos saem completos, e as tabelas têm todas as colunas", () => {
  assert.equal(new Set(chapters.map((c) => c.id)).size, chapters.length);
  for (const touch of [false, true]) assert.doesNotMatch(JSON.stringify(module.manual(data, touch)), /undefined|NaN|null|\[object|\.\."|\. \./);
  for (const { table } of blocks) if (table) assert.ok(table.length > 1 && table.every((row) => row.length === table[0].length && row.every(Boolean)));
});

test("o manual cobre todas as construções, civilizações, leis, maravilhas e recursos", () => {
  const names = new Set(entries.map((e) => e.name));
  const laws = data.techs.filter((t) => t.excludes);
  const buildings = data.buildings.filter((b) => !b.isWonder && !b.byMerchant);
  for (const { name } of [...buildings, ...data.nations, ...laws, ...data.wonders, ...data.sites.resources]) assert.ok(names.has(name), `falta: ${name}`);
});

test("cada civilização tem um conselho e uma imagem", async () => {
  const files = await readdir(new URL("../src/manual/", import.meta.url));
  assert.deepEqual(Object.keys(module.NATION_TIPS).sort(), data.nations.map((n) => n.id).sort());
  for (const { id } of data.nations) assert.ok(files.includes(`povo-${id}.webp`), `falta web/src/manual/povo-${id}.webp`);
});

/** Números que o texto do manual repete e que não vêm nos dados: se um mudar, corrija o capítulo e depois a linha daqui. */
const RULES = {
  world: [
    "(400, 140)", "let mut cap = 40 + (cityCount.max(1) as i32) * 55;", "OUTSIDE_CITY_PCT: i32 = 100 - 15", "OUTSIDE_EMPIRE_PCT: i32 = 100 - 33",
    "AGGRO_RADIUS: i32 = 7", "WADE_PCT: i32 = 50", "LANDFALL_REACH: i32 = 6", "dx * dx + dy * dy < 10 * 10", "(b.buildRequired / 2).max(60)",
    "attritionTimer >= 40", "(4 * (100 + enemyBonus)", "pct.min(85)", "pct.min(60)",
  ],
  production: ["WORKER_PER_MIN: i32 = 24", "FORAGER_PER_MIN: i32 = 15"],
  trade: ["[50, 50, 75, 100]", "BASE_INCOME: i32 = 800", "INCOME_PER_3_TILES: i32 = 100", "MAX_INCOME: i32 = 2400"],
  exchange: ["LOT: i32 = 100", "(ResourceKind::Food, 80), (ResourceKind::Wood, 80), (ResourceKind::Metal, 100)", "FEE_PCT: i32 = 20", "STEP: i32 = 5"],
  data: ["AHEAD_PCT: i32 = 50"],
  decadence: [
    "= 2 * 60 * TICKS_PER_SECOND", "LOYALTY: i32 = 35", "TEMPLE_LOYALTY: i32 = 15", "FOREIGN_LOYALTY: i32 = -30", "SWAY: i32 = 40",
    "SOLDIER_WEIGHT: i32 = 10", "SOLDIERS: usize = 4",
  ],
  principal: ["REACTIVATION_DISCOUNT_PCT: i32 = 50"],
  sites: ["TOWN_TICKS: u32 = 200", '["infantry", "infantry", "infantry", "archer", "archer"]'],
  combat: [
    "(Infantry, Cavalry) => 160", "(Cavalry, Archer) => 160", "(Archer, Infantry) => 150", "Trade | Merchant) => 175", "(Archer, Air) => 135",
    "(Naval, Archer) => 125", "(Air, Naval) => 145", "UnitClass::Siege => 250", "UnitClass::Naval => 165", "UnitClass::Air => 150",
  ],
};

test("os números escritos no manual são os das regras", async () => {
  for (const [file, lines] of Object.entries(RULES)) {
    const source = await read(`../../crates/sim/src/${file}.rs`);
    for (const line of lines) assert.ok(source.includes(line), `${file}.rs mudou, e o manual também precisa mudar: ${line}`);
  }
  const temple = data.buildings.find((b) => b.id === "temple");
  assert.deepEqual([temple.cityRadiusBonus, temple.healRadius], [3, 8]);
  sim.call("campaignNew", { nation: "roma", ai: "Normal", goal: data.campaignGoals[0], seed: 1 });
  assert.equal(sim.call("campaignView").sectors.length, 43);
});
