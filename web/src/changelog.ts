// Lê CHANGELOG.md, a lista do que mudou em cada publicação, para a tela de novidades.

/** `date` é o título da seção; `published` é falso só no que espera a próxima publicação. */
export interface Release { date: string; published: boolean; summary: string; changes: string[] }

/** Título da seção do que ainda não foi publicado; `publish-phone.sh` procura o mesmo texto. */
const UPCOMING = "Próxima publicação";

export function parseChangelog(markdown: string): Release[] {
  return markdown.split("\n## ").slice(1).map((section) => {
    const [date, ...lines] = section.split("\n").map((line) => line.trim()).filter(Boolean);
    return {
      date,
      published: date !== UPCOMING,
      summary: lines.find((line) => !line.startsWith("- ")) ?? "",
      changes: lines.filter((line) => line.startsWith("- ")).map((line) => line.slice(2)),
    };
  });
}
