import test from "node:test";
import assert from "node:assert/strict";
import {
  createApiTokenManagementUrl,
  createCheckedItemUpdate,
  createSearchUrl,
  getContrastingTextColor,
  getItemPresentation,
  getSubstitutions,
  normalizeSettings,
} from "../src/core.js";

test("encodes search terms for both supported supermarket template formats", () => {
  assert.equal(
    createSearchUrl("https://www.ocado.com/search?q=%s", "button mushrooms"),
    "https://www.ocado.com/search?q=button%20mushrooms",
  );
  assert.equal(
    createSearchUrl("https://shop.example/search/{query}", "crème fraîche"),
    "https://shop.example/search/cr%C3%A8me%20fra%C3%AEche",
  );
});

test("chooses contrasting text for dark and light label backgrounds", () => {
  assert.equal(getContrastingTextColor("rgb(24, 35, 48)", "rgb(255, 255, 255)"), "#fff");
  assert.equal(getContrastingTextColor("rgb(245, 220, 180)", "rgb(255, 255, 255)"), "#000");
  assert.equal(getContrastingTextColor("rgb(88, 43, 240)", "color(srgb 0.88 0.88 0.88)"), "#fff");
});

test("composites translucent label colors over the default label background", () => {
  assert.equal(
    getContrastingTextColor("rgba(0, 0, 0, 0.8)", "rgb(255, 255, 255)"),
    "#fff",
  );
  assert.equal(getContrastingTextColor("rgb(100% 100% 100% / 80%)", "rgb(0, 0, 0)"), "#000");
  assert.equal(
    getContrastingTextColor(
      "color(srgb 0.345098 0.168627 0.941176)",
      "color(srgb 0.878431 0.878431 0.878431 / 1)",
    ),
    "#fff",
  );
  assert.equal(
    getContrastingTextColor(
      "color(srgb 0.345098 0.168627 0.941176 / 50%)",
      "color(srgb 0.878431 0.878431 0.878431 / 100%)",
    ),
    "#000",
  );
  assert.equal(getContrastingTextColor("not a color", "rgb(255, 255, 255)"), null);
  assert.equal(getContrastingTextColor("rgb(88, 43, 240)", "color(display-p3 1 1 1)"), null);
});

test("rejects unsafe or ambiguous settings", () => {
  assert.throws(
    () =>
      normalizeSettings({
        mealieUrl: "javascript:alert(1)",
        apiToken: "token",
        supermarketName: "Shop",
        searchUrlTemplate: "https://shop.example/?q=%s",
      }),
    /HTTP or HTTPS/,
  );
  assert.throws(
    () =>
      normalizeSettings({
        mealieUrl: "https://mealie.example",
        apiToken: "token",
        supermarketName: "Shop",
        searchUrlTemplate: "https://shop.example/?q=%s&term={query}",
      }),
    /exactly one/,
  );
});

test("builds a safe Mealie API token management URL", () => {
  assert.equal(
    createApiTokenManagementUrl("https://mealie.example/"),
    "https://mealie.example/user/profile/api-tokens",
  );
  assert.equal(
    createApiTokenManagementUrl("https://mealie.example/mealie/"),
    "https://mealie.example/mealie/user/profile/api-tokens",
  );
  assert.equal(createApiTokenManagementUrl("javascript:alert(1)"), "");
  assert.equal(createApiTokenManagementUrl("https://user:pass@mealie.example"), "");
  assert.equal(createApiTokenManagementUrl("mealie.example"), "");
});

test("migrates a legacy supermarket setting into a stable one-entry collection", () => {
  const settings = normalizeSettings({
    mealieUrl: "https://mealie.example/",
    apiToken: " token ",
    supermarketName: " Ocado ",
    searchUrlTemplate: "https://shop.example/search?q=%s",
  });

  assert.deepEqual(settings, {
    mealieUrl: "https://mealie.example",
    apiToken: "token",
    supermarkets: [{
      id: "legacy-supermarket",
      name: "Ocado",
      searchUrlTemplate: "https://shop.example/search?q=%s",
    }],
  });
});

