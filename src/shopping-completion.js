export function getSessionCheckedItems(listItems, sessionCheckedItemIds) {
  const sessionCheckedIds = new Set(sessionCheckedItemIds);
  return listItems.filter(
    (item) => item.checked === true && sessionCheckedIds.has(item.id),
  );
}

export async function completeShoppingSession({
  completedNormally,
  listItems,
  sessionCheckedItemIds,
  confirmDeletion,
  deleteItem,
}) {
  if (!completedNormally) return { prompted: false, deleted: 0 };

  const itemsToDelete = getSessionCheckedItems(listItems, sessionCheckedItemIds);
  if (!(await confirmDeletion(itemsToDelete))) {
    return { prompted: true, deleted: 0 };
  }

  for (const item of itemsToDelete) {
    await deleteItem(item.id);
  }

  return { prompted: true, deleted: itemsToDelete.length };
}
