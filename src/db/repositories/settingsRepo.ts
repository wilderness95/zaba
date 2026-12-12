import { eq, sql } from 'drizzle-orm';

import { withDefaults } from '@/domain/settings';
import type { Settings } from '@/domain/types';
import type { Db } from '../client';
import { settings } from '../schema';

const ID = 'default';

export function getSettings(db: Db): Settings {
  const row = db.select().from(settings).where(eq(settings.id, ID)).get();
  return withDefaults(row?.data as Partial<Settings> | undefined);
}

export function saveSettings(db: Db, value: Settings): void {
  db.insert(settings)
    .values({ id: ID, data: value })
    .onConflictDoUpdate({
      target: settings.id,
      set: { data: value, updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))` },
    })
    .run();
}
