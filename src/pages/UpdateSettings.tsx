/// <reference types="vite/client" />
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { L } from "@/lib/i18n";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useEffect } from "react";
import { isTauri } from "@tauri-apps/api/core";
export function useStartupUpdate(open: () => void) {
  useEffect(() => {
    const repo =
      localStorage.getItem("svu.repo") || import.meta.env.VITE_UPDATE_REPO;
    if (!isTauri() || !repo || localStorage.getItem("svu.autoUpdate") === "off")
      return;
    let stale = false;
    const timer = setTimeout(
      () =>
        void invoke<string | null>("check_update", { repo, install: null })
          .then((version) => {
            if (version && !stale)
              toast.info(
                "SaveVault " +
                  version +
                  " · " +
                  L("Mise à jour disponible", "Update available"),
                {
                  duration: 15000,
                  action: { label: L("Voir", "Review"), onClick: open },
                },
              );
          })
          .catch(() => {}),
      2500,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, []);
}
export function UpdateSettings({
  unsaved,
  lock,
}: {
  unsaved: boolean;
  lock: (v: boolean) => void;
}) {
  const [repo, change] = useState(
    localStorage.getItem("svu.repo") || import.meta.env.VITE_UPDATE_REPO || "",
  );
  const [version, set] = useState(""),
    [status, info] = useState(""),
    [busy, start] = useState(false);
  async function check() {
    const install = version || null;
    start(true);
    if (install) lock(true);
    info(
      install
        ? L(
            "Téléchargement et vérification de la signature…",
            "Downloading and verifying signature…",
          )
        : L("Vérification…", "Checking…"),
    );
    try {
      const next = await invoke<string | null>("check_update", {
        repo: repo.trim(),
        install,
      });
      localStorage.setItem("svu.repo", repo.trim());
      set(next || "");
      info(
        next
          ? L("Version disponible · ", "Available version · ") + next
          : L("Application à jour", "Up to date"),
      );
    } catch (e) {
      set("");
      info(String(e));
    } finally {
      start(false);
      if (install) lock(false);
    }
  }
  return (
    <>
      {busy && version && (
        <Dialog
          open
          title={L("Installation", "Installing")}
          onOpenChange={() => {}}
        >
          <p>{status}</p>
        </Dialog>
      )}
      <h2>{L("Mises à jour signées", "Signed updates")}</h2>
      <div className="space-y-3">
        <label className="block text-sm">
          {L("Dépôt GitHub des versions", "GitHub release repository")}
          <input
            className="field-input w-full mt-2"
            placeholder="owner/repository"
            disabled={busy}
            value={repo}
            onChange={(e) => {
              change(e.target.value);
              set("");
              info("");
            }}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            defaultChecked={localStorage.getItem("svu.autoUpdate") !== "off"}
            onChange={(e) =>
              localStorage.setItem(
                "svu.autoUpdate",
                e.target.checked ? "on" : "off",
              )
            }
          />
          {L(
            "Vérifier au démarrage après configuration du dépôt",
            "Check at startup once the repository is configured",
          )}
        </label>
        <p role="status" className="text-sm break-all">
          {status}
        </p>
        {version && (
          <p>
            {unsaved
              ? L(
                  "Enregistrez tous les onglets avant de continuer.",
                  "Save all tabs first.",
                )
              : L(
                  "L’application se fermera pour lancer l’installeur Windows.",
                  "The app will close to launch Windows setup.",
                )}
          </p>
        )}
        <Button
          onClick={check}
          disabled={!repo.trim() || busy || (!!version && unsaved)}
        >
          {version ? <Download size={16} /> : <RefreshCw size={16} />}
          {version
            ? L("Installer la mise à jour", "Install update")
            : L("Vérifier les mises à jour", "Check for updates")}
        </Button>
      </div>
    </>
  );
}
