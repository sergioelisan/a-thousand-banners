// Textos das leis e dos impostos do Parlamento.

import type { LawBonus, ResourceKey, TechDef } from "./types";

/** Onde se votam as leis e se cobram os impostos, como `PARLIAMENT` em crates/sim/src/laws.rs. */
export const PARLIAMENT = "parliament";

const NAMES: Record<string, string> = { Food: "Alimento", Wood: "Madeira", Metal: "Ferro", Wealth: "Riqueza", Knowledge: "Conhecimento" };

const effectOf = (t: TechDef, kind: string) => (typeof t.effect === "string" ? undefined : t.effect[kind]);
/** O que uma lei dá, ou nada se a pesquisa não for uma lei. */
export const lawOf = (t: TechDef) => effectOf(t, "Law") as LawBonus | undefined;
/** A maior alíquota e quanto do que ela retém vira Riqueza, em %, nas pesquisas de impostos. */
export const taxOf = (t: TechDef) => effectOf(t, "Tax") as { maxPct: number; yieldPct: number } | undefined;

/** Uma linha por vantagem. Os recursos com o mesmo ganho dividem uma. */
export function lawLines(law: LawBonus): string[] {
  const gains = [...new Set(law.gather.map(([, pct]) => pct))].map((pct) => {
    const names = law.gather.filter(([, p]) => p === pct).map(([r]) => NAMES[r]);
    return `Coleta e limite de ${names.join(", ").replace(/, ([^,]+)$/, " e $1")} +${pct}%`;
  });
  return [
    ...gains,
    law.commerceCap && `Limite de coleta de todos os recursos +${law.commerceCap}/min`,
    law.attackPct && `Ataque das tropas +${law.attackPct}%`,
    law.hpPct && `Vida das tropas +${law.hpPct}%`,
    law.attritionPct && `Invasores sofrem ${law.attritionPct}% mais atrito`,
    law.trainSpeedPct && `Tropas treinadas ${law.trainSpeedPct}% mais rápido`,
    law.buildSpeedPct && `Obras ${law.buildSpeedPct}% mais rápidas`,
    law.techDiscountPct && `Pesquisas e eras ${law.techDiscountPct}% mais baratas`,
    law.borderRadius && `Alcance das cidades +${law.borderRadius} tiles`,
  ].filter((line): line is string => Boolean(line));
}

/** O que uma alíquota tira de cada recurso e quanto ela rende, por minuto, a partir do que se produziria sem impostos. */
export function taxPreview(gross: Record<ResourceKey, number>, rate: number, share: number): { lost: number; income: number } {
  const lost = (["food", "wood", "metal", "knowledge"] as const).reduce((sum, key) => sum + Math.floor((gross[key] * rate) / 100), 0);
  return { lost, income: Math.floor((lost * share) / 100) };
}
