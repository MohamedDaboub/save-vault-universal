import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test.beforeEach(async ({ page }, info) => {
  if (info.title !== "English first run")
    await page.addInitScript(() => {
      if (!localStorage.getItem("savevault.lang")) localStorage.setItem("savevault.lang", "fr");
    });
  await page.route("https://*.steamstatic.com/**", (r) => r.abort());
  await page.goto("/");
});
test("catalogue, favoris et mobile", async ({ page }) => {
  await page.getByRole("button", { name: "Jeux compatibles", exact: true }).click();
  await expect(page.getByText("1776", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Nouveautés/ }).click();
  await expect(page.locator(".game-card")).toHaveCount(40);
  await expect(page.getByTitle("ABZÛ", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Nouveautés.*117/ })).toBeVisible();
  await page.getByLabel("Rechercher un jeu").fill("battlefield");
  await expect(page.locator(".game-card")).toHaveCount(6);
  await page.getByTitle("Battlefield 1", { exact: true }).click();
  await expect(page.getByText("PROFSAVE", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Rechercher un jeu").clear();
  await page.getByRole("button", { name: /Nouveautés/ }).click();
  await page.getByLabel("Rechercher un jeu").fill("elden ring");
  await page.getByLabel("Ajouter aux favoris · Elden Ring", { exact: true }).click();
  await page.getByTitle("Elden Ring", { exact: true }).click();
  await expect(page.getByText("ER0000.sl2")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Favoris 1/ }).click();
  await expect(page.locator(".game-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Liste", exact: true }).click();
  await expect(page.locator(".cards.list")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Jeux compatibles", exact: true }).click();
  await page.getByRole("button", { name: "Filtres" }).click();
  await page.getByLabel("Type d’éditeur").selectOption("Hex");
  await expect(page.locator(".game-card")).toHaveCount(11);
  await expect(page.locator("main")).toHaveJSProperty("scrollLeft", 0);
});
test("édition, export, restauration", async ({ page }) => {
  await page.getByRole("button", { name: "Essayer un exemple" }).click();
  const gold = page.getByLabel("/Personnage/Or", { exact: true });
  await expect(gold).toHaveValue("2480");
  await page.getByRole("button", { name: "Inventaire 4" }).click();
  await expect(gold).toHaveCount(0);
  await page.getByRole("button", { name: "Personnage 7" }).click();
  await gold.fill("9999");
  await page.getByRole("button", { name: "Exporter (1)" }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Télécharger la copie").click();
  const data = await readFile(await (await download).path(), "utf8");
  expect(JSON.parse(data).Personnage.Or).toBe(9999);
  await page.getByText("Copies (1)").click();
  await page.getByText("Restaurer", { exact: true }).click();
  await page.getByText("Confirmer la restauration").click();
  await expect(gold).toHaveValue("2480");
});
test("conservation des grands entiers et clés échappées", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles({
    name: "partie.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"id":18446744073709551615,"a/b~":42}'),
  });
  await page.getByLabel("/a~1b~0").fill("7");
  await page.keyboard.press("Control+s");
  const download = page.waitForEvent("download");
  await page.getByText("Télécharger la copie").click();
  const data = await readFile(await (await download).path(), "utf8");
  expect(data).toContain("18446744073709551615");
  expect(JSON.parse(data)["a/b~"]).toBe(7);
});

test("mode avancé intégré, décodage et relecture", async ({ page }) => {
  await page.getByText("Coller un code", { exact: true }).click();
  await page.getByLabel("Code", { exact: true }).fill('{"level":42}');
  await page.getByText("Décoder", { exact: true }).click();
  await page.getByText("Mode avancé", { exact: true }).click();
  expect(page.context().pages()).toHaveLength(1);
  const code = page.getByLabel("Code source");
  await expect(code).toHaveValue('{"level":42}');
  await code.fill('{"level":51}');
  await page.keyboard.press("Control+s");
  const download = page.waitForEvent("download");
  await page.getByText("Télécharger la copie").click();
  expect(JSON.parse(await readFile(await (await download).path(), "utf8")).level).toBe(51);
  await expect(page.getByLabel("/level")).toHaveValue("51");
});
test("bibliothèque locale, chemins, menu réduit et langue", async ({ page }) => {
  await expect(page.locator(".game-card")).toHaveCount(0);
  await page.getByLabel("Afficher ou masquer le menu").click();
  await expect(page.locator("aside")).toBeVisible();
  await expect(page.locator("aside .nav-text").first()).toBeHidden();
  await page.getByRole("button", { name: "Chemins", exact: true }).click();
  await page.getByLabel("Rechercher un chemin").fill("Palworld");
  await expect(page.locator(".sheet")).toContainText("Palworld", {
    timeout: 15000,
  });
  await page.getByLabel("Langue").selectOption("en");
  await page.getByRole("button", { name: "User guide" }).click();
  await expect(page.getByText("Decode in advanced mode")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Try a sample")).toBeVisible();
  await page.getByRole("button", { name: "Roadmap" }).click();
  await expect(page.getByText("0.2 · Available")).toBeVisible();
  await page.getByRole("button", { name: "Supported games", exact: true }).click();
  await expect(page.getByLabel("Search games")).toBeVisible();
});
test("filtres rapides et modification groupée", async ({ page }) => {
  await page.getByText("Essayer un exemple").click();
  await page.getByLabel("Filtrer les champs").selectOption("quick-money");
  await expect(page.getByLabel("/Personnage/Or", { exact: true })).toBeVisible();
  await page.getByLabel("Modifier en groupe").click();
  await page.getByLabel("Nouvelle valeur").fill("2500");
  await page.getByRole("checkbox").first().check();
  await page.getByText("Appliquer (1)").click();
  await expect(page.getByLabel("/Personnage/Or", { exact: true })).toHaveValue("2500");
});

test("fiches, transfert et brouillons indépendants", async ({ page }) => {
  const open = (name: string, n: number) =>
    page.locator("input[type=file]").setInputFiles({
      name,
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          AcknowledgementDynamic: [
            {
              AcknowledgementID: "VO_DAS_VendorSoldSomething",
              Value: "AugustusHill",
              MaxCount: n,
              CurrentCount: 0,
            },
            {
              AcknowledgementID: "VO_DAS_VendorShopping",
              Value: "Merchant",
              MaxCount: 4,
              CurrentCount: 1,
            },
          ],
        }),
      ),
    });
  await open("a.json", 7);
  await page.getByText("Fiches", { exact: true }).click();
  await expect(page.locator(".record")).toHaveCount(2);
  await page.getByRole("button", { name: "+ MaxCount", exact: true }).first().click();
  await page.getByLabel("Copier MaxCount").first().click();
  await page.getByLabel("Thème clair").first().click();
  await page.setViewportSize({ width: 1440, height: 1024 });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: ".tools/cards.png" });
  await open("b.json", 10);
  await page.getByLabel("Coller MaxCount").first().click();
  await expect(page.getByLabel("/AcknowledgementDynamic/0/MaxCount")).toHaveValue("8");
  await page.getByTitle("a.json", { exact: true }).first().click();
  await expect(page.getByLabel("/AcknowledgementDynamic/0/MaxCount")).toHaveValue("8");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Fiches", { exact: true }).click();
  expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
});

