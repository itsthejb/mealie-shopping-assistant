<?php

declare(strict_types=1);

require_once __DIR__ . '/Settings.php';
require_once __DIR__ . '/Shopping.php';
require_once __DIR__ . '/MealieClient.php';

function startSecureSession(): void
{
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    ini_set('session.cookie_samesite', 'Strict');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();

    if (!isset($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
}

function isHttpsRequest(): bool
{
    return isHttpsServer($_SERVER);
}

/**
 * @param array<string, mixed> $server
 */
function isHttpsServer(array $server): bool
{
    if (isset($server['HTTPS']) && $server['HTTPS'] !== '' && strtolower((string) $server['HTTPS']) !== 'off') {
        return true;
    }

    $forwardedProto = trim((string) ($server['HTTP_X_FORWARDED_PROTO'] ?? ''));
    $forwardedProtoValue = strtok($forwardedProto, ',');
    if (is_string($forwardedProtoValue) && strtolower(trim($forwardedProtoValue)) === 'https') {
        return true;
    }
    if (strtolower(trim((string) ($server['HTTP_X_FORWARDED_SSL'] ?? ''))) === 'on') {
        return true;
    }

    $forwarded = (string) ($server['HTTP_FORWARDED'] ?? '');
    if (preg_match('/(?:^|[;,]\s*)proto\s*=\s*"?https"?/i', $forwarded) === 1) {
        return true;
    }

    $cfVisitor = (string) ($server['HTTP_CF_VISITOR'] ?? '');
    try {
        $visitor = json_decode($cfVisitor, true, 8, JSON_THROW_ON_ERROR);
        if (is_array($visitor) && strtolower((string) ($visitor['scheme'] ?? '')) === 'https') {
            return true;
        }
    } catch (JsonException) {
        // Ignore malformed proxy metadata and use direct request TLS state.
    }

    return false;
}

/**
 * @param array<string, mixed> $server
 */
function isSameOrigin(array $server, string $origin): bool
{
    $originParts = parse_url(trim($origin));
    if (
        !is_array($originParts)
        || !isset($originParts['scheme'], $originParts['host'])
        || isset($originParts['user'], $originParts['pass'], $originParts['query'], $originParts['fragment'])
        || isset($originParts['path']) && trim((string) $originParts['path']) !== ''
    ) {
        return false;
    }

    $scheme = strtolower((string) $originParts['scheme']);
    if (!in_array($scheme, ['http', 'https'], true)) {
        return false;
    }
    $expectedScheme = isHttpsServer($server) ? 'https' : 'http';
    if ($scheme !== $expectedScheme) {
        return false;
    }

    $hostHeader = trim((string) ($server['HTTP_HOST'] ?? ''));
    $forwardedHost = trim((string) ($server['HTTP_X_FORWARDED_HOST'] ?? ''));
    if ($forwardedHost !== '' && isHttpsServer($server)) {
        $hostHeader = strtok($forwardedHost, ',') ?: $hostHeader;
    }
    $hostParts = parse_url('//' . $hostHeader);
    if (!is_array($hostParts) || empty($hostParts['host'])) {
        return false;
    }

    $originHost = strtolower((string) $originParts['host']);
    $requestHost = strtolower((string) $hostParts['host']);
    if ($originHost !== $requestHost) {
        return false;
    }

    $forwardedPort = trim((string) ($server['HTTP_X_FORWARDED_PORT'] ?? ''));
    $publicPort = $forwardedPort !== ''
        ? (int) strtok($forwardedPort, ',')
        : (isset($hostParts['port']) ? (int) $hostParts['port'] : ($scheme === 'https' ? 443 : 80));
    $originPort = isset($originParts['port'])
        ? (int) $originParts['port']
        : ($scheme === 'https' ? 443 : 80);

    return $publicPort === $originPort;
}

function sendJson(mixed $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
    exit;
}

function requireMethod(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
        header('Allow: ' . $method);
        sendJson(['error' => 'Method not allowed.'], 405);
    }
}

function requireSameOriginAndCsrf(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '' && isset($_SERVER['HTTP_REFERER'])) {
        $referer = parse_url($_SERVER['HTTP_REFERER']);
        if (is_array($referer) && isset($referer['scheme'], $referer['host'])) {
            $origin = $referer['scheme'] . '://' . $referer['host']
                . (isset($referer['port']) ? ':' . $referer['port'] : '');
        }
    }

    if (!isSameOrigin($_SERVER, (string) $origin)) {
        sendJson(['error' => 'Cross-origin request rejected.'], 403);
    }

    $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($provided) || !hash_equals((string) $_SESSION['csrf'], $provided)) {
        sendJson(['error' => 'Your session expired. Reload the page and try again.'], 403);
    }
}

/**
 * @return array<string, mixed>
 */
function readJsonBody(): array
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > 100_000) {
        sendJson(['error' => 'Request body is too large.'], 413);
    }
    $raw = file_get_contents('php://input');
    if (!is_string($raw) || strlen($raw) > 100_000) {
        sendJson(['error' => 'Request body is too large.'], 413);
    }
    try {
        $body = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        sendJson(['error' => 'Request body must be valid JSON.'], 400);
    }
    if (!is_array($body)) {
        sendJson(['error' => 'Request body must be a JSON object.'], 400);
    }

    return $body;
}