test("normalizes multiple configured supermarkets and validates each search template", () => {
  const settings = normalizeSettings({
    mealieUrl: "https://mealie.example",
    apiToken: "token",
    supermarkets: [
      { id: "market-a", name: "Ocado", searchUrlTemplate: "https://ocado.example/?q=%s" },
      { id: "market-b", name: "Tesco", searchUrlTemplate: "https://tesco.example/search/{query}" },
    ],
  });

  assert.deepEqual(settings.supermarkets.map(({ id, name }) => [id, name]), [
    ["market-a", "Ocado"],
    ["market-b", "Tesco"],
  ]);
  assert.throws(
    () => normalizeSettings({
      mealieUrl: "https://mealie.example",
      apiToken: "token",
      supermarkets: [
        { id: "good", name: "Shop", searchUrlTemplate: "https://shop.example/?q=%s" },
        { id: "bad", name: "Other", searchUrlTemplate: "javascript:alert(1)" },
      ],
    }),
    /valid search URL/,
  );
});

test("allows saving Mealie settings without supermarkets configured", () => {
  const settings = normalizeSettings({
    mealieUrl: "https://mealie.example",
    apiToken: "token",
    supermarkets: [],
  });

  assert.deepEqual(settings.supermarkets, []);
});

test("uses named Mealie substitutions and preserves item data when checking it", () => {
  const substitutions = getSubstitutions({
    food: {
      substitutions: [
        { substituteFood: { name: "Chickpeas" }, note: "canned" },
        { substituteFood: null },
      ],
    },
  });
  assert.deepEqual(substitutions, [{ name: "Chickpeas", note: "canned" }]);
  assert.equal(
    createSearchUrl("https://www.ocado.com/search?q=%s", substitutions[0].name),
    "https://www.ocado.com/search?q=Chickpeas",
  );
  assert.deepEqual(
    createCheckedItemUpdate({
      id: "ignored",
      shoppingListId: "list",
      checked: false,
      position: 4,
      quantity: 2,
      display: "Tomatoes",
      recipeReferences: [],
    }),
    {
      shoppingListId: "list",
      checked: true,
      position: 4,
      quantity: 2,
      foodId: undefined,
      labelId: undefined,
      unitId: undefined,
      extras: undefined,
      food: undefined,
      unit: undefined,
      referencedRecipe: undefined,
      note: undefined,
      display: "Tomatoes",
      recipeReferences: [],
    },
  );
});

test("searches by ingredient name while retaining fractional quantity and unit", () => {
  const item = {
    quantity: 2 / 3,
    unit: { name: "block" },
    display: "2⁄3 block Cream Cheese",
    food: { name: "Cream Cheese" },
    note: "softened",
  };
  const presentation = getItemPresentation(item);

  assert.equal(presentation.name, "Cream Cheese");
  assert.equal(presentation.details, "2⁄3 block");
  assert.equal(presentation.description, "softened");
  assert.equal(
    createSearchUrl("https://www.ocado.com/search?q=%s", presentation.name),
    "https://www.ocado.com/search?q=Cream%20Cheese",
  );
});

test("extracts quantity and common units from display-only Mealie items", () => {
  assert.deepEqual(
    getItemPresentation({
      quantity: 2 / 3,
      display: "2/3 block Cream Cheese",
      food: null,
      unit: null,
    }),
    {
      name: "Cream Cheese",
      details: "2/3 block",
      label: "",
      labelColor: "",
      description: "",
    },
  );
  assert.deepEqual(
    getItemPresentation({
      quantity: 2,
      display: "2 eggs",
      food: null,
      unit: null,
    }),
    {
      name: "eggs",
      details: "2",
      label: "",
      labelColor: "",
      description: "",
    },
  );
});

test("presents Mealie item labels, colors, and optional descriptions", () => {
  assert.deepEqual(
    getItemPresentation({
      display: "Tomatoes",
      food: null,
      unit: null,
      label: { name: "Produce", color: "#3a8f52" },
      note: "Ripe, please",
    }),
    {
      name: "Tomatoes",
      details: "",
      label: "Produce",
      labelColor: "#3a8f52",
      description: "Ripe, please",
    },
  );
});

test("presents the Mealie food description and shopping item note", () => {
  assert.equal(
    getItemPresentation({
      display: "Tomatoes",
      food: {
        name: "Tomatoes",
        description: "A juicy red fruit",
      },
      note: "Ripe, please",
    }).description,
    "A juicy red fruit\nNote: Ripe, please",
  );
});

test("avoids duplicate and blank Mealie food descriptions", () => {
  const item = {
    display: "Tomatoes",
    food: {
      name: "Tomatoes",
      description: "  Ripe, please ",
    },
    note: "Ripe, please",
  };
  assert.equal(getItemPresentation(item).description, "Ripe, please");

  assert.equal(
    getItemPresentation({
      ...item,
      food: { ...item.food, description: " \n " },
      note: " ",
    }).description,
    "",
  );
});