test("palette et ajout JSON", async ({ page }) => {
  await expect(page.locator(".hero")).toBeVisible();
  await page.keyboard.press("Control+Shift+p");
  await page.getByLabel("Rechercher une commande").fill("Guide");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Trois vues et plusieurs fichiers")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles({
    name: "base.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"id":18446744073709551615}'),
  });
  await page.getByText("Mode avancé", { exact: true }).click();
  await page.getByPlaceholder("Nouvelle clé").fill("coins");
  await page.getByPlaceholder("Valeur JSON").fill("235");
  await page.getByText("Ajouter au document").click();
  const text = await page.getByLabel("Code source").inputValue();
  expect(text).toContain("18446744073709551615");
  expect(JSON.parse(text).coins).toBe(235);
});

test("migration des anciens favoris sans décalage d’index", async ({ page }) => {
  await expect(page.locator(".hero")).toBeVisible();
  await page.evaluate(
    (id) => {
      localStorage.removeItem("svu.favoriteTitles");
      localStorage.setItem("svu.favorites", JSON.stringify([id]));
    },
    JSON.parse(await readFile("src/lib/legacy-titles.json", "utf8")).indexOf("Palworld"),
  );
  await page.reload();
  await page.getByRole("button", { name: "Favoris 1" }).click();
  await expect(page.getByTitle("Palworld", { exact: true })).toBeVisible();
});

