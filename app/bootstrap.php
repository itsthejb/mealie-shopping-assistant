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
    return isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== '' && strtolower($_SERVER['HTTPS']) !== 'off';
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

    $expectedScheme = isHttpsRequest() ? 'https' : 'http';
    $expectedHost = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $originParts = parse_url($origin);
    if (
        !is_array($originParts)
        || strtolower((string) ($originParts['scheme'] ?? '')) !== $expectedScheme
        || strtolower((string) ($originParts['host'] ?? '')) !== strtolower((string) (parse_url('//' . $expectedHost, PHP_URL_HOST) ?: ''))
        || (int) ($originParts['port'] ?? ($expectedScheme === 'https' ? 443 : 80))
            !== (int) (parse_url('//' . $expectedHost, PHP_URL_PORT) ?? ($expectedScheme === 'https' ? 443 : 80))
    ) {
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
