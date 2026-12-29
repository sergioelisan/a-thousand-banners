// O que muda entre o app Electron e o navegador: onde os saves ficam, rede TCP e variáveis ROE_*.

import { browserLibrary } from "./browserlibrary";
import type { Library, LibraryEntry, SaveInfo } from "./saves";

/** `autosave` só existe no navegador de celulares e tablets, que fecham o jogo sem avisar. */
export type SaveName = "campaign" | "autosave";
export type NetEvent =
  | { type: "listening"; address: string }
  | { type: "connected" }
  | { type: "line"; line: string }
  | { type: "closed"; reason: string };

/** Exposto por electron/preload.cjs. */
interface DesktopApi {
  env: Record<string, string>;
  readSave(name: SaveName): Promise<string | null>;
  writeSave(name: SaveName, text: string): Promise<void>;
  listLibrary(): Promise<LibraryEntry[]>;
  readLibrary(id: string): Promise<string | null>;
  writeLibrary(info: SaveInfo, text: string | null): Promise<void>;
  removeLibrary(id: string): Promise<void>;
  netHost(address: string): Promise<void>;
  netConnect(address: string): Promise<void>;
  netSend(lines: string[]): void;
  netClose(): void;
  onNet(listener: ((event: NetEvent) => void) | null): void;
  quit(): void;
  setFullscreen(on: boolean): void;
  /** Avisa na hora como a janela está e, depois, a cada mudança. */
  onFullscreen(listener: (on: boolean) => void): void;
}

declare global {
  interface Window {
    roeDesktop?: DesktopApi;
  }
}

const desktop = window.roeDesktop;
/** No navegador, as mesmas variáveis vêm da URL: `?ROE_QUICKSTART=1&ROE_SEED=42`. */
export const env: Record<string, string | undefined> =
  desktop?.env ?? Object.fromEntries(new URLSearchParams(location.search));

export const saves = {
  async read(name: SaveName): Promise<string | null> {
    return desktop ? desktop.readSave(name) : localStorage.getItem(`roe-${name}`);
  },
  async write(name: SaveName, text: string): Promise<void> {
    if (desktop) await desktop.writeSave(name, text);
    else localStorage.setItem(`roe-${name}`, text);
  },
  forget(name: "autosave"): void {
    localStorage.removeItem(`roe-${name}`);
  },
};

export const library: Library = desktop
  ? { list: desktop.listLibrary, read: desktop.readLibrary, write: desktop.writeLibrary, remove: desktop.removeLibrary }
  : browserLibrary;

/** `null` no navegador, que não abre conexões TCP. */
export const net = desktop
  ? {
      host: desktop.netHost,
      connect: desktop.netConnect,
      send: desktop.netSend,
      close: desktop.netClose,
      listen: desktop.onNet,
    }
  : null;

/** A tela cheia da janela do aplicativo; `null` no navegador, que tem a dele. */
export const windowed = desktop?.setFullscreen ? { set: desktop.setFullscreen, listen: desktop.onFullscreen } : null;

export const quit = desktop?.quit ?? null;
