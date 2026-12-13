import { versionOne } from './migrations/v1.ts';
import { versionTwo } from './migrations/v2.ts';
import { versionThree } from './migrations/v3.ts';
import { versionFour } from './migrations/v4.ts';

type MigrationDatabase = {
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string): Promise<T | null>;
  withTransactionAsync(work: () => Promise<void>): Promise<void>;
};

const migrations = [versionOne, versionTwo, versionThree, versionFour];

export async function migrateDatabase(db: MigrationDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

  // The provider finishes initialization before rendering any database consumers.
  await db.withTransactionAsync(async () => {
    const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const currentVersion = result?.user_version ?? 0;

    if (currentVersion > migrations.length) {
      throw new Error('This database was created by a newer version of StudyPilot.');
    }

    for (let index = currentVersion; index < migrations.length; index += 1) {
      await db.execAsync(migrations[index]);
      await db.execAsync(`PRAGMA user_version = ${index + 1};`);
    }
  });
}
