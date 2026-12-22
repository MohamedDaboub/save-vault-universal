import { useEffect, useRef, useState } from "react";
import { useApp } from "@/vault/store";
import { L, useI18n } from "@/lib/i18n";
import { useTheme, PALETTES } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { clearArt, countArt } from "@/vault/artCache";
import { toast } from "sonner";
export function PortablePreferences({
  favorites,
  restore,
}: {
  favorites: string[];
  restore: (names: string[]) => void;
}) {
  const { settings, updateSettings } = useApp();
  const { accent, mode, setAccent, setMode } = useTheme();
  const { lang, setLang } = useI18n();
  const [count, set] = useState<number>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void countArt()
      .then(set)
      .catch(() => {});
  }, []);
  function download() {
    const { steamIds, showRecent, showPaths, steamCoversEnabled } = settings;
    const data = {
      schema: "SaveVault/1",
      lang,
      accent,
      mode,
      steamIds,
      showRecent,
      showPaths,
      steamCoversEnabled,
      favorites,
      perPage: localStorage.getItem("svu.perPage") || "40",
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    link.download = "SaveVault-preferences.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function upload(file: File) {
    try {
      if (file.size > 1000000) throw Error();
      const v = JSON.parse(await file.text());
      if (
        v.schema !== "SaveVault/1" ||
        !["en", "fr"].includes(v.lang) ||
        !["light", "dark", "system"].includes(v.mode) ||
        !PALETTES.some((p) => p.id === v.accent) ||
        !["0", "20", "40"].includes(v.perPage) ||
        ![v.showRecent, v.showPaths, v.steamCoversEnabled].every((x) => typeof x === "boolean") ||
        !Array.isArray(v.favorites) ||
        !v.favorites.every((x: unknown) => typeof x === "string" && x.length <= 300) ||
        typeof v.steamIds !== "object" ||
        Array.isArray(v.steamIds) ||
        Object.entries(v.steamIds).some(
          ([k, id]) =>
            k.length > 300 || typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > 4294967295,
        )
      )
        throw Error();
      localStorage.setItem("svu.perPage", v.perPage);
      setMode(v.mode);
      setAccent(v.accent);
      setLang(v.lang);
      restore([...new Set<string>(v.favorites)]);
      updateSettings({
        steamIds: v.steamIds,
        showRecent: v.showRecent,
        showPaths: v.showPaths,
        steamCoversEnabled: v.steamCoversEnabled,
      });
      toast.success(L("Préférences importées", "Preferences imported"));
    } catch {
      toast.error(L("Fichier de préférences invalide", "Invalid preferences file"));
    }
  }
  return (
    <>
      <h2>{L("Jaquettes hors ligne", "Offline covers")}</h2>
      <div className="review">
        <span>
          {L("Images en cache", "Cached images")} · {count ?? "…"}
        </span>
        <Button
          disabled={!count}
          onClick={() =>
            void clearArt()
              .then(() => set(0))
              .catch(() => toast.error(L("Cache indisponible", "Cache unavailable")))
          }
        >
          {L("Vider le cache", "Clear cache")}
        </Button>
      </div>
      <h2>{L("Transférer les préférences", "Transfer preferences")}</h2>
      <p className="text-sm text-fg-muted">
        {L(
          "L’import remplace le thème, la langue, les favoris du catalogue, les associations Steam et les options d’affichage. Les chemins et sauvegardes restent sur ce PC.",
          "Import replaces your theme, language, catalog favorites, Steam mappings and display options. Paths and saves stay on this PC.",
        )}
      </p>
      <div className="bar">
        <Button onClick={download}>{L("Exporter les préférences", "Export preferences")}</Button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
        <Button onClick={() => input.current?.click()}>
          {L("Importer les préférences", "Import preferences")}
        </Button>
      </div>
    </>
  );
}
