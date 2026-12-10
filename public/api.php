<?php

declare(strict_types=1);

require_once __DIR__ . '/../app/bootstrap.php';
startSecureSession();

use MealieShopping\MealieApiException;
use MealieShopping\MealieClient;
use function MealieShopping\checkedItemUpdate;
use function MealieShopping\normalizeSettings;
use function MealieShopping\publicSettings;

try {
    $action = (string) ($_GET['action'] ?? '');
    $method = (string) ($_SERVER['REQUEST_METHOD'] ?? '');

    if ($action === 'session') {
        requireMethod('GET');
        sendJson([
            'csrfToken' => $_SESSION['csrf'],
            'settings' => isset($_SESSION['settings']) ? publicSettings($_SESSION['settings']) : null,
            'preferences' => [
                'lastShoppingListId' => (string) ($_SESSION['lastShoppingListId'] ?? ''),
                'lastSupermarketId' => (string) ($_SESSION['lastSupermarketId'] ?? ''),
            ],
        ]);
    }

    if ($action === 'save-settings') {
        requireMethod('POST');
        requireSameOriginAndCsrf();
        $input = readJsonBody();
        $settings = normalizeSettings($input, $_SESSION['settings'] ?? null);
        session_regenerate_id(true);
        $_SESSION['settings'] = $settings;
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        sendJson([
            'csrfToken' => $_SESSION['csrf'],
            'settings' => publicSettings($settings),
        ]);
    }

    if ($action === 'preferences') {
        requireMethod('POST');
        requireSameOriginAndCsrf();
        $input = readJsonBody();
        foreach (['lastShoppingListId', 'lastSupermarketId'] as $key) {
            $value = trim((string) ($input[$key] ?? ''));
            if (strlen($value) > 200 || preg_match('/[\x00-\x1f\x7f]/', $value)) {
                sendJson(['error' => 'The selected preference is invalid.'], 400);
            }
            if ($key === 'lastSupermarketId' && $value !== '') {
                $configured = array_column($_SESSION['settings']['supermarkets'] ?? [], 'id');
                if (!in_array($value, $configured, true)) {
                    $value = '';
                }
            }
            $_SESSION[$key] = $value;
        }
        sendJson(['ok' => true]);
    }

    $settings = $_SESSION['settings'] ?? null;
    if (!is_array($settings)) {
        sendJson(['error' => 'Configure Mealie in Settings first.'], 400);
    }
    $client = new MealieClient($settings);

    if ($action === 'lists') {
        requireMethod('GET');
        sendJson($client->request('lists'));
    }
    if ($action === 'list') {
        requireMethod('GET');
        sendJson($client->request('list', ['id' => $_GET['id'] ?? '']));
    }
    if ($action === 'check-item') {
        requireMethod('PUT');
        requireSameOriginAndCsrf();
        $input = readJsonBody();
        $item = $input['item'] ?? null;
        if (!is_array($item)) {
            sendJson(['error' => 'Shopping item data is required.'], 400);
        }
        sendJson($client->request('check-item', ['id' => $_GET['id'] ?? ''], checkedItemUpdate($item)));
    }
    if ($action === 'delete-item') {
        requireMethod('DELETE');
        requireSameOriginAndCsrf();
        $client->request('delete-item', ['id' => $_GET['id'] ?? '']);
        sendJson(['ok' => true]);
    }

    sendJson(['error' => 'Unsupported action.'], 404);
} catch (InvalidArgumentException $error) {
    sendJson(['error' => $error->getMessage()], 400);
} catch (MealieApiException $error) {
    sendJson(['error' => $error->getMessage()], $error->getCode() ?: 502);
} catch (Throwable) {
    sendJson(['error' => 'The request could not be completed.'], 500);
}
