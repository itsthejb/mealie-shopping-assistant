import test from "node:test";
import assert from "node:assert/strict";
import {
  validateChromeVersion,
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
