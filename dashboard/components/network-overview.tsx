'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, Check, ChevronDown, ChevronRight, CircleAlert, CircleHelp, Clock3,
  Database, Download, FolderClosed, History, Moon, Radio, RefreshCw, ShieldCheck, Sun, X,
} from 'lucide-react';
import { services, type Check as ServiceCheck, type Service, type State } from '../lib/report';
import { LinkDiagram } from './link-diagram';
import { useMonitor, type Issue, type Run } from './use-monitor';

const meta = {
  database: { label: 'Database', icon: Database, description: 'Run a read-only Postgres function and verify that the returned server time is fresh.' },
  auth: { label: 'Authentication', icon: ShieldCheck, description: 'Read the public Supabase Auth configuration without signing in or creating a user.' },
  storage: { label: 'Storage', icon: FolderClosed, description: 'Request the bucket list with the publishable key. An empty list is valid. No files are read or written.' },
  realtime: { label: 'Realtime', icon: Radio, description: 'Join a temporary Supabase Realtime channel, wait for confirmation, then disconnect. No messages are sent.' },
};

const states: Record<State, { label: string; hint?: string }> = {
  ok: { label: 'Online' },
  configuration: { label: 'Not configured', hint: 'Check the Supabase URL and publishable key in this environment, then redeploy.' },
  denied: { label: 'Access denied', hint: 'Check that the publishable key belongs to this project and has the required access.' },
  timeout: { label: 'Timed out', hint: 'No response within seven seconds. Run the check again to see if it recovers.' },
  missing: { label: 'Not found', hint: 'Check the project URL and confirm that the database migration has been applied.' },
  invalid: { label: 'Invalid reply', hint: 'The service returned unexpected or stale data. Check the service configuration.' },
  unavailable: { label: 'Unavailable', hint: 'The service did not respond as expected. Check Supabase service health and retry.' },
};

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour12: false });
const duration = (ms?: number | null) => ms == null ? '—' : `${ms.toLocaleString()} ms`;
const passed = (run: Run) => run.checks.filter(check => check.state === 'ok').length;

