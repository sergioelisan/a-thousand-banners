// A biblioteca de jogos salvos no navegador. Fica no IndexedDB: o localStorage não comporta mais que uma ou duas
// partidas grandes. As fichas ficam separadas das partidas, para a lista abrir sem ler tudo.

import { LEGACY_SAVE, type Library, type SaveInfo } from "./saves";
import { touchScreen } from "./touch";

const LEGACY_KEY = `roe-${LEGACY_SAVE}`;
type Stores = "infos" | "worlds";

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

let opened: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("rise-of-empires", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("infos", { keyPath: "id" });
      request.result.createObjectStore("worlds");
    };
    request.onsuccess = () => {
      // O navegador fecha o banco sozinho, como no iPhone depois de um tempo em segundo plano: a próxima vez o reabre.
      request.result.onclose = request.result.onversionchange = () => {
        request.result.close();
        opened = null;
      };
      resolve(request.result);
    };
    request.onerror = () => {
      opened = null;
      reject(request.error);
    };
  });
  return opened;
}

/** Muda os dois lados de uma vez: ou grava tudo, ou nada. */
async function change(work: (store: (name: Stores) => IDBObjectStore) => void): Promise<void> {
  const transaction = (await open()).transaction(["infos", "worlds"], "readwrite");
  work((name) => transaction.objectStore(name));
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error?.name === "QuotaExceededError"
      ? new Error("não há mais espaço neste aparelho. Apague alguma partida em Jogos Salvos") : transaction.error);
  });
}

const through = (content: BlobPart, stream: CompressionStream | DecompressionStream) =>
  new Response(new Blob([content]).stream().pipeThrough(stream));
/** Umas quatro vezes menor; os navegadores mais antigos guardam o texto como é. */
const pack = async (text: string): Promise<ArrayBuffer | string> =>
  "CompressionStream" in globalThis ? through(text, new CompressionStream("gzip")).arrayBuffer() : text;

export const browserLibrary: Library = {
  async list() {
    const infos: SaveInfo[] = await done((await open()).transaction("infos").objectStore("infos").getAll());
    const legacy = localStorage.getItem(LEGACY_KEY) !== null;
    const entries = infos.filter((info) => info.id !== LEGACY_SAVE || legacy).map((info) => ({ id: info.id, info, changed: null }));
    if (legacy && !infos.some((info) => info.id === LEGACY_SAVE)) return [...entries, { id: LEGACY_SAVE, info: null, changed: null }];
    return entries;
  },
  async read(id) {
    if (id === LEGACY_SAVE) return localStorage.getItem(LEGACY_KEY);
    const world: ArrayBuffer | string | undefined = await done((await open()).transaction("worlds").objectStore("worlds").get(id));
    if (world === undefined) return null;
    return typeof world === "string" ? world : through(world, new DecompressionStream("gzip")).text();
  },
  async write(info, text) {
    // Pede ao celular que não apague as partidas para liberar espaço.
    if (text !== null && touchScreen) void navigator.storage?.persist?.().catch(() => {});
    const world = text === null ? null : await pack(text);
    await change((store) => {
      if (world !== null) store("worlds").put(world, info.id);
      store("infos").put(info);
    });
  },
  async remove(id) {
    await change((store) => {
      store("worlds").delete(id);
      store("infos").delete(id);
    });
    if (id === LEGACY_SAVE) localStorage.removeItem(LEGACY_KEY);
  },
};
