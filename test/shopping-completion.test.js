import test from "node:test";
import assert from "node:assert/strict";
import { completeShoppingSession } from "../src/shopping-completion.js";

const listItems = [
  { id: "prechecked", checked: true },
  { id: "checked-this-session", checked: true },
  { id: "unchecked", checked: false },
];

test("does not prompt when shopping ends early", async () => {
  let prompted = false;
  const result = await completeShoppingSession({
    completedNormally: false,
    listItems,
    sessionCheckedItemIds: ["checked-this-session"],
    confirmDeletion: async () => {
      prompted = true;
      return true;
    },
    deleteItem: async () => assert.fail("must not delete items on early exit"),
  });

  assert.deepEqual(result, { prompted: false, deleted: 0 });
  assert.equal(prompted, false);
});

test("asks for confirmation before deleting only items checked during this session", async () => {
  const deletedIds = [];
  let promptedIds;
  const result = await completeShoppingSession({
    completedNormally: true,
    listItems,
    sessionCheckedItemIds: ["checked-this-session", "unvisited"],
    confirmDeletion: async (items) => {
      promptedIds = items.map((item) => item.id);
      return true;
    },
    deleteItem: async (id) => deletedIds.push(id),
  });

  assert.deepEqual(promptedIds, ["checked-this-session"]);
  assert.deepEqual(deletedIds, ["checked-this-session"]);
  assert.deepEqual(result, { prompted: true, deleted: 1 });
});

test("keeps checked items when deletion is canceled", async () => {
  const deletedIds = [];
  const result = await completeShoppingSession({
    completedNormally: true,
    listItems,
    sessionCheckedItemIds: ["checked-this-session"],
    confirmDeletion: async () => false,
    deleteItem: async (id) => deletedIds.push(id),
  });

  assert.deepEqual(deletedIds, []);
  assert.deepEqual(result, { prompted: true, deleted: 0 });
});

test("propagates Mealie deletion errors instead of reporting success", async () => {
  await assert.rejects(
    completeShoppingSession({
      completedNormally: true,
      listItems,
      sessionCheckedItemIds: ["checked-this-session"],
      confirmDeletion: async () => true,
      deleteItem: async () => {
        throw new Error("Mealie request failed (500)");
      },
    }),
    /Mealie request failed \(500\)/,
  );
});
