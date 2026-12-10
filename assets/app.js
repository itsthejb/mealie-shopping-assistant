"use strict";

const $ = (selector) => document.querySelector(selector);
const elements = {
  settings: $("#settings"),
  settingsForm: $("#settings-form"),
  mealieUrl: $("#mealie-url"),
  apiToken: $("#api-token"),
  supermarketEditor: $("#supermarket-editor"),
  addSupermarket: $("#add-supermarket"),
  refreshLists: $("#refresh-lists"),
  listSelect: $("#list-select"),
  supermarketSelect: $("#supermarket-select"),
  startShopping: $("#start-shopping"),
  currentItem: $("#current-item"),
  itemCounter: $("#item-counter"),
  itemName: $("#item-name"),
  itemDetails: $("#item-details"),
  itemMetadata: $("#item-metadata"),
  itemLabel: $("#item-label"),
  itemDescription: $("#item-description"),
  substitutions: $("#substitutions"),
  gotIt: $("#got-it"),
  skipIt: $("#skip-it"),
  done: $("#done"),
  status: $("#status"),
  storeFrame: $("#store-frame"),
  storePlaceholder: $("#store-placeholder"),
  openStore: $("#open-store"),
  storeHint: $("#store-hint"),
  deleteConfirmation: $("#delete-confirmation"),
  deleteItemCount: $("#delete-item-count"),
  celebrationLayer: $("#celebration-layer"),
  controlPanel: $("#control-panel"),
  expandPanel: $("#expand-panel"),
  backgroundSource: $("#background-source"),
};

const state = {
  csrfToken: "",
  settings: null,
  preferences: { lastShoppingListId: "", lastSupermarketId: "" },
  lists: [],
  items: [],
  currentIndex: 0,
  activeListId: "",
  activeSupermarket: null,
  sessionCheckedIds: new Set(),
  busy: false,
};

const DESKTOP_BACKGROUNDS = [
  "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1506617420156-8e4536971650?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1543168256-418811576931?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=80",
];

function chooseDesktopBackground() {
  const index = Math.floor(Math.random() * DESKTOP_BACKGROUNDS.length);
  elements.controlPanel.classList.add(`background-${index + 1}`);
  elements.backgroundSource.href = DESKTOP_BACKGROUNDS[index];
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.dataset.error = String(isError);
}

async function api(action, { method = "GET", query = {}, body } = {}) {
  const search = new URLSearchParams({ action, ...query });
  const headers = { Accept: "application/json" };
  const options = { method, headers, credentials: "same-origin", cache: "no-store" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = state.csrfToken;
    options.body = JSON.stringify(body);
  } else if (method !== "GET") {
    headers["X-CSRF-Token"] = state.csrfToken;
  }

  const response = await fetch(`/api.php?${search}`, options);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`The app returned an unexpected response (${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(typeof result.error === "string" ? result.error : `Request failed (${response.status}).`);
  }
  return result;
}

function updateStartAvailability() {
  const hasSupermarket = state.settings?.supermarkets.some(
    ({ id }) => id === elements.supermarketSelect.value,
  );
  elements.startShopping.disabled = state.busy
    || !elements.listSelect.value
    || !hasSupermarket;
  elements.listSelect.disabled = state.busy || state.lists.length === 0;
  elements.supermarketSelect.disabled = state.busy || !state.settings?.supermarkets.length || Boolean(state.activeListId);
  elements.refreshLists.disabled = state.busy || !state.settings;
}

function setBusy(isBusy) {
  state.busy = isBusy;
  for (const button of [elements.gotIt, elements.skipIt, elements.done]) {
    button.disabled = isBusy;
  }
  updateStartAvailability();
}

function readSupermarketsFromEditor() {
  return [...elements.supermarketEditor.children].map((entry) => ({
    id: entry.dataset.supermarketId,
    name: entry.querySelector('[data-field="name"]').value,
    searchUrlTemplate: entry.querySelector('[data-field="searchUrlTemplate"]').value,
  }));
}

function refreshSupermarketEditorTitles() {
  [...elements.supermarketEditor.children].forEach((entry, index) => {
    const name = entry.querySelector('[data-field="name"]').value.trim();
    entry.querySelector("h4").textContent = name || `Supermarket ${index + 1}`;
  });
}

function renderSupermarketEditor(supermarkets = []) {
  elements.supermarketEditor.replaceChildren();
  supermarkets.forEach((supermarket, index) => {
    const entry = document.createElement("div");
    entry.className = "supermarket-entry";
    entry.dataset.supermarketId = supermarket.id || `market-${crypto.randomUUID()}`;

    const heading = document.createElement("div");
    heading.className = "section-title";
    const title = document.createElement("h4");
    title.textContent = supermarket.name || `Supermarket ${index + 1}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary remove-supermarket";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      entry.remove();
      refreshSupermarketEditorTitles();
    });
    heading.append(title, remove);

    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Supermarket name";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.required = true;
    nameInput.dataset.field = "name";
    nameInput.value = supermarket.name || "";
    nameInput.placeholder = "Local supermarket";
    nameInput.addEventListener("input", refreshSupermarketEditorTitles);
    nameLabel.append(nameInput);

    const templateLabel = document.createElement("label");
    templateLabel.textContent = "Search URL template";
    const templateInput = document.createElement("input");
    templateInput.type = "url";
    templateInput.inputMode = "url";
    templateInput.required = true;
    templateInput.dataset.field = "searchUrlTemplate";
    templateInput.value = supermarket.searchUrlTemplate || "";
    templateInput.placeholder = "https://shop.example/search?q=%s";
    templateLabel.append(templateInput);

    entry.append(heading, nameLabel, templateLabel);
    elements.supermarketEditor.append(entry);
  });
}

