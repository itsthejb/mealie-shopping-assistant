import test from "node:test";
import assert from "node:assert/strict";
import {
  validateChromeVersion,
  validateReleaseTag,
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

test("requires the published tag to exactly match manifest.json", () => {
  assert.equal(validateReleaseTag("1.2.3", "1.2.3"), null);
  assert.match(validateReleaseTag("v1.2.3", "1.2.3"), /must not use a "v" prefix/);
  assert.match(validateReleaseTag("1.2.4", "1.2.3"), /does not match/);
  assert.match(validateReleaseTag("1.2.3", "not-a-version"), /manifest.json version.*is invalid/);
});
