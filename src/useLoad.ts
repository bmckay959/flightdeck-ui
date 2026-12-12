import { useState, useEffect } from 'react';
import { api } from './api';
export function useLoad<T>(path: string, tick: number) {
  const [data, setData] = useState<{ path: string; value?: T; error?: string }>();
  useEffect(() => {
    let current = true;
    if (path)
      api<T>(path).then(
        (value) => {
          if (current) setData({ path, value });
        },
        (e) => {
          if (current) setData({ path, error: e.message });
        },
      );
    return () => {
      current = false;
    };
  }, [path, tick]);
  return data?.path === path ? data : undefined;
}
