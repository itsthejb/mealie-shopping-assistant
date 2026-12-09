import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const extensionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = resolve(extensionRoot, "..");

function filesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

test("release ZIP contains only runtime files rooted at manifest.json", (context) => {
  const tempDir = mkdtempSync(join(tmpdir(), "mealie-release-"));
  context.after(() => rmSync(tempDir, { recursive: true, force: true }));
  const archivePath = join(tempDir, "extension.zip");
  const result = spawnSync(
    "python3",
    [join(extensionRoot, "scripts", "package-release.py"), archivePath],
    { cwd: repositoryRoot, encoding: "utf8" },
  );

  assert.equal(result.status, 0, result.stderr);
  const archiveFiles = JSON.parse(result.stdout);
  const expectedFiles = [
    "manifest.json",
    "background.js",
    "panel.html",
    "panel.css",
    ...filesUnder(join(extensionRoot, "src")).map((path) => path.slice(extensionRoot.length + 1)),
    ...filesUnder(join(extensionRoot, "icons")).map((path) => path.slice(extensionRoot.length + 1)),
  ].sort();
  assert.deepEqual(archiveFiles, expectedFiles);
  assert.equal(archiveFiles[0], "background.js");
  assert.ok(archiveFiles.includes("manifest.json"));
  assert.ok(archiveFiles.every((file) => !file.startsWith("/") && !file.startsWith("../")));
  assert.ok(archiveFiles.every((file) => !/(^|\/)(test|scripts|ios|\.github|docs)(\/|$)/.test(file)));
  assert.ok(!archiveFiles.includes("package.json"));
});
