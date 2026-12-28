import { CardArt } from "./CardArt";
import { names } from "@/lib/resources";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Crosshair, ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { L } from "@/lib/i18n";
import type { Doc } from "@/lib/api";
import type { EditorProps } from "./Editor";
import { useApp } from "@/vault/store";
import { toast } from "sonner";

// These are observations the player can supply, never asserted offsets or game limits.
export function profiles() {
  const xp = L("Expérience", "XP"),
    level = L("Niveau", "Level"),
    skills = L("Points de compétence", "Skill points"),
    money = L("Argent", "Money"),
    qty = L("Quantité", "Quantity"),
    ammo = L("Munitions", "Ammo"),
    hp = L("Vie", "Health"),
    studs = L("Pièces LEGO", "Studs");
  return [
    {
      title: "Assassin’s Creed",
      match: /assassin.?s creed/i,
      fields: [money, xp, skills],
      hint: L(
        "Utilisez deux parties du même épisode et du même profil Ubisoft.",
        "Use the same installment and Ubisoft profile for both saves.",
      ),
    },
    {
      title: "Avatar · Frontiers of Pandora",
      match: /frontiers of pandora/i,
      fields: [skills, L("Pièces détachées", "Spare parts"), ammo],
      hint: L(
        "Comparez avant et après une dépense à un atelier.",
        "Compare before and after spending parts at a workbench.",
      ),
    },
    {
      title: "Dead Rising 3",
      match: /dead rising 3|[\\/]D3S\./i,
      fields: ["PP", L("Points d’attribut", "Attribute points"), level],
      hint: L(
        "Comparez le même fichier D3S après un gain de PP.",
        "Compare the same D3S file after earning PP.",
      ),
    },
    {
      title: "Deus Ex · Human Revolution",
      match: /human revolution|[\\/]238010[\\/]|[\\/]GAMEA\d+_/i,
      fields: [L("Crédits", "Credits"), "Praxis", xp],
      hint: L(
        "Comparez le même emplacement GAMEA avant et après un achat.",
        "Use the same GAMEA slot before and after a purchase.",
      ),
    },
    {
      title: "DOOM Eternal",
      match: /doom ?eternal|[\\/]782330[\\/]/i,
      fields: [level, xp, L("Batteries sentinelles", "Sentinel batteries")],
      hint: L(
        "Uniquement profile.bin décodé. Les détails et les niveaux restent exclus.",
        "Decoded profile.bin only. Level data and game.details are excluded.",
      ),
    },
    {
      title: "Far Cry",
      match: /far cry/i,
      fields: [money, ammo, skills],
      hint: L(
        "Comparez deux copies du même numéro de sauvegarde Ubisoft.",
        "Compare two copies of the same numbered Ubisoft save.",
      ),
    },
    {
      title: "Koei Tecmo",
      match: /koei ?tecmo|nioh|wo long|stranger of paradise/i,
      fields: ["Amrita", L("Or", "Gold"), level, qty],
      hint: L(
        "Sélectionnez la ressource de votre jeu. Pour un fichier JSON, utilisez les champs nommés.",
        "Pick a resource from your game. Use named fields for JSON files.",
      ),
    },
    {
      title: "LEGO Harry Potter Collection",
      match: /lego ?harry|HP[12]Slot[0-3]$/i,
      fields: [
        studs,
        L("Briques dorées", "Gold bricks"),
        L("Briques rouges", "Red bricks"),
      ],
      hint: L(
        "Relevez le solde de pièces hors niveau, sans multiplicateur.",
        "Use the stud balance outside a level, without a multiplier.",
      ),
    },
    {
      title: "LEGO Worlds",
      match: /lego ?worlds|GAME1\.SAVEGAMEDATA/i,
      fields: [studs, L("Briques dorées", "Gold bricks"), L("Rang", "Rank")],
      hint: L(
        "Comparez GAME1.SAVEGAMEDATA du même monde et du même emplacement.",
        "Compare GAME1.SAVEGAMEDATA from the same world and slot.",
      ),
    },
    {
      title: "Ōkami HD",
      match: /[oō]kami/i,
      fields: [
        "Yen",
        L("Bonheur", "Praise"),
        L("Crocs de démon", "Demon fangs"),
      ],
      hint: L(
        "Les 30 parties partagent un fichier. Ne modifiez qu’un emplacement entre les captures.",
        "All 30 slots share a file. Change only one slot between snapshots.",
      ),
    },
    {
      title: "PlayStation 2 · PCSX2",
      match: /playstation 2 memory card|\.ps2$/i,
      fields: [money, level, hp, qty],
      hint: L(
        "Sélectionnez le même fichier interne dans les deux cartes. La correction ECC dépend du format de carte.",
        "Select the same internal file on both cards. ECC depends on the card format.",
      ),
    },
    {
      title: "PlayStation · PS1",
      match: /playstation memory card|\.(mcd|mcr)$/i,
      fields: [money, level, hp, qty],
      hint: L(
        "Vérifiez le code produit de la partie. Essayez BCD pour les compteurs en décimal codé.",
        "Check the product code. Try BCD for packed decimal counters.",
      ),
    },
    {
      title: "Remnant 2",
      match: /remnant ?2/i,
      fields: [
        L("Ferraille", "Scrap"),
        L("Cristaux de luménite", "Lumenite crystals"),
        L("Points de trait", "Trait points"),
      ],
      hint: L(
        "Comparez deux profils ou deux sauvegardes du même monde. Les propriétés FName reconnues sont accessibles par nom.",
        "Compare two profiles or the same world slot. Recognized FName properties are available by name.",
      ),
    },
  ];
}
export function identify(doc: Doc, alias = "") {
  if (doc.artwork)
    return doc.artwork.system === 1
      ? "PlayStation · PS1"
      : "PlayStation 2 · PCSX2";
  const items = profiles();
  for (const text of [doc.layers?.join(" "), doc.game, alias, doc.path]) {
    if (!text) continue;
    const hit = items.find((g) => g.match.test(text));
    if (hit) return hit.title;
  }
  return "";
}
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
const limits = {
  u8: 255n,
  u16: 65535n,
  u32: 4294967295n,
  u64: 18446744073709551615n,
  f32: 16777216n,
  bcd: 99999999n,
};
type Kind = keyof typeof limits;
function encode(s: string, k: Kind) {
  if (!/^\d{1,20}$/.test(s) || BigInt(s) > limits[k]) return;
  const view = new DataView(new ArrayBuffer(8));
  if (k === "f32") view.setFloat32(0, Number(s), true);
  else view.setBigUint64(0, k === "bcd" ? BigInt("0x" + s) : BigInt(s), true);
  return Array.from(
    new Uint8Array(view.buffer, 0, k === "bcd" ? 4 : Number(k.slice(1)) / 8),
  );
}
type Results = {
  count: number;
  hits: { pos: number; start: number; context: number[] }[];
  bytes: number[];
  paired: boolean;
};
export function BinaryProfiles(props: EditorProps) {
  const { doc } = props;
  const { settings } = useApp();
  const alias = settings.gameNames[doc.path.replace(/[\\/][^\\/]+$/, "")];
  const items = profiles();
  const [source, selectSlot] = useState(1);
  const [title, pick] = useState(() => identify(doc, alias));
  const game = items.find((g) => g.title === title);
  const layer = doc.layers?.join(" ") || "";
  const blocked =
    (title === "DOOM Eternal" &&
      (!/^profile\.bin$/i.test(doc.file) || !/DOOM Eternal/i.test(layer))) ||
    (title === "Koei Tecmo" && !/Koei Tecmo/i.test(layer)) ||
    (title === "Remnant 2" && !/Remnant 2/i.test(layer)) ||
    (title.startsWith("PlayStation") && !game?.match.test(layer));
  return (
    <div className="grid gap-4">
      <div className="bar">
        <Crosshair size={18} />
        <strong>{L("Profil binaire", "Binary profile")}</strong>
        <select
          aria-label={L("Profil du jeu", "Game profile")}
          value={title}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">{L("Choisir un jeu…", "Choose a game…")}</option>
          {items.map((g) => (
            <option key={g.title}>{g.title}</option>
          ))}
        </select>
      </div>
      {doc.okami && <OkamiSlots {...props} source={source} pick={selectSlot} />}
      {doc.artwork && <CardArt {...props} />}
      {doc.card && (
        <div className="grid gap-3 rounded-xl border border-current/10 p-4">
          <strong className="break-all">
            {doc.card.name} · {doc.card.len.toLocaleString()}{" "}
            {L("octets", "bytes")}
          </strong>
          {doc.card.blocks ? (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 15 }, (_, i) => (
                <span
                  key={i}
                  className={
                    doc.card!.blocks!.includes(i + 1)
                      ? "rounded bg-blue-600 px-2 py-1 text-white"
                      : "rounded bg-current/5 px-2 py-1"
                  }
                >
                  {i + 1}
                </span>
              ))}
              <small>
                {L(
                  "Blocs de cette partie en bleu",
                  "Selected save blocks in blue",
                )}
              </small>
            </div>
          ) : (
            <span>
              {L("Premier cluster", "First cluster")} · {doc.card.cluster}
            </span>
          )}
          <div className="grid gap-2 max-h-52 overflow-auto">
            {doc.entries?.map((name) => (
              <Button
                key={name}
                disabled={props.busy || !!props.edits.size}
                onClick={() => props.entry(name)}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
      )}
      {game && !doc.artwork && (
        <>
          <p className="text-sm text-fg-muted">{game.hint}</p>
          {blocked ? (
            <p className="notice">
              {L(
                "Conteneur non reconnu ou fichier incompatible. Vérifiez le fichier et son décodage.",
                "Unrecognized container or incompatible file. Check the file and decoding.",
              )}
            </p>
          ) : (
            <>
              <Probe
                slot={doc.okami ? source : null}
                profile={title}
                key={title}
                {...props}
                fields={game.fields}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
function Probe(
  props: EditorProps & {
    fields: string[];
    profile: string;
    slot: number | null;
  },
) {
  const { profile, doc, busy, change, edits, fields, slot } = props;
  const [field, setField] = useState(fields[0]),
    [kind, setKind] = useState<Kind>("u32"),
    [now, current] = useState(""),
    [old, previous] = useState(""),
    [next, replace] = useState(""),
    [result, set] = useState<Results>(),
    [pending, wait] = useState(false),
    [confirmed, confirm] = useState(false);
  const [stamp, refresh] = useState(0);
  const [detected, show] = useState<Located[]>([]);
  const scope = JSON.stringify([doc.path, doc.layers, doc.card?.name, profile]);
  useEffect(() => {
    let stale = false;
    set(undefined);
    confirm(false);
    show([]);
    Promise.all(
      fields.map(async (label, index) => {
        const key = await bindingKey(scope, index);
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const item: Located = { key, label, index };
        try {
          const saved = JSON.parse(raw) as Binding;
          const { pos, kind: k } = saved;
          const width = Object.prototype.hasOwnProperty.call(limits, k)
            ? encode("0", k)?.length
            : 0;
          if (
            !width ||
            !Number.isSafeInteger(pos) ||
            pos < 12 ||
            pos > saved.size - width - 12
          )
            return item;
          const data = await invoke<{ bytes: number[]; size: number }>(
            "inspect",
            { revision: doc.revision, view: "hex", offset: pos - 12 },
          );
          const context = data.bytes.slice(0, width + 24);
          if (
            !saved.signature ||
            data.size !== saved.size ||
            context.length !== width + 24 ||
            (await signature(context, width)) !== saved.signature
          )
            return item;
          const bytes = context.slice(12, 12 + width);
          const value = decode(bytes, k);
          if (!value || encode(value, k)?.join() !== bytes.join()) return item;
          item.hit = {
            value,
            kind: k,
            result: {
              hits: [{ pos, start: pos - 12, context }],
              count: 1,
              bytes,
              paired: false,
            },
          };
        } catch {
          /* Invalid local records never become edits. */
        }
        return item;
      }),
    )
      .then((items) => {
        if (!stale) show(items.filter((i): i is Located => !!i));
      })
      .catch((e) => {
        if (!stale) toast.error(String(e));
      });
    return () => {
      stale = true;
    };
  }, [doc.revision, scope, stamp]);
  const bytes = encode(next, kind),
    unique = result?.count === 1 ? result.hits[0] : undefined;
  const overlap =
    unique &&
    result?.bytes.some((_, i) => edits.has("@byte/" + (unique.pos + i)));
  const reset = () => {
    set(undefined);
    confirm(false);
    replace("");
  };
  async function search() {
    wait(true);
    reset();
    try {
      set(
        (await invoke<Results | null>("locate_value", {
          revision: doc.revision,
          kind,
          current: now,
          previous: old || null,
        })) ?? undefined,
      );
    } catch (e) {
      toast.error(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="grid gap-4 rounded-2xl border border-current/10 p-5">
      <Counters
        {...props}
        key={[profile, doc.revision, slot].join(":")}
        prefill={(width, value) => {
          if (pending) return;
          reset();
          setKind(("u" + width * 8) as Kind);
          current(value);
          previous("");
        }}
      />
      {slot && (
        <strong>
          {L(
            "Recherche manuelle dans tout le fichier",
            "Manual search across all slots",
          )}
        </strong>
      )}
      {detected.length > 0 && (
        <div className="grid gap-2">
          <strong>{L("Repères personnels", "Personal mappings")}</strong>
          {detected.map(({ key, index, label, hit }) => (
            <div className="bar" key={key}>
              <Button
                disabled={!hit || pending || busy}
                onClick={() => {
                  if (!hit) return;
                  reset();
                  setField(fields[index]);
                  setKind(hit.kind);
                  current(hit.value);
                  previous("");
                  set(hit.result);
                }}
              >
                {label} ·{" "}
                {hit
                  ? hit.value + " · " + hit.kind.toUpperCase()
                  : L("Structure différente", "Layout changed")}
              </Button>
              <Button
                disabled={pending}
                onClick={() => {
                  localStorage.removeItem(key);
                  reset();
                  refresh((n) => n + 1);
                }}
              >
                {L("Oublier", "Forget")}
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="sections">
        {fields.map((f) => (
          <button
            key={f}
            disabled={pending}
            aria-pressed={field === f}
            onClick={() => {
              reset();
              setField(f);
              current("");
              previous("");
            }}
          >
            {f}
          </button>
        ))}
      </div>
      <p className="text-sm text-fg-muted">
        {L(
          "Recherche expérimentale. Le nom est un repère, pas un champ vérifié. Pour affiner, indiquez aussi la valeur d’une autre copie du même emplacement.",
          "Experimental search. Labels are hints, not verified fields. Refine with the value from another copy of this slot.",
        )}
      </p>
      <div className="bar">
        <select
          aria-label={L("Codage", "Encoding")}
          value={kind}
          disabled={pending}
          onChange={(e) => {
            reset();
            setKind(e.target.value as Kind);
          }}
        >
          {Object.keys(limits).map((k) => (
            <option key={k} value={k}>
              {k.toUpperCase()} · LE
            </option>
          ))}
        </select>
        <input
          className="field-input max-w-56"
          disabled={pending}
          inputMode="numeric"
          placeholder={L("Valeur actuelle", "Current value")}
          value={now}
          onChange={(e) => {
            reset();
            current(e.target.value);
          }}
        />
        <input
          className="field-input max-w-56"
          disabled={pending}
          inputMode="numeric"
          placeholder={L("Autre copie (facultatif)", "Other copy (optional)")}
          value={old}
          onChange={(e) => {
            reset();
            previous(e.target.value);
          }}
        />
        <Button
          disabled={
            busy ||
            pending ||
            !encode(now, kind) ||
            (!!old && (!encode(old, kind) || BigInt(old) === BigInt(now || 0)))
          }
          onClick={search}
        >
          <ScanSearch size={16} />
          {old
            ? L("Choisir la copie", "Choose copy")
            : L("Localiser", "Locate")}
        </Button>
      </div>
      <small>
        {L("Plage de saisie", "Input range")} · 0 – {String(limits[kind])}
      </small>
      {result && (
        <>
          <strong>
            {result.count} {L("position(s)", "match(es)")} ·{" "}
            {result.paired ? L("Deux fichiers", "Two files") : doc.file}
          </strong>
          <div className="grid gap-1 overflow-auto max-h-56">
            {result.hits.map((h) => (
              <code className="whitespace-nowrap text-xs" key={h.pos}>
                0x{hex(h.pos)}　
                {h.context.map((v, i) =>
                  i + h.start >= h.pos &&
                  i + h.start < h.pos + result.bytes.length ? (
                    <strong className="text-accent-soft" key={i}>
                      {hex(v)}{" "}
                    </strong>
                  ) : (
                    hex(v) + " "
                  ),
                )}
              </code>
            ))}
          </div>
          {!unique ? (
            <p className="notice">
              {L(
                "Une position unique est requise. Vérifiez le codage ou comparez avec une autre copie. Douze résultats affichés au maximum.",
                "A single position is required. Check the encoding or compare with another copy. Up to twelve results shown.",
              )}
            </p>
          ) : overlap ? (
            <p>{L("Modification déjà en attente", "Edit already pending")}</p>
          ) : (
            <>
              <div className="bar">
                <strong>
                  {field} · {now} →
                </strong>
                <input
                  className="field-input max-w-56"
                  inputMode="numeric"
                  placeholder={L("Nouvelle valeur", "New value")}
                  value={next}
                  onChange={(e) => {
                    replace(e.target.value);
                    confirm(false);
                  }}
                />
                <code>{bytes?.map(hex).join(" ")}</code>
              </div>
              <label className="text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => confirm(e.target.checked)}
                />{" "}
                {L(
                  "J’ai vérifié cette position. Une correspondance unique peut être fortuite. Utiliser une copie.",
                  "I checked this position. A unique match can be coincidental. Use a copy.",
                )}
              </label>
              {unique.pos >= 12 &&
                unique.context.length === 24 + result.bytes.length && (
                  <Button
                    disabled={!confirmed || busy || pending}
                    onClick={async () => {
                      wait(true);
                      try {
                        const sig = await signature(
                          unique.context,
                          result.bytes.length,
                        );
                        if (!sig)
                          throw Error(
                            L(
                              "Contexte trop répétitif",
                              "Context too repetitive",
                            ),
                          );
                        const { size } = await invoke<{ size: number }>(
                          "inspect",
                          {
                            revision: doc.revision,
                            view: "hex",
                            offset: unique.pos,
                          },
                        );
                        const key = await bindingKey(
                          scope,
                          fields.indexOf(field),
                        );
                        localStorage.setItem(
                          key,
                          JSON.stringify({
                            kind,
                            pos: unique.pos,
                            size,
                            signature: sig,
                          }),
                        );
                        refresh((n) => n + 1);
                        toast.success(
                          L(
                            "Repère enregistré sur ce PC",
                            "Mapping stored on this PC",
                          ),
                        );
                      } catch (e) {
                        toast.error(String(e));
                      } finally {
                        wait(false);
                      }
                    }}
                  >
                    {L("Mémoriser pour ce fichier", "Remember for this file")}
                  </Button>
                )}
              <Button
                variant="primary"
                disabled={
                  !confirmed ||
                  busy ||
                  !bytes ||
                  bytes.every((v, i) => v === result.bytes[i])
                }
                onClick={() => {
                  bytes?.forEach((v, i) =>
                    change(
                      {
                        pointer: "@byte/" + (unique.pos + i),
                        kind: "text",
                        locked: false,
                        value: hex(result.bytes[i]),
                      },
                      hex(v),
                    ),
                  );
                  reset();
                  toast.success(
                    L(
                      "Modification ajoutée à la revue",
                      "Edit staged for review",
                    ),
                  );
                }}
              >
                {L("Préparer la modification", "Stage edit")}
              </Button>
            </>
          )}
        </>
      )}
    </section>
  );
}

function OkamiSlots({
  doc,
  edits,
  busy,
  source,
  pick,
}: EditorProps & { source: number; pick: (i: number) => void }) {
  const [target, destination] = useState(2),
    [writing, wait] = useState(false);
  const slots = doc.okami!;
  const id = (i: number) => slots[i - 1].same ?? i;
  return (
    <section className="grid gap-4 rounded-2xl border border-current/10 p-4">
      <h3>Ōkami HD · {L("30 emplacements détectés", "30 slots detected")}</h3>
      <div className="grid grid-cols-5 gap-2 md:grid-cols-10">
        {slots.map((s) => (
          <button
            key={s.slot}
            className={
              source === s.slot
                ? "rounded-lg bg-blue-600 p-2 text-white"
                : "rounded-lg border border-current/10 p-2"
            }
            onClick={() => pick(s.slot)}
            aria-pressed={source === s.slot}
          >
            <b>{s.slot}</b>
            <small className="block">
              {s.zero ? "0 B*" : s.same ? "= " + s.same : "—"}
            </small>
          </button>
        ))}
      </div>
      <small>
        {L(
          "0 B* indique un bloc entièrement nul. = indique un bloc identique. Choisissez la source, puis la destination dans la nouvelle copie.",
          "0 B* marks a zero-filled record. = marks an identical record. Pick a source, then the destination in the new copy.",
        )}
      </small>
      <div className="bar">
        <strong>#{source} →</strong>
        <select
          aria-label={L("Destination", "Destination")}
          value={target}
          onChange={(e) => destination(+e.target.value)}
        >
          {slots.map((s) => (
            <option key={s.slot} value={s.slot}>
              #{s.slot}
            </option>
          ))}
        </select>
        <Button
          disabled={
            busy ||
            writing ||
            edits.size > 0 ||
            id(source) === id(target) ||
            slots[source - 1].zero
          }
          onClick={async () => {
            wait(true);
            try {
              if (
                await invoke<boolean>("copy_okami_slot", {
                  revision: doc.revision,
                  source,
                  target,
                })
              )
                toast.success(L("Copie vérifiée", "Copy verified"));
            } catch (e) {
              toast.error(String(e));
            } finally {
              wait(false);
            }
          }}
        >
          {L("Dupliquer dans un nouveau fichier", "Duplicate in a new file")}
        </Button>
      </div>
    </section>
  );
}

type Binding = { pos: number; size: number; signature: string; kind: Kind };
type Located = {
  key: string;
  index: number;
  label: string;
  hit?: { result: Results; kind: Kind; value: string };
};
async function digest(b: Uint8Array<ArrayBuffer>) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)))
    .map(hex)
    .join("");
}
async function bindingKey(scope: string, index: number) {
  return (
    "svu.anchor.v1." +
    (await digest(new TextEncoder().encode(scope + "#" + index)))
  );
}
async function signature(context: number[], width: number) {
  const sides = context.slice(0, 12).concat(context.slice(12 + width));
  if (sides.length !== 24 || new Set(sides).size < 5) return "";
  return digest(Uint8Array.from(sides));
}
function decode(b: number[], k: Kind) {
  const v = new DataView(Uint8Array.from(b).buffer);
  switch (k) {
    case "bcd":
      return b
        .slice()
        .reverse()
        .map(hex)
        .join("")
        .replace(/^0+(?=\d)/, "");
    case "f32":
      return String(v.getFloat32(0, true));
    case "u64":
      return String(v.getBigUint64(0, true));
    case "u32":
      return String(v.getUint32(0, true));
    case "u16":
      return String(v.getUint16(0, true));
    case "u8":
      return String(v.getUint8(0));
  }
}

type Label = { pos: number; label: string; digits: string };
type Delta = {
  count: number;
  changed: number;
  hits: { pos: number; before: string; now: string }[];
};
function Counters({
  doc,
  change,
  busy,
  edits,
  profile,
  slot,
  prefill,
}: EditorProps & {
  profile: string;
  slot: number | null;
  prefill: (width: number, value: string) => void;
}) {
  const [labels, show] = useState<Label[]>([]),
    [delta, compare] = useState<Delta>(),
    [width, size] = useState(4),
    [pending, wait] = useState(false),
    [error, report] = useState("");
  const [draft, update] = useState<Record<number, string>>({});
  const revision = doc.revision;
  const keys = (names[profile] ?? "money|gold|level|health|xp|score")
    .toLowerCase()
    .split("|");
  async function scan(reference: string | null, width: number) {
    return invoke<{ labels: Label[]; delta?: Delta } | null>("scan_profile", {
      revision,
      keys,
      width,
      reference,
      slot,
    });
  }
  const latest = doc.versions[0]?.key;
  useEffect(() => {
    let live = true;
    wait(true);
    compare(undefined);
    report("");
    (async () => {
      const info = await scan(null, width);
      if (!live || !info) return;
      show(info.labels);
      if (latest) {
        const diff = await scan(latest, width);
        if (live) compare(diff?.delta);
      }
    })()
      .catch((e) => {
        if (live) report(String(e));
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [revision, slot, profile, width, latest]);
  async function choose(ref: string) {
    wait(true);
    report("");
    compare(undefined);
    try {
      const info = await scan(ref, width);
      compare(info?.delta);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="grid gap-3 rounded-xl border p-4">
      <strong>
        {L("Compteurs détectés", "Detected counters")} · {labels.length}{" "}
        {slot && " · #" + slot}
      </strong>
      {labels.length > 0 && (
        <small>
          {L(
            "Vérifiez chaque libellé et conservez le nombre de chiffres.",
            "Verify each label and keep the original digit count.",
          )}
        </small>
      )}
      {labels.map(({ pos, digits, label }) => {
        const id = label + " · 0x" + hex(pos);
        const value = Array.from(digits, (c, i) =>
          String.fromCharCode(
            parseInt(
              edits.get("@byte/" + (pos + i))?.value ?? hex(c.charCodeAt(0)),
              16,
            ),
          ),
        ).join("");
        const next = draft[pos] ?? value;
        return (
          <div className="bar" key={pos}>
            <label>
              {id}{" "}
              <input
                aria-label={id}
                value={next}
                inputMode="numeric"
                onChange={(e) => update({ ...draft, [pos]: e.target.value })}
              />
            </label>
            <Button
              disabled={
                busy ||
                value === next ||
                next.length !== digits.length ||
                !/^[0-9]+$/.test(next) ||
                (/^0./.test(next) && !/^0./.test(digits))
              }
              onClick={() => {
                Array.from(digits, (c, i) =>
                  change(
                    {
                      pointer: "@byte/" + (pos + i),
                      value: hex(c.charCodeAt(0)),
                      kind: "text",
                      locked: false,
                    },
                    hex(next.charCodeAt(i)),
                  ),
                );
                update((d) => {
                  const copy = { ...d };
                  delete copy[pos];
                  return copy;
                });
              }}
            >
              {L("Ajouter aux changements", "Stage counter")}
            </Button>
          </div>
        );
      })}
      <div className="bar">
        <strong>{L("Variations isolées", "Isolated changes")}</strong>
        <select
          disabled={pending || busy}
          value={width}
          aria-label={L("Largeur", "Width")}
          onChange={(e) => size(Number(e.target.value))}
        >
          {[1, 2, 4, 8].map((w) => (
            <option key={w} value={w}>
              u{w * 8} LE
            </option>
          ))}
        </select>
        {latest && (
          <select
            disabled={pending || busy}
            aria-label={L("Comparer avec", "Compare with")}
            defaultValue=""
            onChange={(e) => {
              void choose(e.target.value);
              e.target.value = "";
            }}
          >
            <option value="" disabled>
              {L("Copies", "Backups")}
            </option>
            {doc.versions.map((v) => (
              <option key={v.key} value={v.key}>
                {v.name || v.key.split(/[\\/]/).pop()}
              </option>
            ))}
          </select>
        )}
        <Button disabled={pending || busy} onClick={() => choose("pick")}>
          {L("Comparer un fichier", "Compare a file")}
        </Button>
      </div>
      <small className="text-fg-muted">
        {pending
          ? L("Analyse…", "Scanning…")
          : error ||
            L(
              "Comparez deux copies après une seule action. Les différences sont des pistes à vérifier dans la vue hexadécimale.",
              "Compare two copies after one action. Verify any candidates in the hex view.",
            )}
      </small>
      {delta && (
        <>
          <small>
            {L("Octets modifiés", "Changed bytes")} · {delta.changed} ·{" "}
            {delta.hits.length}/{delta.count}
          </small>
          <div className="grid gap-2 max-h-52 overflow-auto sm:grid-cols-2">
            {delta.hits.map((h) => (
              <button
                type="button"
                disabled={busy}
                title={L(
                  "Rechercher cette valeur dans le fichier",
                  "Find this value in the file",
                )}
                onClick={() => prefill(width, h.now)}
                className="rounded-lg bg-panel hover:text-accent p-2 break-all font-mono"
                key={h.pos}
              >
                0x{hex(h.pos)} · {h.before} → {h.now}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
