import { cacheArt, savedArt } from "./artCache";
import { useRef, useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { mediaUrl } from "./api";
import { useApp } from "./store";
import ids from "@/lib/steam.json";
const steam: Record<string, number> = {
  ...ids,
  "The Witcher 3": 292030,
  "Terraria (characters)": 105600,
  "Terraria (worlds)": 105600,
  "Skyrim (Special / Anniversary Edition)": 489830,
  "Sekiro: Shadows Die Twice": 814380,
};

const requests = new Map<string, Promise<string | null>>();
let active = 0;
const waiting: Array<() => void> = [];
function lookup(name: string, provider: string) {
  const key = "svu.art.3." + provider + "." + name;
  if (requests.has(key)) return requests.get(key)!;
  const promise = (async () => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved && Date.now() < saved.until) return saved.url as string | null;
    } catch {}
    if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
      const url = await invoke<string | null>("store_cover", {
        name,
        gog: provider === "gog",
        epic: provider === "epic",
        key: provider === "epic" ? sessionStorage.getItem("egdata") : null,
      });
      if (provider === "epic" && !url) return null;
      try {
        localStorage.setItem(key, JSON.stringify({ url, until: Date.now() + (url ? 604800000 : 1800000) }));
      } catch {}
      return url;
    } catch {
      return null;
    } finally {
      active--;
      waiting.shift()?.();
    }
  })();
  requests.set(key, promise);
  void promise.finally(() => requests.delete(key));
  return promise;
}
export function useCover(
  name: string,
  steamAppId?: number | null,
  customPath?: string | null,
  allowSearch = true,
  epic = false,
  lazy = false,
) {
  const { settings } = useApp();
  const id = settings.steamIds[name] ?? steam[name] ?? steamAppId;
  const container = useRef<HTMLDivElement>(null);
  const [visible, show] = useState(!lazy);
  useEffect(() => {
    if (visible || !container.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          show(true);
          io.disconnect();
        }
      },
      { rootMargin: "450px" },
    );
    io.observe(container.current);
    return () => io.disconnect();
  }, [visible]);
  // Respect store-specific titles that differ from Universal's display name.
  const enabled = visible && settings.steamCoversEnabled;
  const custom = customPath || settings.customCovers["catalog-" + name];
  const identity = JSON.stringify([name, id, enabled, custom, allowSearch, epic]);
  const [failed, reject] = useState<string[]>([]);
  const [remote, set] = useState<string[]>([]);
  const [done, step] = useState(0);
  useEffect(() => {
    display(undefined);
    mark("");
    reject([]);
    set([]);
    step(0);
  }, [identity]);
  const urls = [
    ...(custom ? [mediaUrl(custom)] : []),
    ...(enabled && epic ? remote : []),
    ...(enabled && id && (!epic || done > 0 || !allowSearch || !isTauri())
      ? [
          "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/" + id + "/header.jpg",
          "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/" + id + "/capsule_616x353.jpg",
          "https://cdn.akamai.steamstatic.com/steam/apps/" + id + "/header.jpg",
          "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/" + id + "/header.jpg",
        ]
      : []),
    ...(enabled && !epic ? remote : []),
  ];
  const key = JSON.stringify([name, id ?? null, epic]);
  const [ready, mark] = useState("");
  const [image, display] = useState<{ identity: string; src: string }>();
  const candidate = urls.find((u) => !failed.includes(u));
  const local = candidate && !candidate.startsWith("https://") ? candidate : undefined;
  useEffect(() => {
    if (!enabled || local) return;
    let stale = false;
    let object = "";
    void savedArt(key).then((b) => {
      if (stale) return;
      if (b) {
        object = URL.createObjectURL(b);
        display({ identity, src: object });
      } else mark(identity);
    });
    return () => {
      stale = true;
      if (object) URL.revokeObjectURL(object);
    };
  }, [identity, key, enabled, local]);
  useEffect(() => {
    if (ready !== identity || !enabled || !candidate || local) return;
    let stale = false,
      object = "";
    void cacheArt(key, candidate).then((b) => {
      if (!stale) {
        object = b ? URL.createObjectURL(b) : "";
        display({ identity, src: object || candidate });
      }
    });
    return () => {
      stale = true;
      if (object) URL.revokeObjectURL(object);
    };
  }, [candidate, key, identity, ready, enabled, local]);
  const src = local || (identity === image?.identity ? image.src : undefined);
  useEffect(() => {
    if (
      ready !== identity ||
      candidate ||
      !isTauri() ||
      src ||
      !enabled ||
      !allowSearch ||
      done >= 3 ||
      !name.trim()
    )
      return;
    let stale = false;
    const timer = setTimeout(
      () =>
        lookup(
          name.replace(/\s*\((?:characters|worlds|GBA.*|N64.*|PS[0-9].*)\)$/i, "").trim(),
          (epic ? ["epic", "steam", "gog"] : ["steam", "gog", "epic"])[done],
        ).then((url) => {
          if (stale) return;
          if (url) set((prev) => [...prev, url]);
          step(done + 1);
        }),
      150,
    );
    return () => {
      clearTimeout(timer);
      stale = true;
    };
  }, [identity, name, enabled, allowSearch, src, done, ready, candidate]);
  return {
    src,
    container,
    onError: () => {
      display(undefined);
      if (candidate) reject((old) => (old.includes(candidate) ? old : [...old, candidate]));
    },
  };
}
export function useSteamCoverUrls(name: string, steamAppId?: number | null, _engine?: string) {
  return { coverUrl: useCover(name, steamAppId, null, false).src };
}
