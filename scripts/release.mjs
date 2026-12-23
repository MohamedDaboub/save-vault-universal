import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const repo = process.argv[2];
if (repo && !/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(repo ?? ""))
  throw Error("npm run release -- owner/repository");
if (process.platform !== "win32" || process.arch !== "x64") throw Error("Windows x64 requis");
const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const { version, productName } = config;
if (
  JSON.parse(readFileSync("package.json", "utf8")).version !== version ||
  !readFileSync("src-tauri/Cargo.toml", "utf8").includes('version = "' + version + '"')
)
  throw Error("Versions incohérentes");
const key = join(homedir(), ".tauri", "savevault-universal.key");
if (
  !process.env.TAURI_SIGNING_PRIVATE_KEY &&
  readFileSync(key + ".pub", "utf8").trim() !== config.plugins.updater.pubkey
)
  throw Error("Clé publique incorrecte");
const env = {
  ...process.env,
  VITE_UPDATE_REPO: repo ?? "",
  TAURI_SIGNING_PRIVATE_KEY: process.env.TAURI_SIGNING_PRIVATE_KEY || readFileSync(key, "utf8").trim(),
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD || "",
};
const result = spawnSync(
  process.execPath,
  [
    "node_modules/@tauri-apps/cli/tauri.js",
    "build",
    "--ci",
    "--bundles",
    "nsis,msi",
    "--config",
    JSON.stringify({ bundle: { createUpdaterArtifacts: true } }),
  ],
  { stdio: "inherit", env },
);
if (result.status !== 0) process.exit(result.status || 1);
const path = "src-tauri/target/release/bundle/nsis/" + productName + "_" + version + "_x64-setup.exe";
const signature = readFileSync(path + ".sig", "utf8").trim();
const file = "SaveVault-Universal-" + version + "-x64-setup.exe";
const dir = "release/" + (repo ? "v" : "local-") + version + "/";
mkdirSync(dir, { recursive: true });
const msi = "src-tauri/target/release/bundle/msi/" + productName + "_" + version + "_x64_en-US.msi";
copyFileSync(msi, dir + "SaveVault-Universal-" + version + "-x64.msi");
copyFileSync(path, dir + file);
copyFileSync(path + ".sig", dir + file + ".sig");
if (!repo) {
  console.log("Installeur local signé dans " + dir);
  process.exit(0);
}
const url = "https://github.com/" + repo + "/releases/download/v" + version + "/" + file;
writeFileSync(
  dir + "latest.json",
  JSON.stringify(
    { version, pub_date: new Date().toISOString(), platforms: { "windows-x86_64": { signature, url } } },
    null,
    2,
  ),
);
console.log("Fichiers prêts dans " + dir);
