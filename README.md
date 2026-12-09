# Mealie Shopping Assistant

[![Prepare release](https://img.shields.io/github/actions/workflow/dispatch/itsthejb/mealie-shopping-assistant/prepare-release.yml?label=Prepare%20release)](https://github.com/itsthejb/mealie-shopping-assistant/actions/workflows/prepare-release.yml)

Mealie Shopping Assistant has two independent clients for working through a Mealie shopping list:

- **Chrome extension** (`extension/`): a side panel that opens supermarket searches in a separate tab.
- **iOS app** (`ios/`): a SwiftUI app that shows the shopping controls beside an in-app supermarket browser.

Both clients leave product selection, adding products to a cart, and purchasing to you. Neither automates a supermarket cart.

## Chrome extension

### Install and configure

1. Download or clone this repository.
2. In Chrome, open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
3. Select the `extension/` folder.
4. In the side panel, enter your Mealie base URL and API token, then add one or more supermarkets with search URLs containing exactly one `%s` or `{query}` placeholder. Save settings and grant access to the Mealie host when Chrome asks.

The extension remembers the last selected shopping list and supermarket locally. Choose the supermarket and shopping list before selecting **Start shopping**; if a saved supermarket is no longer configured, the first configured supermarket is selected. Start loads unchecked items and opens searches in a separate tab, reusing that tab for the session. **Got it** marks an item checked in Mealie and searches the next item; **Skip it** leaves it unchecked and moves on; **Done** ends the session. On normal completion, it offers to delete only items checked during that session. Existing single-supermarket settings are migrated automatically.

The extension requests access only to the configured Mealie origin. It does not request supermarket host access and never selects or adds products to a cart.

### Development and release

Run `npm test` from the repository root to execute the extension tests. No build step is needed; Chrome loads its JavaScript modules directly from `extension/`.

The root `version.json` is the release-version source of truth. Its `version` value is shared by the Chrome extension and iOS app; Tuist reads it for iOS `MARKETING_VERSION`. The `build` value supplies the iOS `CURRENT_PROJECT_VERSION` and is maintained separately.

To prepare a release:

1. Run **Prepare release** from the repository's Actions tab and enter the next Chrome-compatible numeric version.
2. Review and merge the generated release pull request, which updates both `version.json` and `extension/manifest.json`.
3. Merging the release PR automatically creates the matching version tag and a draft GitHub release, then attaches `extension.zip`.
4. Review and publish the draft release. Published-release validation checks that the tag, extension manifest, and shared iOS version match and are Chrome-valid.
5. To install, download `extension.zip`, extract it, and select the extracted folder containing `manifest.json` with Chrome's **Load unpacked** option. The ZIP contains only extension runtime files, placed directly at its root.

The release preparation workflow validates versions containing 1 to 4 dot-separated numeric components, each from 0 to 65535. A release PR must target `main` and use the generated `release/<version>` branch and matching title. The release workflow refuses to replace an existing tag or release. iOS releases remain manual; there is no separate iOS release workflow.

## iOS app

The app is managed by [Tuist](https://tuist.io/) and uses Apple's [Swift OpenAPI Generator](https://github.com/apple/swift-openapi-generator) with the Mealie API specification at `ios/Specs/openapi.json`. The generator input is normalized from that source spec because the generator currently does not support `null` branches in `anyOf` and Mealie date-time values should remain lossless strings rather than be parsed by a strict ISO 8601 decoder. Regenerate it with `python3 Scripts/normalize-openapi.py` from `ios/` after updating the source spec. The build plugin generates a client for the shopping-list operations; generated sources and Xcode projects are not checked in. Install [mise](https://mise.jdx.dev/) and run `mise install` from the repository root to install the pinned Node.js, Python, and Tuist versions. Xcode with the iOS 27 SDK is a separate system requirement; then from `ios/` run:

```sh
tuist generate
xcodebuild test -workspace MealieShoppingAssistant.xcworkspace -scheme MealieShoppingAssistant -destination 'platform=iOS Simulator,name=iPhone 17'
```

Generated Xcode projects, workspaces, and local build/cache output are ignored by Git. The app uses `URLSession` for Mealie's shopping-list API, stores its API key in Apple Keychain, and stores the Mealie URL, configured supermarkets, last-used list, and last-selected supermarket in `UserDefaults`. Choose a configured supermarket on the shopping-list screen before selecting **Go Shopping**. If the saved supermarket has been removed, the first configured supermarket is selected. Existing single-supermarket settings are migrated automatically. Search results are displayed in an in-app WebKit view; users choose and add products themselves.

## Privacy

The extension stores its configuration, supermarket search templates, and last-selected supermarket in local Chrome storage. The iOS app stores its token in Keychain and its supermarket configurations and selection in `UserDefaults`. Both send the token only to the configured Mealie instance. Neither client automates supermarket interactions or makes purchases.

## Asset attribution

The extension toolbar icon is the bundled [32×32 Mealie favicon](https://github.com/mealie-recipes/mealie/blob/mealie-next/frontend/public/icons/favicon-32x32.png), and its sidebar uses the supplied [Mealie maskable icon](https://github.com/mealie-recipes/mealie/blob/mealie-next/frontend/public/icons/android-chrome-maskable-512x512.png). The iOS app icon and launch image use that Mealie maskable icon. Mealie is licensed under [AGPL-3.0](https://github.com/mealie-recipes/mealie/blob/mealie-next/LICENSE).
