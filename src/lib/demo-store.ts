export type LocalCollection = "incidents" | "runbooks";

export const STORE_UPDATED_EVENT = "signaldesk:demo-store-updated";

const keyFor = (collection: LocalCollection) => `signaldesk:v1:${collection}`;

export function readCollection<T>(collection: LocalCollection): T[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(keyFor(collection));
  if (!raw) return [];

  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) throw new Error("Stored data is not a list");
    return value as T[];
  } catch (error) {
    console.error(`Could not read SignalDesk demo ${collection}`, error);
    throw new Error(`Local ${collection} data could not be read. Clear the damaged demo data in Settings to continue.`);
  }
}

export function writeCollection<T extends { id: string }>(
  collection: LocalCollection,
  items: T[],
): void {
  if (typeof window === "undefined") {
    throw new Error("Demo data can only be saved in a browser.");
  }

  try {
    window.localStorage.setItem(keyFor(collection), JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(STORE_UPDATED_EVENT, { detail: { collection } }));
  } catch (error) {
    console.error(`Could not save SignalDesk demo ${collection}`, error);
    throw new Error(`Local ${collection} data could not be saved. Browser storage may be full or disabled.`);
  }
}

export function upsertCollectionItem<T extends { id: string }>(
  collection: LocalCollection,
  item: T,
): T[] {
  const current = readCollection<T>(collection);
  const index = current.findIndex((entry) => entry.id === item.id);
  const next = index < 0
    ? [item, ...current]
    : current.map((entry, entryIndex) => entryIndex === index ? item : entry);
  writeCollection(collection, next);
  return next;
}

export function removeCollectionItem(
  collection: LocalCollection,
  id: string,
): void {
  const next = readCollection<{ id: string }>(collection).filter((entry) => entry.id !== id);
  writeCollection(collection, next);
}

export function clearDemoData(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(keyFor("incidents"));
  window.localStorage.removeItem(keyFor("runbooks"));
  window.dispatchEvent(new CustomEvent(STORE_UPDATED_EVENT, { detail: { collection: "all" } }));
}
