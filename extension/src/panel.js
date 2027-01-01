import {
  createApiTokenManagementUrl,
  createCheckedItemUpdate,
  createSearchUrl,
  getContrastingTextColor,
  getItemPresentation,
  getSubstitutions,
  normalizeSettings,
  shouldCelebrateCompletion,
} from "./core.js";
import {
  deleteShoppingItem,
  getShoppingList,
  getShoppingLists,
  markShoppingItemChecked,
} from "./mealie-api.js";
import {
  restoreShoppingListSelection,
  saveLastShoppingListId,
} from "./list-preference.js";
import {
  restoreSupermarketSelection,
  saveLastSupermarketId,
} from "./supermarket-preference.js";
import { chooseRandomBackground, DEFAULT_BACKGROUND_THEME } from "./backgrounds.js";
import { requestMealieOriginAccess } from "./permissions.js";
import { navigateSearchTab } from "./search-tab.js";
import { startCelebration } from "./celebration.js";
import { completeShoppingSession } from "./shopping-completion.js";

const background = chooseRandomBackground();
const backgroundLayer = document.querySelector("#background-image");
const celebrationLayer = document.querySelector("#celebration-layer");
backgroundLayer.style.setProperty(
  "--panel-background-image",
  `url("${background.imageUrl}")`,
);
const attribution = document.querySelector("#background-attribution");
attribution.append("Background photo (", document.createTextNode(DEFAULT_BACKGROUND_THEME), ") from ");
const unsplashLink = document.createElement("a");
unsplashLink.href = "https://unsplash.com";
unsplashLink.target = "_blank";
unsplashLink.rel = "noopener noreferrer";
unsplashLink.textContent = "Unsplash";
const sourceLink = document.createElement("a");
sourceLink.href = background.imageUrl;
sourceLink.target = "_blank";
sourceLink.rel = "noopener noreferrer";
sourceLink.textContent = "Photo source";
attribution.append(unsplashLink, " · ", sourceLink);

const elements = {
  settings: document.querySelector("#settings"),
  settingsForm: document.querySelector("#settings-form"),
  mealieUrl: document.querySelector("#mealie-url"),
  apiToken: document.querySelector("#api-token"),
  apiTokenManagement: document.querySelector("#api-token-management"),
  apiTokenManagementLink: document.querySelector("#api-token-management-link"),
  supermarketEditor: document.querySelector("#supermarket-editor"),
  addSupermarket: document.querySelector("#add-supermarket"),
  refreshLists: document.querySelector("#refresh-lists"),
  listSelect: document.querySelector("#list-select"),
  supermarketSelect: document.querySelector("#supermarket-select"),
  openSettings: document.querySelector("#open-settings"),
  startShopping: document.querySelector("#start-shopping"),
  currentItem: document.querySelector("#current-item"),
  itemCounter: document.querySelector("#item-counter"),
  itemInformation: document.querySelector("#item-information"),
  itemName: document.querySelector("#item-name"),
  itemDetails: document.querySelector("#item-details"),
  itemMetadata: document.querySelector("#item-metadata"),
  itemLabel: document.querySelector("#item-label"),
  itemDescription: document.querySelector("#item-description"),
  substitutions: document.querySelector("#substitutions"),
  gotIt: document.querySelector("#got-it"),
  skipIt: document.querySelector("#skip-it"),
  done: document.querySelector("#done"),
  status: document.querySelector("#status"),
  deleteConfirmation: document.querySelector("#delete-confirmation"),
  deleteItemCount: document.querySelector("#delete-item-count"),
};

let settings;
let items = [];
let currentIndex = 0;
let activeListId = "";
let activeSupermarketId = "";
let sessionSupermarket = null;
let sessionCheckedItemIds = new Set();
let busy = false;

function updateStartAvailability() {
  elements.startShopping.disabled = busy
    || !elements.listSelect.value
    || !settings?.supermarkets.some(({ id }) => id === elements.supermarketSelect.value);
  elements.supermarketSelect.disabled = busy || Boolean(activeListId) || !settings?.supermarkets.length;
  elements.openSettings.hidden = Boolean(settings?.supermarkets.length);
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.dataset.error = String(isError);
}