test("pagination et masquage du menu persistants", async ({ page }) => {
  const catalog = page.getByRole("button", {
    name: "Jeux compatibles",
    exact: true,
  });
  await catalog.click();
  const count = page.getByLabel("Jeux par page");
  const cards = page.locator(".game-card");
  await expect(cards).toHaveCount(40);
  await count.selectOption("20");
  await expect(cards).toHaveCount(20);
  await page.getByText("Suivant ›").first().click();
  await expect(page.getByText("2 / 89", { exact: true }).first()).toBeVisible();
  await count.selectOption("0");
  await expect(cards).toHaveCount(1776);
  await count.selectOption("20");
  await page.getByRole("button", { name: "Paramètres", exact: true }).click();
  for (const label of ["Chemins dans le menu", "Fichiers récents dans le menu"])
    await page.getByText(label, { exact: true }).getByRole("switch").click();
  await page.reload();
  await catalog.click();
  await expect(cards).toHaveCount(20);
  await expect(page.locator(".recent")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chemins", exact: true })).toHaveCount(0);
});
test("retour au sélecteur et copie numérotée", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles({
    name: "Auto_010.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"score":7}'),
  });
  const field = page.getByLabel("/score", { exact: true });
  await field.fill("12");
  await page.getByRole("button", { name: "Paramètres", exact: true }).click();
  await page.getByRole("button", { name: "Éditeur", exact: true }).click();
  await expect(page.getByText("Choisir une sauvegarde")).toBeVisible();
  await page.locator(".file-choice").first().click();
  await expect(field).toHaveValue("12");
  await page.getByText("Enregistrer sous…").click();
  await expect(page.getByLabel("Nom du fichier")).toHaveValue("Auto_011.json");
  const download = page.waitForEvent("download");
  await page.getByText("Créer la copie").click();
  expect((await download).suggestedFilename()).toBe("Auto_011.json");
  await expect(field).toHaveValue("12");
  await page.locator(".save-tabs").getByText("Auto_010.json", { exact: true }).click();
  await expect(field).toHaveValue("7");
});

test("guide consultable et navigation vers le sélecteur", async ({ page }) => {
  await page.getByRole("button", { name: "Guide d’utilisation", exact: true }).click();
  await page.getByPlaceholder("Rechercher dans le guide…").fill("Créer un emplacement");
  await expect(page.locator(".topic-grid article")).toHaveCount(1);
  await page.locator(".topic-grid button").click();
  await expect(page.getByText("Choisir une sauvegarde")).toBeVisible();
});

test("English first run", async ({ page }) => {
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("vue guidée, annulation et retour souris", async ({ page }) => {
  await page.getByRole("button", { name: "Essayer un exemple" }).click();
  await page.getByText("Mode avancé", { exact: true }).click();
  await page.getByText("Vue du jeu", { exact: true }).click();
  const f = page.getByLabel("/Personnage/Niveau", { exact: true });
  await f.fill("29");
  await page.getByLabel("Rétablir /Personnage/Niveau").click();
  await expect(f).toHaveValue("27");
  await page.getByRole("button", { name: "Inventaire", exact: true }).click();
  await expect(page.getByLabel("/Inventaire/Potion de soin", { exact: true })).toHaveValue("8");
  await page.evaluate(() => window.dispatchEvent(new MouseEvent("mouseup", { button: 3 })));
  await expect(page.locator(".hero")).toBeVisible();
});
test("association Steam et préférences sans chemins", async ({ page }) => {
  await page.getByRole("button", { name: "Jeux compatibles", exact: true }).click();
  await page.getByLabel("Rechercher un jeu").fill("Scrapnaut");
  await page.getByTitle("Scrapnaut", { exact: true }).click();
  await page.getByLabel("Steam App ID").fill("1323900");
  await page.getByRole("button", { name: "Associer", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Paramètres", exact: true }).click();
  const done = page.waitForEvent("download");
  await page.getByText("Exporter les préférences").click();
  const data = JSON.parse(await readFile(await (await done).path(), "utf8"));
  expect(data.steamIds.Scrapnaut).toBe(1323900);
  expect(data.customPaths).toBeUndefined();
  data.lang = "en";
  await page
    .locator(".settings input[type=file]")
    .first()
    .setInputFiles({
      name: "prefs.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
