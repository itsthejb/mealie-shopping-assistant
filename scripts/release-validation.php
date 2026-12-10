<?php

declare(strict_types=1);

function fail(string $message): never
{
    fwrite(STDERR, $message . PHP_EOL);
    exit(1);
}

function validVersion(string $version): bool
{
    return preg_match('/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/', $version) === 1;
}

function readVersion(): string
{
    $version = trim((string) file_get_contents(__DIR__ . '/../VERSION'));
    if (!validVersion($version)) {
        fail('VERSION must contain a valid numeric version.');
    }
    return $version;
}

$command = $argv[1] ?? '';

if ($command === 'validate-version') {
    $version = $argv[2] ?? '';
    if (!validVersion($version)) {
        fail('Release version must contain three or four numeric components.');
    }
    exit(0);
}

if ($command === 'validate-tag') {
    $tag = $argv[2] ?? '';
    $version = readVersion();
    if ($tag !== $version) {
        fail("Release tag {$tag} does not match app version {$version}.");
    }
    exit(0);
}

if ($command === 'validate-merge') {
    [$version, $merged, $baseBranch, $headBranch, $title] = array_pad(array_slice($argv, 2), 5, '');
    if (
        $merged !== 'true'
        || $baseBranch !== 'main'
        || !validVersion($version)
        || $headBranch !== "release/{$version}"
        || $title !== "Prepare release {$version}"
        || readVersion() !== $version
    ) {
        fail('Only the matching merged release preparation PR targeting main can publish a release.');
    }
    exit(0);
}

fail('Usage: php scripts/release-validation.php validate-version|validate-tag|validate-merge ...');
