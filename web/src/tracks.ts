// As músicas do jogo e o momento em que cada uma toca. Origem e licença de cada gravação em CREDITS.md.

import type { Mood } from "./mood";

export type Scene = "menu" | Mood;

/** Nome do arquivo, sem extensão, e título da obra. */
export const TITLES: Record<string, string> = {
  "our-story-begins": "Our Story Begins",
  "angevin": "Angevin",
  "ascending-the-vale": "Ascending the Vale",
  "tabuk": "Tabuk",
  "ishikari-lore": "Ishikari Lore",
  "eastern-thought": "Eastern Thought",
  "five-armies": "Five Armies",
  "anglozulu": "AngloZulu",
  "full-on": "Full On",
  "at-launch": "At Launch",
  "mighty-and-meek": "Mighty and Meek",
  "dark-times": "Dark Times",
  "lost-time": "Lost Time",
};

/** `label` é o nome do momento na tela Músicas. Com `shuffled`, a ordem é sorteada, e cada partida começa por outra faixa. */
export const SCENES: Record<Scene, { label: string; tracks: string[]; volume: number; shuffled?: boolean }> = {
  menu: { label: "Menu", tracks: ["our-story-begins"], volume: 0.9 },
  peace: {
    label: "Tempos de paz", tracks: ["angevin", "ascending-the-vale", "tabuk", "ishikari-lore", "eastern-thought"],
    volume: 0.56, shuffled: true,
  },
  battle: { label: "Batalha", tracks: ["five-armies", "anglozulu", "full-on"], volume: 0.8 },
  winning: { label: "Vencendo a batalha", tracks: ["at-launch", "mighty-and-meek"], volume: 0.8 },
  losing: { label: "Perdendo a batalha", tracks: ["dark-times", "lost-time"], volume: 0.8 },
};

/** Todas, na ordem em que a tela Músicas as mostra e toca. */
export const ALL_TRACKS = Object.values(SCENES).flatMap(({ tracks }) => tracks);
