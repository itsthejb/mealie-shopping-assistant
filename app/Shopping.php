<?php

declare(strict_types=1);

namespace MealieShopping;

use InvalidArgumentException;

/**
 * Return the fixed Mealie API route for one supported operation.
 *
 * @param array<string, mixed> $parameters
 * @return array{method: string, path: string}
 */
function resolveMealieRoute(string $action, array $parameters = []): array
{
    if ($action === 'lists') {
        return ['method' => 'GET', 'path' => '/api/households/shopping/lists?page=1&perPage=-1'];
    }

    if (!in_array($action, ['list', 'check-item', 'delete-item'], true)) {
        throw new InvalidArgumentException('Unsupported Mealie action.');
    }

    $id = (string) ($parameters['id'] ?? '');
    if ($id === '' || strlen($id) > 200 || preg_match('/[\x00-\x1f\x7f]/', $id)) {
        throw new InvalidArgumentException('A valid Mealie resource identifier is required.');
    }
    $encodedId = rawurlencode($id);

    return match ($action) {
        'list' => ['method' => 'GET', 'path' => "/api/households/shopping/lists/{$encodedId}"],
        'check-item' => ['method' => 'PUT', 'path' => "/api/households/shopping/items/{$encodedId}"],
        'delete-item' => ['method' => 'DELETE', 'path' => "/api/households/shopping/items/{$encodedId}"],
    };
}

/**
 * Build the item update fields expected by Mealie, excluding unrelated client input.
 *
 * @param array<string, mixed> $item
 * @return array<string, mixed>
 */
function checkedItemUpdate(array $item): array
{
    $allowedFields = [
        'shoppingListId',
        'position',
        'quantity',
        'foodId',
        'labelId',
        'unitId',
        'extras',
        'food',
        'unit',
        'referencedRecipe',
        'note',
        'display',
        'recipeReferences',
    ];
    $update = ['checked' => true];
    foreach ($allowedFields as $field) {
        if (array_key_exists($field, $item)) {
            $update[$field] = $item[$field];
        }
    }

    return $update;
}

/**
 * @param list<array<string, mixed>> $listItems
 * @param list<string> $sessionCheckedIds
 * @return list<array<string, mixed>>
 */
function checkedDuringSession(array $listItems, array $sessionCheckedIds): array
{
    $sessionIds = array_fill_keys($sessionCheckedIds, true);

    return array_values(array_filter(
        $listItems,
        static fn (array $item): bool => ($item['checked'] ?? false) === true
            && isset($sessionIds[(string) ($item['id'] ?? '')]),
    ));
}

/**
 * @param list<array<string, mixed>> $items
 */
function shouldCelebrateCompletion(array $items, bool $completedNormally, bool $prefersReducedMotion): bool
{
    if (!$completedNormally || $prefersReducedMotion || $items === []) {
        return false;
    }

    foreach ($items as $item) {
        if (($item['checked'] ?? false) !== true) {
            return false;
        }
    }

    return true;
}
