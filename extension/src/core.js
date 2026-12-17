function normalizeSupermarket(supermarket) {
  const name = supermarket.name?.trim() || "";
  const template = supermarket.searchUrlTemplate?.trim() || "";
  const placeholderCount = (template.match(/\{query\}|%s/g) || []).length;
  let searchUrl;
  try {
    searchUrl = new URL(template.replace(/\{query\}|%s/, "search-term"));
  } catch {
    throw new Error("Enter a valid search URL with a {query} or %s placeholder for each supermarket.");
  }

  if (!name) throw new Error("Enter a name for each configured supermarket.");
  if (!["http:", "https:"].includes(searchUrl.protocol) || searchUrl.username || searchUrl.password) {
    throw new Error("Enter a valid search URL for each supermarket.");
  }
  if (placeholderCount !== 1) {
    throw new Error("Each supermarket search URL must have exactly one valid query placeholder.");
  }

  return {
    id: supermarket.id || `supermarket-${crypto.randomUUID()}`,
    name,
    searchUrlTemplate: template,
  };
}

export function normalizeSettings({ mealieUrl, apiToken, supermarkets, supermarketName, searchUrlTemplate }) {
  let baseUrl;
  try {
    baseUrl = new URL(mealieUrl.trim());
  } catch {
    throw new Error("Enter a valid Mealie URL.");
  }

  if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) {
    throw new Error("Mealie URL must use HTTP or HTTPS and must not contain credentials.");
  }

  if (
    !apiToken.trim()
  ) {
    throw new Error("Enter a Mealie API token.");
  }

  const configuredSupermarkets = Array.isArray(supermarkets)
    ? supermarkets
    : supermarketName?.trim() || searchUrlTemplate?.trim()
      ? [{
          id: "legacy-supermarket",
          name: supermarketName,
          searchUrlTemplate,
        }]
      : [];

  return {
    mealieUrl: baseUrl.origin + baseUrl.pathname.replace(/\/+$/, ""),
    apiToken: apiToken.trim(),
    supermarkets: configuredSupermarkets.map(normalizeSupermarket),
  };
}

export function createApiTokenManagementUrl(mealieUrl) {
  let baseUrl;
  try {
    baseUrl = new URL(mealieUrl.trim());
  } catch {
    return "";
  }

  if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) {
    return "";
  }

  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  return new URL(`${basePath}/user/profile/api-tokens`, baseUrl.origin).href;
}

export function createSearchUrl(template, query) {
  const placeholder = template.includes("{query}") ? "{query}" : "%s";
  if (!template.includes(placeholder)) {
    throw new Error("The supermarket search URL has no supported query placeholder.");
  }
  return template.replace(placeholder, encodeURIComponent(query));
}

function parseColorComponents(body, allowPercentages) {
  const sections = body.split("/");
  if (sections.length > 2) return null;

  const channelText = sections[0].trim();
  const commaSyntax = channelText.includes(",");
  if (commaSyntax && sections.length > 1) return null;
  const values = commaSyntax
    ? channelText.split(",").map((value) => value.trim())
    : channelText.split(/\s+/);
  if (commaSyntax ? values.length < 3 || values.length > 4 : values.length !== 3) return null;
  const channels = values.slice(0, 3);

  const parseNumber = (value, percentageScale, allowPercentage = allowPercentages) => {
    const match = value.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%)?$/i);
    if (!match || (match[2] && !allowPercentage)) return null;
    const number = Number(match[1]);
    return Number.isFinite(number) ? number * (match[2] ? percentageScale : 1) : null;
  };
  const parsedChannels = channels.map((value) => parseNumber(value, 2.55));
  const alphaText = commaSyntax ? values[3] : sections[1]?.trim();
  const alpha = alphaText === undefined
    ? 1
    : parseNumber(alphaText, 0.01, true);
  if (parsedChannels.some((channel) => channel === null) || alpha === null) return null;

  return {
    channels: parsedChannels.map((channel) => Math.min(255, Math.max(0, channel))),
    alpha: Math.min(1, Math.max(0, alpha)),
  };
}

function parseCssColor(color) {
  const rgbMatch = color.match(/^rgba?\((.*)\)$/i);
  if (rgbMatch) return parseColorComponents(rgbMatch[1].trim(), true);

  const srgbMatch = color.match(/^color\(\s*srgb\s+(.+)\)$/i);
  if (!srgbMatch) return null;
  const parsed = parseColorComponents(srgbMatch[1].trim(), false);
  if (!parsed) return null;
  return { ...parsed, channels: parsed.channels.map((channel) => channel * 255) };
}