function Header({ environment }: { environment: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try { setDark(localStorage.getItem('pdx-theme') === 'dark'); } catch { /* Storage is optional. */ }
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  function switchTheme() {
    setDark(!dark);
    try { localStorage.setItem('pdx-theme', dark ? 'light' : 'dark'); } catch { /* Private browsing. */ }
  }
  return (
    <header className="app-header">
      <div className="wrap flex h-full items-center justify-between">
        <div className="flex items-center">
          <Image src="/pdx.svg" width={33} height={33} alt="" unoptimized />
          <span className="ml-2 text-[22px] font-bold tracking-[-.055em]">PDX</span>
          <span className="divider mx-4 max-sm:mx-2.5" />
          <span className="brand-label text-[15px] font-medium tracking-tight">Control Centre</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="environment inline-flex items-center gap-2"><span className="triangle" />{environment}</span>
          <span className="divider mx-1 max-sm:hidden" />
          <button type="button" className="icon-button" aria-label={`Use ${dark ? 'light' : 'dark'} theme`} onClick={switchTheme}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Summary({ latest, issue }: { latest?: Run; issue: Issue }) {
  const unconfigured = latest?.checks[0].state === 'configuration';
  const title = issue === 'offline' ? 'You’re offline' : issue ? 'Dashboard unreachable'
    : !latest ? 'Checking services…' : unconfigured ? 'Configuration needed'
    : latest.ok ? 'All services online' : passed(latest) ? 'Partial connection' : 'Connection failed';
  const hint = issue === 'offline' ? 'Checks will resume when this browser reconnects.'
    : issue ? 'The dashboard could not retrieve a fresh report. Run the check again.'
    : unconfigured ? 'Set the Supabase URL and publishable key for this environment.' : null;
  return (
    <section className="summary" aria-labelledby="status-title">
      <div className="summary-content" role="status">
        <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[.15em] text-[#c3bfdc]">
          <span className={`beacon ${latest?.ok ? 'success' : issue || latest ? 'warning' : ''}`} /> Connection status
        </div>
        <h2 id="status-title">{title}</h2>
        {hint ? <p className="summary-hint">{hint}</p> : (
          <dl className="metrics flex">
            <div><dt>Services online</dt><dd>{latest ? <>{passed(latest)} <span>/ {services.length}</span></> : '—'}</dd></div>
            <div><dt>Total duration</dt><dd>{duration(latest?.durationMs)}</dd></div>
            <div><dt>Last checked</dt><dd>{latest ? time(latest.checkedAt) : '—'}</dd></div>
          </dl>
        )}
      </div>
      <LinkDiagram connected={!!latest?.ok} />
    </section>
  );
}

function ServiceIcon({ id }: { id: Service }) {
  const Icon = meta[id].icon;
  return <span className={`service-icon ${id}`}><Icon size={20} strokeWidth={1.85} /></span>;
}

function ServiceStatus({ check, issue }: { check?: ServiceCheck; issue?: Issue }) {
  return (
    <span className={`service-state ${check ? (check.state === 'ok' ? 'online' : 'warning') : ''}`}>
      <span />{check ? states[check.state].label : issue ? 'Unknown' : 'Checking…'}
    </span>
  );
}

type Details = { kind: 'help' } | { kind: 'service'; service: Service; run?: Run; issue: Issue } | { kind: 'run'; run: Run };

function DetailDialog({ details, close }: { details: Details; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const run = details.kind === 'help' ? undefined : details.run;
  const title = details.kind === 'help' ? 'How checks work' : details.kind === 'run' ? 'Check details' : 'Service details';
  return (
    <dialog ref={dialog} aria-labelledby="details-title" onCancel={close}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 id="details-title" className="text-xl font-semibold tracking-tight">{title}</h2>
          <button type="button" className="icon-button" onClick={close} aria-label="Close details"><X size={19} /></button>
        </div>
        <p className="muted mt-2 text-sm leading-relaxed">{run ? `${run.trigger} · ${time(run.checkedAt)} local time` :
          'The dashboard server checks four Supabase services in parallel. These checks measure connectivity, not device status or completed transfers.'}</p>
        {(details.kind === 'service' ? [details.service] : services).map(id => {
          const check = run?.checks.find(c => c.service === id);
          return (
            <div className="detail-service" key={id}>
              <div className="flex items-center gap-3">
                <ServiceIcon id={id} />
                <h3 className="text-[15px] font-semibold">{meta[id].label}</h3>
                {details.kind !== 'help' && <div className="ml-auto"><ServiceStatus check={check} issue={details.kind === 'service' ? details.issue : null} /></div>}
              </div>
              <p className="muted mt-3 text-sm leading-relaxed">{meta[id].description}</p>
              {check && <>
                {check.durationMs != null && <p className="mt-2 text-sm font-medium">Duration: {duration(check.durationMs)}</p>}
                {states[check.state].hint && <p className="warning mt-2 text-sm">{states[check.state].hint}</p>}
              </>}
            </div>
          );
        })}
      </div>
    </dialog>
  );
}

function exportChecks(runs: Run[]) {
  const rows = [
    ['Time (UTC)', 'Trigger', 'Result', 'Duration (ms)', ...services.flatMap(id => [meta[id].label, `${meta[id].label} (ms)`])],
    ...runs.map(run => [new Date(run.checkedAt).toISOString(), run.trigger, run.ok ? 'Passed' : 'Failed', run.durationMs,
      ...run.checks.flatMap(check => [check.state, check.durationMs])]),
  ];
  const url = URL.createObjectURL(new Blob([rows.map(row => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = `pdx-checks-${runs[0].checkedAt.slice(0, 10)}.csv`;
  link.href = url;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CheckHistory({ runs, open, checking }: { runs: Run[]; open: (run: Run) => void; checking: boolean }) {
  return (
    <section className="block-section">
      <div className="section-header">
        <h2>Recent checks</h2>
        <button type="button" className="subtle-button" disabled={!runs.length} onClick={() => exportChecks(runs)}>
          <Download size={15} /> Export CSV
        </button>
      </div>
      <div className="panel overflow-hidden">
        <div className="history-grid table-heading" aria-hidden="true">
          <span>Time</span><span>Trigger</span><span>Services</span><span>Duration</span><span>Result</span><span />
        </div>
        {runs.length === 0 && <div className="muted flex items-center justify-center gap-2 px-3 py-7 text-sm">
          <History size={17} />{checking ? 'Waiting for the first check…' : 'No reports received yet.'}
        </div>}
        {runs.map(run => (
          <button key={run.checkedAt} type="button" className="history-grid table-row-button" onClick={() => open(run)}
            aria-label={`${run.trigger} at ${time(run.checkedAt)}: ${passed(run)} of ${services.length} online, ${duration(run.durationMs)}. Show details`}>
            <span className="flex items-center gap-2 font-medium"><Clock3 size={15} className="muted max-sm:hidden" /> {time(run.checkedAt)}</span>
            <span className="muted">{run.trigger}</span>
            <span className="flex items-center gap-2.5"><span className="flex gap-[3px] max-sm:hidden">
              {run.checks.map(c => <span key={c.service} className={`tick ${c.state === 'ok' ? 'online' : 'warning'}`} />)}
            </span>{passed(run)}/{services.length}</span>
            <span>{duration(run.durationMs)}</span>
            <span className={`result ${run.ok ? 'online' : 'warning'}`}>
              {run.ok ? <><Check size={13} strokeWidth={2.6} /> Passed</> : <><CircleAlert size={13} /> Failed</>}
            </span>
            <ChevronRight className="muted" size={16} />
          </button>
        ))}
      </div>
      <p className="muted mt-3 text-xs">Up to 20 checks from this page session. Times are local.</p>
    </section>
  );
}

export function NetworkOverview({ environment }: { environment: string }) {
  const { latest, runs, checking, issue, run, interval, setIntervalSeconds } = useMonitor();
  const [details, setDetails] = useState<Details | null>(null);
  return (
    <>
      <Header environment={environment} />
      <main className="wrap">
        <div className="toolbar flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[31px] font-semibold tracking-[-.045em]">Network overview</h1>
          <div className="flex gap-3 max-sm:w-full">
            <label className="frequency">
              <Clock3 size={16} />
              <select aria-label="Automatic check frequency" value={interval} onChange={event => setIntervalSeconds(Number(event.target.value))}>
                <option value="0">Auto: Off</option><option value="30">Auto: 30 sec</option>
                <option value="60">Auto: 1 min</option><option value="300">Auto: 5 min</option>
              </select>
              <ChevronDown size={15} />
            </label>
            <button type="button" className="primary-button" onClick={() => run('Manual')} disabled={checking || issue === 'offline'}>
              <RefreshCw className={checking ? 'animate-spin' : ''} size={16} />{checking ? 'Checking…' : 'Run check'}
            </button>
          </div>
        </div>
        <Summary latest={latest} issue={issue} />
        <section className="block-section">
          <div className="section-header">
            <h2>Service checks</h2>
            <button type="button" className="subtle-button" onClick={() => setDetails({kind: 'help'})}><CircleHelp size={15} /> How it works</button>
          </div>
          <div className="grid grid-cols-2 gap-4 max-sm:gap-3 lg:grid-cols-4">
            {services.map((id, i) => (
              <button className="panel service" type="button" key={id} onClick={() => setDetails({kind: 'service', service: id, run: latest, issue})}>
                <span className="flex items-center gap-3 max-sm:flex-wrap max-sm:gap-2">
                  <ServiceIcon id={id} /><span className="service-name">{meta[id].label}</span>
                  <ArrowUpRight size={16} className="corner-arrow" />
                </span>
                <span className="service-summary">
                  <ServiceStatus check={latest?.checks[i]} issue={issue} />
                  <span className="muted tabular-nums">{duration(latest?.checks[i].durationMs)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
        <CheckHistory runs={runs} checking={checking} open={run => setDetails({ kind: 'run', run })} />
      </main>
      {details && <DetailDialog details={details} close={() => setDetails(null)} />}
    </>
  );
}
