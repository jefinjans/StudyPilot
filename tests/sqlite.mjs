import { DatabaseSync } from 'node:sqlite';

export function openDatabase(file = ':memory:') {
  const sqlite = new DatabaseSync(file);
  // The adapter sends the app's SQL to a real SQLite engine in Node.
  const database = {
    async execAsync(sql) {
      sqlite.exec(sql);
    },
    async getFirstAsync(sql, ...parameters) {
      return sqlite.prepare(sql).get(...parameters) ?? null;
    },
    async getAllAsync(sql, ...parameters) {
      return sqlite.prepare(sql).all(...parameters);
    },
    async runAsync(sql, ...parameters) {
      return sqlite.prepare(sql).run(...parameters);
    },
    async withTransactionAsync(work) {
      sqlite.exec('BEGIN');
      try {
        await work();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { sqlite, database };
}
