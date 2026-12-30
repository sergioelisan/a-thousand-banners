// As músicas do jogo e o momento em que cada uma toca. Origem e licença de cada gravação em CREDITS.md.

import type { Mood } from "./mood";

export type Scene = "menu" | Mood;

/** Nome do arquivo, sem extensão, e título da obra. */
export const TITLES: Record<string, string> = {
  "our-dawn": "Our Dawn",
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
  "return-of-the-mummy": "Return of the Mummy",
  "mystery-bazaar": "Mystery Bazaar",
  "ibn-al-noor": "Ibn Al-Noor",
  "shenyang": "Shenyang",
  "senbazuru": "Senbazuru",
  "dhaka": "Dhaka",
  "mystic-force": "Mystic Force",
  "night-of-the-owl": "Night of the Owl",
  "thaxted": "Thaxted",
  "temple-of-the-manes": "Temple of the Manes",
  "east-of-tunesia": "East of Tunesia",
  "curse-of-the-scarab": "Curse of the Scarab",
  "mountain-emperor": "Mountain Emperor",
  "legionnaire": "Legionnaire",
  "death-of-kings": "Death of Kings",
  "hero-down": "Hero Down",
};

/** As faixas que são o tema de uma civilização: na lista sorteada do momento delas, abrem a partida de quem a comanda e voltam mais vezes. */
export const THEMES: Record<string, string[]> = {
  "return-of-the-mummy": ["egito"],
  "mystery-bazaar": ["persia"],
  "ibn-al-noor": ["arabes"],
  "shenyang": ["china"],
  "senbazuru": ["japao"],
  "dhaka": ["india"],
  "mystic-force": ["java"],
  "night-of-the-owl": ["iroqueses"],
  "thaxted": ["inglaterra"],
  "temple-of-the-manes": ["roma", "grecia"],
  "east-of-tunesia": ["cartago"],
  "curse-of-the-scarab": ["egito"],
  "mountain-emperor": ["japao", "java"],
  "legionnaire": ["roma"],
};

/** `label` é o nome do momento na tela Músicas. Com `shuffled`, a ordem é sorteada, e cada partida começa por outra faixa. */
export const SCENES: Record<Scene, { label: string; tracks: string[]; volume: number; shuffled?: boolean }> = {
  menu: { label: "Menu", tracks: ["our-dawn"], volume: 1 },
  peace: {
    label: "Tempos de paz", tracks: ["angevin", "ascending-the-vale", "tabuk", "ishikari-lore", "eastern-thought",
      "return-of-the-mummy", "mystery-bazaar", "ibn-al-noor", "shenyang", "senbazuru", "dhaka", "mystic-force",
      "night-of-the-owl", "thaxted", "temple-of-the-manes", "east-of-tunesia", "our-dawn"],
    volume: 0.56, shuffled: true,
  },
  battle: {
    label: "Batalha", tracks: ["five-armies", "anglozulu", "full-on", "curse-of-the-scarab", "mountain-emperor", "legionnaire"],
    volume: 0.8, shuffled: true,
  },
  winning: { label: "Vencendo a batalha", tracks: ["at-launch", "mighty-and-meek"], volume: 0.8 },
  losing: { label: "Perdendo a batalha", tracks: ["dark-times", "lost-time", "death-of-kings", "hero-down"], volume: 0.8, shuffled: true },
};

/** Todas, uma vez cada, na ordem em que a tela Músicas as mostra e toca; a do menu também toca na paz. */
export const ALL_TRACKS = [...new Set(Object.values(SCENES).flatMap(({ tracks }) => tracks))];
