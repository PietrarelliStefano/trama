/** Boards of a collection in title order (numbers in the titles as numbers): presentation and PDF of the folder. */
export function collectionOrder<T extends { title: string }>(boards: readonly T[]): T[] {
  return [...boards].sort((a, b) => a.title.localeCompare(b.title, "it", { numeric: true, sensitivity: "base" }));
}
