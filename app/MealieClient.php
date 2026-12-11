<?php

declare(strict_types=1);

namespace MealieShopping;

use RuntimeException;

final class MealieApiException extends RuntimeException
{
}

final class MealieClient
{
    /**
     * @param array{mealieUrl: string, apiToken: string} $settings
     */
    public function __construct(private readonly array $settings)
    {
    }

    /**
     * @param array<string, mixed> $parameters
     * @param array<string, mixed>|null $body
     */
    public function request(string $action, array $parameters = [], ?array $body = null): mixed
    {
        $route = resolveMealieRoute($action, $parameters);
        $url = rtrim($this->settings['mealieUrl'], '/') . $route['path'];
        $curl = curl_init($url);
        if ($curl === false) {
            throw new MealieApiException('Could not start a connection to Mealie.', 502);
        }

        $responseBody = '';
        $responseTooLarge = false;
        $headers = [
            'Accept: application/json',
            'Authorization: Bearer ' . $this->settings['apiToken'],
        ];
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
        }
        $options = [
            CURLOPT_CUSTOMREQUEST => $route['method'],
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$responseBody, &$responseTooLarge): int {
                if (strlen($responseBody) + strlen($chunk) > 2_000_000) {
                    $responseTooLarge = true;
                    return 0;
                }
                $responseBody .= $chunk;
                return strlen($chunk);
            },
        ];
        if ($body !== null) {
            $options[CURLOPT_POSTFIELDS] = json_encode($body, JSON_THROW_ON_ERROR);
        }
        curl_setopt_array($curl, $options);

        $success = curl_exec($curl);
        $curlError = curl_error($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);

        if ($success === false) {
            if ($responseTooLarge) {
                throw new MealieApiException('Mealie response exceeded the 2 MB limit.', 502);
            }
            throw new MealieApiException(
                $curlError === '' ? 'Could not connect to Mealie.' : 'Mealie request failed: ' . $curlError,
                502,
            );
        }
        if ($status < 200 || $status >= 300) {
            $decoded = json_decode($responseBody, true);
            $detail = is_array($decoded) && is_string($decoded['detail'] ?? null)
                ? trim(preg_replace('/[\x00-\x1f\x7f]/', ' ', $decoded['detail']) ?? '')
                : '';
            $detail = str_replace($this->settings['apiToken'], '[redacted]', $detail);
            if (preg_match('/\A.{0,500}/us', $detail, $limitedDetail) === 1) {
                $detail = $limitedDetail[0];
            } elseif ($detail !== '') {
                $detail = 'Mealie returned an error.';
            }
            $message = 'Mealie request failed (' . $status . ')';
            if ($detail !== '') {
                $message .= ': ' . $detail;
            }
            throw new MealieApiException($message, 502);
        }
        if ($status === 204 || $responseBody === '') {
            return null;
        }

        try {
            return json_decode($responseBody, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new MealieApiException('Mealie returned an invalid JSON response.', 502);
        }
    }
}
