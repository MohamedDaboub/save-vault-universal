import { useEffect, useState } from "react";
import { Award, Backpack, Sparkles, Coins, Heart, Undo2 } from "lucide-react";
import { api, type Field, type Result } from "@/lib/api";
import { L } from "@/lib/i18n";
import type { EditorProps } from "./Editor";

export function invalid(f: Field, v: string) {
  if (f.kind !== "number") return false;
  if (!v.trim() || !Number.isFinite(Number(v))) return true;
  if (!f.range) return false;
  const [min, max] = f.range;
  if ([min, max, v].every((x) => /^-?\d+$/.test(x)))
    return BigInt(v) < BigInt(min) || BigInt(v) > BigInt(max);
  return Number(v) < Number(min) || Number(v) > Number(max);
}
export function Guided({ doc, change, edits, busy }: EditorProps) {
  const groups = [
    { id: "progress", title: L("Progression", "Progress"), Icon: Award },
    { id: "inventory", title: L("Inventaire", "Inventory"), Icon: Backpack },
    { id: "skills", title: L("Compétences", "Skills"), Icon: Sparkles },
    { id: "stats", title: L("Statistiques", "Stats"), Icon: Heart },
    { id: "money", title: L("Monnaies", "Currency"), Icon: Coins },
    { id: "all", title: L("Autres champs", "All editable"), Icon: Sparkles },
  ];
  const [group, pick] = useState("progress"),
    [page, move] = useState(0),
    [result, set] = useState<Result>(),
    [error, fail] = useState("");
  useEffect(() => {
    let stale = false;
    set(undefined);
    fail("");
    api
      .fields(doc.revision, "", group === "all" ? "editable" : "quick-" + group, page, "")
      .then((r) => {
        if (!stale) set(r);
      })
      .catch((e) => {
        if (!stale) fail(String(e));
      });
    return () => {
      stale = true;
    };
  }, [group, page, doc.revision]);
  return (
    <section className="guided">
      <div className="bar">
        {groups.map(({ id, title, Icon }) => (
          <button
            type="button"
            key={id}
            aria-pressed={group === id}
            onClick={() => {
              pick(id);
              move(0);
            }}
          >
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
      <p className="text-sm text-fg-muted">
        {L(
          "Groupes suggérés selon le nom des champs. Vérifiez le chemin et les limites avant de confirmer.",
          "Groups are suggested from field names. Check paths and known limits before confirming.",
        )}
      </p>
      {error ||
        (!result ? (
          "…"
        ) : !result.total ? (
          <p className="notice">
            {L(
              "Aucun champ reconnu dans ce groupe. Essayez Autres champs.",
              "No matching fields. Try All editable.",
            )}
          </p>
        ) : (
          <>
            <div className="spider-grid">
              {result.rows.map((f) => {
                const v = edits.get(f.pointer)?.value ?? f.value;
                const props = {
                  "aria-label": f.pointer,
                  disabled: busy || f.locked,
                  value: v,
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
                    change(f, e.target.value),
                };
                return (
                  <article key={f.pointer} className="min-w-0">
                    <strong className="block truncate">{f.pointer.split("/").pop()}</strong>
                    <small className="block truncate" title={f.pointer}>
                      {f.pointer}
                    </small>
                    <div className="flex items-center gap-2 my-2">
                      {f.kind === "bool" ? (
                        <input
                          type="checkbox"
                          aria-label={f.pointer}
                          disabled={busy}
                          checked={v === "true"}
                          onChange={(e) => change(f, String(e.target.checked))}
                        />
                      ) : f.choices?.includes(v) ? (
                        <select {...props}>
                          {f.choices.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className="field-input w-full min-w-0"
                          aria-invalid={invalid(f, v)}
                          {...props}
                        />
                      )}
                      <button
                        type="button"
                        className="icon"
                        aria-label={L("Rétablir ", "Reset ") + f.pointer}
                        disabled={busy || !edits.has(f.pointer)}
                        onClick={() => change(f, f.value)}
                      >
                        <Undo2 size={15} />
                      </button>
                    </div>
                    <small className="block truncate">
                      {L("Origine", "Original")} · {f.value}
                      {f.range && "  |  " + f.range.join(" – ")}
                    </small>
                    {invalid(f, v) && <span role="alert">{L("Valeur invalide", "Invalid value")}</span>}
                  </article>
                );
              })}
            </div>
            {result.total > 60 && (
              <div className="bar">
                <button disabled={!page} onClick={() => move(page - 1)}>
                  ←
                </button>
                {page + 1} / {Math.ceil(result.total / 60)}
                <button disabled={(page + 1) * 60 >= result.total} onClick={() => move(page + 1)}>
                  →
                </button>
              </div>
            )}
          </>
        ))}
    </section>
  );
}
