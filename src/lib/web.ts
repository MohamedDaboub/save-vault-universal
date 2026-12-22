import { L } from "@/lib/i18n";
import { parse, stringify, isLosslessNumber, LosslessNumber } from "lossless-json";
import type { Source, Doc, Field, Edit, Version } from "./api";

type RecordFile = { file: string; data: string; versions: (Version & { data: string })[] };
const recent = new Map<string, RecordFile>();
let current: RecordFile;
let revision = 0;
let rows: Field[] = [];
let sections: Record<string, number> = {};
function walk(value: unknown, ptr: string, out: Field[], changes?: Map<string, string>): unknown {
  if (isLosslessNumber(value) || typeof value !== "object" || value === null) {
    const kind = isLosslessNumber(value)
      ? "number"
      : value === null
        ? "null"
        : typeof value === "boolean"
          ? "bool"
          : "text";
    out.push({ kind, pointer: ptr, value: String(value), locked: value === null });
    if (out.length > 250000)
      throw Error(
        L("Trop de valeurs. Utilisez l’application de bureau.", "Too many values. Use the desktop app."),
      );
    const v = changes?.get(ptr);
    if (v === undefined) return value;
    if (kind === "number") {
      if (/^-?\d+$/.test(String(value)) && !/^-?\d+$/.test(v))
        throw Error(L("Nombre entier requis ·", "Integer required · ") + ptr);
      return new LosslessNumber(v);
    }
    return kind === "bool" ? v === "true" : v;
  }
  for (const [key, child] of Object.entries(value)) {
    const next = walk(child, ptr + "/" + key.replace(/~/g, "~0").replace(/\//g, "~1"), out, changes);
    if (changes) (value as Record<string, unknown>)[key] = next;
  }
  return value;
}
function unique(name: string) {
  let id = name,
    n = 2;
  while (recent.has(id)) id = String(n++) + "-" + name;
  return id;
}
export function forget(file: string) {
  recent.delete(file);
}
function activate(item: RecordFile): Doc {
  const fresh: Field[] = [];
  const value = parse(item.data);
  walk(value, "", fresh);
  const groups = new Map<string, number>();
  if (!Array.isArray(value)) {
    for (const f of fresh) {
      const parts = f.pointer.split("/");
      if (parts.length > 2) groups.set(parts[1], (groups.get(parts[1]) ?? 0) + 1);
      if (groups.size > 100) break;
    }
  }
  sections = groups.size <= 100 ? Object.fromEntries(groups) : {};
  if (!recent.has(item.file) && recent.size >= 6) throw Error(L("Fermez un onglet.", "Close a tab first."));
  current = item;
  rows = fresh;
  revision++;
  recent.delete(item.file);
  recent.set(item.file, item);

  return summary();
}
function summary(): Doc {
  return {
    file: current.file,
    path: current.file,
    revision,
    size: new Blob([current.data]).size,
    format: "JSON",
    type: "json",
    count: rows.length,
    sections,
    versions: current.versions,
    recent: [...recent.keys()].reverse(),
  };
}
export async function open(source: Source, path?: string, file?: File) {
  if (source === "recent" && path && recent.has(path)) return activate(recent.get(path)!);
  if (source === "example")
    return activate(
      recent.get("exemple.json") ?? {
        file: "exemple.json",
        data: await (await fetch("/exemple.json")).text(),
        versions: [],
      },
    );
  if (!file) return null;
  if (file.size > 16 * 1024 * 1024)
    throw Error(
      L(
        "Au-delà de 16 Mio, ouvrez ce fichier dans l’application Windows.",
        "Files larger than 16 MiB require the Windows app.",
      ),
    );
  if (recent.size >= 6) throw Error(L("Fermez un onglet.", "Close a tab first."));
  const data = await file.text();
  try {
    return activate({ file: unique(file.name), data, versions: [] });
  } catch {
    throw Error(
      L(
        "La version navigateur accepte le JSON. Ouvrez ce fichier dans l’application Windows pour utiliser le moteur Universal.",
        "The browser supports JSON. Open the file in the Windows app to use Universal.",
      ),
    );
  }
}
export function fields(search: string, filter: string, page: number, section: string) {
  const q = search.toLowerCase();
  const quick = (
    {
      "quick-money": /money|gold|currency|coins|cash|credits|argent|wallet|geo|souls|runes|\/or/i,
      "quick-stats": /health|\/hp|mana|stamina|strength|vitality|santé|force|endurance|maxmp/i,
      "quick-inventory": /invent|items|stack|quantit|backpack|equipment|weapon|ammo|token|potion|bag\//i,
      "quick-skills":/skill|talent|perk|abilit|compétence|competence|unlocked/i,
      "quick-progress":/level|experience|\/xp|\/exp|niveau|chapter|chapitre|quest|quête|progress|rank|mission/i,
      "quick-level": /level|experience|\/xp|\/exp|skill|points|niveau|talent/i,
    } as Record<string, RegExp>
  )[filter];
  const found = rows.filter(
    (f) =>
      f.pointer.startsWith(section) &&
      (quick
        ? !f.locked && (f.kind === "number"||f.kind==="bool"&&["quick-progress","quick-skills","quick-inventory"].includes(filter)) && quick.test(f.pointer)
        : filter === "all" || filter === f.kind || (filter === "editable" && !f.locked)) &&
      (f.pointer + " " + f.value).toLowerCase().includes(q),
  );
  return { total: found.length, rows: found.slice(page * 60, page * 60 + 60) };
}
export function backup(name: string) {
  current.versions = [
    { name, key: crypto.randomUUID(), data: current.data, size: summary().size, when: Date.now() / 1000 },
    ...current.versions,
  ].slice(0, 30);
  return summary();
}
export function restore(key: string) {
  const copy = current.versions.find((v) => v.key === key);
  if (!copy) throw Error(L("Copie absente", "Backup missing"));
  backup(L("Avant restauration", "Before restore"));
  return activate({ ...current, data: copy.data });
}
export function inspect() {
  return current.data;
}
export function paste(data: string) {
  return activate({ file: unique("code.json"), data, versions: [] });
}
export function save(edits: Edit[], name?: string) {
  const value =
    edits[0]?.field.pointer === "@raw"
      ? parse(edits[0].value)
      : walk(parse(current.data), "", [], new Map(edits.map((e) => [e.field.pointer, e.value])));
  const data = stringify(value, null, 2)!;
  parse(data);
  if (name && (recent.size >= 6 || recent.has(name)))
    throw Error(L("Nom déjà ouvert ou six onglets actifs", "Name already open or six active tabs"));
  if (!name) backup(L("Avant édition", "Before edit"));
  const result = activate(name ? { file: name, data, versions: [] } : { ...current, data });
  const link = document.createElement("a");
  link.download = name || "modifie-" + current.file;
  link.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return result;
}
