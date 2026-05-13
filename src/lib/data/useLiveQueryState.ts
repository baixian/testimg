import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

export function useLiveQueryState<T>(
  queryFactory: () => Promise<T> | T,
  dependencies: unknown[],
  initialValue: T,
) {
  const [value, setValue] = useState<T>(initialValue);

  useEffect(() => {
    const subscription = liveQuery(queryFactory).subscribe({
      next: (result) => setValue(result),
      error: () => setValue(initialValue)
    });

    return () => subscription.unsubscribe();
  }, dependencies);

  return value;
}
