import { Platform } from 'react-native';

import { toOffProduct, type OffProduct } from '@/domain/off';

const BASE = 'https://world.openfoodfacts.org';
const SEARCH_BASE = 'https://search.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_hu,generic_name,brands,quantity,nutriments';
const TIMEOUT_MS = 12000;

export class OffError extends Error {}

async function getJson(url: string): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Browsers do not allow setting User-Agent; on native OFF asks for an identifying one.
    const headers: Record<string, string> = Platform.OS === 'web' ? {} : { 'User-Agent': 'Zaba/0.1 (meal planner app)' };
    const res = await fetch(url, { headers, signal: controller.signal });
    if (res.status === 429) throw new OffError('Túl sok keresés egymás után. Várj egy percet, és próbáld újra.');
    if (!res.ok) throw new OffError(`Az Open Food Facts nem válaszolt (${res.status}).`);
    return (await res.json()) as Record<string, unknown>;
  } catch (e) {
    if (e instanceof OffError) throw e;
    if ((e as Error).name === 'AbortError') throw new OffError('Az Open Food Facts nem válaszolt időben.');
    throw new OffError('Nincs internetkapcsolat, vagy az Open Food Facts nem érhető el.');
  } finally {
    clearTimeout(timer);
  }
}

/** Looks up one product by barcode. Returns null when OFF does not know it. */
export async function offByBarcode(code: string): Promise<OffProduct | null> {
  const json = await getJson(`${BASE}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (json.status !== 1) return null;
  return toOffProduct({ ...(json.product as Record<string, unknown>), code });
}

const toProducts = (list: Record<string, unknown>[] | undefined): OffProduct[] =>
  (list ?? []).map((p) => toOffProduct(p)).filter((p): p is OffProduct => p !== null);

/**
 * Full-text search by product name. Uses the newer search service (search-a-licious) and falls
 * back to the classic endpoint, which is often overloaded (OFF allows ~10 searches per minute).
 */
export async function offSearch(query: string): Promise<OffProduct[]> {
  const q = encodeURIComponent(query.trim());
  try {
    const json = await getJson(`${SEARCH_BASE}/search?q=${q}&page_size=24&fields=${FIELDS}`);
    return toProducts(json.hits as Record<string, unknown>[] | undefined);
  } catch {
    const json = await getJson(
      `${BASE}/cgi/search.pl?search_terms=${q}&search_simple=1&action=process&json=1&page_size=24&fields=${FIELDS}`,
    );
    return toProducts(json.products as Record<string, unknown>[] | undefined);
  }
}
