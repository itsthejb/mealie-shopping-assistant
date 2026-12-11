# Mealie Shopping Assistant

Mealie Shopping Assistant is one responsive, installable web app for working through Mealie shopping lists beside a supermarket. It replaces the former Chrome extension and iOS app; their separate clients and release paths have been retired.

On desktop, the supermarket appears on the left and the full shopping controls on the right. On portrait phones, the supermarket uses the upper viewport and the controls stay in a scrollable, expandable panel anchored at the bottom, with safe-area spacing for device edges and the on-screen keyboard. The app uses PHP and browser-native HTML, CSS, and JavaScript; there are no runtime JavaScript or PHP package dependencies.

## Requirements and installation

- PHP 8.5 or later, with the `curl` extension enabled.
- A web server configured to use the repository root as its document root and to execute PHP files.
- HTTPS for deployment and home-screen installation (except localhost). Protect the deployment behind trusted access and use a private deployment appropriate for the Mealie data it can access.
- The PHP host must be able to connect to your Mealie instance. Self-hosted and private-network Mealie URLs are supported.

For local development, run `php -S 127.0.0.1:8080` from the repository root and visit `http://127.0.0.1:8080`. The PHP built-in server is for development, not public deployment.

The root `index.php` and `api.php` serve the app at the subdomain root. Protect source and repository metadata from direct web access: the included `.htaccess` denies requests to source/test directories and hidden files on Apache. Apache must have `mod_headers` enabled and allow `.htaccess` overrides for `FileInfo`, `Indexes`, and `Options` (for example, `AllowOverride FileInfo Indexes Options`).

The Apache configuration also sets the app's Content Security Policy and allows it to be framed only by `https://jcrooke.cloudflareaccess.com` and `https://framer.jcrooke.net`. It removes `X-Frame-Options`, whose `DENY` or `SAMEORIGIN` values would conflict with the CSP allowlist. If a browser still reports another `frame-ancestors` policy, inspect the response headers from Apache and any reverse proxy/CDN: multiple CSP policies are all enforced, so a separate `frame-ancestors 'none'` header must also be removed at the layer adding it.

For Nginx, add equivalent source-protection rules and configure the same CSP policy and removal of `X-Frame-Options` in the server configuration. Example source-protection rules:

```nginx
location ~ ^/(app|tests|scripts|\.git|\.github)(/|$) { deny all; }
location ~ /\. { deny all; }
```

Open the deployed site and choose **Settings**. Enter the Mealie hostname (for example, `mealie.example.com`) or a full URL. A hostname defaults to HTTPS; include `http://` or `https://` explicitly when needed, such as for an HTTP-only private-network instance. Add a Mealie API token and any number of supermarkets. Each supermarket search URL must contain exactly one `%s` or `{query}` placeholder, for example `https://shop.example/search?q=%s`. Select a supermarket and shopping list, then choose **Start shopping**. The app remembers the last choices in your browser session and preselects the only available list or the first configured supermarket when no previous choice is available.

When TLS is terminated by Apache or Cloudflare before PHP, forward `X-Forwarded-Proto: https` (and, when applicable, `X-Forwarded-Host`/`X-Forwarded-Port`) through the trusted proxy. Cloudflare `CF-Visitor: {"scheme":"https"}` and Apache `X-Forwarded-Proto` are also recognized for secure session cookies and same-origin validation.

Unchecked items are searched by ingredient name, with Mealie substitutions available as alternate searches. **Got it** checks the item in Mealie and advances; **Skip it** leaves it unchecked. Finishing the entire list asks whether to delete items checked during this session; canceling keeps them. **Done** ends early without a deletion prompt. The app never selects products, manages a supermarket cart, or makes purchases.

The supermarket is shown in an embedded browser context where that site allows framing. Some supermarkets send `X-Frame-Options` or Content Security Policy `frame-ancestors` rules that prevent embedding; the browser enforces the supermarket's policy, which this app cannot bypass. For example, Ocado's `frame-ancestors 'self' https://*.osp.tech` permits only pages from Ocado itself and matching `osp.tech` subdomains to frame its site. Only Ocado can authorize another embedding origin. Use **Open supermarket separately** instead; shopping controls remain available in the app.

On desktop, the shopping-controls sidebar also uses a rotating selection of curated Unsplash supermarket and food photographs. The image source and Unsplash links are shown below the sidebar. This background is omitted on mobile to keep the shopping panel focused and light.

To install on a phone or desktop, open the HTTPS site in a supported browser and use its **Install app** or **Add to Home Screen** action. The manifest supplies install metadata and icons. The service worker refreshes the app shell and static assets when online and uses its cache as an offline fallback; Mealie API data, credentials, Unsplash photos, and supermarket pages are never cached.

## Security and privacy

The Mealie API token is stored only in the server-side PHP session. It is not returned to frontend code, browser storage, logs, or supermarket sites. Use HTTPS for Mealie connections when available; the token is not encrypted in transit if you configure Mealie over HTTP. The session cookie is `HttpOnly`, `SameSite=Strict`, and `Secure` on HTTPS; saving settings rotates the session identifier. State-changing requests require both a same-origin `Origin`/`Referer` and a session CSRF token. Configure reverse proxies to set the PHP `HTTPS` server variable for TLS requests.

The app validates Mealie and supermarket URLs as HTTP(S) URLs without embedded credentials. The server-side Mealie client maps only the list, list-item, check-item, and delete-item actions to fixed Mealie API paths; it is not an arbitrary URL proxy. Requests have connect/total timeouts, redirects are disabled, and responses are size-limited. Responses are rendered as text rather than HTML. The app's Content Security Policy allows this app to be framed only by the two configured HTTPS parent origins above, and permits HTTP(S) supermarket frames. It does not change a supermarket's own framing policy.

Each visitor's settings and last selections are isolated in their PHP session. Session storage and access to the site should be protected by the deployment. Do not expose this app publicly without trusted access controls.

## Development

Run the PHP test suite with:

```sh
php tests/run.php
php -l index.php
php -l api.php
find app tests -name '*.php' -print0 | xargs -0 -n1 php -l
```

GitHub Actions runs the PHP 8.5 syntax checks and test suite for pull requests and pushes to `main` under the existing `npm test` required-check name.

Deploy the PHP application with the repository root as the web server's document root; there are no app-specific release workflows or generated release bundles.

## Asset attribution

The PWA icon is the Mealie maskable icon from [Mealie](https://github.com/mealie-recipes/mealie/blob/mealie-next/frontend/public/icons/android-chrome-maskable-512x512.png). Desktop sidebar backgrounds are curated images served by [Unsplash](https://unsplash.com). Mealie is licensed under [AGPL-3.0](https://github.com/mealie-recipes/mealie/blob/mealie-next/LICENSE).
