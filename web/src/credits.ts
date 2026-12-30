// Lê CREDITS.md, a única lista das obras de terceiros, para a tela de créditos.

interface Work { title: string; url?: string }
/** Obras do mesmo autor sob a mesma licença. */
export interface Credit { author: string; license: string; licenseUrl?: string; works: Work[] }
export interface CreditSection { title: string; credits: Credit[] }

const LINK = /\[([^\]]+)\]\(([^)]+)\)/;
/** Gravação, autor e licença, tanto na frase da tabela das construções quanto nas colunas da tabela das tropas. */
const RECORDING = /(\[[^\]]+\]\(https:\/\/commons\.wikimedia\.org\/wiki\/[^)]+\))(?:,| \|) (.+?)(?:,| \|) (\[[^\]]+\]\([^)]+\)|domínio público)/g;

function link(text: string): Work {
  const [, title = text, url] = LINK.exec(text) ?? [];
  return { title, url };
}

/** Junta as obras por autor e licença, sem repetir; as que exigem crédito vêm antes das de domínio público. */
function group(rows: [work: string, author: string, license: string][]): Credit[] {
  const groups = new Map<string, Credit>();
  for (const [work, author, licenseText] of rows) {
    const { title: license, url: licenseUrl } = link(licenseText);
    const key = `${author}|${license}`;
    const credit = groups.get(key) ?? { author, license, licenseUrl, works: [] };
    groups.set(key, credit);
    const { title, url } = link(work);
    if (!credit.works.some((w) => w.title === title && w.url === url)) credit.works.push({ title, url });
  }
  const free = (c: Credit) => Number(c.license === "domínio público");
  return [...groups.values()].sort((a, b) => free(a) - free(b));
}

export function parseCredits(markdown: string): CreditSection[] {
  const section = (title: string) => {
    const text = markdown.split(`\n## ${title}\n`)[1];
    if (text === undefined) throw new Error(`CREDITS.md sem a seção ${title}`);
    return text.split("\n## ")[0];
  };
  /** As linhas da tabela, sem o cabeçalho. */
  const table = (text: string) => text.split("\n").filter((line) => line.startsWith("| ")).slice(1)
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));

  const music = section("Música");
  const [, name, url] = /licença \[[^\]]*\((CC [^)]+)\)\]\(([^)]+)\)/.exec(music)!;
  const musicLicense = `[${name}](${url})`;
  const sounds = section("Sons das construções") + section("Sons das tropas");
  return [
    { title: "Música", credits: group([
      ...table(section("Música original")).map(([track, author]): [string, string, string] => [track, author, "obra original do jogo"]),
      ...table(music).map(([track, author]): [string, string, string] => [track, author, musicLicense]),
    ]) },
    { title: "Sons, do Wikimedia Commons", credits: group([...sounds.matchAll(RECORDING)].map(([, work, author, license]) => [work, author, license])) },
    { title: "Fontes e gráficos 3D", credits: group(table(section("Fontes e bibliotecas")).map(([work, author, license]) => [work, author, license])) },
  ];
}
