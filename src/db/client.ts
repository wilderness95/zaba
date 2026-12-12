import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import migrations from './migrations/migrations';
import * as schema from './schema';

export const DB_NAME = 'zaba.db';

function createDb(expoDb: SQLiteDatabase) {
  return drizzle(expoDb, { schema });
}

export type Db = ReturnType<typeof createDb>;

let instance: Db | null = null;
let opening: Promise<Db> | null = null;

/**
 * Opens the database and runs pending migrations. Must be awaited once at startup:
 * on web the SQLite worker (wa-sqlite on OPFS) has to finish loading before any sync call.
 */
export function initDb(): Promise<Db> {
  if (instance) return Promise.resolve(instance);
  opening ??= (async () => {
    const expoDb = await openDatabaseAsync(DB_NAME, { enableChangeListener: true });
    await expoDb.execAsync('PRAGMA foreign_keys = ON;');
    const db = createDb(expoDb);
    await migrate(db, migrations);
    instance = db;
    return db;
  })();
  return opening;
}

/** The opened database. Only valid after initDb() resolved (guaranteed inside <DbGate>). */
export function getDb(): Db {
  if (!instance) throw new Error('Database is not initialised yet (call initDb first).');
  return instance;
}
