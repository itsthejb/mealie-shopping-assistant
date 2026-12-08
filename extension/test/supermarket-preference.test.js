import test from "node:test";
import assert from "node:assert/strict";
import {
  restoreSupermarketSelection,
  saveLastSupermarketId,
} from "../src/supermarket-preference.js";

function createStorage(values = {}) {
  return {
    values,
    async get(key) {
      return { [key]: this.values[key] };
    },
    async set(entries) {
      Object.assign(this.values, entries);
    },
    async remove(key) {
      delete this.values[key];
    },
  };
}

test("persists and restores the last supermarket while it remains configured", async () => {
  const storage = createStorage();
  await saveLastSupermarketId(storage, "market-b");

  assert.equal(
    await restoreSupermarketSelection(storage, [{ id: "market-a" }, { id: "market-b" }]),
    "market-b",
  );
  assert.equal(storage.values.lastSupermarketId, "market-b");
});

test("defaults stale or missing preferences to the first configured supermarket", async () => {
  const storage = createStorage({ lastSupermarketId: "removed-market" });
  const supermarkets = [{ id: "market-a" }, { id: "market-b" }];

  assert.equal(await restoreSupermarketSelection(storage, supermarkets), "market-a");
  assert.equal(storage.values.lastSupermarketId, "market-a");
  assert.equal(await restoreSupermarketSelection(createStorage(), supermarkets), "market-a");
});

test("clears the last supermarket preference when none are configured", async () => {
  const storage = createStorage({ lastSupermarketId: "market-a" });

  assert.equal(await restoreSupermarketSelection(storage, []), "");
  assert.equal(storage.values.lastSupermarketId, undefined);
});