function renderSupermarketSelection(selectedId = "") {
  const supermarkets = state.settings?.supermarkets || [];
  elements.supermarketSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = supermarkets.length ? "Choose a supermarket" : "Add a supermarket in Settings";
  elements.supermarketSelect.append(placeholder);

  for (const supermarket of supermarkets) {
    const option = document.createElement("option");
    option.value = supermarket.id;
    option.textContent = supermarket.name;
    elements.supermarketSelect.append(option);
  }
  const validSavedSelection = supermarkets.some(({ id }) => id === selectedId);
  const selected = validSavedSelection ? selectedId : supermarkets[0]?.id || "";
  elements.supermarketSelect.value = selected;
  state.preferences.lastSupermarketId = selected;
  updateStartAvailability();
}

function buildItemPresentation(item) {
  const display = String(item.display || "").trim();
  const foodName = String(item.food?.name || "").trim();
  const unitName = String(item.unit?.name || "").trim();
  let name = foodName;
  let details = "";

  if (foodName) {
    if (display.toLocaleLowerCase().endsWith(foodName.toLocaleLowerCase())) {
      details = display.slice(0, display.length - foodName.length).trim();
    }
  } else {
    const quantityPrefix = /^((?:\d+\s+\d+\s*[/⁄]\s*\d+|\d+(?:\s*[/⁄]\s*\d+)?|\d*\.\d+|[½⅓⅔¼¾⅛⅜⅝⅞]))(?:\s+|$)/u;
    const match = display.match(quantityPrefix);
    if (match) {
      const quantity = match[1];
      let remainder = display.slice(match[0].length).trim();
      const commonUnits = new Set([
        "bag", "bags", "bottle", "bottles", "block", "blocks", "bunch", "bunches",
        "can", "cans", "carton", "cartons", "clove", "cloves", "cup", "cups",
        "dash", "dashes", "drop", "drops", "g", "gallon", "gallons", "gram", "grams",
        "handful", "handfuls", "kg", "kilogram", "kilograms", "litre", "litres",
        "liter", "liters", "loaf", "loaves", "millilitre", "millilitres", "milliliter",
        "milliliters", "ml", "ounce", "ounces", "oz", "pack", "packs", "package",
        "packages", "piece", "pieces", "pinch", "pinches", "pint", "pints", "pound",
        "pounds", "quart", "quarts", "lb", "lbs", "slice", "slices", "sprig",
        "sprigs", "stalk", "stalks", "tbsp", "tsp", "tablespoon", "tablespoons",
        "teaspoon", "teaspoons", "tin", "tins",
      ]);
      const remainderLower = remainder.toLocaleLowerCase();
      const unitLower = unitName.toLocaleLowerCase();
      const unitMatch = unitName
        && (remainderLower === unitLower || remainderLower.startsWith(`${unitLower} `))
        ? remainder.slice(0, unitName.length)
        : "";
      const firstWord = remainder.match(/^[^\s]+/)?.[0] || "";
      const unit = unitMatch || (commonUnits.has(firstWord.toLocaleLowerCase()) ? firstWord : "");
      details = [quantity, unit].filter(Boolean).join(" ");
      if (unit) remainder = remainder.slice(unit.length).trim();
      name = remainder;
    } else {
      name = display;
    }
  }

  if (!details) {
    const quantity = item.quantity === null || item.quantity === undefined || Number(item.quantity) === 1
      ? ""
      : String(item.quantity);
    details = [quantity, unitName].filter(Boolean).join(" ");
  }

  return {
    name: name || String(item.label?.name || "Shopping list item"),
    details,
    label: String(item.label?.name || "").trim(),
    description: String(item.note || "").trim(),
  };
}

