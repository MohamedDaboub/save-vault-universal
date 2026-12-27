import { PortablePreferences } from "./pages/PortablePreferences";
import { verified } from "./pages/Validation";
import { GameSwitcher, SavePicker, SlotActions } from "./pages/SavePicker";
import { UpdateSettings, useStartupUpdate } from "./pages/UpdateSettings";
import legacy from "./lib/legacy-titles.json";
import { L } from "@/lib/i18n";
import { invoke } from "@tauri-apps/api/core";
import { AppProvider, useApp } from "./vault/store";
import { I18nProvider, useI18n } from "./lib/i18n";
import { Local, Language, Paths, DesktopOnly, Preferences } from "./pages/Local";
import { Guide, Roadmap } from "./pages/Guide";
import Archives from "./vault/Backups";
import MediaVault from "./vault/MediaVault";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Command, Check, FolderOpen, Menu, Moon, PanelLeft, ShieldCheck, Sun } from "lucide-react";
import { toast, Toaster } from "sonner";
import { ThemeProvider, useTheme, PALETTES, type ThemeMode } from "./lib/theme";
import { Sidebar, pages, title, type Page } from "./components/Sidebar";
import { Library } from "./pages/Library";
import { Backups, Editor, Review } from "./pages/Editor";
import { Button } from "./components/ui/button";
import { Dialog } from "./components/ui/dialog";
import { api, native, type Doc, type Edit, type Field, type Game, type Source } from "./lib/api";

