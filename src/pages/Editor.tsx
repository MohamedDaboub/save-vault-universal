import { GameFields } from "./GameFields";
import { identify } from "./BinaryProfiles";
import { invalid } from "./Guided";
import { SpiderEditor } from "./SpiderEditor";
import { FileValidation } from "./Validation";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import {
  FolderOpen,
  LayoutGrid,
  List,
  Copy,
  ClipboardPaste,
  Hash,
  Type,
  ToggleLeft,
  Layers3,
  Minus,
  Plus,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ListChecks,
  Lock,
  RotateCcw,
  Save,
  Search,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog } from "@/components/ui/dialog";
import {
  api,
  date,
  native,
  size,
  type Doc,
  type Edit,
  type Field,
  type Result,
  type Version,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { Advanced } from "./Advanced";
import { L } from "@/lib/i18n";
export type EditorProps = {
  comparisons?: Doc[];
  reset: number;
  unlock: (password: string) => Promise<boolean>;
  entry: (name: string) => void;
  doc: Doc;
  edits: Map<string, Edit>;
  change: (f: Field, v: string) => void;
  commit: () => void;
  busy: boolean;
  back: () => void;
  reload: () => void;
  copies: () => void;
};
const path = (ptr: string) =>
  ptr === "@raw"
    ? [L("Code source", "Source code")]
    : ptr.startsWith("@byte/")
      ? ["0x" + Number(ptr.slice(6)).toString(16)]
      : ptr
          .split("/")
          .slice(1)
          .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
let copied: { kind: Field["kind"]; value: string } | undefined;
const human = (s: string) =>
  s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
function groups(rows: Field[]) {
  const map = new Map<string, Field[]>();
  for (const f of rows) {
    const parent = f.pointer.slice(0, Math.max(0, f.pointer.lastIndexOf("/")));
    if (!map.has(parent)) map.set(parent, []);
    map.get(parent)!.push(f);
  }
  return Array.from(map);
}
export function Editor(props: EditorProps) {
  const { doc, edits, change, commit, busy, back, reload, copies } = props;
  const profile =
    native && !doc.screen && !doc.spider && doc.count > 0 && identify(doc);
  const [special, showSpecial] = useState(
    !!(doc.spider || profile) && !edits.has("@raw"),
  );
  const [cards, showCards] = useState(false);
  const [clip, setClip] = useState(copied);
  const [sectionQuery, findSection] = useState("");
  const [advanced, toggle] = useState(!doc.count || edits.has("@raw"));
  const [bulk, showBulk] = useState(false);
  const [query, search] = useState(""),
    [page, setPage] = useState(0),
    [filter, setFilter] = useState("all");
  const [section, setSection] = useState("");
  const [result, set] = useState<Result>(),
    [failed, fail] = useState("");
  useEffect(() => {
    if (special || advanced) return;
    let stale = false;
    fail("");
    set(undefined);
    const timer = setTimeout(
      () =>
        api
          .fields(doc.revision, query, filter, page, section)
          .then((d) => {
            if (!stale) set(d);
          })
          .catch((e) => {
            if (!stale) fail(String(e));
          }),
      query ? 160 : 0,
    );
    return () => {
      clearTimeout(timer);
      stale = true;
    };
  }, [doc.revision, query, page, filter, section, special, advanced]);
  const pages = Math.ceil((result?.total ?? 0) / 60);
  return (
    <>
      <div className="editor-head">
        <button
          className="icon"
          title={L("Retour", "Back")}
          aria-label={L("Retour", "Back")}
          onClick={back}
        >
          <ArrowLeft size={19} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate">{doc.game || doc.file}</h2>
          <p className="truncate" title={doc.path}>
            {doc.game && doc.file + " · "}
            {doc.format} · {size(doc.size)} · {doc.count}{" "}
            {L("champs", "fields")}
          </p>
        </div>
        {native && (
          <>
            <Button
              title={L(
                "Afficher le fichier dans l’Explorateur",
                "Show file in Explorer",
              )}
              aria-label={L(
                "Afficher le fichier dans l’Explorateur",
                "Show file in Explorer",
              )}
              size="icon"
              onClick={() =>
                invoke("reveal_save", { revision: doc.revision }).catch((e) =>
                  toast.error(String(e)),
                )
              }
            >
              <FolderOpen size={17} />
            </Button>
            <Button
              title={L("Recharger depuis le disque", "Reload from disk")}
              aria-label={L("Recharger", "Reload")}
              onClick={reload}
              disabled={busy}
              size="icon"
            >
              <RotateCcw size={16} />
            </Button>
          </>
        )}
        <Button onClick={copies}>
          <Archive size={16} />
          {L("Copies (", "Backups (")}
          {doc.versions.length})
        </Button>
      </div>
      {native && <FileValidation doc={doc} dirty={!!edits.size} />}
      <div className="view-switch">
        {(doc.spider || profile) && (
          <button
            aria-pressed={special}
            onClick={() => {
              toggle(false);
              showSpecial(true);
            }}
          >
            {doc.spider ? "Spider-Man" : profile}
          </button>
        )}
        <button
          aria-pressed={!special && !advanced && !cards}
          disabled={!doc.count || edits.has("@raw")}
          onClick={() => {
            showSpecial(false);
            toggle(false);
            showCards(false);
          }}
        >
          <List size={16} />
          {L("Champs", "Fields")}
        </button>
        <button
          aria-pressed={!special && !advanced && cards}
          disabled={!doc.count || edits.has("@raw")}
          onClick={() => {
            showSpecial(false);
            toggle(false);
            showCards(true);
          }}
        >
          <LayoutGrid size={16} />
          {L("Fiches", "Cards")}
        </button>
        <button
          aria-pressed={advanced}
          onClick={() => {
            showSpecial(false);
            toggle(true);
          }}
        >
          <SlidersHorizontal size={16} />
          {L("Mode avancé", "Advanced mode")}
        </button>
      </div>
      {doc.note && <p className="notice">{doc.note}</p>}
      {doc.clipped && (
        <p className="notice">
          {L(
            "Index partiel. Passez en mode avancé pour afficher l’ensemble du fichier.",
            "Partial index. Use advanced mode to inspect the file.",
          )}
        </p>
      )}
      {special ? (
        doc.spider ? (
          <SpiderEditor {...props} />
        ) : (
          <GameFields {...props} />
        )
      ) : advanced ? (
        <Advanced {...props} />
      ) : (
        <>
          {Object.keys(doc.sections).length > 0 && (
            <div className="section-wrap">
              {Object.keys(doc.sections).length > 5 && (
                <label className="section-search">
                  <Search size={15} />
                  <input
                    aria-label={L("Filtrer les sections", "Filter sections")}
                    placeholder={L("Sections…", "Sections…")}
                    value={sectionQuery}
                    onChange={(e) => findSection(e.target.value)}
                  />
                </label>
              )}
              <div className="sections" role="group" aria-label="Sections">
                <button
                  aria-pressed={!section}
                  onClick={() => {
                    setSection("");
                    setPage(0);
                  }}
                >
                  {L("Tout", "All")} <span>{doc.count}</span>
                </button>
                {Object.entries(doc.sections)
                  .filter(([name]) =>
                    name.toLowerCase().includes(sectionQuery.toLowerCase()),
                  )
                  .map(([name, n]) => {
                    const prefix = "/" + name + "/";
                    return (
                      <button
                        key={name}
                        aria-pressed={section === prefix}
                        onClick={() => {
                          setSection(prefix);
                          setPage(0);
                        }}
                      >
                        {path("/" + name)[0] || L("Sans nom", "Untitled")}{" "}
                        <span>{n}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
          <div className="edit-tools">
            <label className="search">
              <Search size={16} />
              <input
                aria-label={L("Rechercher un champ", "Search fields")}
                value={query}
                placeholder={L(
                  "Rechercher un champ, une valeur…",
                  "Search for a field or value…",
                )}
                onChange={(e) => {
                  search(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <select
              aria-label={L("Filtrer les champs", "Filter fields")}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">{L("Tous les champs", "All fields")}</option>
              <option value="editable">{L("Modifiables", "Editable")}</option>
              <option value="number">{L("Nombres", "Numbers")}</option>
              <option value="text">{L("Textes", "Text")}</option>
              <option value="bool">{L("Booléens", "Booleans")}</option>
              <optgroup label={L("Accès rapide", "Quick filters")}>
                <option value="quick-money">{L("Monnaies", "Currency")}</option>
                <option value="quick-stats">
                  {L("Statistiques", "Stats")}
                </option>
                <option value="quick-level">
                  {L("Progression", "Progress")}
                </option>
              </optgroup>
            </select>
            <Button
              size="icon"
              aria-label={L("Modifier en groupe", "Bulk edit")}
              title={L("Modifier en groupe", "Bulk edit")}
              disabled={
                busy ||
                !result?.rows.some(
                  (f) => !f.locked && !f.choices?.length && f.kind === "number",
                )
              }
              onClick={() => showBulk(true)}
            >
              <ListChecks size={17} />
            </Button>
            {pages > 1 && (
              <div className="flex items-center gap-2 text-sm">
                <Button
                  size="icon"
                  aria-label={L("Page précédente", "Previous page")}
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={17} />
                </Button>
                {page + 1} / {pages}
                <Button
                  size="icon"
                  aria-label={L("Page suivante", "Next page")}
                  disabled={page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={17} />
                </Button>
              </div>
            )}
            <Button
              variant="primary"
              onClick={commit}
              disabled={!edits.size || busy}
            >
              <Save size={16} />
              {native ? L("Enregistrer", "Save") : L("Exporter", "Export")} (
              {edits.size})
            </Button>
          </div>
          {bulk && result && (
            <Bulk
              rows={result.rows}
              close={() => showBulk(false)}
              change={change}
              edits={edits}
            />
          )}
          {failed ? (
            <p role="alert">{failed}</p>
          ) : !result ? (
            <p role="status">{L("Lecture en cours…", "Reading…")}</p>
          ) : !result.total ? (
            <div className="empty">
              {L("Aucun champ trouvé.", "No matching field.")}
            </div>
          ) : (
            <div className={cards ? "record-grid" : "sheet record-list"}>
              {groups(result.rows).map(([parent, items]) => {
                const names = path(parent);
                const index = names[names.length - 1];
                const grouped = index !== undefined && /^\d+$/.test(index);
                const label = items.find(
                  (f) =>
                    f.kind === "text" &&
                    /name|title|label|id$/i.test(f.pointer.split("/").pop()!) &&
                    f.value.length < 90 &&
                    f.value,
                );
                const current = items.find((f) =>
                    f.pointer.endsWith("/CurrentCount"),
                  ),
                  max = items.find((f) => f.pointer.endsWith("/MaxCount"));
                const read = (f?: Field) =>
                  f ? Number(edits.get(f.pointer)?.value ?? f.value) : NaN;
                const total = items.filter((f) => !f.locked).length;
                const title =
                  label?.value ||
                  human(
                    (grouped ? names[names.length - 2] : index) ||
                      doc.game ||
                      doc.file,
                  );
                return (
                  <section className="record" key={parent}>
                    {(cards || parent) && (
                      <div className="record-heading">
                        <span className="record-key">
                          {grouped ? "#" + index : <Layers3 size={15} />}
                        </span>
                        <div className="min-w-0 grow">
                          <strong className="truncate block" title={parent}>
                            {title}
                          </strong>
                          {cards && parent && (
                            <small className="block truncate">
                              {names.join(" / ")}
                            </small>
                          )}
                        </div>
                        <small>
                          {total} / {items.length}{" "}
                          {L("modifiables", "editable")}
                        </small>
                      </div>
                    )}
                    {cards &&
                      Number.isFinite(read(current)) &&
                      read(max) > 0 && (
                        <div className="record-progress">
                          <progress
                            value={Math.max(0, read(current))}
                            max={read(max)}
                            aria-label={L("Progression", "Progress")}
                          />
                          <span>
                            {read(current)} / {read(max)}
                          </span>
                        </div>
                      )}
                    {items.map((f) => {
                      const parts = path(f.pointer),
                        key = parts.pop() || L("Valeur", "Value"),
                        edit = edits.get(f.pointer),
                        val = edit?.value ?? f.value;
                      const Kind =
                        f.kind === "number"
                          ? Hash
                          : f.kind === "bool"
                            ? ToggleLeft
                            : Type;
                      const canStep =
                        f.kind === "number" &&
                        Number.isSafeInteger(Number(val)) &&
                        !f.locked &&
                        !f.choices?.length &&
                        val !== "";
                      const options =
                        f.choices?.length && f.choices.includes(val)
                          ? f.choices
                          : null;
                      const props = {
                        "aria-label": f.pointer || key,
                        value: val,
                        disabled: busy || f.locked,
                        onChange: (
                          e: React.ChangeEvent<
                            | HTMLInputElement
                            | HTMLSelectElement
                            | HTMLTextAreaElement
                          >,
                        ) => change(f, e.target.value),
                      };
                      return (
                        <div
                          key={f.pointer}
                          className={cn("field-row", edit && "changed")}
                        >
                          <div className="field-key min-w-0" title={f.pointer}>
                            <Kind size={14} />
                            <strong>{human(key)}</strong>
                            {f.range && <small>{f.range.join(" – ")}</small>}
                          </div>
                          <div className="value-box">
                            {cards && canStep && (
                              <button
                                aria-label={"− " + key}
                                className="icon"
                                disabled={
                                  busy || !Number.isSafeInteger(Number(val) - 1)
                                }
                                onClick={() =>
                                  change(f, String(Number(val) - 1))
                                }
                              >
                                <Minus size={14} />
                              </button>
                            )}
                            {f.kind === "bool" ? (
                              <Switch
                                aria-label={f.pointer || key}
                                checked={val === "true"}
                                disabled={f.locked || busy}
                                onCheckedChange={(v) => change(f, String(v))}
                              />
                            ) : options ? (
                              <select {...props}>
                                {options.map((v) => (
                                  <option key={v}>{v}</option>
                                ))}
                              </select>
                            ) : f.kind === "text" &&
                              (f.value.length > 60 ||
                                f.value.includes("\n")) ? (
                              <textarea {...props} className="field-input" />
                            ) : (
                              <input
                                {...props}
                                className="field-input"
                                inputMode={
                                  f.kind === "number" ? "decimal" : "text"
                                }
                              />
                            )}
                            {cards && canStep && (
                              <button
                                aria-label={"+ " + key}
                                className="icon"
                                disabled={
                                  busy || !Number.isSafeInteger(Number(val) + 1)
                                }
                                onClick={() =>
                                  change(f, String(Number(val) + 1))
                                }
                              >
                                <Plus size={14} />
                              </button>
                            )}
                          </div>
                          <div className="field-actions">
                            <button
                              className="icon copy-value"
                              title={L("Copier la valeur", "Copy value")}
                              aria-label={L("Copier ", "Copy ") + key}
                              onClick={() => {
                                copied = { kind: f.kind, value: val };
                                setClip(copied);
                                void navigator.clipboard
                                  .writeText(val)
                                  .catch(() => {});
                                toast.success(
                                  L("Valeur copiée", "Value copied"),
                                );
                              }}
                            >
                              <Copy size={14} />
                            </button>
                            {clip &&
                              !f.locked &&
                              clip.kind === f.kind &&
                              clip.value !== val && (
                                <button
                                  className="icon"
                                  disabled={busy}
                                  title={L("Coller la valeur", "Paste value")}
                                  aria-label={L("Coller ", "Paste ") + key}
                                  onClick={() => change(f, clip.value)}
                                >
                                  <ClipboardPaste size={14} />
                                </button>
                              )}
                            {f.locked ? (
                              <Lock
                                aria-label={L("Lecture seule", "Read only")}
                                size={15}
                              />
                            ) : edit ? (
                              <button
                                className="icon"
                                disabled={busy}
                                title={L("Annuler", "Cancel")}
                                aria-label={L("Annuler", "Cancel") + key}
                                onClick={() => change(f, f.value)}
                              >
                                <Undo2 size={16} />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
export function Review({
  edits,
  change,
  busy,
  close,
  save,
}: {
  edits: Map<string, Edit>;
  change: EditorProps["change"];
  busy: boolean;
  close: () => void;
  save: () => void;
}) {
  return (
    <Dialog
      open
      title={L("Vérifier les modifications", "Review changes")}
      description={
        native
          ? L(
              "Fermez le jeu. Une copie de sécurité sera créée avant le remplacement du fichier.",
              "Close the game. A backup will be created before the file is replaced.",
            )
          : L(
              "Un nouveau fichier JSON sera téléchargé. L’original restera intact.",
              "A new JSON file will be downloaded. The original will stay intact.",
            )
      }
      onOpenChange={() => {
        if (!busy) close();
      }}
    >
      <div className="max-h-[48dvh] overflow-y-auto">
        {Array.from(edits.values()).map(({ field: f, value: v }) => (
          <div key={f.pointer} className="review">
            <div className="min-w-0 break-all max-h-56 overflow-auto">
              {f.range && (
                <small className="block">
                  {L("Limites", "Limits")} · {f.range.join(" – ")}
                </small>
              )}
              {invalid(f, v) && (
                <span role="alert" className="text-red-500">
                  {L("Valeur invalide", "Invalid value")}
                </span>
              )}
              <strong>
                {path(f.pointer).join(" › ") || L("Valeur", "Value")}
              </strong>
              <p>
                {f.value || "« »"} <ArrowRight size={14} className="inline" />{" "}
                <b className="text-accent-soft">{v || "« »"}</b>
              </p>
            </div>
            <button
              className="icon"
              disabled={busy}
              aria-label={L("Retirer ce changement", "Remove this change")}
              title={L("Retirer ce changement", "Remove this change")}
              onClick={() => {
                change(f, f.value);
                if (edits.size === 1) close();
              }}
            >
              <Undo2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="actions">
        <Button disabled={busy} onClick={close}>
          {L("Retour", "Back")}
        </Button>
        <Button
          variant="primary"
          disabled={
            busy ||
            Array.from(edits.values()).some((e) => invalid(e.field, e.value))
          }
          onClick={save}
        >
          {native
            ? L("Confirmer et enregistrer", "Confirm and save")
            : L("Télécharger la copie", "Download copy")}
        </Button>
      </div>
    </Dialog>
  );
}
export function Backups({
  doc,
  backup,
  restore,
  disabled,
  edit,
}: {
  doc: Doc;
  backup: (n: string) => Promise<boolean>;
  restore: (key: string) => Promise<boolean>;
  disabled: boolean;
  edit: () => void;
}) {
  const [name, setName] = useState(""),
    [target, setTarget] = useState<Version>();
  return (
    <>
      <div className="editor-head">
        <h2 className="truncate flex-1">{doc.file}</h2>
        <Button onClick={edit}>
          {L("Retour à l’éditeur", "Back to editor")}
        </Button>
      </div>
      <p className="notice">
        {native
          ? L(
              "Chaque copie conserve une version du fichier sur le disque. Les copies nommées sont conservées sans limite de durée.",
              "Each backup keeps a version of the file on disk. Named backups are kept indefinitely.",
            )
          : L(
              "Les 30 dernières copies sont conservées en mémoire pour cette session. Exportez vos modifications avant de fermer l’onglet.",
              "The last 30 backups are kept in memory for this session. Export your changes before closing the tab.",
            )}
      </p>
      <form
        className="flex gap-2 mb-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await backup(name.trim())) setName("");
        }}
      >
        <input
          required
          className="field-input"
          maxLength={60}
          aria-label={L("Nom de la copie", "Backup name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={L("Nom de la copie", "Backup name")}
        />
        <Button disabled={!name.trim() || disabled} variant="primary">
          <Archive size={16} />
          {L("Créer une copie", "Create backup")}
        </Button>
      </form>
      <div className="sheet">
        {doc.versions.map((v) => (
          <div className="review" key={v.key}>
            <div className="min-w-0 break-all">
              <strong>
                {v.name || L("Copie automatique", "Automatic backup")}
              </strong>
              <p>
                {date(v.when)} · {size(v.size)}
              </p>
              {native && <small>{v.key}</small>}
            </div>
            <Button disabled={disabled} onClick={() => setTarget(v)}>
              {L("Restaurer", "Restore")}
            </Button>
          </div>
        ))}
      </div>
      {!doc.versions.length && (
        <div className="empty">
          {L("Aucune copie pour ce fichier.", "No backups for this file.")}
        </div>
      )}
      {target && (
        <Dialog
          open
          title={L("Restaurer cette version ?", "Restore this version?")}
          description={
            L("La version du ", "The version from ") +
            date(target.when) +
            L(
              " remplacera le contenu actuel. Une copie sera créée avant la restauration.",
              " will replace the current content. A backup will be created first.",
            )
          }
          onOpenChange={() => setTarget(undefined)}
        >
          <div className="actions">
            <Button onClick={() => setTarget(undefined)}>
              {L("Annuler", "Cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={disabled}
              onClick={async () => {
                if (await restore(target.key)) setTarget(undefined);
              }}
            >
              {L("Confirmer la restauration", "Confirm restore")}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function Bulk({
  rows,
  close,
  change,
  edits,
}: {
  rows: Field[];
  close: () => void;
  change: EditorProps["change"];
  edits: Map<string, Edit>;
}) {
  const [checked, select] = useState<string[]>([]),
    [value, type] = useState("");
  const eligible = rows.filter(
    (f) => f.kind === "number" && !f.locked && !f.choices?.length,
  );
  return (
    <Dialog
      open
      title={L("Modifier en groupe", "Bulk edit")}
      description={L(
        "Choisissez les nombres de la page actuelle à remplacer. Vérifiez leurs limites avant validation.",
        "Choose numbers on this page to replace. Check their limits before confirming.",
      )}
      onOpenChange={close}
    >
      <div className="bar">
        <input
          className="field-input"
          aria-label={L("Nouvelle valeur", "New value")}
          placeholder={L("Nouvelle valeur", "New value")}
          inputMode="decimal"
          value={value}
          onChange={(e) => type(e.target.value)}
        />
      </div>
      <div className="max-h-[42dvh] overflow-y-auto">
        {eligible.map((f) => (
          <label key={f.pointer} className="review cursor-pointer">
            <input
              type="checkbox"
              checked={checked.includes(f.pointer)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...checked, f.pointer]
                    : checked.filter((k) => k !== f.pointer),
                )
              }
            />
            <span className="grow break-all">
              {path(f.pointer).join(" › ")}
            </span>
            <b>{edits.get(f.pointer)?.value ?? f.value}</b>
          </label>
        ))}
      </div>
      <div className="actions">
        <Button onClick={close}>{L("Annuler", "Cancel")}</Button>
        <Button
          variant="primary"
          disabled={
            !checked.length || !value.trim() || !Number.isFinite(Number(value))
          }
          onClick={() => {
            for (const f of eligible)
              if (checked.includes(f.pointer)) change(f, value.trim());
            close();
          }}
        >
          {L("Appliquer", "Apply")} ({checked.length})
        </Button>
      </div>
    </Dialog>
  );
}