function setBusy(value) {
  busy = value;
  elements.gotIt.disabled = value;
  elements.skipIt.disabled = value;
  elements.done.disabled = value;
  elements.refreshLists.disabled = value || !settings;
  updateStartAvailability();
}

function renderSupermarketEditor(supermarkets = []) {
  elements.supermarketEditor.replaceChildren();
  for (const [index, supermarket] of supermarkets.entries()) {
    const entry = document.createElement("div");
    entry.className = "supermarket-entry";
    entry.dataset.supermarketId = supermarket.id;

    const heading = document.createElement("div");
    heading.className = "section-title";
    const title = document.createElement("h3");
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
    nameInput.placeholder = "Ocado";
    nameInput.addEventListener("input", () => {
      title.textContent = nameInput.value.trim() || `Supermarket ${index + 1}`;
    });
    nameLabel.append(nameInput);

    const templateLabel = document.createElement("label");
    templateLabel.textContent = "Search URL template";
    const templateInput = document.createElement("input");
    templateInput.type = "text";
    templateInput.inputMode = "url";
    templateInput.required = true;
    templateInput.dataset.field = "searchUrlTemplate";
    templateInput.value = supermarket.searchUrlTemplate || "";
    templateInput.placeholder = "https://shop.example/search?q=%s";
    templateLabel.append(templateInput);

    entry.append(heading, nameLabel, templateLabel);
    elements.supermarketEditor.append(entry);
  }
}

function refreshSupermarketEditorTitles() {
  for (const [index, entry] of [...elements.supermarketEditor.children].entries()) {
    const name = entry.querySelector('[data-field="name"]').value.trim();
    entry.querySelector("h3").textContent = name || `Supermarket ${index + 1}`;
  }
}

function readSupermarketsFromEditor() {
  return [...elements.supermarketEditor.children].map((entry) => ({
    id: entry.dataset.supermarketId,
    name: entry.querySelector('[data-field="name"]').value,
    searchUrlTemplate: entry.querySelector('[data-field="searchUrlTemplate"]').value,
  }));
}

function setSettingsFormValues(value) {
  elements.mealieUrl.value = value.mealieUrl;
  elements.apiToken.value = value.apiToken;
  updateApiTokenManagementLink();
  renderSupermarketEditor(value.supermarkets);
}

function updateApiTokenManagementLink() {
  const url = createApiTokenManagementUrl(elements.mealieUrl.value);
  elements.apiTokenManagementLink.href = url;
  elements.apiTokenManagement.hidden = !url;
}

async function restoreActiveSupermarket() {
  activeSupermarketId = await restoreSupermarketSelection(
    chrome.storage.local,
    settings?.supermarkets || [],
  );
  elements.supermarketSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = settings?.supermarkets.length
    ? "Choose a supermarket"
    : "Add a supermarket in Settings";
  elements.supermarketSelect.append(placeholder);
  for (const supermarket of settings?.supermarkets || []) {
    const option = document.createElement("option");
    option.value = supermarket.id;
    option.textContent = supermarket.name;
    elements.supermarketSelect.append(option);
  }
  elements.supermarketSelect.value = activeSupermarketId;
  updateStartAvailability();
}

celebrationLayer.addEventListener("animationend", (event) => {
  if (event.animationName === "ticker-tape-rise" && event.target instanceof HTMLElement) {
    event.target.remove();
  }
  if (!celebrationLayer.querySelector(".ticker-tape")) {
    celebrationLayer.classList.remove("celebrating");
  }
});

async function openSearch(query) {
  const supermarket = sessionSupermarket
    || settings.supermarkets.find(({ id }) => id === activeSupermarketId);
  if (!supermarket) {
    throw new Error("Choose a configured supermarket before shopping.");
  }
  const url = createSearchUrl(supermarket.searchUrlTemplate, query);
  await navigateSearchTab(chrome.tabs, chrome.storage.session, url);
}

