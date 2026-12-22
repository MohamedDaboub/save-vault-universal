import { Cover } from "@/components/GameCard";
import type { Game } from "@/lib/api";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Copy, FolderPlus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { date, native, size, type Found } from "@/lib/api";
import { L, useI18n } from "@/lib/i18n";
import { useApp } from "@/vault/store";
import { pickPath, type DetectedGame, deleteSaveFiles } from "@/vault/api";
import Games from "@/vault/Games";
import { Hero } from "./Library";

const warn = (e: unknown) => toast.error(String(e));
export function Language() {
  const { lang, setLang } = useI18n();
  return (
    <select
      value={lang}
      aria-label={L("Langue", "Language")}
      onChange={(e) => setLang(e.target.value === "en" ? "en" : "fr")}
    >
      <option value="fr">Français</option>
      <option value="en">English</option>
    </select>
  );
}
export function DesktopOnly() {
  return (
    <p className="notice">
      {L(
        "Lancez SaveVault Universal 0.2 pour accéder aux fichiers de votre PC. Le navigateur vous permet de tester l’éditeur JSON et de parcourir le catalogue.",
        "Launch SaveVault Universal 0.2 to access files on your PC. You can try the JSON editor and browse the catalog here.",
      )}
    </p>
  );
}
type Installation = { name: string; steam: number | null; path: string; launcher: string };
type LocalProps = {
  games: Game[];
  details: (game: Game) => void;
  pick: () => void;
  example: () => void;
  busy: boolean;
  found: (path: string) => void;
  catalog: () => void;
  paste: (code: string) => Promise<boolean>;
};
export function Local(props: LocalProps) {
  const { settings, rescan, games, scanning } = useApp();
  const [inventory, display] = useState(false),
    [installs, setInstalls] = useState<Installation[]>([]),
    [title, filter] = useState(""),
    [chosen, choose] = useState<Installation>();
  useEffect(() => {
    if (!native) return;
    let stale = false;
    invoke<Installation[]>("installations")
      .then((items) => {
        if (!stale) setInstalls(items);
      })
      .catch(warn);
    return () => {
      stale = true;
    };
  }, [games]);
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  function focus(item: Installation) {
    const match = games.find(
      (g) =>
        !g.missing &&
        ((item.steam && g.steamAppId === item.steam) || g.name.toLowerCase() === item.name.toLowerCase()),
    );
    if (match) return select(match);
    const game = props.games.find(
      (g) =>
        (item.steam && item.steam === g.steam) ||
        (normalize(item.name) && normalize(g.name) === normalize(item.name)),
    );
    if (game) props.details(game);
    else choose(item);
  }
  const [selected, select] = useState<DetectedGame>(),
    [files, list] = useState<Found[]>(),
    [paste, show] = useState(false),
    [code, type] = useState(""),
    [query, search] = useState(""),
    [remove, mark] = useState<string[]>([]),
    [confirm, ask] = useState(false),
    [working, setWorking] = useState(false);
  useEffect(() => {
    if (!selected) return;
    let stale = false;
    list(undefined);
    search("");
    mark([]);
    ask(false);
    invoke<Found[]>("local_files", { id: selected.id })
      .then((r) => {
        if (!stale) list(r);
      })
      .catch((e) => {
        if (!stale) {
          warn(e);
          select(undefined);
        }
      });
    return () => {
      stale = true;
    };
  }, [selected]);
  return (
    <>
      <Hero
        {...props}
        paste={() => {
          type("");
          show(true);
        }}
      />
      <div className="bar justify-between mt-6">
        {native ? (
          <div className="sections">
            <button aria-pressed={!inventory} onClick={() => display(false)}>
              {L("Sauvegardes", "Saves")}{" "}
              <span>
                {scanning
                  ? "…"
                  : games.filter((g) => !g.missing && !settings.hiddenFolders.includes(g.savePath)).length}
              </span>
            </button>
            <button aria-pressed={inventory} onClick={() => display(true)}>
              {L("Installations", "Installed")} <span>{installs.length}</span>
            </button>
          </div>
        ) : (
          <strong>{L("Sur ce PC", "On this PC")}</strong>
        )}
        <Button onClick={props.catalog}>
          {L("Voir les jeux compatibles", "Browse supported games")} <ChevronRight size={16} />
        </Button>
      </div>
      {native ? (
        inventory ? (
          <>
            <div className="bar">
              <label className="search">
                <Search size={16} />
                <input
                  placeholder={L("Filtrer les installations…", "Filter installations…")}
                  value={title}
                  onChange={(e) => filter(e.target.value)}
                />
              </label>
              <span className="text-fg-muted">Steam · Epic Games</span>
            </div>
            <div className="cards">
              {installs
                .filter((i) => i.name.toLowerCase().includes(title.toLowerCase()))
                .map((i) => (
                  <article className="game-card" key={i.path}>
                    <button className="game-open" title={i.path} onClick={() => focus(i)}>
                      <Cover name={i.name} steamAppId={i.steam} epic={/epic/i.test(i.launcher)} />
                      <div className="card-title">
                        <div className="min-w-0">
                          <h3>{i.name}</h3>
                          <span className="text-xs text-fg-muted">{i.launcher}</span>
                        </div>
                        <ChevronRight size={17} />
                      </div>
                    </button>
                  </article>
                ))}
            </div>
            {!installs.length && (
              <p className="notice">
                {L("Aucune installation Steam ou Epic détectée.", "No Steam or Epic installations detected.")}
              </p>
            )}
            {chosen && (
              <Dialog open title={chosen.name} onOpenChange={() => choose(undefined)}>
                <p className="text-fg-muted text-sm break-all">{chosen.path}</p>
                <p className="my-4">
                  {L(
                    "Aucune sauvegarde associée automatiquement. Choisissez le fichier de votre partie.",
                    "No save matched automatically. Select your save file.",
                  )}
                </p>
                <Button
                  onClick={() => {
                    choose(undefined);
                    props.pick();
                  }}
                >
                  {L("Ouvrir un fichier", "Open a file")}
                </Button>
              </Dialog>
            )}
          </>
        ) : (
          <Games edit={select} />
        )
      ) : (
        <DesktopOnly />
      )}
      {selected && (
        <Dialog
          open
          title={selected.name}
          onOpenChange={() => {
            if (!working) select(undefined);
          }}
        >
          <p className="text-xs text-fg-muted break-all mb-4">{selected.savePath}</p>
          {confirm ? (
            <>
              <p>
                {L(
                  "Les fichiers sélectionnés seront supprimés après la création d’une archive ZIP.",
                  "Selected files will be deleted after a ZIP backup is created.",
                )}
              </p>
              <div className="max-h-44 overflow-y-auto">
                {remove.map((p) => (
                  <p key={p} className="break-all my-3 text-xs">
                    {p}
                  </p>
                ))}
              </div>
              <div className="actions">
                <Button disabled={working} onClick={() => ask(false)}>
                  {L("Annuler", "Cancel")}
                </Button>
                <Button
                  disabled={working}
                  variant="danger"
                  onClick={async () => {
                    setWorking(true);
                    try {
                      await deleteSaveFiles(selected, remove, true, settings.maxBackups);
                      select(undefined);
                      void rescan();
                    } catch (e) {
                      warn(e);
                    } finally {
                      setWorking(false);
                    }
                  }}
                >
                  {L("Confirmer la suppression", "Confirm deletion")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <input
                className="field-input"
                placeholder={L("Filtrer les fichiers", "Filter files")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="max-h-[45dvh] overflow-y-auto game-detail">
                {!files
                  ? "…"
                  : !files.length
                    ? L("Aucun fichier trouvé.", "No files found.")
                    : files
                        .filter((f) => f.path.toLowerCase().includes(query.toLowerCase()))
                        .map((f) => (
                          <div key={f.path} className="flex items-center gap-3">
                            <input
                              aria-label={L("Sélectionner ", "Select ") + f.label}
                              type="checkbox"
                              checked={remove.includes(f.path)}
                              onChange={(e) =>
                                mark(
                                  e.target.checked ? [...remove, f.path] : remove.filter((p) => p !== f.path),
                                )
                              }
                            />
                            <button
                              className="found min-w-0 break-all"
                              disabled={props.busy}
                              onClick={() => {
                                select(undefined);
                                props.found(f.path);
                              }}
                            >
                              <strong>{f.label}</strong>
                              <small>
                                {size(f.size)} · {f.when && date(f.when)}
                              </small>
                            </button>
                          </div>
                        ))}
              </div>
              <div className="actions">
                {!!remove.length && (
                  <Button variant="danger" onClick={() => ask(true)}>
                    {L("Supprimer", "Delete")} ({remove.length})
                  </Button>
                )}
                <Button
                  onClick={() => {
                    select(undefined);
                    props.pick();
                  }}
                >
                  {L("Autre fichier", "Other file")}
                </Button>
              </div>
            </>
          )}
        </Dialog>
      )}
      {paste && (
        <Dialog open title={L("Coller un code", "Paste code")} onOpenChange={() => show(false)}>
          <p className="text-sm mb-3">
            {native
              ? L(
                  "Une copie locale sera créée pour le décodage.",
                  "A local copy will be created for decoding.",
                )
              : "JSON"}
          </p>
          <textarea
            autoFocus
            spellCheck={false}
            aria-label="Code"
            className="source-code !h-48"
            value={code}
            onChange={(e) => type(e.target.value)}
          />
          <div className="actions">
            <Button
              variant="primary"
              disabled={!code.trim() || props.busy}
              onClick={async () => {
                if (await props.paste(code)) show(false);
              }}
            >
              {L("Décoder", "Decode")}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function Folders({ media = false }: { media?: boolean }) {
  const { settings, updateSettings } = useApp();
  const key = media ? "mediaDirs" : "customPaths";
  const paths = settings[key];
  return (
    <section className="mb-6">
      <div className="bar justify-between">
        <h2>
          {media
            ? L("Dossiers de médias", "Media folders")
            : L("Mes dossiers de sauvegardes", "My save folders")}
        </h2>
        <Button
          onClick={async () => {
            const p = await pickPath("folder").catch(warn);
            if (typeof p === "string" && !paths.includes(p)) updateSettings({ [key]: [...paths, p] });
          }}
        >
          <FolderPlus size={16} />
          {L("Ajouter un dossier", "Add folder")}
        </Button>
      </div>
      {paths.map((p) => (
        <div className="review" key={p}>
          <span className="break-all">{p}</span>
          <button
            aria-label={L("Retirer ", "Remove ") + p}
            className="icon"
            onClick={() => updateSettings({ [key]: paths.filter((x) => x !== p) })}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
import ids from "@/lib/steam.json";
export function Preferences({ catalog }: { catalog: Game[] }) {
  const { settings, updateSettings, games } = useApp();
  async function importCovers() {
    try {
      const files = await invoke<[string, string][]>("pick_covers");
      if (!files.length) return;
      const slug = (s: string) =>
        s
          .normalize("NFKD")
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]/gu, "");
      const byName = new Map(files.map(([k, path]) => [slug(k), path]));
      const customCovers = { ...settings.customCovers };
      let count = 0;
      function assign(key: string, name: string, steam?: number | null) {
        const id = steam || (ids as Record<string, number>)[name];
        const path = byName.get(slug(name)) || (id && byName.get(String(id)));
        if (path && !customCovers[key]) {
          customCovers[key] = path;
          count++;
        }
      }
      for (const game of games) assign(game.id, game.name, game.steamAppId);
      for (const game of catalog) assign("catalog-" + game.name, game.name, game.steam);
      updateSettings({ customCovers });
      toast.success(count + L(" fiches mises à jour", " covers assigned"));
    } catch (e) {
      warn(e);
    }
  }
  return (
    <>
      <div className="review">
        {L("Langue", "Language")}
        <Language />
      </div>
      <div className="review">
        {L("Fichiers récents dans le menu", "Recent files in sidebar")}
        <Switch
          checked={settings.showRecent}
          onCheckedChange={(showRecent) => updateSettings({ showRecent })}
        />
      </div>
      <div className="review">
        {L("Chemins dans le menu", "Paths in sidebar")}
        <Switch checked={settings.showPaths} onCheckedChange={(showPaths) => updateSettings({ showPaths })} />
      </div>
      <div className="review">
        {L(
          "Jaquettes Steam, GOG et Epic (EGData) · recherche par titre",
          "Steam, GOG and Epic (EGData) covers · title lookup",
        )}
        <Switch
          checked={settings.steamCoversEnabled}
          onCheckedChange={(v) => updateSettings({ steamCoversEnabled: v })}
        />
      </div>
      {native && settings.steamCoversEnabled && (
        <label className="review flex-wrap">
          {" "}
          {L("Clé EGData · session uniquement", "EGData key · this session only")}
          <input
            className="field-input"
            type="password"
            autoComplete="off"
            placeholder="devs.egdata.app"
            defaultValue={sessionStorage.getItem("egdata") || ""}
            onChange={(e) => sessionStorage.setItem("egdata", e.target.value.trim())}
          />
        </label>
      )}
      {native && (
        <>
          <div className="review">
            <div>
              {L("Jaquettes locales", "Local covers")}
              <p>
                {L(
                  "Nommez chaque image comme le jeu ou son identifiant Steam. Les choix existants sont conservés.",
                  "Name each image after the game or its Steam ID. Existing choices are preserved.",
                )}
              </p>
            </div>
            <Button onClick={importCovers}>{L("Importer un dossier", "Import folder")}</Button>
          </div>
          {!!settings.hiddenFolders.length && (
            <section>
              <h2 className="mt-8">{L("Dossiers masqués", "Hidden folders")}</h2>
              {settings.hiddenFolders.map((p) => (
                <div key={p} className="review">
                  <code className="break-all text-xs">{p}</code>
                  <Button
                    onClick={() =>
                      updateSettings({ hiddenFolders: settings.hiddenFolders.filter((v) => v !== p) })
                    }
                  >
                    {L("Réafficher", "Show again")}
                  </Button>
                </div>
              ))}
            </section>
          )}
          <h2 className="mt-8">{L("Archives ZIP et galerie", "ZIP archives and gallery")}</h2>
          <div className="review">
            {L("Archives par jeu (0 pour illimité)", "Archives per game (0 for unlimited)")}
            <input
              type="number"
              min="0"
              max="10000"
              className="field-input max-w-24"
              value={settings.maxBackups}
              onChange={(e) => {
                const v = +e.target.value;
                if (Number.isInteger(v) && v >= 0 && v <= 10000) updateSettings({ maxBackups: v });
              }}
            />
          </div>
          <div className="review">
            <div className="break-all">
              {L("Dossier miroir des archives manuelles", "Mirror folder for manual archives")}
              <p>{settings.cloudMirrorDir}</p>
            </div>
            <Button
              onClick={async () => {
                const p = await pickPath("folder").catch(warn);
                if (typeof p === "string") updateSettings({ cloudMirrorDir: p });
              }}
            >
              {L("Choisir", "Choose")}
            </Button>
            {settings.cloudMirrorDir && (
              <button
                className="icon"
                aria-label={L("Retirer", "Remove")}
                onClick={() => updateSettings({ cloudMirrorDir: "" })}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div className="review">
            {L("Inclure les médias hors jeux", "Include non-game media")}
            <Switch
              checked={settings.mediaScope === "allMedia"}
              onCheckedChange={(v) => updateSettings({ mediaScope: v ? "allMedia" : "gamesOnly" })}
            />
          </div>
          <div className="mt-6">
            <Folders media />
          </div>
        </>
      )}
    </>
  );
}

type Row = { name: string; paths: string[]; steamAppId?: number };
type Matches = { total: number; items: Row[] };
let webPaths: Promise<Row[]> | undefined;
async function lookup(query: string, offset: number): Promise<Matches> {
  if (native) return invoke("paths", { query, offset });
  webPaths ??= fetch(new URL("../../src-tauri/known_games.json", import.meta.url)).then((r) => r.json());
  const result = (await webPaths).filter(
    (g) => !query || [g.name, ...g.paths].some((p) => p.toLowerCase().includes(query.toLowerCase())),
  );
  return { total: result.length, items: result.slice(offset, offset + 40) };
}
export function Paths() {
  const [query, search] = useState(""),
    [offset, go] = useState(0),
    [result, set] = useState<Matches>();
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(
      () =>
        lookup(query.trim(), offset)
          .then((r) => {
            if (!stale) set(r);
          })
          .catch(warn),
      180,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, offset]);
  return (
    <>
      {native && <Folders />}
      <h2>
        {L("Chemins connus", "Known paths")} · {result?.total ?? "…"}
      </h2>
      <p className="text-sm text-fg-muted mt-2 mb-5">
        {L(
          "Emplacements de sauvegarde possibles. La présence d’un chemin dans cette liste ne garantit pas la prise en charge par l’éditeur.",
          "Possible save locations. A listed path does not guarantee editor support.",
        )}
      </p>
      <div className="bar">
        <label className="search">
          <Search size={16} />
          <input
            aria-label={L("Rechercher un chemin", "Find a path")}
            placeholder={L("Nom ou chemin…", "Name or path…")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
        </label>
        <Button size="icon" aria-label="-40" disabled={!offset} onClick={() => go(offset - 40)}>
          <ChevronLeft size={16} />
        </Button>
        {1 + offset / 40} / {Math.max(1, Math.ceil((result?.total ?? 0) / 40))}
        <Button
          size="icon"
          aria-label="+40"
          disabled={offset + 40 >= (result?.total ?? 0)}
          onClick={() => go(offset + 40)}
        >
          <ChevronRight size={16} />
        </Button>
      </div>
      <div className="sheet">
        {result?.items.map((g, i) => (
          <div className="review !block" key={i}>
            <strong>{g.name}</strong>
            {g.paths.map((path, j) => (
              <div className="flex items-center justify-between gap-4" key={j}>
                <code className="text-xs break-all">{path}</code>
                <button
                  className="icon"
                  aria-label={L("Copier", "Copy")}
                  onClick={() =>
                    navigator.clipboard
                      .writeText(path)
                      .then(() => toast.success(L("Chemin copié", "Path copied")))
                      .catch(warn)
                  }
                >
                  <Copy size={14} />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
