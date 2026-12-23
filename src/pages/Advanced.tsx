import { GameFields } from "./GameFields";
import { BinaryProfiles, identify } from "./BinaryProfiles";
import { Dialog } from "@/components/ui/dialog";
import { KeyRound } from "lucide-react";
import { Guided } from "./Guided";
import { SpiderEditor } from "./SpiderEditor";
import { parse, stringify } from "lossless-json";
import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { Download, Save, Undo2, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UniversalPanel } from "@/components/UniversalPanel";
import { native, date, type Field } from "@/lib/api";
import { L } from "@/lib/i18n";
import type { EditorProps } from "./Editor";

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
const address = (n: number) => "0x" + hex(n).padStart(8, "0");
const warn = (e: unknown) => toast.error(String(e));
type Bytes = { bytes: number[]; size: number; hits: number[] };
const numeric = ["u16", "i16", "u32", "i32", "f32", "f64", "i64"];
function numberAt(bytes: number[], pos: number, type: string) {
  const view = new DataView(Uint8Array.from(bytes).buffer);
  switch (type) {
    case "u16":
      return view.getUint16(pos, true);
    case "i16":
      return view.getInt16(pos, true);
    case "u32":
      return view.getUint32(pos, true);
    case "i32":
      return view.getInt32(pos, true);
    case "i64":
      return view.getBigInt64(pos, true);
    case "f32":
      return view.getFloat32(pos, true);
    default:
      return view.getFloat64(pos, true);
  }
}
function encodeNumber(type: string, input: string) {
  if (!input.trim()) return;
  const view = new DataView(new ArrayBuffer(Number(type.slice(1)) / 8));
  const n = Number(input);
  if (!Number.isFinite(n)) return;
  if (type.startsWith("f")) {
    if (type === "f32") {
      if (!Number.isFinite(Math.fround(n))) return;
      view.setFloat32(0, n, true);
    } else view.setFloat64(0, n, true);
  } else {
    if (!/^-?\d{1,20}$/.test(input)) return;
    if (type === "i64") view.setBigInt64(0, BigInt(input), true);
    if (type === "u16") view.setUint16(0, n, true);
    if (type === "i16") view.setInt16(0, n, true);
    if (type === "u32") view.setUint32(0, n, true);
    if (type === "i32") view.setInt32(0, n, true);
    if (
      BigInt(numberAt(Array.from(new Uint8Array(view.buffer)), 0, type)) !==
      BigInt(input)
    )
      return;
  }
  return new Uint8Array(view.buffer);
}
function HexView({ doc, change, edits, busy }: EditorProps) {
  const [query, search] = useState(""),
    [datatype, setType] = useState("text"),
    [needle, find] = useState(""),
    [offset, go] = useState(0),
    [data, set] = useState<Bytes>();
  useEffect(() => {
    let stale = false;
    set(undefined);
    invoke<Bytes>("inspect", {
      revision: doc.revision,
      view: "hex",
      offset,
      needle,
      datatype,
    })
      .then((r) => {
        if (!stale) set(r);
      })
      .catch((e) => {
        if (!stale) warn(e);
      });
    return () => {
      stale = true;
    };
  }, [doc.revision, offset, needle, datatype]);
  const editable = doc.type === "binary";
  const [selected, select] = useState(0),
    [format, choose] = useState("i32"),
    [replacement, replace] = useState("");
  const pos =
    selected >= offset && selected < offset + 256 ? selected - offset : 0;
  const decoded =
    data?.bytes.map((b, i) =>
      parseInt(edits.get("@byte/" + (offset + i))?.value ?? hex(b), 16),
    ) ?? [];
  const valid = pos + Number(format.slice(1)) / 8 <= decoded.length;
  const encoded = encodeNumber(format, replacement);
  useEffect(() => replace(""), [selected, offset, format, doc.revision]);

  return (
    <>
      <p className="notice">
        {editable
          ? L(
              "Chaque octet se saisit avec deux chiffres hexadécimaux. Conservez une copie.",
              "Enter two hexadecimal digits per byte. Keep a backup.",
            )
          : L(
              "Aperçu des octets décodés d’origine en lecture seule.",
              "Read-only view of the original decoded bytes.",
            )}
      </p>
      <form
        className="bar"
        onSubmit={(e) => {
          e.preventDefault();
          find(query);
          go(0);
        }}
      >
        <input
          className="field-input max-w-56"
          placeholder={L("Valeur à trouver", "Find value")}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Type"
          value={datatype}
          onChange={(e) => {
            setType(e.target.value);
            find("");
          }}
        >
          {["text", "utf16", ...numeric].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <Button>{L("Chercher", "Search")}</Button>
        {needle && data && (
          <select
            aria-label="Offsets"
            value=""
            onChange={(e) => {
              select(+e.target.value);
              go(Math.floor(+e.target.value / 256) * 256);
              if (numeric.includes(datatype)) choose(datatype);
            }}
          >
            <option value="" disabled>
              {data.hits.length}
              {data.hits.length === 500 ? "+" : ""} {L("résultats", "matches")}
            </option>
            {data.hits.map((n) => (
              <option key={n} value={n}>
                {address(n)}
              </option>
            ))}
          </select>
        )}
        <Button
          type="button"
          className="ml-auto"
          size="icon"
          aria-label="-256"
          disabled={!offset}
          onClick={() => go(offset - 256)}
        >
          <ChevronLeft size={16} />
        </Button>
        {1 + offset / 256} / {data ? Math.ceil(data.size / 256) : "…"}
        <Button
          type="button"
          size="icon"
          aria-label="+256"
          disabled={!data || offset + 256 >= data.size}
          onClick={() => go(offset + 256)}
        >
          <ChevronRight size={16} />
        </Button>
      </form>
      {data && (
        <div className="comparison-tools">
          <strong>
            {L("Valeur décodée", "Decoded value")} · {address(pos + offset)}
          </strong>
          <select
            aria-label={L("Format numérique", "Numeric format")}
            value={format}
            onChange={(e) => choose(e.target.value)}
          >
            {numeric.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <output>
            {valid ? String(numberAt(decoded, pos, format)) : "—"} · LE
          </output>
          {editable && (
            <>
              <input
                className="field-input max-w-56"
                value={replacement}
                placeholder={L("Nouvelle valeur", "New value")}
                onChange={(e) => replace(e.target.value)}
              />
              <Button
                type="button"
                disabled={!valid || !encoded || busy}
                onClick={() => {
                  encoded?.forEach((v, i) =>
                    change(
                      {
                        pointer: "@byte/" + (offset + pos + i),
                        value: hex(data.bytes[pos + i]),
                        locked: false,
                        kind: "text",
                      },
                      hex(v),
                    ),
                  );
                  replace("");
                }}
              >
                {L("Appliquer", "Apply")}
              </Button>
            </>
          )}
        </div>
      )}
      <div className="overflow-auto sheet">
        {data &&
          Array.from(
            { length: Math.ceil(data.bytes.length / 16) },
            (_, row) => (
              <div className="byte-line" key={row}>
                <span>{address(offset + row * 16)}</span>
                {data.bytes.slice(row * 16, row * 16 + 16).map((b, j) => {
                  const n = offset + row * 16 + j,
                    pointer = "@byte/" + n,
                    edit = edits.get(pointer);
                  return (
                    <input
                      key={n}
                      aria-label={address(n)}
                      title={String(b)}
                      readOnly={busy || !editable}
                      maxLength={2}
                      className={
                        edit
                          ? "text-accent-soft"
                          : n === offset + pos || data.hits.includes(n)
                            ? "bg-accent/30"
                            : ""
                      }
                      value={edit?.value ?? hex(b)}
                      onFocus={(e) => {
                        select(n);
                        e.target.select();
                      }}
                      onChange={(e) => {
                        if (/^[a-f0-9]{0,2}$/i.test(e.target.value))
                          change(
                            {
                              pointer,
                              value: hex(b),
                              kind: "text",
                              locked: false,
                            },
                            e.target.value.toUpperCase(),
                          );
                      }}
                    />
                  );
                })}
              </div>
            ),
          )}
      </div>
    </>
  );
}
function Compare({ doc, change, edits, busy }: EditorProps) {
  const [diff, set] = useState<{
    name: string;
    rows: [string, string, string, Field["kind"]?][];
  }>();
  const [query, filter] = useState("");
  const rows =
    diff?.rows.filter((row) =>
      row.slice(0, 3).join(" ").toLowerCase().includes(query.toLowerCase()),
    ) ?? [];
  const compare = (key?: string) =>
    invoke<typeof diff>("compare", { revision: doc.revision, key })
      .then((d) => {
        if (d) set(d);
      })
      .catch(warn);
  return (
    <>
      <div className="bar">
        <Button onClick={() => compare()}>
          {L("Choisir un fichier", "Choose file")}
        </Button>
        {!!doc.versions.length && (
          <select
            aria-label={L("Copies", "Backups")}
            value=""
            onChange={(e) => compare(e.target.value)}
          >
            <option value="" disabled>
              {L("Comparer à une copie", "Compare with a backup")}
            </option>
            {doc.versions.map((v) => (
              <option value={v.key} key={v.key}>
                {v.name} · {date(v.when)}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="notice">
        {L(
          "Comparaison de la version enregistrée. Les 500 premières différences sont affichées.",
          "Comparing the saved version. Up to 500 differences are shown.",
        )}
      </p>
      {diff && (
        <div className="sheet">
          <div className="bar">
            <input
              className="field-input max-w-64"
              placeholder={L("Filtrer les différences", "Filter differences")}
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
            <Button
              disabled={!rows.length}
              onClick={() =>
                navigator.clipboard
                  .writeText(
                    rows.map((r) => r.slice(0, 3).join("\t")).join("\n"),
                  )
                  .then(() => toast.success(L("Copié", "Copied")))
                  .catch(warn)
              }
            >
              {L("Copier", "Copy")} ({rows.length})
            </Button>
          </div>
          <div className="diff font-semibold">
            <span>{L("Champ", "Field")}</span>
            <span>{doc.file}</span>
            <span>{diff.name}</span>
          </div>
          {rows.map(([p, a, b, kind], i) => (
            <div className="diff" key={i}>
              <code>{p}</code>
              <span>{a ?? "—"}</span>
              <span className="text-accent-soft">
                {b ?? "—"}
                {kind === "number" &&
                  Number.isSafeInteger(Number(b) - Number(a)) &&
                  Number.isSafeInteger(Number(a)) &&
                  Number.isSafeInteger(Number(b)) && (
                    <small>
                      {" "}
                      ({Number(b) > Number(a) ? "+" : ""}
                      {Number(b) - Number(a)})
                    </small>
                  )}
                {kind && (
                  <button
                    className="block text-xs underline mt-1"
                    disabled={busy || edits.has("@raw")}
                    onClick={() =>
                      change(
                        { pointer: p, value: a, kind, locked: false },
                        edits.has(p) && edits.get(p)?.value === b ? a : b,
                      )
                    }
                  >
                    {edits.get(p)?.value === b
                      ? L("Annuler", "Undo")
                      : L("Utiliser cette valeur", "Use this value")}
                  </button>
                )}
              </span>
            </div>
          ))}
          {!rows.length && (
            <p className="p-5">{L("Aucune différence.", "No differences.")}</p>
          )}
        </div>
      )}
    </>
  );
}
function Source({ doc, edits, change, busy }: EditorProps) {
  const [text, set] = useState<string>(),
    [error, fail] = useState("");
  useEffect(() => {
    const job = native
      ? invoke<{ text: string }>("inspect", {
          revision: doc.revision,
          view: "text",
          offset: 0,
        }).then((r) => r.text)
      : import("@/lib/web").then((w) => w.inspect());
    job.then(set).catch((e) => fail(String(e)));
  }, [doc.revision]);
  const [field, setField] = useState(""),
    [input, setInput] = useState("");
  const raw = edits.get("@raw");
  function add() {
    if (text === undefined) return;
    try {
      const obj = parse(raw?.value ?? text);
      if (
        !obj ||
        typeof obj !== "object" ||
        Array.isArray(obj) ||
        Object.getPrototypeOf(obj) !== Object.prototype
      )
        throw Error(L("Objet JSON requis", "JSON object required"));
      if (!field.trim() || Object.hasOwnProperty.call(obj, field.trim()))
        throw Error(
          L("Nom absent ou déjà utilisé", "Missing or duplicate name"),
        );
      Object.defineProperty(obj, field.trim(), {
        value: parse(input),
        enumerable: true,
      });
      change(
        { pointer: "@raw", kind: "text", locked: false, value: text },
        stringify(obj, null, 2)!,
      );
      setInput("");
      setField("");
    } catch (e) {
      warn(e);
    }
  }
  const locked = doc.type === "tree" || (!raw && edits.size > 0);
  return (
    <>
      <p className="notice">
        {locked
          ? L(
              "Aperçu en lecture seule des données enregistrées. Utilisez les champs pour les modifications.",
              "Read-only preview of saved data. Edit in Fields.",
            )
          : L(
              "Modifiez le texte décodé ou utilisez les champs séparément. Le fichier sera réencodé à l’enregistrement.",
              "Edit decoded text or fields separately. Saving re-encodes the file.",
            )}
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        text !== undefined && (
          <>
            {doc.type === "json" && !locked && (
              <div className="bar">
                <input
                  className="field-input max-w-48"
                  placeholder={L("Nouvelle clé", "New key")}
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                />
                <input
                  className="field-input max-w-56"
                  placeholder={L("Valeur JSON", "JSON value")}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <Button
                  disabled={busy || !field.trim() || !input.trim()}
                  onClick={add}
                >
                  {L("Ajouter au document", "Add to document")}
                </Button>
              </div>
            )}
            <textarea
              aria-label={L("Code source", "Source code")}
              readOnly={locked || busy}
              spellCheck={false}
              className="source-code"
              value={raw?.value ?? text}
              onChange={(e) =>
                change(
                  { pointer: "@raw", kind: "text", locked: false, value: text },
                  e.target.value,
                )
              }
            />
            {raw && (
              <Button disabled={busy} onClick={() => change(raw.field, text)}>
                <Undo2 size={16} />
                {L("Annuler les modifications du code", "Undo code edits")}
              </Button>
            )}
          </>
        )
      )}
    </>
  );
}
export function Advanced(props: EditorProps) {
  const { doc, commit, edits, busy } = props;
  const [tab, select] = useState(
    edits.has("@raw")
      ? "source"
      : doc.screen
        ? "game"
        : doc.type === "binary"
          ? identify(doc)
            ? "profiles"
            : "hex"
          : "source",
  );
  const [working, setWorking] = useState(false);
  const [unlocking, promptKey] = useState(false);
  async function copy(decoded: boolean) {
    setWorking(true);
    try {
      const changes = Array.from(edits.values(), (e) => ({
        pointer: e.field.pointer,
        value: e.value,
      }));
      if (
        await invoke<boolean>("export_copy", {
          revision: doc.revision,
          changes,
          decoded,
        })
      )
        toast.success(L("Copie exportée", "Copy exported"));
    } catch (e) {
      warn(e);
    } finally {
      setWorking(false);
    }
  }
  return (
    <section>
      <div className="bar">
        <div className="sections">
          {Object.entries({
            game: (doc.screen || doc.count > 0) && L("Vue du jeu", "Game view"),
            profiles:
              native &&
              doc.type === "binary" &&
              L("Profils de jeu", "Game profiles"),
            guided:
              doc.screen &&
              doc.count > 0 &&
              L("Édition guidée", "Guided editing"),
            source: doc.type !== "binary" && L("Décodage", "Decoded"),
            hex: native && "Hex",
            compare: native && L("Comparer", "Compare"),
          }).map(
            ([key, title]) =>
              title && (
                <button
                  key={key}
                  disabled={
                    (key === "game" || key === "guided") && edits.has("@raw")
                  }
                  aria-pressed={tab === key}
                  onClick={() => select(key)}
                >
                  {title}
                </button>
              ),
          )}
        </div>
        <Button
          variant="primary"
          className="ml-auto"
          disabled={!edits.size || busy || working}
          onClick={commit}
        >
          <Save size={16} />
          {native ? L("Enregistrer", "Save") : L("Exporter", "Export")} (
          {edits.size})
        </Button>
      </div>
      <div className="bar text-fg-muted">
        {!!doc.entries?.length && (
          <select
            value=""
            disabled={busy || !!edits.size}
            onChange={(e) => props.entry(e.target.value)}
          >
            <option value="" disabled>
              {L("Entrée de l’archive", "Archive entry")}
            </option>
            {doc.entries.map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        )}
        <span className="break-all">
          {[...(doc.layers ?? []), doc.type?.toUpperCase()].join(" → ")}
        </span>
        {native && (
          <>
            {doc.unlocked ? (
              <span className="ml-auto text-sm text-accent-soft">
                {L("Déchiffré en mémoire", "Decrypted in memory")}
              </span>
            ) : (
              <Button
                className="ml-auto"
                disabled={busy || working || edits.size > 0}
                onClick={() => promptKey(true)}
                title={
                  edits.size
                    ? L(
                        "Enregistrez ou annulez les changements",
                        "Save or undo edits first",
                      )
                    : undefined
                }
              >
                <KeyRound size={15} />
                {L("Déchiffrer", "Decrypt")}
              </Button>
            )}
            {unlocking && (
              <Dialog
                open
                title={L("Déchiffrer la sauvegarde", "Decrypt save")}
                onOpenChange={(v) => {
                  if (!busy) promptKey(v);
                }}
              >
                <form
                  className="space-y-4"
                  autoComplete="off"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem(
                      "credential",
                    ) as HTMLInputElement;
                    if (!input.value || busy || edits.size) return;
                    const password = input.value;
                    input.value = "";
                    await props.unlock(password);
                  }}
                >
                  <p className="text-sm text-fg-muted break-all">{doc.file}</p>
                  <label className="block">
                    {L(
                      "Mot de passe du fichier ou identifiant Steam",
                      "File password or Steam ID",
                    )}
                    <input
                      className="field-input w-full mt-2"
                      name="credential"
                      type="password"
                      autoComplete="new-password"
                      maxLength={1024}
                      required
                      autoFocus
                      disabled={busy}
                    />
                  </label>
                  <p className="text-sm text-fg-muted">
                    {L(
                      "Utilisez la valeur connue pour ce format, jamais le mot de passe de votre compte Steam. Traitement local uniquement. Un rechargement du fichier réinitialise cette saisie.",
                      "Use the known value for this format. Never enter your Steam account password. Processing stays local. Reloading the file clears the entry.",
                    )}
                  </p>
                  <Button type="submit" variant="primary" disabled={busy}>
                    {L("Ouvrir en mémoire", "Open in memory")}
                  </Button>
                </form>
              </Dialog>
            )}
            <Button disabled={busy || working} onClick={() => copy(true)}>
              <Download size={15} />
              {L("Exporter le décodage", "Export decoded data")}
            </Button>
            <Button disabled={busy || working} onClick={() => copy(false)}>
              {L("Enregistrer une copie", "Save a copy")}
            </Button>
          </>
        )}
      </div>
      {tab === "game" ? (
        doc.screen ? (
          <UniversalPanel {...props} />
        ) : doc.spider ? (
          <SpiderEditor {...props} />
        ) : identify(doc) ? (
          <GameFields {...props} />
        ) : (
          <Guided {...props} />
        )
      ) : tab === "guided" ? (
        <Guided {...props} />
      ) : tab === "source" ? (
        <Source {...props} />
      ) : tab === "profiles" ? (
        <BinaryProfiles key={doc.revision} {...props} />
      ) : tab === "hex" ? (
        <HexView {...props} />
      ) : (
        <Compare {...props} />
      )}
    </section>
  );
}
