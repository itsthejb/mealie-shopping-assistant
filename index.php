<?php

declare(strict_types=1);

header("Content-Security-Policy: default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https://images.unsplash.com; connect-src 'self'; frame-src http: https:");
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header('Cache-Control: no-cache');
?>
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
    <meta name="theme-color" content="#15362d">
    <meta name="description" content="Work through a Mealie shopping list beside your supermarket.">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="icon" href="/assets/icons/icon-192.png" type="image/png">
    <link rel="apple-touch-icon" href="/assets/icons/icon-192.png">
    <link rel="stylesheet" href="/assets/app.css">
    <title>Mealie Shopping Assistant</title>
  </head>
  <body>
    <main class="workspace">
      <section class="store-pane" aria-label="Supermarket">
        <div class="store-toolbar">
          <div class="brand">
            <img src="/assets/icons/icon-192.png" alt="">
            <h1>Shopping assistant</h1>
          </div>
          <a id="open-store" class="button secondary" href="" target="_blank" rel="noopener noreferrer" hidden>Open supermarket separately</a>
        </div>
        <div id="store-placeholder" class="store-placeholder">
          <p>Choose a list and supermarket to begin.</p>
          <p>Searches open here when the store permits embedding. You choose products and add them to your cart.</p>
        </div>
        <iframe id="store-frame" title="Supermarket search" referrerpolicy="no-referrer" allow="clipboard-read; clipboard-write" hidden></iframe>
        <p id="store-hint" class="store-hint" hidden>
          Some supermarkets block embedding. Use <strong>Open supermarket separately</strong>; your shopping controls will stay here.
        </p>
      </section>

      <section id="control-panel" class="control-panel" aria-label="Shopping controls">
        <header class="panel-header">
          <div>
            <p class="eyebrow">MEALIE SHOPPING</p>
            <h2>Shopping controls</h2>
          </div>
          <button id="expand-panel" class="icon-button" type="button" aria-expanded="false" aria-controls="panel-content">Expand controls</button>
        </header>
        <div id="panel-content" class="panel-content">
          <details id="settings">
            <summary>Settings</summary>
            <form id="settings-form">
              <label for="mealie-url">Mealie URL</label>
              <input id="mealie-url" name="mealieUrl" type="text" inputmode="url" placeholder="mealie.example.com or https://mealie.example.com" autocomplete="url" required>
              <p class="hint">Enter a hostname to use HTTPS, or include http:// or https:// for a full URL.</p>

              <label for="api-token">Mealie API token</label>
              <input id="api-token" name="apiToken" type="password" autocomplete="new-password" placeholder="Stored securely in this session">
              <p class="hint">The token stays in the server-side session and is never sent to supermarket sites.</p>

              <div class="section-title">
                <h3>Supermarkets</h3>
                <button id="add-supermarket" class="secondary" type="button">Add supermarket</button>
              </div>
              <div id="supermarket-editor" class="supermarket-editor"></div>
              <p class="hint">Each search URL needs exactly one <code>%s</code> or <code>{query}</code> placeholder.</p>
              <button type="submit">Save settings and connect</button>
            </form>
          </details>

          <section aria-labelledby="list-heading">
            <div class="section-title">
              <h3 id="list-heading">Shopping list</h3>
              <button id="refresh-lists" class="secondary" type="button" disabled>Refresh</button>
            </div>
            <label for="supermarket-select">Choose a supermarket</label>
            <select id="supermarket-select" disabled>
              <option value="">Add a supermarket in Settings</option>
            </select>
            <label for="list-select">Choose a list</label>
            <select id="list-select" disabled>
              <option value="">Configure Mealie to load lists</option>
            </select>
            <button id="start-shopping" type="button" disabled>Start shopping</button>
          </section>

          <section id="current-item" class="current-item" aria-live="polite" hidden>
            <div class="item-heading">
              <div>
                <p id="item-counter" class="eyebrow"></p>
                <h3 id="item-name"></h3>
              </div>
              <p id="item-details" class="item-details"></p>
            </div>
            <div id="item-metadata" class="item-metadata" hidden>
              <span id="item-label" class="item-label" hidden></span>
              <p id="item-description" hidden></p>
            </div>
            <div id="substitutions" class="substitutions"></div>
            <div class="actions">
              <button id="got-it" type="button">Got it</button>
              <button id="skip-it" class="secondary" type="button">Skip it</button>
              <button id="done" class="secondary" type="button">Done</button>
            </div>
          </section>

          <p id="status" role="status" aria-live="polite">Configure Mealie to get started.</p>
        </div>
        <footer id="background-attribution" class="background-attribution">
          Desktop background theme: supermarket, food. Photos from
          <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer">Unsplash</a> ·
          <a id="background-source" href="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&amp;fit=crop&amp;w=1200&amp;q=80" target="_blank" rel="noopener noreferrer">Photo source</a>
        </footer>
      </section>
    </main>

    <div id="celebration-layer" class="celebration-layer" aria-hidden="true"></div>
    <dialog id="delete-confirmation" aria-labelledby="delete-confirmation-title" aria-describedby="delete-item-count">
      <form method="dialog">
        <h2 id="delete-confirmation-title">Delete checked items?</h2>
        <p id="delete-item-count"></p>
        <div class="actions">
          <button class="secondary" type="submit" value="cancel">Keep items</button>
          <button type="submit" value="delete">Delete checked items</button>
        </div>
      </form>
    </dialog>
    <script src="/assets/app.js" defer></script>
  </body>
</html>
