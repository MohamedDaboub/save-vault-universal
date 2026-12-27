import { copyFileSync } from "node:fs";

if (process.platform === "win32") {
  copyFileSync("src-tauri/target/release/savevault-universal.exe", "SaveVault-Universal-0.2.5.1.exe");
  console.log("Exécutable prêt dans SaveVault-Universal-0.2.5.1.exe");
}
