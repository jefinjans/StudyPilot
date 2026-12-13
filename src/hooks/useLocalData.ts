import { useFocusEffect } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';

import { runLocally } from '@/db/operationQueue';

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

export function useLocalData<T>(load: (db: SQLiteDatabase) => Promise<T>) {
  const db = useSQLiteContext();
  const [data, setData] = useState<T | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const active = useRef(false);
  const request = useRef(0);
  const writing = useRef(false);

  const reload = useCallback(async () => {
    const current = ++request.current;
    try {
      const result = await runLocally(db, () => load(db));
      if (active.current && current === request.current) {
        setData(result);
        setLoadError(null);
      }
    } catch (error) {
      if (active.current && current === request.current) setLoadError(errorMessage(error));
    }
  }, [db, load]);

  useFocusEffect(useCallback(() => {
    active.current = true;
    void reload();
    return () => {
      active.current = false;
      request.current++;
    };
  }, [reload]));

  async function mutate<R>(write: (database: SQLiteDatabase) => Promise<R>) {
    if (writing.current) throw new Error('A change is already being saved.');
    writing.current = true;
    setSaving(true);
    try {
      const result = await runLocally(db, () => write(db));
      await reload();
      return result;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return { data, loadError, reload, mutate, saving };
}
