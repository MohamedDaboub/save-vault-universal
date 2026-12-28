import { invoke, isTauri } from "@tauri-apps/api/core";
import type games from "./games.json";
export type Game = (typeof games)[number];
export type Found = { path: string; label?: string; when?: number; size: number };
export type Version = { key: string; name?: string; size: number; when: number };
export type Doc = {
  fingerprint?: string;
  unlocked?: boolean;
  artwork?: { system:1|2; bytes:number[] }|null;
  layout?:string;
  okami?: {slot:number;zero:boolean;same:number|null}[] | null;
  card?: { name:string; len:number; blocks?:number[]; cluster?:number } | null;
  spider?: { fields: Field[]; completion: number | null } | null;
  screen?: boolean;
  type?: "json" | "text" | "tree" | "binary";
  layers?: string[];
  entries?: string[];
  revision: number;
  file: string;
  path: string;
  game?: string;
  format: string;
  size: number;
  count: number;
  sections: Record<string, number>;
  clipped?: boolean;
  note?: string;
  versions: Version[];
  recent: string[];
};
export type Field = {
  pointer: string;
  kind: "number" | "text" | "bool" | "null";
  value: string;
  locked: boolean;
  range?: string[];
  choices?: string[];
};
export type Edit = { field: Field; value: string };
export type Result = { total: number; rows: Field[] };
export type Source = "example" | "picker" | "recent" | "found";
export const native = isTauri();
import { currentLang, formatBytes } from "./i18n";
export const size = formatBytes;
export const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(currentLang(), { dateStyle: "medium", timeStyle: "short" });
export const fileName = (path: string) => path.split(/[\\/]/).pop() || path;
const web = () => import("./web");
export const api = {
  catalog: (lang: string) =>
    native
      ? invoke<Game[]>("catalog", { lang })
      : lang === "en"
        ? import("./games-en.json").then((m) => m.default)
        : import("./games.json").then((m) => m.default),
  locate: (id: number) => (native ? invoke<Found[]>("locate", { id }) : Promise.resolve([])),
  open: async (source: Source, path?: string, file?: File) =>
    native ? invoke<Doc | null>("open_save", { source, path }) : (await web()).open(source, path, file),
  fields: async (revision: number, search: string, filter: string, page: number, section: string) =>
    native
      ? invoke<Result>("fields", { revision, search, filter, page, section })
      : (await web()).fields(search, filter, page, section),
  save: async (revision: number, edits: Edit[], name?: string) =>
    native
      ? invoke<Doc>(name ? "save_slot" : "save", {
          name,
          revision,
          changes: edits.map((e) => ({ pointer: e.field.pointer, value: e.value })),
        })
      : (await web()).save(edits, name),
  backup: async (revision: number, name: string) =>
    native ? invoke<Doc>("backup", { revision, name }) : (await web()).backup(name),
  restore: async (revision: number, key: string) =>
    native ? invoke<Doc>("restore", { revision, key }) : (await web()).restore(key),
};
