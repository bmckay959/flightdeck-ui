import { useState, useEffect, useRef } from 'react';
import { api } from './api';

export type Tick = { manual: number; poll: number };

export function useLoad<T>(path: string, { manual, poll }: Tick) {
  const [data, setData] = useState<{ path: string; value?: T; error?: string }>();
  const reload = useRef<() => void>(undefined);
  useEffect(() => {
    if (!path) return;
    let current = true;
    let loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const value = await api<T>(path);
        if (current) setData({ path, value });
      } catch (e) {
        if (current) setData({ path, error: (e as Error).message });
      } finally {
        loading = false;
      }
    }
    reload.current = load;
    void load();
    return () => {
      current = false;
      reload.current = undefined;
    };
  }, [path, manual]);
  useEffect(() => {
    reload.current?.();
  }, [poll]);
  return data?.path === path ? data : undefined;
}
