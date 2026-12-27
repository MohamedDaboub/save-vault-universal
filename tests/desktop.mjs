import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readFile, mkdir, copyFile, writeFile } from "node:fs/promises";
const appdata = resolve(".tools/pal" + Date.now());
const dir = resolve(appdata, "Pal/Saved/SaveGames/123/world/Players");
const f = resolve(dir, "TestPlayer.sav");
await mkdir(dir, { recursive: true });
const src = "src-tauri/fixtures/palworld_player.sav";
await copyFile(src, f);
for (let i = 1; i <= 35; i++)
  await copyFile(src, resolve(dir, "slot0-s.save.backup" + String(i).padStart(2, "0")));
const apps = resolve(appdata, "Steam/steamapps");
await mkdir(resolve(apps, "common/SampleGame"), { recursive: true });
await writeFile(
  resolve(apps, "appmanifest_42.acf"),
  '"appid" "42"\n"installdir" "SampleGame"\n"name" "SampleGame"',
);
await writeFile(
  resolve(apps, "appmanifest_43.acf"),
  '"appid" "43"\n"installdir" "AbsentGame"\n"name" "AbsentGame"',
);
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
      b ??= await chromium.connectOverCDP("http://127.0.0.1:" + port, { timeout: 1500 });
      p = b.contexts()[0]?.pages()[0];
    } catch {}
  }
  if (!p) throw Error("WebView2 indisponible");
  p.setDefaultTimeout(15000);
  p.on("pageerror", console.log);
  await p.locator(".hero").waitFor();
  await p.evaluate(() => localStorage.setItem("savevault.lang","fr"));
  // Windows known folders ignore the temporary LOCALAPPDATA override used by Universal.
  // Register this fixture as a custom library folder in the isolated WebView profile.
  await p.evaluate(
    (path) =>
      localStorage.setItem(
        "savevault.settings",
        JSON.stringify({
          customPaths: [path],
          gameNames: { [path]: "Palworld (fixture)" },
          steamCoversEnabled: false,
        }),
      ),
    dir,
  );
  await delay(5000);
  await p.reload();
  await p.locator(".hero").waitFor();
  await p.getByRole("button", { name: /^Installations/ }).click();
  await expect(p.getByText("SampleGame", { exact: true })).toBeVisible();
  await expect(p.getByText("AbsentGame", { exact: true })).toHaveCount(0);
  await p.getByRole("button", { name: "Jeux compatibles", exact: true }).click();
  await expect(p.getByText("1776", { exact: true })).toBeVisible();

  await p.getByLabel("Rechercher un jeu").fill("Palworld");
  await p.getByTitle("Palworld", { exact: true }).click();
  await p.locator(".found").filter({ hasText: f }).click();
  await p.locator(".field-row").first().waitFor();
  await p.getByText("Mode avancé", { exact: true }).click();
  await p.locator("canvas").waitFor();
  await p.locator("canvas").scrollIntoViewIfNeeded();
  await delay(1800);
  expect(b.contexts()[0].pages()).toHaveLength(1);
  await p.locator("canvas").click({ position: { x: 211, y: 143 } });
  await p.getByText("Enregistrer (1)").waitFor();
  console.log("Modification via le panneau Universal OK");
  await p.getByText("Décodage", { exact: true }).click();
  await expect(p.getByLabel("Code source")).toHaveJSProperty("readOnly", true);
  await p.getByText("Hex", { exact: true }).click();
  await p.locator(".byte-line").first().waitFor();
  await p.getByRole("button", { name: "Enregistrer (1)" }).click();
  await p.getByText("Confirmer et enregistrer").click();
  await p.getByText("Copies (1)").waitFor();
  await p.getByText("Mode avancé", { exact: true }).click();
  await p.getByText("Comparer", { exact: true }).click();
  await p.getByRole("combobox", { name: "Copies", exact: true }).selectOption({ index: 1 });
  await expect(p.locator(".diff").nth(1)).toContainText("22");
  await expect(p.locator(".diff").nth(1)).toContainText("21");
  await p.getByText("Utiliser cette valeur", { exact: true }).first().click();
  await expect(p.getByText("Enregistrer (1)")).toBeVisible();
  await p.locator(".diff").nth(1).getByText("Annuler").click();
  await p.getByText("Copies (1)").click();
  expect((await readFile(f)).equals(await readFile(src))).toBe(false);
  await p.getByText("Restaurer", { exact: true }).click();
  await p.getByText("Confirmer la restauration").click();
  await p.getByText("Copies (2)").waitFor();
  expect((await readFile(f)).equals(await readFile(src))).toBe(true);
  await p.getByText("Enregistrer sous…").click();
  await p.getByLabel("Nom du fichier").fill("TestPlayer_010.sav");
  await p.getByText("Créer la copie").click();
  await expect(p.locator(".save-tabs .current")).toContainText("TestPlayer_010.sav");
  await p.getByText("Enregistrer sous…").click();
  await expect(p.getByLabel("Nom du fichier")).toHaveValue("TestPlayer_011.sav");
  await p.keyboard.press("Escape");
  await p.getByText("Changer de fichier").click();
  const modal = p.locator(".sibling-modal");
  await expect(modal).toBeVisible();
  await expect(modal.getByRole("button", { name: "Fermer", exact: true })).toBeInViewport();
  await expect(modal.locator("footer")).toBeInViewport();
  await modal.getByRole("button", { name: /Secours 35/ }).click();
  await expect(modal.locator(".file-choice")).toHaveCount(35);
  if (process.env.SAVEVAULT_PREVIEW) await modal.screenshot({ path: ".tools/selector.png" });
  await modal.locator(".file-choice").last().scrollIntoViewIfNeeded();
  await expect(modal.getByRole("button", { name: "Fermer", exact: true })).toBeInViewport();
  await expect(modal.locator(".search")).toBeInViewport();
  await modal.getByRole("button", { name: /Parties/ }).click();
  await p.locator(".file-choice").filter({ hasText: "TestPlayer.sav" }).click();
  await expect(p.locator(".save-tabs .current")).toContainText("TestPlayer.sav");
  expect((await readFile(f)).equals(await readFile(src))).toBe(true);
  await p.getByRole("button", { name: "Paramètres", exact: true }).click();
  await p.getByRole("button", { name: "Éditeur", exact: true }).click();
  await expect(p.getByText("Choisir une sauvegarde")).toBeVisible();
  await expect(p.getByText("Ajouter une sauvegarde", { exact: true })).toBeVisible();
  await p.getByPlaceholder("Filtrer les fichiers…").fill("TestPlayer_010");
  await p.locator(".file-choice[title]").filter({ hasText: "TestPlayer_010.sav" }).first().click();
  await expect(p.locator(".save-tabs .current")).toContainText("TestPlayer_010.sav");
  await p.getByLabel("Changer de jeu",{exact:true}).selectOption({label:"Palworld (fixture)"});
  const switcher=p.getByRole("dialog");
  await expect(switcher.getByTitle(f,{exact:true})).toBeVisible();
  await switcher.getByTitle(f,{exact:true}).click();
  await expect(p.locator(".save-tabs .current")).toContainText("TestPlayer.sav");
  await p.locator(".editor-head").getByRole("button",{name:"Retour",exact:true}).click();
  await expect(p.getByPlaceholder("Filtrer les fichiers…")).toHaveValue("TestPlayer_010");
  console.log("Changement de jeu et retour au filtre OK");
  console.log("Palworld · édition, restauration, copie numérotée et changement de fichier vérifiés");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await b?.close();
  app.kill();
}
