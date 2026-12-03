import { readFile } from "node:fs/promises";

export function validateChromeVersion(version) {
  if (typeof version !== "string" || !/^[0-9]+(?:\.[0-9]+){0,3}$/.test(version)) {
    return "must contain only 1 to 4 dot-separated numeric components";
  }

  const components = version.split(".").map(Number);
  if (components.some((component) => !Number.isInteger(component) || component > 65535)) {
    return "each numeric component must be between 0 and 65535";
  }
  if (components.every((component) => component === 0)) {
    return "the version cannot be all zeroes";
  }

  return null;
}

export function validateReleaseTag(tag, manifestVersion) {
  const manifestError = validateChromeVersion(manifestVersion);
  if (manifestError) {
    return `manifest.json version "${manifestVersion}" is invalid: ${manifestError}. Update it to a Chrome-compatible numeric version.`;
  }

  if (typeof tag !== "string" || tag.trim() === "") {
    return "release tag is missing";
  }
  if (tag.startsWith("v")) {
    return `release tag "${tag}" must not use a "v" prefix; use "${manifestVersion}" instead`;
  }
  if (tag !== manifestVersion) {
    return `release tag "${tag}" does not match manifest.json version "${manifestVersion}". Update manifest.json to "${tag}" or publish the matching tag "${manifestVersion}".`;
  }

  return null;
}

async function readManifestVersion(path = "manifest.json") {
  const manifest = JSON.parse(await readFile(path, "utf8"));
  return manifest.version;
}

async function main() {
  const [, , command, value] = process.argv;

  if (command === "validate-version") {
    const error = validateChromeVersion(value);
    if (error) {
      console.error(`Invalid Chrome manifest version "${value ?? ""}": ${error}`);
      process.exitCode = 1;
    }
  } else if (command === "validate-tag") {
    const manifestVersion = await readManifestVersion();
    const error = validateReleaseTag(value, manifestVersion);
    if (error) {
      console.error(`Release validation failed: ${error}`);
      process.exitCode = 1;
    } else {
      console.log(`Release tag "${value}" matches manifest.json version "${manifestVersion}".`);
    }
  } else {
    console.error("Usage: node scripts/release-validation.js validate-version <version> | validate-tag <tag>");
    process.exitCode = 2;
  }
}

if (process.argv[1]?.endsWith("release-validation.js")) {
  await main();
}
