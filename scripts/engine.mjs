import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const revision = "e66d753f440cca5cd96a0c1526f7b0375c89c825";
const git = (...args) =>
  execFileSync("git", ["-C", "engine", ...args], { encoding: "utf8" }).trim();
if (!existsSync("engine/.git")) execFileSync("git", ["init", "engine"]);
const expose = (source) =>
  source.replace(
    /^mod (formats|games|game_ui|backups|tree|i18n|genres|platform|theme|game_match);/gm,
    "pub mod $1;",
  );
const src = "engine/src/lib.rs";
if (
  existsSync(src) &&
  [
    "b0b1120c8af79487c1186e86e66d9981adc16373",
    "fecec222b7690328c601add32d7f90f4d5390681",
    "82c2aaeb00255613be48a1e52ab6c907cf71abb1",
    "9ce208dc39abf8768524014480b5f887d455dbf3",
  ].includes(git("rev-parse", "HEAD"))
) {
  const before = git("show", "HEAD:src/lib.rs").replaceAll("\r", "");
  if (
    git("status", "--porcelain") === "M src/lib.rs" &&
    readFileSync(src, "utf8").replaceAll("\r", "").trim() === expose(before)
  )
    git("restore", "--", "src/lib.rs");
  if (git("status", "--porcelain"))
    throw Error("Modifications locales dans engine/");
  git(
    "fetch",
    "--depth=1",
    "https://github.com/Lucasifium/universal-save-editor.git",
    revision,
  );
  git("checkout", "--detach", revision);
}
if (!existsSync(src)) {
  git(
    "fetch",
    "--depth=1",
    "https://github.com/Lucasifium/universal-save-editor.git",
    revision,
  );
  git("checkout", "--detach", revision);
}
if (git("rev-parse", "HEAD") !== revision)
  throw new Error("Révision du moteur inattendue");
const original = readFileSync(src, "utf8");
const exposed = expose(original);
if (original !== exposed) writeFileSync(src, exposed);
