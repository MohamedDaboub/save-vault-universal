import { History } from "./Validation";
import legacy from "@/lib/v022-titles.json";
const previous = new Set(legacy);
import { useApp } from "@/vault/store";
import { pickPath } from "@/vault/api";
import { L } from "@/lib/i18n";
import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownAZ,
  BookOpenCheck,
  FileJson,
  FolderOpen,
  LayoutGrid,
  List,
  Search,
  SearchX,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { GameCard, levels, labelLevel, Cover } from "@/components/GameCard";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { api, date, fileName, native, size, type Found, type Game } from "@/lib/api";

const featured = [
  "Elden Ring",
  "Cyberpunk 2077",
  "The Witcher 3",
  "Red Dead Redemption 2",
  "Baldur's Gate 3",
  "Stardew Valley",
  "Hollow Knight",
  "Dark Souls III",
  "Hades",
  "Hogwarts Legacy",
  "Sekiro: Shadows Die Twice",
  "Fallout 4",
  "Terraria (characters)",
  "No Man's Sky",
  "Palworld",
  "Hades II",
  "Persona 5 Royal",
  "Monster Hunter: World",
  "Skyrim (Special / Anniversary Edition)",
  "Hollow Knight: Silksong",
];
const rank = (name: string) => (featured.includes(name) ? featured.indexOf(name) : 999);
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const genres: Record<string, string> = {
  rpg: "RPG",
  action: "Action",
  strategy: "Stratégie",
  simulation: "Simulation",
  survival: "Survie",
  soulslike: "Soulslike",
  shooter: "Tir",
  roguelike: "Roguelike",
};
type Props = {
  initial?: Game;
  games: Game[];
  favorites: number[];
  only: boolean;
  toggle: (id: number) => void;
  pick: () => void;
  example: () => void;
  found: (path: string) => void;
  busy: boolean;
  back: () => void;
  list: boolean;
  setList: (v: boolean) => void;
};
export function Library({
  initial,
  games,
  favorites,
  only,
  toggle,
  pick,
  found,
  busy,
  back,
  list,
  setList,
}: Props) {
  const { settings, updateSettings } = useApp();
  const [added, onlyAdded] = useState(false);
  const [q, setQ] = useState(""),
    [type, setType] = useState(""),
    [genre, setGenre] = useState(""),
    [sort, setSort] = useState(false);
  const [limit, setLimit] = useState(() => {
      const n = localStorage.getItem("svu.perPage");
      return n === "0" ? 0 : n === "20" ? 20 : 40;
    }),
    [index, setIndex] = useState(0),
    [filters, setFilters] = useState(false),
    [selected, select] = useState<Game | null>(initial ?? null);
  const [files, setFiles] = useState<Found[] | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    setIndex(0);
  }, [q, type, genre, only, added, limit, sort]);
  useEffect(() => {
    if (!selected) return;
    let stale = false;
    setFiles(null);
    setError("");
    api
      .locate(selected.id)
      .then((f) => {
        if (!stale) setFiles(f);
      })
      .catch((e) => {
        if (!stale) setError(String(e));
      });
    return () => {
      stale = true;
    };
  }, [selected]);
  const searchIndex = useMemo(
    () =>
      games.map((game) => {
        const name = norm(game.name);
        const initials =
          name
            .match(/[a-z]+|\d+/g)
            ?.map((w) => (/^\d/.test(w) ? w : w[0]))
            .join("") ?? "";
        return { game, name, initials, isNew: !previous.has(game.name) };
      }),
    [games],
  );
  const additions = useMemo(() => searchIndex.filter((x) => x.isNew).length, [searchIndex]);
  const tokens = useMemo(() => norm(q).trim().split(/\s+/), [q]);
  const visible = useMemo(
    () =>
      searchIndex
        .filter(({ game: g, name, initials, isNew }) => {
          if (
            (added && !isNew) ||
            (only && !favorites.includes(g.id)) ||
            (type && g.level !== type) ||
            (genre && g.genre !== genre)
          )
            return false;
          return tokens.every((w) => name.includes(w) || (w.length >= 2 && initials?.includes(w)));
        })
        .map((row) => row.game)
        .sort((a, b) => (sort ? a.name.localeCompare(b.name, "fr") : rank(a.name) - rank(b.name))),
    [tokens, searchIndex, type, genre, only, favorites, sort, added],
  );
  const pageCount = limit ? Math.max(1, Math.ceil(visible.length / limit)) : 1;
  const page = Math.min(index, pageCount - 1);
  const pagination = pageCount > 1 && (
    <div className="flex items-center justify-center gap-3">
      <Button
        disabled={!page}
        onClick={() => {
          setIndex(page - 1);
          document.querySelector("main")?.scrollTo(0, 0);
        }}
      >
        ‹ {L("Précédent", "Previous")}
      </Button>
      <span aria-live="polite">
        {page + 1} / {pageCount}
      </span>
      <Button
        disabled={page + 1 >= pageCount}
        onClick={() => {
          setIndex(page + 1);
          document.querySelector("main")?.scrollTo(0, 0);
        }}
      >
        {L("Suivant", "Next")} ›
      </Button>
    </div>
  );
  const clear = () => {
    onlyAdded(false);
    setQ("");
    setGenre("");
    setType("");
    setSort(false);
  };
  return (
    <>
      <div className="tools">
        <h2>
          {only ? L("Mes favoris", "My favorites") : L("Jeux compatibles", "Supported games")}{" "}
          <span>{games.length ? visible.length : "…"}</span>
        </h2>
        <div className="flex items-center gap-2 flex-wrap grow">
          <label className="search">
            <Search size={17} />
            <input
              id="game-search"
              aria-label={L("Rechercher un jeu", "Search games")}
              placeholder={L("Rechercher un jeu…", "Search games…")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q ? (
              <button aria-label={L("Effacer", "Clear")} onClick={() => setQ("")}>
                <X size={15} />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </label>
          {!only && (
            <Button
              aria-pressed={added}
              variant={added ? "primary" : "glass"}
              onClick={() => onlyAdded(!added)}
            >
              {L("Nouveautés", "New games")} · {additions}
            </Button>
          )}
          <Button
            className={filters || type || genre || sort ? "border-accent text-accent-soft" : ""}
            onClick={() => setFilters(!filters)}
            aria-expanded={filters}
          >
            <SlidersHorizontal size={16} />
            {L("Filtres", "Filters")}
            {(genre || type || sort) && " •"}
          </Button>
          <div className="views">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                aria-label={v ? L("Liste", "List") : L("Grille", "Grid")}
                title={v ? L("Liste", "List") : L("Grille", "Grid")}
                onClick={() => setList(v)}
                aria-pressed={list === v}
              >
                {v ? <List size={18} /> : <LayoutGrid size={17} />}
              </button>
            ))}
          </div>
        </div>
      </div>
      {filters && (
        <div className="filterbar">
          <select
            aria-label={L("Type d’éditeur", "Editor type")}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">{L("Tous les éditeurs", "All editors")}</option>
            {Object.entries(levels).map(([k]) => (
              <option key={k} value={k}>
                {labelLevel(k as keyof typeof levels)}
              </option>
            ))}
          </select>
          <select aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">{L("Tous les genres", "All genres")}</option>
            {Object.entries(genres).map(([k, v]) => (
              <option key={k} value={k}>
                {L(
                  v,
                  (
                    { strategy: "Strategy", survival: "Survival", shooter: "Shooter" } as Record<
                      string,
                      string
                    >
                  )[k] ?? v,
                )}
              </option>
            ))}
          </select>
          <Button variant={sort ? "primary" : "ghost"} aria-pressed={sort} onClick={() => setSort(!sort)}>
            <ArrowDownAZ size={16} />
            {L("Nom A–Z", "Name A–Z")}
          </Button>
          <Button variant="ghost" onClick={clear}>
            {L("Réinitialiser", "Reset")}
          </Button>
        </div>
      )}
      <div className="flex gap-3 flex-wrap items-center justify-between mb-5">
        <label className="flex items-center gap-3 text-sm">
          {L("Jeux par page", "Games per page")}
          <select
            value={limit}
            onChange={(e) => {
              localStorage.setItem("svu.perPage", e.target.value);
              setLimit(Number(e.target.value));
            }}
          >
            <option>20</option>
            <option>40</option>
            <option value="0">{L("Tout", "All")}</option>
          </select>
        </label>
        {pagination}
      </div>
      <div className={list ? "cards list" : "cards"}>
        {visible.slice(page * limit, limit ? (page + 1) * limit : undefined).map((g) => (
          <GameCard key={g.id} game={g} choose={select} favorite={favorites.includes(g.id)} toggle={toggle} />
        ))}
      </div>
      {!games.length && <p role="status">{L("Chargement du catalogue…", "Loading catalog…")}</p>}
      {!!games.length && !visible.length && (
        <div className="empty">
          {only && !favorites.length ? (
            <>
              <Star />
              {L("Marquez vos jeux avec l’étoile pour les retrouver ici.", "Star games to find them here.")}
              <Button onClick={back}>{L("Bibliothèque", "Library")}</Button>
            </>
          ) : (
            <>
              <SearchX />
              {L("Aucun jeu trouvé", "No games found")}
              <Button onClick={clear}>{L("Effacer les filtres", "Clear filters")}</Button>
            </>
          )}
        </div>
      )}
      <div className="mt-6">{pagination}</div>
      {selected && (
        <Dialog
          open
          title={selected.name}
          onOpenChange={() => select(null)}
          className="max-h-[90dvh] overflow-y-auto"
        >
          <div className="game-detail">
            <Cover key={selected.id} name={selected.name} steamAppId={selected.steam} />
            {native && (
              <div className="flex gap-2 my-3">
                <Button
                  onClick={async () => {
                    const p = await pickPath("cover").catch((e) => {
                      toast.error(String(e));
                    });
                    if (p)
                      updateSettings({
                        customCovers: { ...settings.customCovers, ["catalog-" + selected.name]: p },
                      });
                  }}
                >
                  {L("Changer la jaquette", "Change cover")}
                </Button>
                {settings.customCovers["catalog-" + selected.name] && (
                  <Button
                    onClick={() => {
                      const customCovers = { ...settings.customCovers };
                      delete customCovers["catalog-" + selected.name];
                      updateSettings({ customCovers });
                    }}
                  >
                    {L("Réinitialiser", "Reset")}
                  </Button>
                )}
              </div>
            )}
            <form
              className="flex flex-wrap gap-2 my-3"
              key={selected.name}
              onSubmit={(e) => {
                e.preventDefault();
                const id = Number(new FormData(e.currentTarget).get("id"));
                const steamIds = { ...settings.steamIds };
                if (id) steamIds[selected.name] = id;
                else delete steamIds[selected.name];
                updateSettings({ steamIds });
                toast.success(L("Association enregistrée", "Cover mapping saved"));
              }}
            >
              <input
                className="field-input max-w-56"
                name="id"
                type="number"
                step={1}
                min={1}
                max={4294967295}
                defaultValue={settings.steamIds[selected.name]}
                placeholder="Steam App ID"
                aria-label="Steam App ID"
              />
              <Button type="submit">{L("Associer", "Apply ID")}</Button>
              <Button
                type="button"
                onClick={(e) => {
                  const form = e.currentTarget.form!;
                  (form.elements.namedItem("id") as HTMLInputElement).value = "";
                  form.requestSubmit();
                }}
              >
                {L("Automatique", "Automatic")}
              </Button>
            </form>
            <h3>
              <BookOpenCheck size={17} />
              {labelLevel(selected.level as keyof typeof levels)}
            </h3>
            {!["Écran de jeu", "Game screen"].includes(selected.support) && <p>{selected.support}</p>}
            {native && <History game={selected.name} />}
            <h4>{L("Dossier habituel", "Default folder")}</h4>
            <code>{selected.folder}</code>
            <h4>{L("Fichiers attendus", "Expected files")}</h4>
            <code>{selected.files}</code>
            {native ? (
              <>
                <h4>{L("Sauvegardes sur ce PC", "Saves on this PC")}</h4>
                {error ||
                  (!files
                    ? L("Recherche en cours…", "Searching…")
                    : !files.length
                      ? L(
                          "Aucune sauvegarde détectée dans ces dossiers.",
                          "No save detected in these folders.",
                        )
                      : files.map((f) => (
                          <button
                            key={f.path}
                            className="found"
                            disabled={busy}
                            onClick={() => {
                              select(null);
                              found(f.path);
                            }}
                          >
                            <strong>
                              {f.label || fileName(f.path)} · {size(f.size)}
                            </strong>
                            {f.when && date(f.when)}
                            <small>{f.path}</small>
                          </button>
                        )))}
              </>
            ) : (
              <p className="mt-4">
                {L(
                  "La détection et les éditeurs de jeux sont disponibles dans l’application Windows. Le navigateur accepte les sauvegardes JSON.",
                  "Game detection and editors are available in the Windows app. The browser supports JSON saves.",
                )}
              </p>
            )}
            <Button
              variant="primary"
              className="mt-5 w-full"
              disabled={busy}
              onClick={() => {
                select(null);
                pick();
              }}
            >
              <FolderOpen size={16} />
              {native ? L("Choisir un fichier", "Choose a file") : L("Ouvrir un JSON", "Open JSON")}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function Hero({
  pick,
  example,
  busy,
  paste,
}: Pick<Props, "pick" | "example" | "busy"> & { paste: () => void }) {
  return (
    <section className="hero">
      <h1>{L("Éditeur de sauvegardes", "Save editor")}</h1>
      <p>
        {native
          ? L(
              "Ouvrez un fichier ou sélectionnez un jeu pour trouver vos parties.",
              "Open a file or choose a game to find your saves.",
            )
          : L(
              "Ouvrez un fichier JSON ou explorez les jeux compatibles sur PC.",
              "Open JSON or explore supported PC games.",
            )}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={pick} disabled={busy}>
          <FolderOpen size={18} />
          {L("Ouvrir un fichier", "Open a file")}
        </Button>
        <Button className="secondary" onClick={example} disabled={busy}>
          <FileJson size={17} />
          {L("Essayer un exemple", "Try a sample")}
        </Button>
        <Button className="secondary" disabled={busy} onClick={paste}>
          {L("Coller un code", "Paste code")}
        </Button>
      </div>
    </section>
  );
}