function compositeColor(foreground, background) {
  const alpha = foreground.alpha;
  return foreground.channels.map((channel, index) =>
    channel * alpha + background.channels[index] * (1 - alpha),
  );
}

function relativeLuminance(channels) {
  const linear = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastingTextColor(backgroundColor, fallbackColor) {
  const background = parseCssColor(backgroundColor);
  const fallback = parseCssColor(fallbackColor);
  if (!background || !fallback) return null;

  const luminance = relativeLuminance(compositeColor(background, fallback));
  const blackContrast = (luminance + 0.05) / 0.05;
  const whiteContrast = 1.05 / (luminance + 0.05);
  return whiteContrast > blackContrast ? "#fff" : "#000";
}

const QUANTITY_PREFIX =
  /^((?:\d+\s+\d+\s*[/⁄]\s*\d+|\d+(?:\s*[/⁄]\s*\d+)?|\d*\.\d+|[½⅓⅔¼¾⅛⅜⅝⅞]))(?:\s+|$)/u;
const COMMON_UNITS = new Set([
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

function splitLeadingQuantity(display, unitName) {
  const quantityMatch = display.match(QUANTITY_PREFIX);
  if (!quantityMatch) return { details: "", name: display };

  const quantity = quantityMatch[1];
  const remainder = display.slice(quantityMatch[0].length).trim();
  const unitMatch = unitName
    ? remainder.match(new RegExp(`^${unitName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "i"))
    : null;
  const firstWord = remainder.match(/^[^\s]+/)?.[0] || "";
  const unit = unitMatch?.[0] || (COMMON_UNITS.has(firstWord.toLowerCase()) ? firstWord : "");

  return {
    details: [quantity, unit].filter(Boolean).join(" "),
    name: unit ? remainder.slice(unit.length).trim() : remainder,
  };
}

function formatQuantity(item) {
  if (item.quantity === null || item.quantity === undefined) return "";
  const quantity = Number(item.quantity);
  if (!Number.isFinite(quantity) || quantity === 1) return "";
  return String(item.quantity);
}

export function getItemPresentation(item) {
  const display = item.display?.trim() || "";
  const foodName = item.food?.name?.trim();
  const unitName = item.unit?.name?.trim() || "";
  let name;
  let details = "";

  if (foodName) {
    name = foodName;
    if (display.toLowerCase().endsWith(foodName.toLowerCase())) {
      details = display.slice(0, -foodName.length).trim();
    }
  } else {
    const parsed = splitLeadingQuantity(display, unitName);
    name = parsed.name || item.label?.name || "Shopping list item";
    details = parsed.details;
  }

  if (!details) {
    details = [formatQuantity(item), unitName].filter(Boolean).join(" ");
  }

  const foodDescription = item.food?.description?.trim() || "";
  const note = item.note?.trim() || "";
  const description = foodDescription && note && foodDescription !== note
    ? `${foodDescription}\nNote: ${note}`
    : foodDescription || note;

  return {
    name: name || "Shopping list item",
    details,
    label: item.label?.name?.trim() || "",
    labelColor: item.label?.color?.trim() || "",
    description,
  };
}

export function getItemName(item) {
  return getItemPresentation(item).name;
}

export function getSubstitutions(item) {
  return (item.food?.substitutions || [])
    .map((substitution) => ({
      name: substitution.substituteFood?.name,
      note: substitution.note,
    }))
    .filter((substitution) => substitution.name);
}

export function createCheckedItemUpdate(item) {
  return {
    shoppingListId: item.shoppingListId,
    checked: true,
    position: item.position,
    quantity: item.quantity,
    foodId: item.foodId,
    labelId: item.labelId,
    unitId: item.unitId,
    extras: item.extras,
    food: item.food,
    unit: item.unit,
    referencedRecipe: item.referencedRecipe,
    note: item.note,
    display: item.display,
    recipeReferences: item.recipeReferences,
  };
}

export function shouldCelebrateCompletion(items, completedNormally, prefersReducedMotion) {
  return (
    completedNormally &&
    !prefersReducedMotion &&
    items.length > 0 &&
    items.every((item) => item.checked === true)
  );
}
