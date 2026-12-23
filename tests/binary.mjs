import { deflateSync, inflateSync, crc32 } from "node:zlib";
function remnantFixture() {
  const u = (n) => {
    const x = Buffer.alloc(4);
    x.writeUInt32LE(n);
    return x;
  };
  const str = (s) => Buffer.concat([u(s.length + 1), Buffer.from(s + "\0")]);
  const head = Buffer.concat([
    Buffer.alloc(16),
    str("/Script/Remnant"),
    str("Profile"),
  ]);
  const prop = Buffer.concat([
    Buffer.from([1, 0, 2, 0]),
    u(4),
    u(0),
    Buffer.from([0]),
    u(1337),
    Buffer.alloc(2),
  ]);
  const obj = 8 + head.length + 20 + prop.length;
  const body = Buffer.concat([
    head,
    u(obj + 4),
    u(0),
    u(1),
    u(obj),
    u(0),
    prop,
    u(0),
    u(3),
    str("None"),
    str("Quantity"),
    str("IntProperty"),
    // Universal only probes chunked UE containers larger than 400 bytes.
    Buffer.from(
      Array.from({ length: 512 }, (_, i) => (i * 13 + (i >> 4) * i) & 255),
    ),
  ]);
  const zip = deflateSync(body),
    chunk = Buffer.alloc(49);
  chunk.set([0xc1, 0x83, 0x2a, 0x9e, 34, 34, 34, 34, 0, 0, 2]);
  chunk[16] = 3;
  for (const i of [17, 33]) {
    chunk.writeUInt32LE(zip.length, i);
    chunk.writeUInt32LE(body.length, i + 8);
  }
  const h = Buffer.concat([u(body.length + 8), u(0)]);
  return {
    file: Buffer.concat([
      u(crc32(Buffer.concat([h, body.subarray(4)]))),
      h,
      chunk,
      zip,
    ]),
    body,
    offset: head.length + 33,
  };
}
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
original.writeUInt32LE(12345678, 128);
await writeFile(f, original);
const remnant = remnantFixture(),
  second = resolve(dir, "slot-remnant.sav");
await writeFile(second, remnant.file);
const port = 20000 + Math.floor(Math.random() * 25000);
const app = spawn(resolve("SaveVault-Universal-0.2.4.exe"), [], {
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
  await p
    .getByPlaceholder("Filtrer les fichiers…")
    .fill(process.env.TEST_REMNANT ? "slot-remnant.sav" : "slot-preview.save");
  await p
    .locator(".file-choice")
    .filter({
      hasText: process.env.TEST_REMNANT
        ? "slot-remnant.sav"
        : "slot-preview.save",
    })
    .first()
    .click();

  if (process.env.TEST_REMNANT) {
    await p
      .getByLabel(/Quantity @/)
      .first()
      .fill("502");
    await p
      .getByRole("button", { name: "Enregistrer (1)", exact: true })
      .click();
    await p.getByText("Confirmer et enregistrer").click();
    await expect
      .poll(async () => !(await readFile(second)).equals(remnant.file))
      .toBe(true);
    const saved = await readFile(second),
      body = inflateSync(saved.subarray(61));
    remnant.body.writeUInt32LE(502, remnant.offset);
    expect(body.equals(remnant.body)).toBe(true);
    expect(saved.readUInt32LE()).toBe(
      crc32(Buffer.concat([saved.subarray(4, 12), body.subarray(4)])),
    );
    console.log("Remnant 2 · named field, repack, untouched bytes and CRC OK");
  } else {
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
    await p
      .getByRole("button", { name: "Profils de jeu", exact: true })
      .click();
    const profiles = p.getByLabel("Profil du jeu", { exact: true });
    await expect(profiles.locator("option")).toHaveCount(14);
    await profiles.selectOption({ label: "LEGO Worlds" });
    await p.getByLabel("Codage", { exact: true }).selectOption("u8");
    const amount = p.getByPlaceholder("Valeur actuelle", { exact: true });
    await amount.fill("151");
    await p.getByRole("button", { name: "Localiser", exact: true }).click();
    await expect(p.getByText(/Une position unique est requise/)).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Préparer la modification" }),
    ).toHaveCount(0);
    await p.getByLabel("Codage", { exact: true }).selectOption("u32");
    await amount.fill("12345678");
    await p.getByRole("button", { name: "Localiser", exact: true }).click();
    await expect(p.getByText(/1 position\(s\)/)).toBeVisible();
    const stage = p.getByRole("button", { name: "Préparer la modification" });
    await p.getByPlaceholder("Nouvelle valeur").fill("4294967296");
    await expect(stage).toBeDisabled();
    await p.getByPlaceholder("Nouvelle valeur").fill("500");
    await expect(stage).toBeDisabled();
    await p.getByLabel(/J’ai vérifié cette position/).check();
    await stage.click();
    await p.getByRole("button", { name: "Hex", exact: true }).click();
    await expect(p.getByLabel("0x00000080", { exact: true })).toHaveValue("F4");
    await expect(p.getByLabel("0x00000081", { exact: true })).toHaveValue("01");
    expect((await readFile(f)).equals(original)).toBe(true);
    console.log(
      "13 profiles · ambiguity, limits, confirmation, byte order and untouched original OK",
    );
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await b?.close();
  app.kill();
}
