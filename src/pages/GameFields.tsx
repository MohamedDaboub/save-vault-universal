import { useEffect, useState } from "react";
import { api, type Result } from "@/lib/api";
import { L } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Search, Undo2 } from "lucide-react";
import { invalid } from "./Guided";
import { identify } from "./BinaryProfiles";
import type { EditorProps } from "./Editor";
import { toast } from "sonner";

// Only exact normalized leaf names. The original path is always visible.
const names: Record<string, string> = {
  "Assassin’s Creed":
    "money|drachmae|florins|livres|silver|exp|xp|experience|skillpoints|abilitypoints|level",
  "Avatar · Frontiers of Pandora":
    "skillpoints|spareparts|clanfavor|ammunition|ammo|arrows|health",
  "Dead Rising 3":
    "pp|prestigepoints|attributePoints|level|playerlevel|kills|zombieskilled",
  "Deus Ex · Human Revolution":
    "credits|praxis|praxispoints|xp|experience|energy",
  "DOOM Eternal":
    "level|playerlevel|xp|experience|sentinelbatteries|weaponpoints|praetorsuitpoints",
  "Far Cry": "money|cash|pesos|rupees|ammo|skillpoints|health|xp|experience",
  "Koei Tecmo":
    "amrita|gold|level|playerlevel|quantity|genuineqi|copper|gil|anima|health",
  "LEGO Harry Potter Collection": "studs|goldbricks|redbricks|coins",
  "LEGO Worlds": "studs|goldbricks|rank|bricks|coins",
  "Ōkami HD": "yen|praise|demonfangs|ink|solarenergy",
  "Remnant 2":
    "scrap|traitpoints|lumenitecrystals|quantity|level|powerlevel|archetypelevel",
};
export function GameFields({ doc, edits, change, busy, commit }: EditorProps) {
  const title = identify(doc);
  const hp = doc.layout?.startsWith("LEGO Harry Potter Collection save");
  const remnant = doc.layout === "Remnant 2 · FName";
  const [tab, select] = useState("main"),
    [query, search] = useState(""),
    [page, move] = useState(0),
    [result, set] = useState<Result>();
  const section = hp ? (tab === "main" ? "/Collection/" : "/Characters/") : "";
  const filter =
    hp || tab === "all" || remnant
      ? "all"
      : "resource|" +
        (
          names[title] ?? "money|gold|gil|level|xp|hp|mp|health|quantity"
        ).toLowerCase();
  useEffect(() => {
    let stale = false;
    set(undefined);
    const id = setTimeout(
      () =>
        api
          .fields(doc.revision, query, filter, page, section)
          .then((r) => {
            if (!stale) set(r);
          })
          .catch((e) => {
            if (!stale) toast.error(String(e));
          }),
      query ? 130 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(id);
    };
  }, [doc.revision, query, filter, page, section]);
  const tabs = hp
    ? [
        ["main", L("Collection", "Collection")],
        ...(doc.layout?.endsWith("5–7")
          ? [["people", L("Personnages", "Characters")]]
          : []),
      ]
    : remnant
      ? [["main", "FName"]]
      : [
          ["main", L("Ressources", "Resources")],
          ["all", L("Tous les champs", "All fields")],
        ];
  const pages = Math.ceil((result?.total ?? 0) / 60);
  return (
    <section className="grid gap-4">
      <div
        className="spider-banner"
        style={{
          background: hp
            ? "linear-gradient(120deg,#162641,#433219)"
            : "linear-gradient(120deg,#122238,#204c6e)",
        }}
      >
        <div>
          <small>
            {L("Champs détectés", "Detected fields")} · {result?.total ?? "…"}
          </small>
          <h2>{hp || remnant ? doc.layout : title}</h2>
          <p>
            {hp
              ? L(
                  "Les déblocages ajoutent les points correspondants. La liste externe des parties est inchangée.",
                  "Unlocks add the corresponding points. The separate save list is unchanged.",
                )
              : remnant
                ? L(
                    "Propriétés lues dans la table des noms. Chaque adresse distingue les doublons.",
                    "Properties resolved from the name table. Addresses distinguish repeated names.",
                  )
                : L(
                    "Champs identifiés par leur nom dans les données décodées. Vérifiez le chemin complet.",
                    "Fields matched by name in decoded data. Check the full path.",
                  )}
          </p>
        </div>
        <Button
          variant="primary"
          disabled={busy || !edits.size}
          onClick={commit}
        >
          {L("Enregistrer", "Save")} ({edits.size})
        </Button>
      </div>
      <div className="bar">
        <div className="sections">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                select(k);
                move(0);
                search("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={16} />
          <input
            placeholder={L("Rechercher…", "Search…")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              move(0);
            }}
          />
        </label>
        {pages > 1 && (
          <>
            <Button disabled={!page} onClick={() => move(page - 1)}>
              ←
            </Button>
            {page + 1} / {pages}
            <Button disabled={page + 1 >= pages} onClick={() => move(page + 1)}>
              →
            </Button>
          </>
        )}
      </div>
      {result?.total === 0 && (
        <p className="notice">
          {L(
            "Aucune correspondance. Consultez les champs du fichier.",
            "No match. Check the file’s fields.",
          )}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {result?.rows.map((f) => {
          const edit = edits.get(f.pointer),
            v = edit?.value ?? f.value;
          const key = f.pointer.split("/").pop() || f.pointer;
          const label =
            hp && key === "Studs"
              ? L("Pièces LEGO", "Studs")
              : hp && key === "Gold bricks"
                ? L("Briques dorées", "Gold bricks")
                : key;
          return (
            <article
              className="grid content-start gap-2 rounded-xl border border-current/10 bg-current/[.025] p-4 min-w-0"
              key={f.pointer}
            >
              <strong className="break-all">{label}</strong>
              <small className="truncate text-fg-muted" title={f.pointer}>
                {f.pointer}
              </small>
              <div className="flex items-center gap-2">
                {f.kind === "bool" ? (
                  <Button
                    disabled={busy || f.locked}
                    onClick={() => change(f, v === "true" ? "false" : "true")}
                  >
                    {tab === "people"
                      ? v === "true"
                        ? L("Débloqué", "Unlocked")
                        : L("Débloquer", "Unlock")
                      : v === "true"
                        ? L("Activé", "Enabled")
                        : L("Désactivé", "Disabled")}
                  </Button>
                ) : (
                  <input
                    className="field-input min-w-0"
                    aria-label={f.pointer}
                    disabled={busy || f.locked || f.kind !== "number"}
                    aria-invalid={invalid(f, v)}
                    value={v}
                    onChange={(e) => change(f, e.target.value)}
                  />
                )}
                {edit && (
                  <Button
                    size="icon"
                    aria-label={L("Annuler", "Undo")}
                    onClick={() => change(f, f.value)}
                  >
                    <Undo2 size={16} />
                  </Button>
                )}
              </div>
              {f.range && <small> {f.range.join(" – ")}</small>}
              {edit && (
                <small className="text-accent-soft">
                  {f.value} → {v}
                </small>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
