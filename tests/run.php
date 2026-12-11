<?php

declare(strict_types=1);

require_once __DIR__ . '/../app/bootstrap.php';

use function MealieShopping\checkedItemUpdate;
use function MealieShopping\checkedDuringSession;
use function MealieShopping\createSearchUrl;
use function MealieShopping\normalizeMealieUrl;
use function MealieShopping\normalizeSettings;
use function MealieShopping\normalizeSupermarkets;
use function MealieShopping\resolveMealieRoute;
use function MealieShopping\shouldCelebrateCompletion;

$checks = 0;

$assert = static function (bool $condition, string $message) use (&$checks): void {
    $checks++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
};

$throws = static function (callable $call, string $message) use ($assert): void {
    try {
        $call();
    } catch (InvalidArgumentException) {
        $assert(true, $message);
        return;
    }
    $assert(false, $message);
};

$assert(
    normalizeMealieUrl('http://mealie.internal:9925/mealie/') === 'http://mealie.internal:9925/mealie',
    'Private HTTP Mealie hosts and base paths are supported.',
);
$assert(
    normalizeMealieUrl('mealie.example.com') === 'https://mealie.example.com',
    'A bare Mealie hostname defaults to HTTPS.',
);
$assert(
    normalizeMealieUrl('mealie.internal:9925/mealie') === 'https://mealie.internal:9925/mealie',
    'A bare private hostname with port and base path defaults to HTTPS.',
);
$assert(
    normalizeMealieUrl('http://mealie.internal:9925') === 'http://mealie.internal:9925',
    'An explicit HTTP scheme is preserved for private deployments.',
);
$throws(
    static fn () => normalizeMealieUrl('https://user:password@mealie.example'),
    'Mealie URLs cannot embed credentials.',
);
$throws(
    static fn () => normalizeMealieUrl('https://mealie.example/path?token=secret'),
    'Mealie URLs cannot contain query strings.',
);
$throws(
    static fn () => normalizeMealieUrl('mealie.example:70000'),
    'Mealie URLs reject out-of-range ports.',
);
$assert(
    isSameOrigin([
        'HTTP_HOST' => 'shopping.jcrooke.net',
        'HTTP_X_FORWARDED_PROTO' => 'https',
    ], 'https://shopping.jcrooke.net'),
    'HTTPS same-origin requests pass when Apache receives Cloudflare or reverse-proxy forwarding.',
);
$assert(
    isSameOrigin([
        'HTTP_HOST' => 'shopping.jcrooke.net',
        'HTTP_CF_VISITOR' => '{"scheme":"https"}',
        'HTTP_X_FORWARDED_PORT' => '443',
    ], 'https://shopping.jcrooke.net'),
    'Cloudflare CF-Visitor HTTPS metadata is accepted.',
);
$assert(
    !isSameOrigin([
        'HTTP_HOST' => 'shopping.jcrooke.net',
        'HTTP_X_FORWARDED_PROTO' => 'https',
    ], 'https://attacker.example'),
    'A forwarded HTTPS request is not accepted across an attacker host.',
);
$assert(
    !isSameOrigin([
        'HTTP_HOST' => 'shopping.jcrooke.net',
        'HTTP_X_FORWARDED_PROTO' => 'https',
    ], 'http://shopping.jcrooke.net'),
    'The origin scheme must match the externally forwarded HTTPS scheme.',
);

$markets = normalizeSupermarkets([[
    'id' => 'market-1',
    'name' => 'Market',
    'searchUrlTemplate' => 'https://store.example/search?q={query}',
]]);
$assert(count($markets) === 1 && $markets[0]['name'] === 'Market', 'Named supermarket configuration is normalized.');
$assert(
    createSearchUrl('https://store.example/search?q=%s', 'red apples & pears')
        === 'https://store.example/search?q=red%20apples%20%26%20pears',
    'Search values are URL-encoded.',
);
$throws(
    static fn () => normalizeSupermarkets([[
        'name' => 'Unsafe',
        'searchUrlTemplate' => 'javascript:alert(%s)',
    ]]),
    'Supermarket search URLs must use HTTP or HTTPS.',
);
$throws(
    static fn () => normalizeSupermarkets([[
        'name' => 'Ambiguous',
        'searchUrlTemplate' => 'https://store.example/?q=%s&again={query}',
    ]]),
    'Search templates require exactly one placeholder.',
);

$saved = normalizeSettings([
    'mealieUrl' => 'https://mealie.example',
    'apiToken' => 'token-one',
    'supermarkets' => [],
]);
$reusedToken = normalizeSettings([
    'mealieUrl' => 'https://mealie.example/',
    'apiToken' => '',
    'supermarkets' => [],
], $saved);
$assert($reusedToken['apiToken'] === 'token-one', 'An existing token can remain server-side during settings edits.');
$throws(
    static fn () => normalizeSettings([
        'mealieUrl' => 'https://another.example',
        'apiToken' => '',
        'supermarkets' => [],
    ], $saved),
    'Changing Mealie hosts requires a new token.',
);

