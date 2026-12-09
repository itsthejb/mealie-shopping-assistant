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

export function validateReleaseVersions(tag, manifestVersion, iosVersion) {
  if (typeof tag !== "string" || tag.trim() === "") {
    return "release tag is missing";
  }

  const tagError = validateChromeVersion(tag);
  if (tagError) {
    return `release tag "${tag}" is invalid: ${tagError}. Use a Chrome-compatible numeric version.`;
  }

  const manifestError = validateChromeVersion(manifestVersion);
  if (manifestError) {
    return `manifest.json version "${manifestVersion}" is invalid: ${manifestError}. Update it to a Chrome-compatible numeric version.`;
  }

  const iosVersionError = validateChromeVersion(iosVersion);
  if (iosVersionError) {
    return `version.json version "${iosVersion}" is invalid: ${iosVersionError}. Update it to a Chrome-compatible numeric version.`;
  }

  if (tag !== manifestVersion) {
    return `release tag "${tag}" does not match manifest.json version "${manifestVersion}". Update manifest.json to "${tag}" or publish the matching tag "${manifestVersion}".`;
  }
  if (tag !== iosVersion) {
    return `release tag "${tag}" does not match version.json version "${iosVersion}". Update version.json to "${tag}" or publish the matching tag "${iosVersion}".`;
  }

  return null;
}

export function validateReleasePreparationMerge({ merged, baseRef, headRef, title }, version) {
  if (merged !== true) {
    return "release preparation pull request is not merged";
  }
  if (baseRef !== "main") {
    return `release preparation pull request targets "${baseRef}" instead of "main"`;
  }
  if (headRef !== `release/${version}`) {
    return `release preparation branch "${headRef}" does not match "release/${version}"`;
  }
  if (title !== `Prepare release ${version}`) {
    return `release preparation pull request title "${title}" does not match "Prepare release ${version}"`;
  }

  return null;
}

async function readManifestVersion(path = "manifest.json") {
  const manifest = JSON.parse(await readFile(path, "utf8"));
  return manifest.version;
}

async function readIOSVersion(path = "../version.json") {
  const version = JSON.parse(await readFile(path, "utf8"));
  return version.version;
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
    const iosVersion = await readIOSVersion();
    const error = validateReleaseVersions(value, manifestVersion, iosVersion);
    if (error) {
      console.error(`Release validation failed: ${error}`);
      process.exitCode = 1;
    } else {
      console.log(`Release tag "${value}" matches manifest.json and version.json.`);
    }
  } else if (command === "validate-merge") {
    const [, , , version, merged, baseRef, headRef, title] = process.argv;
    const error = validateReleasePreparationMerge({
      merged: merged === "true",
      baseRef,
      headRef,
      title,
    }, version);
    if (error) {
      console.error(`Release preparation validation failed: ${error}`);
      process.exitCode = 1;
    }
  } else {
    console.error("Usage: node scripts/release-validation.js validate-version <version> | validate-tag <tag> | validate-merge <version> <merged> <base-ref> <head-ref> <title>");
    process.exitCode = 2;
  }
}

if (process.argv[1]?.endsWith("release-validation.js")) {
  await main();
}