function getSubstitutions(item) {
  return (Array.isArray(item.food?.substitutions) ? item.food.substitutions : [])
    .map((substitution) => ({
      name: String(substitution.substituteFood?.name || "").trim(),
      note: String(substitution.note || "").trim(),
    }))
    .filter(({ name }) => name);
}

function currentSupermarket() {
  return state.activeSupermarket
    || state.settings?.supermarkets.find(({ id }) => id === elements.supermarketSelect.value)
    || null;
}

function searchUrl(query) {
  const supermarket = currentSupermarket();
  if (!supermarket) {
    throw new Error("Choose a configured supermarket before shopping.");
  }
  const template = supermarket.searchUrlTemplate;
  const placeholders = template.match(/\{query\}|%s/g) || [];
  if (placeholders.length !== 1) {
    throw new Error("The supermarket search URL must contain exactly one query placeholder.");
  }
  const url = new URL(template.replace(placeholders[0], encodeURIComponent(query)));
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("The supermarket search URL is invalid.");
  }
  return url.href;
}

function navigateStore(query) {
  const url = searchUrl(query);
  elements.storePlaceholder.hidden = true;
  elements.storeFrame.hidden = false;
  elements.storeHint.hidden = false;
  elements.openStore.href = url;
  elements.openStore.hidden = false;
  elements.storeFrame.src = url;
}

function renderCurrentItem() {
  const item = state.items[state.currentIndex];
  if (!item) {
    elements.currentItem.hidden = true;
    return;
  }

  const presentation = buildItemPresentation(item);
  elements.currentItem.hidden = false;
  elements.itemCounter.textContent = `Item ${state.currentIndex + 1} of ${state.items.length}`;
  elements.itemName.textContent = presentation.name;
  elements.itemDetails.textContent = presentation.details;
  elements.itemDetails.hidden = !presentation.details;
  elements.itemLabel.textContent = presentation.label;
  elements.itemLabel.hidden = !presentation.label;
  elements.itemDescription.textContent = presentation.description;
  elements.itemDescription.hidden = !presentation.description;
  elements.itemMetadata.hidden = !presentation.label && !presentation.description;
  elements.substitutions.replaceChildren();

  for (const substitution of getSubstitutions(item)) {
    const row = document.createElement("div");
    row.className = "substitution";
    const label = document.createElement("span");
    label.textContent = substitution.note
      ? `${substitution.name} — ${substitution.note}`
      : substitution.name;
    const button = document.createElement("button");
    button.className = "secondary";
    button.type = "button";
    button.textContent = "Search";
    button.setAttribute("aria-label", `Search substitution ${substitution.name}`);
    button.addEventListener("click", () => {
      try {
        navigateStore(substitution.name);
      } catch (error) {
        setStatus(error.message, true);
      }
    });
    row.append(label, button);
    elements.substitutions.append(row);
  }

  const supermarket = currentSupermarket();
  setStatus(`Searching ${supermarket?.name || "supermarket"}. Choose and add products there yourself.`);
}

