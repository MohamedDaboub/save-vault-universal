import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readFile, mkdir, copyFile } from "node:fs/promises";
const appdata = resolve(".tools/pal" + Date.now());
const dir = resolve(appdata, "SpiderLab");
const src = process.env.SPIDER_SAMPLE;
if (!src) throw Error("SPIDER_SAMPLE required");
const f = resolve(dir, "slot-preview.save");
await mkdir(dir, { recursive: true });
await copyFile(src, f);
const original = await readFile(f);
const port = 20000 + Math.floor(Math.random() * 25000);
const app = spawn(resolve("SaveVault-Universal-0.2.5.1.exe"), [], {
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
          gameNames: { [path]: "SpiderLab" },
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
  const spider = p.locator(".spider");
  await expect(spider).toBeVisible();
  const level = spider.getByLabel("Niveau", { exact: true });
  const points = spider.getByLabel("Points de compétence", { exact: true });
  const qty = spider
    .locator(".spider-grid")
    .last()
    .getByRole("spinbutton")
    .first();
  const flags = spider.locator(".skill-list input");
  await expect(flags).toHaveCount(33);
  await spider.locator("summary").click();
  const originalFlag = await flags.first().isChecked();
  await flags.first().click();
  await spider.locator("summary").click();
  const oldQuantity = Number(await qty.inputValue());
  const values = [];
  for (const field of [level, points, qty]) {
    const next = String(Number(await field.inputValue()) === 1 ? 2 : 1);
    await field.fill(next);
    await expect(field).toHaveValue(next);
    values.push(next);
  }
  await spider.locator(".stack-name").first().fill("Test");
  await expect(spider.getByText("Vérifier (4)")).toBeVisible();
  await p.getByText("Enregistrer sous…").click();
  await p.getByLabel("Nom du fichier").fill("slot-preview-edited.save");
  await p.getByText("Créer la copie").click();
  await expect(p.locator(".save-tabs .current")).toContainText(
    "slot-preview-edited.save",
  );
  for (const [i, field] of [level, points, qty].entries())
    await expect(field).toHaveValue(values[i]);
  await expect(spider.locator(".stack-name").first()).toHaveValue("Test");
  expect(await flags.first().isChecked()).toBe(!originalFlag);
  await spider
    .locator(".comparison-tools select")
    .first()
    .selectOption({ label: "slot-preview.save" });
  await spider.getByLabel("Par variation").check();
  await spider
    .getByLabel("Quantité observée")
    .fill(String(Number(values[2]) - oldQuantity));
  await expect(spider.getByRole("button", { name: /Associer/ })).toBeVisible();
  await spider.getByLabel("Quantité observée").fill("");
  await spider.getByLabel("Piles différentes").check();
  await expect(spider.locator(".stack-name")).toHaveCount(1);
  await expect(
    spider.locator(".spider-grid").last().locator(".stack-delta"),
  ).toHaveCount(1);
  await p.getByText("Résultat en jeu", { exact: true }).click();
  await expect(p.getByLabel("Version du jeu", { exact: true })).toBeVisible();
  await p.keyboard.press("Escape");
  await p
    .locator(".save-tabs")
    .getByText("slot-preview.save", { exact: true })
    .click();
  await expect(p.locator(".save-tabs .current")).toContainText(
    "slot-preview.save",
  );
  await p.locator(".stack-name").first().fill("");
  if (process.env.SAVEVAULT_PREVIEW) {
    await spider.locator("summary").click();
    await spider.locator(".skill-block").scrollIntoViewIfNeeded();
    await delay(1000);
    await p.screenshot({ path: ".tools/spider03.png" });
  }
  expect((await readFile(f)).equals(original)).toBe(true);
  expect(
    (await readFile(resolve(dir, "slot-preview-edited.save"))).equals(original),
  ).toBe(false);
  console.log(
    "Spider-Man · niveau, points, indicateur, pile, variation, réouverture et original vérifiés",
  );
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await b?.close();
  app.kill();
}
