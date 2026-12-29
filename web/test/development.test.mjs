import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/development.ts", import.meta.url)), { configFile: false });
const { byDevelopment, developmentOf } = module;

const data = { techs: [{ id: "a", age: 0 }, { id: "b", age: 2 }] };
const rates = { food: 40, wood: 20, metal: 0, wealth: 10, knowledge: 0 };
const player = (extra = {}) => ({ id: 0, age: 0, techs: [], rates: { food: 0, wood: 0, metal: 0, wealth: 0, knowledge: 0 }, ...extra });
const unit = (owner, unitClass, hp = 100) => ({ owner, class: unitClass, hp, maxHp: 100, attack: 16 });

test("os pontos somam pesquisas, economia e força militar", () => {
  const points = developmentOf(data, player({ age: 1, techs: ["a", "b"], rates }), [unit(0, "Infantry")]);
  assert.deepEqual(points, { research: 160, economy: 35, military: 20, total: 215 });
});

test("só contam as tropas do próprio império, e feridas valem o mesmo", () => {
  const units = [unit(0, "Cavalry", 5), unit(0, "Citizen"), unit(0, "Merchant"), unit(1, "Infantry")];
  assert.equal(developmentOf(data, player(), units).total, 20);
});

test("os mais desenvolvidos vêm primeiro, e os derrotados, por último", () => {
  const row = (id, total, out = false) => ({ id, out, development: { total } });
  assert.deepEqual(byDevelopment([row(0, 50), row(1, 900, true), row(2, 80), row(3, 50)]).map((r) => r.id), [2, 0, 3, 1]);
});
