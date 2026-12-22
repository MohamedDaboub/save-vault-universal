import { useState } from "react";
import {
  Award,
  Zap,
  Medal,
  Coins,
  Save,
  RotateCcw,
  Search,
} from "lucide-react";
import type { EditorProps } from "./Editor";
import type { Field } from "@/lib/api";
import { L } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
export function SpiderEditor({
  doc,
  change,
  edits,
  commit,
  busy,
  comparisons = [],
}: EditorProps) {
  const { fields, completion } = doc.spider!;
  const [query, filter] = useState("");
  const [names, label] = useState<Record<string, string>>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("svu.inventory.labels") || "{}") || {}
      );
    } catch {
      return {};
    }
  });
  const find = (path: string) => fields.find((f) => f.pointer === path);
  const value = (field: Field) =>
    edits.get(field.pointer)?.value ?? field.value;
  const metrics = [
    {
      title: L("Niveau", "Level"),
      icon: Award,
      field: find("/PlayerSave/PlayerLevel"),
      min: 1,
      max: 50,
    },
    {
      title: L("Expérience", "Experience"),
      icon: Zap,
      field: find("/Progression/Experience"),
      min: 0,
      max: 4294967295,
    },
    {
      title: L("Points de compétence", "Skill points"),
      icon: Medal,
      field: find("/Progression/SkillPoints"),
      min: 0,
      max: 4294967295,
    },
  ];
  const stacks = fields.filter((f) =>
    f.pointer.startsWith("/InventoryStacks/"),
  );
  const tokens = [
    L("Sac à dos", "Backpack"),
    L("Base", "Base"),
    L("Crime", "Crime"),
    L("Défi", "Challenge"),
    L("Monument", "Landmark"),
    L("Recherche", "Research"),
  ];
  const [source, compare] = useState(""),
    [changed, onlyChanged] = useState(false);
  const other = comparisons.find((d) => d.path === source);
  const previous = new Map(
    other?.spider?.fields.map((f) => [f.pointer, Number(f.value)]),
  );
  const delta = (f: Field) =>
    previous.has(f.pointer)
      ? Number(f.value) - previous.get(f.pointer)!
      : undefined;
  function difference(f: Field) {
    if (!other) return null;
    const n = delta(f);
    return (
      <small className="stack-delta">
        {n === undefined
          ? L("Absente de la référence", "Not in reference")
          : L("Référence", "Reference") +
            " · " +
            previous.get(f.pointer) +
            " (" +
            (n > 0 ? "+" : "") +
            n +
            ")"}
      </small>
    );
  }
  const skills = fields.filter((f) => f.pointer.startsWith("/SkillFlags/"));
  const [amount, measure] = useState("");
  const [token, identify] = useState(0);
  const [byDelta, mode] = useState(false);
  const usingDelta = !!other && byDelta;
  const candidates =
    amount !== "" && Number.isSafeInteger(Number(amount))
      ? stacks.filter(
          (f) =>
            (usingDelta ? delta(f) : Number(f.value)) === Number(amount) &&
            (!usingDelta || Number(amount) !== 0),
        )
      : [];
  function rename(pointer: string, name: string) {
    const next = { ...names, [pointer]: name };
    label(next);
    localStorage.setItem("svu.inventory.labels", JSON.stringify(next));
  }
  const list = stacks.filter(
    (f) =>
      (!other || !changed || delta(f) !== 0) &&
      [f.value, f.pointer, names[f.pointer]]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function control(f: Field, title: string, min = 0, max = 4294967295) {
    const x = value(f);
    return (
      <div className="spider-number">
        <input
          aria-label={title}
          type="number"
          step={1}
          min={min}
          max={max}
          required
          value={x}
          onChange={(e) => change({...f,range:[String(min),String(max)]}, e.target.value)}
        />
        <button
          type="button"
          disabled={!edits.has(f.pointer)}
          onClick={() => change(f, f.value)}
          title={L("Rétablir", "Reset") + " · " + f.value}
        >
          <RotateCcw size={15} />
        </button>
      </div>
    );
  }
  return (
    <form
      className="spider"
      onSubmit={(e) => {
        e.preventDefault();
        if (edits.size && !busy) commit();
      }}
    >
      <div className="spider-banner">
        <div>
          <small>INSOMNIAC · DAT1</small>
          <h2>{L("Progression de Peter", "Peter’s progress")}</h2>
          {completion != null && (
            <p>
              {L("Progression enregistrée", "Saved progress")} ·{" "}
              {(100 * completion).toFixed(1)} %
            </p>
          )}
        </div>
        <Button type="submit" variant="primary" disabled={!edits.size || busy}>
          <Save size={16} />
          {L("Vérifier", "Review")} ({edits.size})
        </Button>
      </div>
      <div className="spider-grid">
        {metrics.map(
          ({ title, field, icon: Icon, min, max }) =>
            field && (
              <article key={field.pointer}>
                <h3>
                  <Icon size={17} />
                  {title}
                </h3>
                {control(field, title, min, max)}
                {difference(field)}
                <small>
                  {L("Valeur du fichier", "Saved value")} · {field.value}
                </small>
              </article>
            ),
        )}
      </div>
      <p className="text-sm text-fg-muted">
        {L(
          "Champs expérimentaux. Niveau et expérience sont indépendants. Les points se dépensent dans l’arbre de compétences du jeu. Utilisez Enregistrer sous pour tester une copie.",
          "Experimental fields. Level and XP are independent. Spend points in the in-game skill tree. Use Save as to test a copy.",
        )}
      </p>
      {skills.length > 0 && (
        <details className="skill-block">
          <summary>
            {L("Compétences individuelles", "Individual skills")} ·{" "}
            {skills.filter((f) => value(f) === "true").length} / {skills.length}{" "}
            <small>DAT1 · {L("Expérimental", "Experimental")}</small>
          </summary>
          <p className="text-sm text-fg-muted">
            {L(
              "Indicateurs présumés de compétences. Les noms et les prérequis restent à confirmer en jeu. Les points ne sont pas déduits automatiquement.",
              "Possible skill flags. Names and prerequisites are unconfirmed in game. Points are not deducted automatically.",
            )}
          </p>
          <div className="skill-list">
            {skills.map((f) => (
              <label
                key={f.pointer}
                className={edits.has(f.pointer) ? "text-accent-soft" : ""}
              >
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={value(f) === "true"}
                  onChange={(e) => change(f, String(e.target.checked))}
                />
                {f.pointer.split("/").pop()}
                {edits.has(f.pointer) ? " *" : ""}
              </label>
            ))}
          </div>
        </details>
      )}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3>
          <Coins size={18} />
          {L("Jetons et inventaire", "Tokens and inventory")} · {stacks.length}
        </h3>
        <label className="search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => filter(e.target.value)}
            placeholder={L("Quantité, nom ou ID…", "Quantity, name or ID…")}
          />
        </label>
      </div>
      <p className="text-sm text-fg-muted">
        {L(
          "Les piles ne portent pas de nom. Comparez les quantités avec le jeu, puis nommez les jetons identifiés. Les noms restent sur ce PC. Plusieurs piles peuvent avoir la même quantité.",
          "Stacks have no names. Compare amounts in the game and label identified tokens. Labels stay on this PC. Multiple stacks may have the same amount.",
        )}
      </p>
      <div className="comparison-tools">
        {comparisons.length ? (
          <>
            <label>
              {L(
                "Comparer les valeurs enregistrées avec",
                "Compare saved values with",
              )}
              <select
                value={other?.path || ""}
                onChange={(e) => compare(e.target.value)}
              >
                <option value="">
                  {L("Choisir un onglet…", "Choose a tab…")}
                </option>
                {comparisons.map((d) => (
                  <option key={d.path} value={d.path} title={d.path}>
                    {d.file}
                  </option>
                ))}
              </select>
            </label>
            {other && (
              <label>
                <input
                  type="checkbox"
                  checked={changed}
                  onChange={(e) => onlyChanged(e.target.checked)}
                />
                {L("Piles différentes", "Changed stacks")}
              </label>
            )}
          </>
        ) : (
          L(
            "Ouvrez une deuxième partie de Remastered pour comparer les quantités avant et après un achat.",
            "Open a second Remastered save to compare amounts before and after a purchase.",
          )
        )}
      </div>
      <div className="comparison-tools">
        <label>
          {L("Identifier un jeton", "Identify token")}
          <select
            value={token}
            onChange={(e) => identify(Number(e.target.value))}
          >
            {tokens.map((t, i) => (
              <option key={i} value={i}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {other && (
          <label>
            <input
              type="checkbox"
              checked={usingDelta}
              onChange={(e) => {
                mode(e.target.checked);
                measure("");
              }}
            />
            {L("Par variation", "By change")}
          </label>
        )}
        <input
          className="field-input max-w-56"
          aria-label={L("Quantité observée", "Observed amount")}
          type="number"
          step={1}
          placeholder={
            usingDelta
              ? L("Écart signé", "Signed change")
              : L("Quantité en jeu", "In-game amount")
          }
          value={amount}
          onChange={(e) => measure(e.target.value)}
        />
        {amount !== "" &&
          (candidates.length === 1 ? (
            <Button
              type="button"
              onClick={() => {
                rename(candidates[0].pointer, tokens[token]);
                measure("");
                filter(tokens[token]);
                onlyChanged(false);
              }}
            >
              {L("Associer", "Assign")} · {candidates[0].pointer.slice(-8)}
            </Button>
          ) : (
            <span role="status">
              {candidates.length}{" "}
              {L(
                "correspondances · association suspendue",
                "matches · assignment paused",
              )}
            </span>
          ))}
      </div>
      <datalist id="token-names">
        {tokens.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <div className="spider-grid">
        {list.map((f) => {
          const id = f.pointer.split("/").pop()!;
          return (
            <article key={id}>
              <input
                className="stack-name"
                list="token-names"
                maxLength={54}
                value={names[f.pointer] || ""}
                aria-label={L("Nom", "Name") + " " + id}
                placeholder={L("Nommer cette pile…", "Name this stack…")}
                onChange={(e) => {
                  rename(f.pointer, e.target.value);
                }}
              />
              {control(f, names[f.pointer] || id)}
              {difference(f)}
              <small title={id}>
                {id.slice(0, 8)} · {L("Origine", "Original")} {f.value}
              </small>
            </article>
          );
        })}
      </div>
      {!list.length && (
        <p>{L("Aucune pile correspondante", "No matching stacks")}</p>
      )}
    </form>
  );
}
