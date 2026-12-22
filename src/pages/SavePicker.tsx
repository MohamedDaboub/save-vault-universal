import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  FolderOpen,
  Files,
  Archive,
  Save,
  Settings2,
  Check,
  FilePlus2,
  Search,
  ChevronRight,
  Import,
} from "lucide-react";
import { type Doc, type Source, type Found, native, date, size } from "@/lib/api";
import { L } from "@/lib/i18n";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApp } from "@/vault/store";
import { SmartImportDialog } from "@/vault/SmartImportDialog";

function category(row: Found) {
  const name = row.path.split(/[\\/]/).pop() || "";
  if (/\.(?:backup|bak|old)\d*$|^backup[_-]/i.test(name)) return "backup";
  if (/userprefs|^(?:config|settings|preferences)\b/i.test(name)) return "settings";
  return "save";
}
type Load = (source: Source, path?: string) => void;
function FileList({
  groups,
  active = true,
  revision,
  load,
  current,
}: {
  active?: boolean;
  groups?: Map<string, string>;
  revision?: number;
  load: Load;
  current?: string;
}) {
  const [rows, set] = useState<(Found & { group?: string })[]>(),
    [group, select] = useState(""),
    [limit, more] = useState(60),
    [error, fail] = useState(""),
    [query, filter] = useState("");
  useEffect(() => {
    if (!active) return;
    let stale = false;
    if (!groups) set(undefined);
    fail("");
    invoke<Found[]>(groups ? "editor_files" : "siblings", groups ? { ids: [...groups.keys()] } : { revision })
      .then((r) => {
        if (!stale) set(r);
      })
      .catch((e) => {
        if (!stale) fail(String(e));
      });
    return () => {
      stale = true;
    };
  }, [groups, revision, active]);
  const [scope, setScope] = useState("all");
  const types = [
    ["all", L("Tout", "All")],
    ["save", L("Parties", "Saves")],
    ["backup", L("Secours", "Backups")],
    ["settings", L("Réglages", "Settings")],
  ];
  const counts = useMemo(() => {
    const n: Record<string, number> = { save: 0, backup: 0, settings: 0, all: rows?.length ?? 0 };
    if (!groups) rows?.forEach((r) => n[category(r)]++);
    return n;
  }, [groups, rows]);
  const list = useMemo(
    () =>
      rows?.filter(
        (r) =>
          (scope === "all" || category(r) === scope) &&
          (!group || r.group === group) &&
          ((groups?.get(r.group || "") || "") + " " + r.path + " " + r.label)
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [rows, groups, group, query, scope],
  );
  return (
    <div className={groups ? "space-y-3" : "sibling-picker"}>
      {groups && (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3>
            {L("Sauvegardes locales", "Local saves")} · {list?.length ?? "…"}
          </h3>
          {!current && (
            <select
              className="max-w-full"
              value={group}
              aria-label={L("Jeu", "Game")}
              onChange={(e) => {
                select(e.target.value);
                more(60);
              }}
            >
              <option value="">{L("Tous les jeux", "All games")}</option>
              {[...groups].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <label className="search">
        <Search size={16} />
        <input
          autoFocus={!groups}
          placeholder={L("Filtrer les fichiers…", "Filter files…")}
          value={query}
          onChange={(e) => {
            more(60);
            filter(e.target.value);
          }}
        />
      </label>
      {!groups && (
        <div className="file-filters">
          {types.map(
            ([id, label]) =>
              counts[id] > 0 && (
                <button
                  key={id}
                  aria-pressed={scope === id}
                  onClick={() => {
                    setScope(id);
                    more(60);
                  }}
                >
                  {label} <small>{counts[id]}</small>
                </button>
              ),
          )}
        </div>
      )}
      <div className={groups ? "space-y-2" : "sibling-scroll"} key={scope + query}>
        {error ||
          (!list
            ? "…"
            : !list.length
              ? L("Aucun fichier", "No files")
              : list.slice(0, limit).map((r) => (
                  <button
                    key={r.path}
                    className="file-choice"
                    title={r.path}
                    disabled={current === r.path}
                    onClick={() => load("found", r.path)}
                  >
                    <span className={"file-emblem " + category(r)}>
                      {category(r) === "backup" ? (
                        <Archive size={16} />
                      ) : category(r) === "settings" ? (
                        <Settings2 size={16} />
                      ) : (
                        <Save size={16} />
                      )}
                    </span>
                    <span className="flex-1 text-left break-all">
                      {r.group && <strong className="block text-accent-soft">{groups?.get(r.group)}</strong>}
                      {r.label}
                      <small className="block text-fg-muted">
                        {size(r.size)} {r.when ? " · " + date(r.when) : ""}
                      </small>
                    </span>
                    {r.path === current ? (
                      <span className="flex items-center gap-1">
                        <Check size={14} />
                        {L("Actuel", "Current")}
                      </span>
                    ) : (
                      <ChevronRight size={16} />
                    )}
                  </button>
                )))}
        {list && list.length > limit && (
          <Button onClick={() => more(limit + 60)}>{L("Afficher plus", "Show more")}</Button>
        )}
      </div>
      {!groups && (
        <footer>
          {list?.length ?? 0} {L("fichier(s) · plus récents en premier", "file(s) · newest first")}
          <span>{L("Échap pour fermer", "Esc to close")}</span>
        </footer>
      )}
    </div>
  );
}
export function SavePicker({
  load,
  open,
  active,
}: {
  active: boolean;
  load: Load;
  open: { doc: Doc; dirty: boolean }[];
}) {
  const { games, settings, scanning } = useApp();
  const [adding, show] = useState(false);
  const groups = useMemo(
    () =>
      new Map(
        games
          .filter((g) => !g.missing && !settings.hiddenFolders.includes(g.savePath))
          .map((g) => [g.id, g.name] as const),
      ),
    [games, settings.hiddenFolders],
  );
  return (
    <section className="space-y-5">
      <div className="vault-banner">
        <Files />
        <h2>{L("Choisir une sauvegarde", "Choose a save")}</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => load("picker")}>
            <FolderOpen size={16} />
            {L("Ouvrir un fichier", "Open a file")}
          </Button>
          {native && (
            <Button onClick={() => show(true)}>
              <Import size={16} />
              {L("Ajouter une sauvegarde", "Add a save")}
            </Button>
          )}
          <Button variant="ghost" onClick={() => load("example")}>
            {L("Essayer un exemple", "Try a sample")}
          </Button>
        </div>
      </div>
      {open.length > 0 && (
        <>
          <h3>{L("Onglets ouverts", "Open tabs")}</h3>
          {open.map(({ doc, dirty }) => (
            <button className="file-choice" key={doc.path} onClick={() => load("recent", doc.path)}>
              <Files size={16} />
              <span className="text-left break-all">
                {dirty ? "● " : ""}
                {doc.file}
                <small className="block text-fg-muted">{doc.path}</small>
              </span>
            </button>
          ))}
        </>
      )}
      {native && (
        <>
          {scanning ? (
            "…"
          ) : groups.size ? (
            <FileList active={active} groups={groups} load={load} />
          ) : (
            L("Aucun dossier de jeu trouvé.", "No game folders found.")
          )}
          <SmartImportDialog open={adding} onOpenChange={show} />
        </>
      )}
    </section>
  );
}

export function GameSwitcher({ doc, busy, load }: { doc: Doc; busy: boolean; load: Load }) {
  const { games, settings } = useApp();
  const [chosen, pick] = useState("");
  const options = useMemo(
    () =>
      games
        .filter((g) => !g.missing && !settings.hiddenFolders.includes(g.savePath))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [games, settings.hiddenFolders],
  );
  const game = options.find((g) => g.id === chosen);
  const groups = useMemo(() => (game ? new Map([[game.id, game.name]]) : undefined), [game]);
  return (
    <>
      <select
        className="max-w-56"
        disabled={busy || !options.length}
        value=""
        aria-label={L("Changer de jeu", "Switch game")}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="" disabled>
          {L("Changer de jeu", "Switch game")}
        </option>
        {options.map((g) => (
          <option key={g.id} value={g.id} title={g.savePath}>
            {g.name}
          </option>
        ))}
      </select>
      {game && (
        <Dialog
          open
          className="max-h-[85dvh] overflow-y-auto"
          title={game.name}
          onOpenChange={() => pick("")}
        >
          <FileList
            groups={groups}
            current={doc.path}
            load={(source, path) => {
              pick("");
              load(source, path);
            }}
          />
        </Dialog>
      )}
    </>
  );
}
export function SlotActions({
  doc,
  load,
  save,
  busy,
  count,
}: {
  doc: Doc;
  load: Load;
  save: (name: string) => Promise<boolean>;
  busy: boolean;
  count: number;
}) {
  const [mode, show] = useState(""),
    [name, set] = useState(""),
    [error, fail] = useState("");
  const ext = doc.file.match(/\.[^.]+$/)?.[0] ?? "";
  useEffect(() => {
    if (mode !== "new") return;
    let stale = false;
    const stem = doc.file.slice(0, doc.file.length - ext.length);
    if (native)
      invoke<string>("suggest_slot", { revision: doc.revision })
        .then((n) => {
          if (!stale) set(n);
        })
        .catch((e) => {
          if (!stale) fail(String(e));
        });
    else
      set(
        (/\d+$/.test(stem)
          ? stem.replace(/\d+$/, (n) => String(BigInt(n) + 1n).padStart(n.length, "0"))
          : stem + L(" - copie", " - copy")) + ext,
      );
    return () => {
      stale = true;
    };
  }, [mode, doc, ext]);
  return (
    <>
      {native && (
        <button disabled={busy} onClick={() => show("files")}>
          <Files size={15} />
          {L("Changer de fichier", "Switch file")}
        </button>
      )}
      <button
        disabled={busy}
        onClick={() => {
          fail("");
          set("");
          show("new");
        }}
      >
        <FilePlus2 size={15} />
        {L("Enregistrer sous…", "Save as…")}
      </button>
      {mode === "files" && (
        <Dialog
          className="sibling-modal"
          open
          description={doc.file}
          title={L("Changer de fichier", "Switch file")}
          onOpenChange={() => show("")}
        >
          <FileList
            revision={doc.revision}
            current={doc.path}
            load={(source, path) => {
              show("");
              load(source, path);
            }}
          />
        </Dialog>
      )}
      {mode === "new" && (
        <Dialog open title={L("Nouvel emplacement", "New save slot")} onOpenChange={() => show("")}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!busy && (await save(name))) show("");
            }}
          >
            <p className="text-fg-muted text-sm">
              {doc.file} · {count} {L("modification(s)", "change(s)")}
            </p>
            <label>
              {L("Nom du fichier", "File name")}
              <input
                className="field-input w-full mt-2"
                required
                autoFocus
                value={name}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <p className="text-sm text-fg-muted">
              {error ||
                L(
                  "L’original reste intact. Certains jeux ignorent les emplacements créés hors du jeu.",
                  "The original stays intact. Some games ignore slots created outside the game.",
                )}
            </p>
            <Button
              type="submit"
              variant="primary"
              disabled={
                busy || !name.trim() || name === doc.file || !name.endsWith(ext) || /[\\/:*?"<>|]/.test(name)
              }
            >
              {L("Créer la copie", "Create copy")}
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}