$assert(
    resolveMealieRoute('lists')['path'] === '/api/households/shopping/lists?page=1&perPage=-1',
    'Shopping-list collection maps to the fixed Mealie route.',
);
$assert(
    resolveMealieRoute('list', ['id' => 'list/one'])['path'] === '/api/households/shopping/lists/list%2Fone',
    'List identifiers are encoded as a single path segment.',
);
$assert(
    resolveMealieRoute('check-item', ['id' => 'item-1'])['method'] === 'PUT',
    'Checking an item maps to the Mealie update method.',
);
$assert(
    resolveMealieRoute('delete-item', ['id' => 'item-1'])['method'] === 'DELETE',
    'Deleting an item maps to the Mealie delete method.',
);
$throws(
    static fn () => resolveMealieRoute('proxy', ['id' => '/anything']),
    'The API proxy rejects arbitrary routes.',
);

$update = checkedItemUpdate([
    'id' => 'item-1',
    'checked' => false,
    'display' => '2 apples',
    'untrusted' => 'discard this',
]);
$assert(
    $update['checked'] === true && $update['display'] === '2 apples' && !isset($update['untrusted']),
    'Item updates preserve supported Mealie fields and ignore arbitrary client fields.',
);

$listItems = [
    ['id' => 'checked-here', 'checked' => true],
    ['id' => 'checked-before', 'checked' => true],
    ['id' => 'unchecked', 'checked' => false],
];
$deleteItems = checkedDuringSession($listItems, ['checked-here']);
$assert(
    count($deleteItems) === 1 && $deleteItems[0]['id'] === 'checked-here',
    'Only items still checked and checked in this session are eligible for deletion.',
);
$assert(
    shouldCelebrateCompletion([['checked' => true]], true, false),
    'Normal completion celebrates a fully checked non-empty list.',
);
$assert(
    !shouldCelebrateCompletion([['checked' => true]], true, true)
        && !shouldCelebrateCompletion([['checked' => false]], true, false)
        && !shouldCelebrateCompletion([], true, false)
        && !shouldCelebrateCompletion([['checked' => true]], false, false),
    'Celebration respects incomplete lists, reduced motion, early exits, and empty lists.',
);

$manifest = json_decode(
    (string) file_get_contents(__DIR__ . '/../manifest.webmanifest'),
    true,
    512,
    JSON_THROW_ON_ERROR,
);
$assert(
    $manifest['display'] === 'standalone' && $manifest['scope'] === '/' && $manifest['start_url'] === '/',
    'PWA manifest is installable and scoped to the app root.',
);
$page = (string) file_get_contents(__DIR__ . '/../index.php');
$assert(
    strpos($page, 'for="supermarket-select"') < strpos($page, 'for="list-select"'),
    'Supermarket selection appears before shopping-list selection.',
);
$assert(
    str_contains($page, 'background-attribution')
        && str_contains((string) file_get_contents(__DIR__ . '/../.htaccess'), 'img-src \'self\' data: https://images.unsplash.com'),
    'The desktop Unsplash sidebar background is attributed and permitted by the image policy.',
);
$apacheConfig = (string) file_get_contents(__DIR__ . '/../.htaccess');
$assert(
    str_contains($apacheConfig, 'frame-ancestors https://jcrooke.cloudflareaccess.com https://framer.jcrooke.net')
        && str_contains($apacheConfig, 'Header onsuccess unset Content-Security-Policy')
        && str_contains($apacheConfig, 'Header always unset X-Frame-Options')
        && !str_contains($page, 'frame-ancestors')
        && !str_contains($page, 'X-Frame-Options'),
    'Apache permits only the requested framing origins without conflicting PHP security headers.',
);
$serviceWorker = (string) file_get_contents(__DIR__ . '/../sw.js');
$assert(
    str_contains($serviceWorker, 'fetch(request, { cache: "no-cache" })')
        && str_contains($serviceWorker, 'url.pathname === "/api.php"')
        && str_contains($serviceWorker, 'caches.match(request, { ignoreSearch: true })'),
    'The service worker refreshes app resources online, supports cached fallback, and excludes API responses.',
);
foreach ($manifest['icons'] as $icon) {
    $iconBytes = file_get_contents(__DIR__ . '/..' . $icon['src']);
    $dimensions = is_string($iconBytes) && substr($iconBytes, 0, 8) === "\x89PNG\r\n\x1a\n"
        ? unpack('Nwidth/Nheight', substr($iconBytes, 16, 8))
        : false;
    $expectedSize = (int) explode('x', $icon['sizes'])[0];
    $assert(
        is_array($dimensions)
            && $dimensions['width'] === $expectedSize
            && $dimensions['height'] === $expectedSize,
        "PWA icon {$icon['src']} matches its declared dimensions.",
    );
}

fwrite(STDOUT, "OK: {$checks} PHP checks passed.\n");
