const pendingOperations = new WeakMap<object, Promise<unknown>>();

export function runLocally<T>(database: object, operation: () => Promise<T>): Promise<T> {
  const previous = pendingOperations.get(database) ?? Promise.resolve();
  const current = previous.then(operation);
  const barrier = current.catch(() => undefined);
  pendingOperations.set(database, barrier);
  void barrier.then(() => {
    if (pendingOperations.get(database) === barrier) pendingOperations.delete(database);
  });
  return current;
}