function stored<T>(key: string, initial: T): T {
  try {
    return JSON.parse(localStorage.getItem("svu." + key) ?? "null") ?? initial;
  } catch {
    return initial;
  }
}
function Workspace() {
  const { resolved, toggleMode, mode, setMode, accent, setAccent } = useTheme();
  const { lang } = useI18n();
  const { settings, rescan } = useApp();
  const [details, setDetails] = useState<Game>();
  const [reset, refresh] = useState(0);
  useEffect(() => {
    if (native)
      for (const path of new Set(Object.values(settings.customCovers)))
        invoke("allow_cover", { path }).catch(() => {});
  }, [settings.customCovers]);
  const [page, setPage] = useState<Page>("library"),
    [mobile, showMobile] = useState(false),
    [collapsed, collapse] = useState<boolean>(() => stored("collapsed", false));
  const [games, setGames] = useState<Game[]>([]),
    [names, setFav] = useState<string[]>(() =>
      stored(
        "favoriteTitles",
        stored<number[]>("favorites", [])
          .map((id) => legacy[id])
          .filter(Boolean),
      ),
    ),
    [list, setList] = useState<boolean>(() => stored("list", false));
  const favorites = useMemo(() => {
    const titles = new Set(names);
    return games.filter((g) => titles.has(g.name)).map((g) => g.id);
  }, [games, names]);
  const [doc, update] = useState<Doc>(),
    [edits, setEdits] = useState(new Map<string, Edit>()),
    [busy, setBusy] = useState(false);
  const [commands, showCommands] = useState(false),
    [term, search] = useState("");
  const [review, showReview] = useState(false),
    [pending, ask] = useState<() => void>();
  const file = useRef<HTMLInputElement>(null),
    main = useRef<HTMLElement>(null);
  const [tabs, park] = useState<Map<string, { doc: Doc; edits: Map<string, Edit> }>>(new Map());
  const unsaved = edits.size > 0 || Array.from(tabs.values()).some((t) => t.edits.size > 0);
  const dirty = edits.size > 0;
  useEffect(() => {
    let active = true;
    api
      .catalog(lang)
      .then((data) => {
        if (active) setGames(data);
      })
      .catch((e) => toast.error(String(e)));
    return () => {
      active = false;
    };
  }, [lang]);
  useEffect(() => {
    try {
      localStorage.setItem("svu.favoriteTitles", JSON.stringify(names));
      localStorage.setItem("svu.collapsed", JSON.stringify(collapsed));
      localStorage.setItem("svu.list", JSON.stringify(list));
    } catch {}
  }, [names, list, collapsed]);
  const toggle = useCallback(
    (id: number) => {
      const title = games.find((g) => g.id === id)?.name;
      if (title) setFav((arr) => (arr.includes(title) ? arr.filter((n) => n !== title) : [...arr, title]));
    },
    [games],
  );
  const [choosing, choose] = useState(true);
  type Location = { page: Page; picker: boolean; top: number };
  const trail = useRef<Location[]>([]);
  const [origin, remember] = useState<Location>();
  const go = (p: Page, picker = true, restoring = false) => {
    const current = { page, picker: choosing, top: main.current?.scrollTop ?? 0 };
    if (!restoring && (page !== p || (p === "editor" && picker !== choosing))) {
      trail.current = [...trail.current.slice(-39), current];
      if (p === "editor" && !picker && ((page !== "editor" && page !== "backups") || choosing))
        remember(current);
      else if (p !== "backups" && p !== "editor") remember(undefined);
    }
    choose(picker);
    setDetails(undefined);
    setPage(p);
    showMobile(false);
    main.current?.scrollTo(0, 0);
  };
  function back() {
    if (busy) return;
    const dialog = document.querySelector('[role="dialog"]');
    if (dialog) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return;
    }
    const previous = trail.current.pop() ?? (page === "editor" && !choosing ? origin : undefined);
    const target = previous ?? {
      page: page === "editor" && !choosing ? "editor" : "library",
      picker: true,
      top: 0,
    };
    go(target.page, target.picker, true);
    requestAnimationFrame(() => main.current?.scrollTo(0, target.top));
  }
  const onBack = useRef(back);
  onBack.current = back;
  useEffect(() => {
    // WebView2 maps the mouse side button to browser history.
    const guard = () => history.pushState({ svu: true }, "", location.href);
    if (!history.state?.svu) guard();
    let last = -1000;
    const trigger = () => {
      if (performance.now() - last > 220) {
        last = performance.now();
        onBack.current();
      }
    };
    const pop = () => {
      guard();
      trigger();
    };
    const mouse = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        if (e.type === "mouseup") trigger();
      }
    };
    const keys = (e: KeyboardEvent) => {
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        trigger();
      }
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("mousedown", mouse, true);
    window.addEventListener("mouseup", mouse, true);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("mousedown", mouse, true);
      window.removeEventListener("mouseup", mouse, true);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  const kept = (p: Page) => page === p || ((page === "editor" || page === "backups") && origin?.page === p);
  useStartupUpdate(() => go("settings"));
  async function run(action: () => Promise<Doc | null>, success?: string, open = false, copy = false) {
    if (busy) return false;
    setBusy(true);
    try {
      const data = await action();
      if (!data) return false;
      if (doc && doc.path !== data.path) {
        const next = new Map(tabs);
        next.set(doc.path, { doc, edits: copy ? new Map() : edits });
        next.delete(data.path);
        park(next);
        setEdits(tabs.get(data.path)?.edits ?? new Map());
      } else setEdits(success || !doc || data.revision !== doc.revision ? new Map() : edits);
      update(data);
      showReview(false);
      if (open) go("editor", false);
      if (success) {
        toast.success(success);
        if (native && open) void rescan();
      }
      return true;
    } catch (e) {
      toast.error(String(e), { duration: 7000 });
      return false;
    } finally {
      setBusy(false);
    }
  }
  function load(source: Source, path?: string, input?: File) {
    if (
      doc &&
      ((source === "recent" && path === doc.path) ||
        (!native && source === "example" && doc.path === "exemple.json"))
    ) {
      go("editor", false);
      return;
    }
    const proceed = () => {
      if (!native && source === "picker" && !input) {
        file.current?.click();
        return;
      }
      void run(() => api.open(source, path, input), undefined, true);
    };
    proceed();
  }
  function forget(path: string) {
    const remove = async () => {
      try {
        if (native) await invoke("forget_tab", { path });
        else (await import("./lib/web")).forget(path);
        park((old) => {
          const next = new Map(old);
          next.delete(path);
          return next;
        });
      } catch (e) {
        toast.error(String(e));
      }
    };
    if (tabs.get(path)?.edits.size) ask(() => remove);
    else void remove();
  }
  const pick = () => load("picker");
  function change(field: Field, value: string) {
    setEdits((old) => {
      const next = new Map(old);
      if (field.value === value) next.delete(field.pointer);
      else next.set(field.pointer, { field, value });
      return next;
    });
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") showMobile(false);
      if ((!e.ctrlKey && !e.metaKey) || document.querySelector("[role=dialog]")) return;
      if (e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        search("");
        showCommands(true);
        return;
      }
      if (e.key.toLowerCase() === "f" && page === "editor") {
        const input = document.querySelector<HTMLInputElement>(".edit-tools input");
        if (input) {
          e.preventDefault();
          input.select();
        }
      }
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (page !== "favorites") go("catalog");
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>("#game-search")?.focus());
      }
      if (e.key.toLowerCase() === "o") {
        e.preventDefault();
        pick();
      }
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (page === "editor" && !choosing && dirty && !busy && !document.querySelector('[role="dialog"]'))
          showReview(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (!unsaved && !busy) return;
    if (native) {
      const win = getCurrentWindow();
      const stop = win.onCloseRequested((e) => {
        e.preventDefault();
        if (!busy) ask(() => () => win.destroy());
      });
      return () => {
        void stop.then((f) => f());
      };
    }
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved, busy]);
  const themeLabel = resolved === "dark" ? L("Thème clair", "Light theme") : L("Thème sombre", "Dark theme");
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <Toaster theme={resolved} position="bottom-right" closeButton />
      <input
        type="file"
        hidden
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) load("picker", undefined, f);
          e.target.value = "";
        }}
      />
      <Sidebar
        page={page}
        go={go}
        recent={doc?.recent ?? []}
        favorites={favorites.length}
        openRecent={(p) => load("recent", p)}
        dirty={dirty}
        mobileOpen={mobile}
        close={() => showMobile(false)}
      />
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="topbar">
          <button
            className="icon hidden md:grid"
            aria-label={L("Afficher ou masquer le menu", "Show or hide menu")}
            title={L("Afficher ou masquer le menu", "Show or hide menu")}
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={18} />
          </button>
          <button className="icon md:hidden" aria-label="Menu" onClick={() => showMobile(true)}>
            <Menu size={20} />
          </button>
          <span className="separator" />
          <strong>{title(page)}</strong>
          <div className="ml-auto flex items-center gap-3">
            {busy && (
              <span role="status" className="text-sm text-accent-soft">
                {L("Traitement…", "Working…")}
              </span>
            )}
            <button
              title={L("Commandes · Ctrl + Maj + P", "Commands · Ctrl + Shift + P")}
              className="icon"
              onClick={() => {
                search("");
                showCommands(true);
              }}
            >
              <Command size={17} />
            </button>
            <div className="hidden sm:block">
              <Language />
            </div>
            <span className="privacy">
              <ShieldCheck size={16} />
              {L("Fichiers locaux", "Local files")}
            </span>
            <span className="separator" />
            <button className="icon" aria-label={themeLabel} title={themeLabel} onClick={toggleMode}>
              {resolved === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          </div>
        </header>
        <main ref={main}>
          <div className="container-main">
            {kept("library") && (
              <div hidden={page !== "library"}>
                <Local
                  games={games}
                  details={(g) => {
                    go("catalog");
                    setDetails(g);
                  }}
                  pick={pick}
                  busy={busy}
                  example={() => load("example")}
                  catalog={() => go("catalog")}
                  found={(p) => load("found", p)}
                  paste={async (code) => {
                    const action = () =>
                      run(
                        () =>
                          native
                            ? invoke<Doc>("paste_code", { code })
                            : import("./lib/web").then((w) => w.paste(code)),
                        undefined,
                        true,
                      );

                    return action();
                  }}
                />
              </div>
            )}
            {page === "paths" && <Paths />}
            {page === "archives" &&
              (native ? (
                <div className="h-[calc(100dvh-120px)]">
                  <Archives />
                </div>
              ) : (
                <DesktopOnly />
              ))}
            {page === "media" && (native ? <MediaVault /> : <DesktopOnly />)}
            {page === "guide" && <Guide go={go} />}
            {page === "roadmap" && <Roadmap />}
            {(kept("catalog") || kept("favorites")) && (
              <div hidden={page !== "catalog" && page !== "favorites"}>
                <Library
                  key={(kept("favorites") ? "favorites" : "catalog") + lang}
                  initial={details}
                  games={games}
                  only={kept("favorites")}
                  favorites={favorites}
                  toggle={toggle}
                  pick={pick}
                  example={() => load("example")}
                  found={(p) => load("found", p)}
                  busy={busy}
                  back={() => go("library")}
                  list={list}
                  setList={setList}
                />
              </div>
            )}
            {page === "editor" && (choosing || !doc || origin?.page === "editor") && (
              <div hidden={!choosing && !!doc}>
                <SavePicker
                  active={choosing || !doc}
                  load={load}
                  open={[
                    ...(doc ? [{ doc, dirty }] : []),
                    ...Array.from(tabs.values(), (t) => ({ doc: t.doc, dirty: t.edits.size > 0 })),
                  ]}
                />
              </div>
            )}
            {page === "backups" && !doc && (
              <div className="empty">
                <FolderOpen size={35} className="text-accent-soft" />
                <h2>{L("Ouvrez une sauvegarde", "Open a save")}</h2>
                <p>
                  {L(
                    "Ouvrez le fichier de jeu pour accéder à ses copies de sécurité.",
                    "Open a game file to access its backups.",
                  )}
                </p>
                <Button variant="primary" onClick={pick}>
                  {L("Ouvrir un fichier", "Open a file")}
                </Button>
                <Button variant="ghost" onClick={() => load("example")}>
                  {L("Essayer un exemple", "Try a sample")}
                </Button>
              </div>
            )}
            {page === "editor" && doc && !choosing && (
              <>
                <div className="save-tabs">
                  {native && <GameSwitcher doc={doc} busy={busy} load={load} />}
                  <SlotActions
                    key={doc.revision}
                    count={edits.size}
                    busy={busy}
                    doc={doc}
                    load={load}
                    save={(name) =>
                      run(
                        () => verified(api.save(doc.revision, [...edits.values()], name)),
                        L("Copie créée", "Copy created"),
                        true,
                        true,
                      )
                    }
                  />
                  {Array.from(tabs, ([path, t]) => (
                    <div key={path}>
                      <button disabled={busy} title={path} onClick={() => load("recent", path)}>
                        {t.edits.size ? "● " : ""}
                        {t.doc.file}
                      </button>
                      <button
                        disabled={busy}
                        aria-label={L("Fermer ", "Close ") + t.doc.file}
                        onClick={() => forget(path)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <div className="current" title={doc.path}>
                    {dirty ? "● " : ""}
                    {doc.file}
                  </div>
                  <button onClick={pick} disabled={busy}>
                    ＋ {L("Ouvrir", "Open")}
                  </button>
                </div>
                <Editor
                  comparisons={Array.from(tabs.values(), (tab) => tab.doc).filter((d) => d.spider)}
                  key={doc.revision}
                  reset={reset}
                  unlock={(password) =>
                    run(() => invoke<Doc>("unlock_save", { revision: doc.revision, password }))
                  }
                  entry={(entry) => {
                    if (!dirty)
                      void run(
                        () => invoke<Doc>("switch_entry", { revision: doc.revision, entry }),
                        undefined,
                        true,
                      );
                  }}
                  doc={doc}
                  busy={busy}
                  edits={edits}
                  change={change}
                  commit={() => showReview(true)}
                  back={back}
                  reload={() => {
                    const reload = () => run(() => invoke<Doc>("reload_save", { revision: doc.revision }));
                    if (dirty) ask(() => reload);
                    else void reload();
                  }}
                  copies={() => go("backups")}
                />
              </>
            )}
            {page === "backups" && doc && (
              <>
                {dirty && (
                  <p className="notice">
                    {L(
                      "Enregistrez ou annulez vos modifications dans l’éditeur pour gérer les copies.",
                      "Save or undo pending changes in the editor to manage backups.",
                    )}
                  </p>
                )}
                <Backups
                  doc={doc}
                  edit={() => go("editor", false)}
                  disabled={busy || dirty}
                  backup={(name) =>
                    run(() => api.backup(doc.revision, name), L("Copie créée", "Backup created"))
                  }
                  restore={(key) =>
                    run(
                      () => api.restore(doc.revision, key),
                      L("Version restaurée", "Version restored"),
                      true,
                    )
                  }
                />
              </>
            )}
            {page === "settings" && (
              <section className="settings">
                <h2>{L("Apparence", "Appearance")}</h2>
                <div className="review">
                  {L("Thème", "Theme")}
                  <select
                    aria-label={L("Thème", "Theme")}
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ThemeMode)}
                  >
                    <option value="dark">{L("Sombre", "Dark")}</option>
                    <option value="light">{L("Clair", "Light")}</option>
                    <option value="system">{L("Système", "System")}</option>
                  </select>
                </div>
                <div className="review">
                  {L("Couleur d’accent", "Accent color")}
                  <div className="flex gap-2 flex-wrap">
                    {PALETTES.map((p, i) => (
                      <button
                        key={p.id}
                        className="icon rounded-full text-white"
                        style={{ background: "rgb(" + p.dark.accent + ")" }}
                        title={p.id}
                        aria-label={
                          [
                            L("Violet", "Purple"),
                            L("Bleu", "Blue"),
                            L("Vert", "Green"),
                            L("Rose", "Pink"),
                            L("Ambre", "Amber"),
                            "Fuchsia",
                          ][i]
                        }
                        onClick={() => setAccent(p.id)}
                      >
                        {p.id === accent && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                </div>
                <Preferences catalog={games} />
                <PortablePreferences favorites={names} restore={setFav} />
                {native && <UpdateSettings unsaved={unsaved} lock={setBusy} />}
                <h2 className="mt-8">SaveVault Universal 0.2.5.1</h2>

                <p>
                  {L(
                    "Les fichiers restent sur votre appareil. Les jaquettes utilisent Steam, GOG et Epic (EGData). La recherche envoie le titre du jeu.",
                    "Your files stay on this device. Cover searches send game titles to Steam, GOG and Epic (EGData).",
                  )}
                </p>
              </section>
            )}
          </div>
        </main>
      </div>
      {doc && review && (
        <Review
          edits={edits}
          change={(f, v) => {
            change(f, v);
            refresh((n) => n + 1);
          }}
          busy={busy}
          close={() => showReview(false)}
          save={() =>
            run(
              () => verified(api.save(doc.revision, [...edits.values()])),
              native
                ? L("Fichier vérifié et enregistré", "File verified and saved")
                : L("Copie exportée", "Copy exported"),
              true,
            )
          }
        />
      )}
      {commands && (
        <Dialog open title={L("Commandes", "Commands")} onOpenChange={showCommands}>
          <input
            className="field-input"
            autoFocus
            aria-label={L("Rechercher une commande", "Search commands")}
            value={term}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter")
                document.querySelector<HTMLButtonElement>(".command-list button")?.click();
            }}
          />
          <div className="command-list mt-3 max-h-[50dvh] overflow-auto">
            {[
              [L("Ouvrir un fichier", "Open a file"), pick],
              ...Object.keys(pages)
                .filter((p) => p !== "paths" || settings.showPaths)
                .map((p) => [title(p as Page), () => go(p as Page)]),
              ...games
                .filter((g) => term && g.name.toLowerCase().includes(term.toLowerCase()))
                .slice(0, 6)
                .map((g) => [
                  g.name,
                  () => {
                    go("catalog");
                    setDetails(g);
                  },
                ]),
            ].map(
              ([label, action]) =>
                String(label).toLowerCase().includes(term.toLowerCase()) && (
                  <button
                    className="nav-item"
                    key={String(label)}
                    onClick={() => {
                      showCommands(false);
                      if (typeof action === "function") action();
                    }}
                  >
                    {String(label)}
                  </button>
                ),
            )}
          </div>
        </Dialog>
      )}
      {pending && (
        <Dialog
          open
          title={L("Modifications non enregistrées", "Unsaved changes")}
          description={L(
            "Si vous continuez, vos changements en attente seront perdus.",
            "Continuing will discard pending changes.",
          )}
          onOpenChange={() => ask(undefined)}
        >
          <div className="actions">
            <Button onClick={() => ask(undefined)}>{L("Annuler", "Cancel")}</Button>
            <Button
              variant="danger"
              onClick={() => {
                ask(undefined);
                pending();
              }}
            >
              {L("Continuer sans enregistrer", "Continue without saving")}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <AppProvider>
          <Workspace />
        </AppProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
