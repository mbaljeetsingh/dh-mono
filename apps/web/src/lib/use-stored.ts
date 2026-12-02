import { useEffect, useState } from "react";

/**
 * A display preference kept in localStorage. The server renders the default and the stored
 * value is applied after hydration, so the cached HTML is the same for everyone.
 */
export function useStored<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      // Unreadable or blocked storage: keep the default.
    }
  }, [key]);
  return [
    value,
    (next) => {
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Blocked storage: the choice lasts for this visit.
      }
    },
  ];
}
