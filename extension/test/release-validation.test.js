import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  validateChromeVersion,
  validateReleasePreparationMerge,
  validateReleaseVersions,
} from "../scripts/release-validation.js";

test("accepts Chrome-compatible numeric versions", () => {
  for (const version of ["1", "1.2", "1.2.3", "1.2.3.4", "65535.65535.65535.65535"]) {
    assert.equal(validateChromeVersion(version), null);
  }
});

test("rejects invalid Chrome manifest versions", () => {
  for (const version of ["", "v1.2.3", "1.2.3-beta", "1.2.3.4.5", "65536.1.1", "0.0.0"]) {
    assert.notEqual(validateChromeVersion(version), null);
  }
});

test("requires the published tag to match both app versions", () => {
  assert.equal(validateReleaseVersions("1.2.3", "1.2.3", "1.2.3"), null);
  assert.match(validateReleaseVersions("v1.2.3", "1.2.3", "1.2.3"), /release tag.*invalid/);
  assert.match(validateReleaseVersions("1.2.4", "1.2.3", "1.2.4"), /does not match manifest.json/);
  assert.match(validateReleaseVersions("1.2.3", "1.2.3", "1.2.4"), /does not match version.json/);
  assert.match(validateReleaseVersions("1.2.3", "not-a-version", "1.2.3"), /manifest.json version.*is invalid/);
  assert.match(validateReleaseVersions("1.2.3", "1.2.3", "1.2.3-beta"), /version.json version.*is invalid/);
});

test("only accepts merged release preparation PRs targeting main", () => {
  const releasePR = {
    merged: true,
    baseRef: "main",
    headRef: "release/1.2.3",
    title: "Prepare release 1.2.3",
  };
  assert.equal(validateReleasePreparationMerge(releasePR, "1.2.3"), null);
  assert.match(validateReleasePreparationMerge({ ...releasePR, merged: false }, "1.2.3"), /not merged/);
  assert.match(validateReleasePreparationMerge({ ...releasePR, baseRef: "other" }, "1.2.3"), /targets/);
  assert.match(validateReleasePreparationMerge({ ...releasePR, headRef: "feature/1.2.3" }, "1.2.3"), /branch/);
  assert.match(validateReleasePreparationMerge({ ...releasePR, title: "Other PR" }, "1.2.3"), /title/);
});

test("release workflow listens only for closed PRs targeting main and gates on merge", () => {
  const testDirectory = dirname(fileURLToPath(import.meta.url));
  const workflow = readFileSync(
    resolve(testDirectory, "../../.github/workflows/release-on-merge.yml"),
    "utf8",
  );
  assert.match(workflow, /pull_request:\s+types: \[closed\]\s+branches: \[main\]/);
  assert.match(
    workflow,
    /if: github\.event\.pull_request\.merged == true && startsWith\(github\.event\.pull_request\.head\.ref, 'release\/'\)/,
  );
  assert.match(workflow, /git push origin "refs\/tags\/\$RELEASE_VERSION"/);
  assert.doesNotMatch(workflow, /git push .*--force|gh release upload .*--clobber/);
  assert.match(workflow, /gh api --method POST "repos\/\$GITHUB_REPOSITORY\/releases"/);
});
