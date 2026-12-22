// Cache image bytes by game, so offline startup never depends on store search.
let database: Promise<IDBDatabase> | undefined;
function db() {
  return (database ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("savevault-art", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("images");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function store(mode: IDBTransactionMode = "readonly") {
  return (await db()).transaction("images", mode).objectStore("images");
}
function result<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const memory = new Map<string, Blob>();
function keep(key: string, b: Blob) {
  memory.set(key, b);
  if (memory.size > 64) memory.delete(memory.keys().next().value!);
  return b;
}
export async function savedArt(key: string) {
  try {
    const b = memory.get(key) ?? (await result<Blob | undefined>((await store()).get(key)));
    return b ? keep(key, b) : null;
  } catch {
    return null;
  }
}
const jobs = new Map<string, Promise<Blob | null>>();
let active = 0,
  epoch = 0;
const queue: Array<() => void> = [];
export function cacheArt(key: string, url: string) {
  const id = JSON.stringify([key, url]);
  const running = jobs.get(id);
  if (running) return running;
  const generation = epoch;
  const job = (async () => {
    if (active >= 5) await new Promise<void>((r) => queue.push(r));
    active++;
    try {
      if (epoch !== generation) return null;
      const response = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok || Number(response.headers.get("content-length")) > 4000000) return null;
      const b = await response.blob();
      if (!b.size || b.size > 4000000 || !/^image\/(jpeg|png|webp|avif)$/i.test(b.type)) return null;
      const image = await createImageBitmap(b);
      image.close();
      if (epoch !== generation) return null;
      keep(key, b);
      try {
        await result((await store("readwrite")).put(b, key));
      } catch {}
      return b;
    } catch {
      return null;
    } finally {
      active--;
      queue.shift()?.();
    }
  })();
  jobs.set(id, job);
  void job.finally(() => jobs.delete(id));
  return job;
}
export async function clearArt() {
  epoch++;
  memory.clear();
  jobs.clear();
  await result((await store("readwrite")).clear());
  for (const key of Object.keys(localStorage)) if (key.startsWith("svu.art.")) localStorage.removeItem(key);
}
export async function countArt() {
  return result((await store()).count());
}
