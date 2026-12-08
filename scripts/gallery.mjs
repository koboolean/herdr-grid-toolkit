#!/usr/bin/env node
// Writes the Gallery folder's generated files (UX-11): grid-toolkit/layouts/grid-toolkit.json and each
// Mod's copy of shared/i18n. Run after changing the layout design or a translation; a test fails otherwise.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { galleryFiles } from "../install.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
for (const [rel, text] of Object.entries(galleryFiles(root))) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  console.log(rel);
}
