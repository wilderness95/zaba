/** Morning reminder text for one day: what expires and what is cooked. Null if nothing to say. */
export interface DigestInput {
  date: string;
  /** Pantry items with their effective expiry date. */
  pantry: { name: string; expiry: string | null }[];
  /** Planned meals of that day (not leftovers: those need no reminder). */
  meals: { mealLabel: string; recipeName: string }[];
}

export interface Digest {
  title: string;
  body: string;
}

const listNames = (names: string[], max = 4) =>
  names.length <= max ? names.join(', ') : `${names.slice(0, max).join(', ')} és még ${names.length - max}`;

export function dailyDigest({ date, pantry, meals }: DigestInput): Digest | null {
  const nextDay = new Date(`${date}T12:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const tomorrow = nextDay.toISOString().slice(0, 10);
  const today = pantry.filter((p) => p.expiry === date).map((p) => p.name);
  const soon = pantry.filter((p) => p.expiry === tomorrow).map((p) => p.name);
  const parts: string[] = [];
  if (meals.length) parts.push(`Ma: ${meals.map((m) => `${m.recipeName} (${m.mealLabel.toLowerCase()})`).join(', ')}.`);
  if (today.length) parts.push(`Ma lejár: ${listNames(today)}.`);
  if (soon.length) parts.push(`Holnap lejár: ${listNames(soon)}.`);
  if (!parts.length) return null;
  const title = today.length ? 'Ma lejár valami a hűtőben' : soon.length ? 'Holnap lejár valami' : 'Mai menü';
  return { title, body: parts.join(' ') };
}