function renderCurrentItem() {
  const item = items[currentIndex];
  if (!item) {
    elements.currentItem.hidden = true;
    setStatus("No more items remain in this shopping session.");
    return;
  }

  elements.currentItem.hidden = false;
  elements.itemCounter.textContent = `Item ${currentIndex + 1} of ${items.length}`;
  const presentation = getItemPresentation(item);
  elements.itemName.textContent = presentation.name;
  elements.itemDetails.textContent = presentation.details;
  elements.itemLabel.textContent = presentation.label;
  elements.itemLabel.hidden = !presentation.label;
  elements.itemLabel.style.removeProperty("background-color");
  elements.itemLabel.style.removeProperty("color");
  if (presentation.labelColor && CSS.supports("color", presentation.labelColor)) {
    const fallbackBackground = getComputedStyle(elements.itemLabel).backgroundColor;
    elements.itemLabel.style.backgroundColor = presentation.labelColor;
    const renderedBackground = getComputedStyle(elements.itemLabel).backgroundColor;
    const textColor = getContrastingTextColor(renderedBackground, fallbackBackground);
    if (textColor) elements.itemLabel.style.color = textColor;
  }
  elements.itemDescription.textContent = presentation.description;
  elements.itemDescription.hidden = !presentation.description;
  const hasMetadata = Boolean(presentation.label || presentation.description);
  elements.itemMetadata.hidden = !hasMetadata;
  elements.itemInformation.classList.toggle("has-metadata", hasMetadata);
  elements.substitutions.replaceChildren();

  const substitutions = getSubstitutions(item);
  if (substitutions.length) {
    const heading = document.createElement("h3");
    heading.textContent = "Substitutions";
    elements.substitutions.append(heading);
    for (const substitution of substitutions) {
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
      button.addEventListener("click", () => searchSubstitution(substitution.name));
      row.append(label, button);
      elements.substitutions.append(row);
    }
  }
  const supermarket = sessionSupermarket
    || settings.supermarkets.find(({ id }) => id === activeSupermarketId);
  setStatus(`Searching ${supermarket?.name || "supermarket"}. Select and add products there yourself.`);
}

async function searchCurrentItem() {
  await openSearch(getItemPresentation(items[currentIndex]).name);
}

