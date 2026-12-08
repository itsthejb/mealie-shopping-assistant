export async function saveLastSupermarketId(storage, supermarketId) {
  if (supermarketId) {
    await storage.set({ lastSupermarketId: supermarketId });
  } else {
    await storage.remove("lastSupermarketId");
  }
}

export async function restoreSupermarketSelection(storage, supermarkets) {
  const { lastSupermarketId } = await storage.get("lastSupermarketId");
  if (lastSupermarketId && supermarkets.some(({ id }) => id === lastSupermarketId)) {
    return lastSupermarketId;
  }

  const fallbackId = supermarkets[0]?.id || "";
  if (fallbackId) {
    await saveLastSupermarketId(storage, fallbackId);
  } else if (lastSupermarketId) {
    await storage.remove("lastSupermarketId");
  }
  return fallbackId;
}
