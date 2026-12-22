import { useState } from "react";
import { ShieldCheck, FlaskConical } from "lucide-react";
import { L } from "@/lib/i18n";
import { type Doc } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
type Entry = {
  id: string;
  game: string;
  result: "verified" | "loaded" | "failed";
  build?: string;
  store?: string;
};
const key = "svu.validation.2";
function records(): Entry[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
function put(row: Entry) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify([row, ...records().filter((x) => x.id !== row.id)].slice(0, 200)),
    );
  } catch {}
}
export async function verified(action: Promise<Doc>) {
  const doc = await action;
  if (doc.fingerprint) put({ id: doc.fingerprint, game: doc.game || doc.format, result: "verified" });
  return doc;
}
export function History({ game }: { game: string }) {
  const rows = records().filter((r) => r.game === game);
  const ok = rows.find((x) => x.result === "loaded");
  return (
    <p className="text-sm">
      {ok
        ? L("Chargement confirmé par vous", "Load confirmed by you") + " · " + ok.store + " · " + ok.build
        : rows.length
          ? L("Réécriture vérifiée localement", "Locally verified rewrite")
          : L("Aucun chargement confirmé sur ce PC", "No load confirmed on this PC")}
      {rows.some((r) => r.result === "failed") &&
        " · " + L("Échec signalé sur au moins un fichier", "At least one failed load reported")}
    </p>
  );
}
export function FileValidation({ doc, dirty }: { doc: Doc; dirty: boolean }) {
  const [row, set] = useState(() => records().find((x) => x.id === doc.fingerprint));
  const [open, show] = useState(false),
    [build, version] = useState(row?.build || ""),
    [store, platform] = useState(row?.store || "Steam");
  if (
    !doc.fingerprint ||
    (!row && !doc.spider && !doc.format.includes("DAT1") && !doc.format.includes("Northlight"))
  )
    return null;
  function report(result: Entry["result"]) {
    if (!row) return;
    const next = { ...row, result, store, build: build.trim() };
    put(next);
    set(next);
    show(false);
  }
  return (
    <div className="validation-row">
      {row ? <ShieldCheck size={16} /> : <FlaskConical size={16} />}
      {!row
        ? L("Format reconnu · chargement à vérifier", "Format recognized · load unconfirmed")
        : row.result === "loaded"
          ? L("Chargement confirmé par vous", "Load confirmed by you") + " · " + row.store + " · " + row.build
          : row.result === "failed"
            ? L("Échec en jeu signalé · restaurez une copie", "Failed load reported · restore a backup")
            : L(
                "Réécriture vérifiée · chargement en jeu à confirmer",
                "Rewrite verified · in-game load unconfirmed",
              )}
      {row && !dirty && <button onClick={() => show(true)}>{L("Résultat en jeu", "In-game result")}</button>}
      {open && (
        <Dialog open title={L("Test de chargement", "Load test")} onOpenChange={show}>
          <div className="space-y-4 text-sm">
            <strong>{doc.file}</strong>
            <p>
              {L(
                "Testez cette copie dans le jeu, puis indiquez le résultat. Cette note reste sur votre PC et concerne uniquement cette version du fichier.",
                "Load this copy in the game and record the result. This local note only applies to this file version.",
              )}
            </p>
            <label className="block">
              {L("Plateforme", "Platform")}
              <select className="ml-3" value={store} onChange={(e) => platform(e.target.value)}>
                {["Steam", "Epic", "GOG", "Xbox", L("Autre", "Other")].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <input
              className="field-input w-full"
              aria-label={L("Version du jeu", "Game version")}
              placeholder={L("Version du jeu", "Game version")}
              maxLength={70}
              value={build}
              onChange={(e) => version(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button disabled={!build.trim()} variant="primary" onClick={() => report("loaded")}>
                {L("Chargement réussi", "Loaded successfully")}
              </Button>
              <Button disabled={!build.trim()} onClick={() => report("failed")}>
                {L("Échec", "Failed")}
              </Button>
              <Button variant="ghost" onClick={() => report("verified")}>
                {L("Effacer le résultat", "Clear result")}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