async function searchSubstitution(name) {
  try {
    await openSearch(name);
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function loadLists() {
  if (!settings) {
    setStatus("Save your Mealie settings first.", true);
    return;
  }
  setBusy(true);
  try {
    const lists = await getShoppingLists(settings);
    elements.listSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = lists.length ? "Choose a shopping list" : "No shopping lists found";
    elements.listSelect.append(placeholder);
    for (const list of lists) {
      const option = document.createElement("option");
      option.value = list.id;
      option.textContent = list.name || "Untitled list";
      elements.listSelect.append(option);
    }
    elements.listSelect.value = await restoreShoppingListSelection(
      chrome.storage.local,
      lists,
    );
    await restoreActiveSupermarket();
    elements.listSelect.disabled = lists.length === 0;
    updateStartAvailability();
    setStatus(
      lists.length === 1 && elements.listSelect.value
        ? "One list found and selected."
        : `${lists.length} lists found.`,
    );
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function startShopping() {
  const listId = elements.listSelect.value;
  const supermarket = settings?.supermarkets.find(({ id }) => id === elements.supermarketSelect.value);
  if (!listId || !supermarket) {
    if (!supermarket) {
      elements.settings.open = true;
      setStatus("Add or choose a supermarket in Settings before starting.", true);
    } else {
      setStatus("Choose a shopping list first.", true);
    }
    return;
  }
  activeSupermarketId = supermarket.id;
  sessionSupermarket = supermarket;
  setBusy(true);
  try {
    activeListId = "";
    sessionCheckedItemIds = new Set();
    items = (await getShoppingList(settings, listId)).filter((item) => !item.checked);
    activeListId = listId;
    currentIndex = 0;
    if (!items.length) {
      renderCurrentItem();
      return;
    }
    renderCurrentItem();
    await searchCurrentItem();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function advanceItem() {
  currentIndex += 1;
  if (currentIndex >= items.length) {
    items = [];
    currentIndex = 0;
    renderCurrentItem();
    const completedListId = activeListId;
    activeListId = "";
    if (!completedListId) return;

    const fullList = await getShoppingList(settings, completedListId);
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (shouldCelebrateCompletion(fullList, true, prefersReducedMotion)) {
      setStatus("Shopping list complete. Nice work!");
      startCelebration(celebrationLayer, document, prefersReducedMotion);
    }
    try {
      const result = await completeShoppingSession({
        completedNormally: true,
        listItems: fullList,
        sessionCheckedItemIds,
        confirmDeletion: (itemsToDelete) => {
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
        },
        deleteItem: (itemId) => deleteShoppingItem(settings, itemId),
      });
      if (result.deleted) {
        setStatus(`Deleted ${result.deleted} checked item${result.deleted === 1 ? "" : "s"} from Mealie.`);
      } else if (result.prompted && elements.deleteConfirmation.returnValue === "delete") {
        setStatus("No checked items to delete.");
      } else {
        setStatus("Shopping session complete. Checked items were kept.");
      }
    } catch (error) {
      setStatus(
        `Couldn't delete all checked items. Some items may already have been deleted. ${error.message}`,
        true,
      );
    } finally {
      sessionCheckedItemIds = new Set();
      sessionSupermarket = null;
    }
    return;
  }
  renderCurrentItem();
  await searchCurrentItem();
}

async function markCurrentItem() {
  const item = items[currentIndex];
  if (!item) return;
  setBusy(true);
  try {
    await markShoppingItemChecked(settings, item.id, createCheckedItemUpdate(item));
    sessionCheckedItemIds.add(item.id);
    setStatus("Item marked as checked in Mealie.");
    await advanceItem();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function skipCurrentItem() {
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
  items = [];
  currentIndex = 0;
  activeListId = "";
  sessionSupermarket = null;
  sessionCheckedItemIds = new Set();
  elements.currentItem.hidden = true;
  setStatus("Shopping session ended. Items you skipped remain unchecked.");
}

elements.settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const updatedSettings = normalizeSettings({
      mealieUrl: elements.mealieUrl.value,
      apiToken: elements.apiToken.value,
      supermarkets: readSupermarketsFromEditor(),
    });
    await requestMealieOriginAccess(
      chrome.permissions,
      updatedSettings.mealieUrl,
      settings?.mealieUrl,
    );
    await chrome.storage.local.set({ settings: updatedSettings });
    settings = updatedSettings;
    setSettingsFormValues(updatedSettings);
    await restoreActiveSupermarket();
    elements.settings.open = false;
    setStatus("Settings saved locally.");
    await loadLists();
  } catch (error) {
    setStatus(error.message, true);
  }
});

elements.refreshLists.addEventListener("click", loadLists);
elements.mealieUrl.addEventListener("input", updateApiTokenManagementLink);
elements.listSelect.addEventListener("change", async () => {
  updateStartAvailability();
  try {
    await saveLastShoppingListId(chrome.storage.local, elements.listSelect.value);
  } catch (error) {
    setStatus(error.message, true);
  }
});
elements.supermarketSelect.addEventListener("change", async () => {
  activeSupermarketId = elements.supermarketSelect.value;
  updateStartAvailability();
  try {
    await saveLastSupermarketId(chrome.storage.local, activeSupermarketId);
  } catch (error) {
    setStatus(error.message, true);
  }
});
elements.addSupermarket.addEventListener("click", () => {
  renderSupermarketEditor([
    ...readSupermarketsFromEditor(),
    { id: crypto.randomUUID(), name: "", searchUrlTemplate: "" },
  ]);
});
elements.openSettings.addEventListener("click", () => {
  elements.settings.open = true;
  elements.settings.scrollIntoView({ behavior: "smooth", block: "start" });
});
elements.startShopping.addEventListener("click", startShopping);
elements.gotIt.addEventListener("click", markCurrentItem);
elements.skipIt.addEventListener("click", skipCurrentItem);
elements.done.addEventListener("click", finishShopping);

const stored = await chrome.storage.local.get("settings");
if (stored.settings) {
  try {
    settings = normalizeSettings(stored.settings);
    setSettingsFormValues(settings);
    if (JSON.stringify(settings) !== JSON.stringify(stored.settings)) {
      await chrome.storage.local.set({ settings });
    }
    await restoreActiveSupermarket();
    elements.settings.open = false;
    await loadLists();
  } catch (error) {
    elements.settings.open = true;
    setStatus(error.message, true);
  }
} else {
  renderSupermarketEditor([]);
  await restoreActiveSupermarket();
  elements.settings.open = true;
  setStatus("Configure Mealie and add a supermarket to get started.");
}
