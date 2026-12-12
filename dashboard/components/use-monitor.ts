import { useCallback, useEffect, useRef, useState } from 'react';
import { isReport, type Report } from '../lib/report';

export type Run = Report & { trigger: 'Page load' | 'Manual' | 'Automatic' | 'Reconnect' };
export type Issue = 'offline' | 'unreachable' | null;

export function useMonitor() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [checking, setChecking] = useState(true);
  const [issue, setIssue] = useState<Issue>(null);
  const [interval, setIntervalSeconds] = useState(60);
  const active = useRef<AbortController | null>(null);

  const run = useCallback(async (trigger: Run['trigger']) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setChecking(true);
    try {
      const response = await fetch('/api/health', {
        cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      });
      const result: unknown = await response.json();
      if (!isReport(result) || response.status !== (result.ok ? 200 : 503)) {
        throw new Error('Connection report unavailable');
      }
      if (controller.signal.aborted) return;
      setRuns(previous => [{ ...result, trigger }, ...previous].slice(0, 20));
      setIssue(null);
    } catch {
      if (!controller.signal.aborted) setIssue(navigator.onLine ? 'unreachable' : 'offline');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    const cancel = () => {
      active.current?.abort();
      active.current = null;
    };
    const offline = () => {
      cancel();
      setChecking(false);
      setIssue('offline');
    };
    const online = () => { void run('Reconnect'); };
    if (navigator.onLine) void run('Page load');
    else offline();
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      cancel();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, [run]);

  useEffect(() => {
    if (!interval || issue === 'offline') return;
    const poll = () => { if (!document.hidden) void run('Automatic'); };
    const timer = window.setInterval(poll, interval * 1000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [interval, issue, run]);

  return { latest: issue ? undefined : runs[0], issue, checking, runs, run, interval, setIntervalSeconds };
}
