import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const appdata = resolve(".tools/pal" + Date.now());
const dir = resolve(appdata, "NumberLab");
const f = resolve(dir, "slot-preview.save");
await mkdir(dir, { recursive: true });
await writeFile(
  f,
  Buffer.from(Array.from({ length: 512 }, (_, i) => (i * 31 + 151) % 256)),
);
const original = await readFile(f);
const port = 20000 + Math.floor(Math.random() * 25000);
const app = spawn(resolve("SaveVault-Universal-0.2.2.exe"), [], {
  windowsHide: true,
  env: {
    ...process.env,
    "ProgramFiles(x86)": appdata,
    LOCALAPPDATA: appdata,
    APPDATA: appdata,
    WEBVIEW2_USER_DATA_FOLDER: appdata + "/wv",
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=" + port,
  },
});
let b, p;
try {
  for (let i = 0; i < 60 && !p; i++) {
    await delay(350);
    try {
      b ??= await chromium.connectOverCDP("http://127.0.0.1:" + port, {
        timeout: 1500,
      });
      p = b.contexts()[0]?.pages()[0];
    } catch {}
  }
  if (!p) throw Error("WebView2 indisponible");
  p.setDefaultTimeout(15000);
  p.on("pageerror", console.log);
  await p.locator(".hero").waitFor();
  await p.evaluate(() => localStorage.setItem("savevault.lang", "fr"));
  // Windows known folders ignore the temporary LOCALAPPDATA override used by Universal.
  // Register this fixture as a custom library folder in the isolated WebView profile.
  await p.evaluate(
    (path) =>
      localStorage.setItem(
        "savevault.settings",
        JSON.stringify({
          customPaths: [path],
          gameNames: { [path]: "NumberLab" },
          steamCoversEnabled: false,
        }),
      ),
    dir,
  );
  await delay(5000);
  await p.reload();
  await p.locator(".hero").waitFor();

  await p.getByRole("button", { name: "Éditeur", exact: true }).click();
  await p.getByPlaceholder("Filtrer les fichiers…").fill("slot-preview.save");
  await p
    .locator(".file-choice")
    .filter({ hasText: "slot-preview.save" })
    .first()
    .click();

  const first = p.getByLabel("0x00000000", { exact: true });
  await first.waitFor();
  await p.getByLabel("Format numérique").selectOption("u16");
  await p.getByPlaceholder("Nouvelle valeur").fill("65536");
  await expect(p.getByText("Appliquer", { exact: true })).toBeDisabled();
  await p.getByPlaceholder("Nouvelle valeur").fill("12345");
  await p.getByText("Appliquer", { exact: true }).click();
  await expect(first).toHaveValue("39");
  await expect(p.getByLabel("0x00000001", { exact: true })).toHaveValue("30");
  await expect(p.locator("output")).toContainText("12345");
  expect((await readFile(f)).equals(original)).toBe(true);
  console.log("u16 OK");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await b?.close();
  app.kill();
}
