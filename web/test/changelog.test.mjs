import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runnerImport } from "vite";

const { module } = await runnerImport(fileURLToPath(new URL("../src/changelog.ts", import.meta.url)), { configFile: false });
const text = await readFile(new URL("../../CHANGELOG.md", import.meta.url), "utf8");
const releases = module.parseChangelog(text);

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function timeOf(date) {
  const [, day, month, year, hour, minute] = /^(\d{1,2}) de (\S+) de (\d{4}), (\d{1,2})h(\d{2})$/.exec(date) ?? assert.fail(`data inválida: ${date}`);
  assert.ok(MONTHS.includes(month), `mês inválido: ${date}`);
  return Date.UTC(year, MONTHS.indexOf(month), day, hour, minute);
}

test("as publicações têm data e vêm da mais nova para a mais antiga", () => {
  const times = releases.filter((r) => r.published).map((r) => timeOf(r.date));
  assert.ok(times.length >= 5);
  assert.deepEqual(times, [...new Set(times)].sort((a, b) => b - a));
  assert.ok(releases.slice(1).every((r) => r.published), "o que não foi publicado vem uma vez só, no alto");
});

test("toda linha de CHANGELOG.md chega à tela, em texto simples", () => {
  const listed = text.split("\n").filter((line) => line.startsWith("- ")).length;
  assert.equal(releases.flatMap((r) => r.changes).length, listed);
  for (const { date, summary, changes } of releases) {
    assert.ok(summary && changes.length, `seção incompleta: ${date}`);
    for (const line of [summary, ...changes]) assert.doesNotMatch(line, /[*`[\]]/);
  }
});
