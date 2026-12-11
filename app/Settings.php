<?php

declare(strict_types=1);

namespace MealieShopping;

use InvalidArgumentException;

function normalizeMealieUrl(string $value): string
{
    $value = trim($value);
    if ($value !== '' && !preg_match('/^[a-z][a-z0-9+.-]*:\/\//i', $value)) {
        $value = 'https://' . $value;
    }

    $parts = parse_url($value);
    if (
        $parts === false
        || !filter_var($value, FILTER_VALIDATE_URL)
        || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
        || empty($parts['host'])
        || (isset($parts['port']) && ($parts['port'] < 1 || $parts['port'] > 65535))
        || isset($parts['user'])
        || isset($parts['pass'])
        || isset($parts['query'])
        || isset($parts['fragment'])
    ) {
        throw new InvalidArgumentException('Enter a Mealie hostname or HTTP(S) URL without credentials, query, or fragment.');
    }

    $scheme = strtolower($parts['scheme']);
    $host = strtolower($parts['host']);
    $port = isset($parts['port']) ? ':' . $parts['port'] : '';
    $path = rtrim($parts['path'] ?? '', '/');

    return "{$scheme}://{$host}{$port}{$path}";
}

/**
 * @return list<array{id: string, name: string, searchUrlTemplate: string}>
 */
function normalizeSupermarkets(mixed $value): array
{
    if (!is_array($value)) {
        throw new InvalidArgumentException('Supermarkets must be a list.');
    }

    $supermarkets = [];
    foreach ($value as $supermarket) {
        if (!is_array($supermarket)) {
            throw new InvalidArgumentException('Each supermarket must have a name and search URL.');
        }

        $name = trim((string) ($supermarket['name'] ?? ''));
        $template = trim((string) ($supermarket['searchUrlTemplate'] ?? ''));
        preg_match_all('/\{query\}|%s/', $template, $matches);
        $searchUrl = str_replace(['{query}', '%s'], 'search-term', $template);
        $parts = parse_url($searchUrl);

        if ($name === '') {
            throw new InvalidArgumentException('Enter a name for each configured supermarket.');
        }
        if (
            count($matches[0]) !== 1
            || $parts === false
            || !filter_var($searchUrl, FILTER_VALIDATE_URL)
            || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
            || empty($parts['host'])
            || isset($parts['user'])
            || isset($parts['pass'])
        ) {
            throw new InvalidArgumentException('Each supermarket search URL must be a valid HTTP or HTTPS URL with exactly one %s or {query} placeholder.');
        }

        $id = trim((string) ($supermarket['id'] ?? ''));
        if ($id === '') {
            $id = 'market-' . bin2hex(random_bytes(8));
        }
        if (strlen($id) > 100 || preg_match('/[\x00-\x1f\x7f]/', $id)) {
            throw new InvalidArgumentException('Supermarket identifiers are invalid.');
        }

        $supermarkets[] = ['id' => $id, 'name' => $name, 'searchUrlTemplate' => $template];
    }

    return $supermarkets;
}

/**
 * @param array<string, mixed> $input
 * @param array<string, mixed>|null $existing
 * @return array{mealieUrl: string, apiToken: string, supermarkets: list<array{id: string, name: string, searchUrlTemplate: string}>}
 */
function normalizeSettings(array $input, ?array $existing = null): array
{
    $mealieUrl = normalizeMealieUrl((string) ($input['mealieUrl'] ?? ''));
    $token = trim((string) ($input['apiToken'] ?? ''));

    if ($token === '') {
        if (($existing['mealieUrl'] ?? null) !== $mealieUrl || empty($existing['apiToken'])) {
            throw new InvalidArgumentException('Enter a Mealie API token for this Mealie URL.');
        }
        $token = (string) $existing['apiToken'];
    }
    if (strlen($token) > 4096 || preg_match('/[\r\n]/', $token)) {
        throw new InvalidArgumentException('The Mealie API token is invalid.');
    }

    return [
        'mealieUrl' => $mealieUrl,
        'apiToken' => $token,
        'supermarkets' => normalizeSupermarkets($input['supermarkets'] ?? []),
    ];
}

/**
 * @param array<string, mixed> $settings
 * @return array{mealieUrl: string, supermarkets: list<array{id: string, name: string, searchUrlTemplate: string}>}
 */
function publicSettings(array $settings): array
{
    return [
        'mealieUrl' => (string) $settings['mealieUrl'],
        'supermarkets' => $settings['supermarkets'],
    ];
}

function createSearchUrl(string $template, string $query): string
{
    preg_match_all('/\{query\}|%s/', $template, $matches);
    if (count($matches[0]) !== 1) {
        throw new InvalidArgumentException('The supermarket search URL must contain exactly one query placeholder.');
    }

    $placeholder = $matches[0][0];
    return str_replace($placeholder, rawurlencode($query), $template);
}
