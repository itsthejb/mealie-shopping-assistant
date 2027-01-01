# User Requirements

## Document maintenance

- The project shall update this document whenever a user requirement is added or changed, keeping it current with the agreed product requirements.

## Configuration

- The user shall be able to configure the Mealie host URL and the API token used to access that Mealie instance.
- The application shall use the configured token only to communicate with the configured Mealie host.
- The user shall be able to add, edit, and remove one or more supermarkets, each with a name and a search URL containing a placeholder for the ingredient query.
- The application shall substitute the ingredient name into the selected supermarket's search URL, encoding it as required by that URL.
- The user shall be able to choose an available Mealie shopping list and a configured supermarket before starting a shopping session.
- The application shall remember the last-used shopping list and supermarket and restore those choices when they remain available. If a remembered choice is unavailable, the application shall select a valid available choice or ask the user to choose one before starting.

## Shopping session

- The application shall present the items in the selected shopping list that are not already checked.
- For each item, the application shall show its quantity and unit when provided, without including them in the supermarket search query.
- For each item, the application shall show its ingredient description, any distinct shopping-item note, its label or name and color when available, and any substitutions when available.
- The user shall be able to open a supermarket search for the current ingredient and manually choose the exact product and add it to their cart.
- The application shall not choose products, add products to a supermarket cart, or make purchases on the user's behalf.
- The user shall be able to mark an item as handled (“Got it”), which checks that item in Mealie, or skip it, which leaves it unchecked. The application shall then allow the user to continue item by item.
- The user shall be able to end a session early with “Done.”
- After the user has visited every item in the session, the application shall offer the user the option to confirm deletion of the items checked during that session. It shall delete only those session-checked items, and only after confirmation; declining shall leave them in the list.
- The application shall provide clear feedback when a shopping session or an item action is completed.

## Reliability and privacy

- The application shall clearly report unavailable data and failed Mealie operations and shall not indicate that a failed operation succeeded.
- The application shall provide understandable feedback while waiting for network operations and remain usable when a request fails or the network is unavailable.
- The application shall not expose the Mealie API token to supermarket search destinations.
- The application shall not transmit configuration or shopping-list data to services that are not needed for the user's requested operation.

## Usability

- The application shall present controls, item information, and operation results in a form that can be understood and used without relying on color alone.
- The application shall support keyboard and assistive-technology use, with meaningful names for controls and clear focus and status feedback.
- The application shall respect reduced-motion preferences and avoid motion that is necessary to understand or complete a task.
- The application shall remain usable across supported device sizes and input methods without requiring a particular screen layout or form factor.
