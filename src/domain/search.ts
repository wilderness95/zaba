/** Lowercase, accent-insensitive form used for matching ("Tejföl" -> "tejfol"). */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Searchable {
  id: string;
  name: string;
  aliases: string[];
}

/** Ranks items by how well their name or aliases match the query (best first). */
export function searchIngredients<T extends Searchable>(items: T[], query: string, limit = 8): T[] {
  const q = normalizeText(query);
  if (!q) return [];
  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    const score = matchScore(item, q);
    if (score !== null) scored.push({ item, score });
  }
  scored.sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name, 'hu'));
  return scored.slice(0, limit).map((s) => s.item);
}

function matchScore(item: Searchable, q: string): number | null {
  const name = normalizeText(item.name);
  const aliases = item.aliases.map(normalizeText);
  if (name === q) return 0;
  if (aliases.includes(q)) return 1;
  if (name.startsWith(q)) return 2;
  if (aliases.some((a) => a.startsWith(q))) return 3;
  const words = [name, ...aliases].flatMap((s) => s.split(/[\s(),-]+/));
  if (words.some((w) => w.startsWith(q))) return 4;
  if (name.includes(q) || aliases.some((a) => a.includes(q))) return 5;
  return null;
}
