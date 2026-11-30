// Packs the built extension (apps/extension/dist) into release/sidebar-extension-<version>.zip, with the files at the
// zip's root, so a judge can unzip it and choose that folder in chrome://extensions > Load unpacked.
// Run through `pnpm package:extension`, which builds first. Refuses to pack anything that should not ship.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");
const dist = join(root, "apps/extension/dist");
const outDir = join(root, "release");

const { version } = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8"));
const zipPath = join(outDir, `sidebar-extension-${version}.zip`);

const files = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : [path];
});

// The only key allowed in the package is the Firebase web config's apiKey, which is public by design.
const webApiKey = readFileSync(join(root, "apps/extension/src/firebase.ts"), "utf8").match(/apiKey: "([^"]+)"/)?.[1];
if (!webApiKey) throw new Error("Could not find the Firebase web apiKey in apps/extension/src/firebase.ts");

const problems = files(dist).flatMap((path) => {
  const name = relative(dist, path);
  if (/(^|\/)\.env|\.map$|(^|\/)\./.test(name)) return [`${name}: not shipped (env file, source map or hidden file)`];
  const text = readFileSync(path, "latin1");
  const keys = [...new Set(text.match(/AIza[0-9A-Za-z_-]{35}/g) ?? [])].filter((k) => k !== webApiKey);
  const debugToken = /APPCHECK_DEBUG_TOKEN\s*=\s*[^=]/.test(text);
  return [
    ...keys.map((k) => `${name}: unexpected API key ${k.slice(0, 8)}…`),
    ...(debugToken ? [`${name}: sets an App Check debug token`] : []),
    ...(/sourceMappingURL=/.test(text) ? [`${name}: points to a source map`] : []),
  ];
});
if (problems.length) {
  console.error(`Not packing:\n${problems.join("\n")}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
rmSync(zipPath, { force: true });
// -X leaves out macOS extra attributes; the files sit at the zip root because zip runs inside dist.
execFileSync("zip", ["-r", "-X", "-q", zipPath, "."], { cwd: dist, stdio: "inherit" });
console.log(`${relative(root, zipPath)} (${(statSync(zipPath).size / 1024).toFixed(0)} KB)`);

// The website serves the same zip at /download/ (its /setup page links to it). The folder is gitignored; the copy is
// refreshed here so every web build made after packaging carries it (`pnpm build:web` does both).
const webDownload = join(root, "apps/web/public/download");
mkdirSync(webDownload, { recursive: true });
copyFileSync(zipPath, join(webDownload, `sidebar-extension-${version}.zip`));
console.log(`${relative(root, join(webDownload, `sidebar-extension-${version}.zip`))} (copy for the website)`);