function renderLists(lists) {
  state.lists = Array.isArray(lists) ? lists : [];
  elements.listSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = state.lists.length ? "Choose a shopping list" : "No shopping lists found";
  elements.listSelect.append(placeholder);
  for (const list of state.lists) {
    const option = document.createElement("option");
    option.value = String(list.id);
    option.textContent = String(list.name || "Untitled list");
    elements.listSelect.append(option);
  }

  const savedId = state.preferences.lastShoppingListId;
  const hasSaved = state.lists.some((list) => String(list.id) === savedId);
  const selectedId = hasSaved ? savedId : state.lists.length === 1 ? String(state.lists[0].id) : "";
  elements.listSelect.value = selectedId;
  state.preferences.lastShoppingListId = selectedId;
  updateStartAvailability();
}

async function savePreferences() {
  await api("preferences", {
    method: "POST",
    body: {
      lastShoppingListId: state.preferences.lastShoppingListId,
      lastSupermarketId: state.preferences.lastSupermarketId,
    },
  });
}

async function loadLists() {
  if (!state.settings) {
    setStatus("Save your Mealie settings first.", true);
    return;
  }
  setBusy(true);
  try {
    const result = await api("lists");
    renderLists(result.items);
    setStatus(`${state.lists.length} shopping list${state.lists.length === 1 ? "" : "s"} found.`);
    await savePreferences();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function startShopping() {
  const listId = elements.listSelect.value;
  const supermarket = state.settings?.supermarkets.find(({ id }) => id === elements.supermarketSelect.value);
  if (!listId || !supermarket) return;

  setBusy(true);
  state.activeListId = "";
  state.sessionCheckedIds = new Set();
  state.activeSupermarket = supermarket;
  try {
    const result = await api("list", { query: { id: listId } });
    state.items = (Array.isArray(result.listItems) ? result.listItems : [])
      .filter((item) => item.checked !== true);
    state.currentIndex = 0;
    if (!state.items.length) {
      elements.currentItem.hidden = true;
      state.activeSupermarket = null;
      setStatus("This shopping list has no unchecked items.");
      return;
    }
    state.activeListId = listId;
    renderCurrentItem();
    navigateStore(buildItemPresentation(state.items[0]).name);
  } catch (error) {
    state.activeSupermarket = null;
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

function makeCelebration() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let index = 0; index < 36; index += 1) {
    const piece = document.createElement("span");
    piece.className = [
      "confetti",
      `confetti-position-${index % 12}`,
      `confetti-color-${index % 5}`,
      `confetti-delay-${index % 9}`,
      `confetti-drift-${index % 2}`,
    ].join(" ");
    elements.celebrationLayer.append(piece);
    piece.addEventListener("animationend", () => piece.remove(), { once: true });
  }
}

function confirmDeletion(itemsToDelete) {
  elements.deleteItemCount.textContent = itemsToDelete.length
    ? `Delete ${itemsToDelete.length} item${itemsToDelete.length === 1 ? "" : "s"} checked during this session from Mealie?`
    : "No items were checked during this session.";
  elements.deleteConfirmation.returnValue = "";
  elements.deleteConfirmation.showModal();
  return new Promise((resolve) => {
    elements.deleteConfirmation.addEventListener(
      "close",
      () => resolve(elements.deleteConfirmation.returnValue === "delete"),
      { once: true },
    );
  });
}

async function completeNormally() {
  const completedListId = state.activeListId;
  state.activeListId = "";
  state.items = [];
  state.currentIndex = 0;
  elements.currentItem.hidden = true;

  try {
    const result = await api("list", { query: { id: completedListId } });
    const listItems = Array.isArray(result.listItems) ? result.listItems : [];
    if (
      listItems.length > 0
      && listItems.every((item) => item.checked === true)
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      makeCelebration();
    }
    const checkedDuringSession = listItems.filter(
      (item) => item.checked === true && state.sessionCheckedIds.has(String(item.id)),
    );
    if (!(await confirmDeletion(checkedDuringSession))) {
      setStatus("Shopping session complete. Checked items were kept.");
      return;
    }

    let deleted = 0;
    for (const item of checkedDuringSession) {
      await api("delete-item", { method: "DELETE", query: { id: String(item.id) } });
      deleted += 1;
    }
    setStatus(deleted
      ? `Deleted ${deleted} checked item${deleted === 1 ? "" : "s"} from Mealie.`
      : "No items were checked during this session.");
  } catch (error) {
    setStatus(`Shopping finished, but checked items could not all be deleted. ${error.message}`, true);
  } finally {
    state.sessionCheckedIds = new Set();
    state.activeSupermarket = null;
    updateStartAvailability();
  }
}

async function advanceItem() {
  state.currentIndex += 1;
  if (state.currentIndex >= state.items.length) {
    await completeNormally();
    return;
  }
  renderCurrentItem();
  navigateStore(buildItemPresentation(state.items[state.currentIndex]).name);
}

async function markCurrentItem() {
  const item = state.items[state.currentIndex];
  if (!item || !state.activeListId) return;
  setBusy(true);
  try {
    await api("check-item", {
      method: "PUT",
      query: { id: String(item.id) },
      body: { item },
    });
    state.sessionCheckedIds.add(String(item.id));
    await advanceItem();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function skipCurrentItem() {
  if (!state.items[state.currentIndex]) return;
  setBusy(true);
  try {
    await advanceItem();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

function finishShopping() {
  state.items = [];
  state.currentIndex = 0;
  state.activeListId = "";
  state.activeSupermarket = null;
  state.sessionCheckedIds = new Set();
  elements.currentItem.hidden = true;
  updateStartAvailability();
  setStatus("Shopping session ended. Skipped items remain unchecked.");
}

elements.settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!elements.settingsForm.reportValidity()) return;
  setBusy(true);
  try {
    const result = await api("save-settings", {
      method: "POST",
      body: {
        mealieUrl: elements.mealieUrl.value,
        apiToken: elements.apiToken.value,
        supermarkets: readSupermarketsFromEditor(),
      },
    });
    state.csrfToken = result.csrfToken;
    state.settings = result.settings;
    elements.apiToken.value = "";
    elements.settings.open = false;
    renderSupermarketSelection(state.preferences.lastSupermarketId);
    setStatus("Settings saved in this browser session. Connecting to Mealie…");
    await loadLists();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
});

elements.addSupermarket.addEventListener("click", () => {
  renderSupermarketEditor([
    ...readSupermarketsFromEditor(),
    { id: `market-${crypto.randomUUID()}`, name: "", searchUrlTemplate: "" },
  ]);
});
elements.refreshLists.addEventListener("click", loadLists);
elements.listSelect.addEventListener("change", async () => {
  state.preferences.lastShoppingListId = elements.listSelect.value;
  updateStartAvailability();
  try {
    await savePreferences();
  } catch (error) {
    setStatus(error.message, true);
  }
});
elements.supermarketSelect.addEventListener("change", async () => {
  state.preferences.lastSupermarketId = elements.supermarketSelect.value;
  updateStartAvailability();
  try {
    await savePreferences();
  } catch (error) {
    setStatus(error.message, true);
  }
});
elements.startShopping.addEventListener("click", startShopping);
elements.gotIt.addEventListener("click", markCurrentItem);
elements.skipIt.addEventListener("click", skipCurrentItem);
elements.done.addEventListener("click", finishShopping);
elements.expandPanel.addEventListener("click", () => {
  const expanded = elements.controlPanel.classList.toggle("expanded");
  elements.expandPanel.setAttribute("aria-expanded", String(expanded));
  elements.expandPanel.textContent = expanded ? "Collapse" : "Expand controls";
});
elements.celebrationLayer.addEventListener("animationend", (event) => {
  if (event.target.classList.contains("confetti")) event.target.remove();
});

async function initialize() {
  chooseDesktopBackground();
  try {
    const session = await api("session");
    state.csrfToken = session.csrfToken;
    state.settings = session.settings;
    state.preferences = session.preferences || state.preferences;
    if (state.settings) {
      elements.mealieUrl.value = state.settings.mealieUrl;
      renderSupermarketEditor(state.settings.supermarkets);
      elements.settings.open = false;
      renderSupermarketSelection(state.preferences.lastSupermarketId);
      await loadLists();
    } else {
      renderSupermarketEditor([]);
      renderSupermarketSelection("");
      elements.settings.open = true;
      setStatus("Configure Mealie and add a supermarket to get started.");
    }
  } catch (error) {
    setStatus(error.message, true);
    elements.settings.open = true;
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      setStatus("Offline app-shell caching is unavailable in this browser.", true);
    });
  }
}

initialize();
