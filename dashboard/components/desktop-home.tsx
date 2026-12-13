'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowUpRight, BatteryMedium, Brain, CalendarDays, Check,
  ChevronRight, Circle, CircleAlert, Clock3, Cpu, House, Layers, LogOut, Mail, MessageSquare,
  Mic, NotebookPen, Plus, RefreshCcw, Search, Settings2, ShieldCheck,
  Smartphone, Sparkles, TimerReset, Zap,
} from 'lucide-react';

type Row = Record<string, any>;
type Section = 'overview' | 'chat' | 'voice' | 'devices' | 'memory' | 'productivity' | 'skills' | 'settings';
type Workspace = 'work' | 'personal' | 'content';

type Props = {
  email?: string | null;
  environment: string;
  data: {
    devices: Row[]; heartbeats: Row[]; notes: Row[]; reminders: Row[]; events: Row[];
    memories: Row[]; skills: Row[]; usage: Row[]; activity: Row[]; executions: Row[];
  };
  heartbeatByDevice: Map<string, Row>;
  activeProvider?: Row | null;
  health: any;
  googleIntegration: any;
  error?: string | null;
  loading?: boolean;
  onDismissError?: () => void;
  onNavigate: (section: Section) => void;
  onAsk: (text: string) => void;
  onReminderDone: (reminder: Row) => void;
  onQuickNote: (text: string) => void;
  onRefresh: () => void;
  onLogout: () => void;
};

const WORKSPACES: { id: Workspace; label: string }[] = [
  { id: 'work', label: 'Work' },
  { id: 'personal', label: 'Personal' },
  { id: 'content', label: 'Content' },
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function clockTime(value?: string | null) {
  if (!value) return 'Anytime';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Anytime';
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function shortRelative(value?: string | null) {
  if (!value) return '';
  const diff = Date.now() - Date.parse(value);
  if (!Number.isFinite(diff)) return '';
  const mins = Math.max(0, Math.round(diff / 60_000));
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DesktopHome({
  email, environment, data, heartbeatByDevice, activeProvider, health, googleIntegration,
  error, loading, onDismissError,
  onNavigate, onAsk, onReminderDone, onQuickNote, onRefresh, onLogout,
}: Props) {
  const [now, setNow] = useState(() => new Date());
  const [workspace, setWorkspace] = useState<Workspace>('work');
  const [widgetQuery, setWidgetQuery] = useState('');
  const [command, setCommand] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [focusLeft, setFocusLeft] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusSessions, setFocusSessions] = useState(0);
  const commandRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setVoiceSupported(Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const timer = window.setInterval(() => setFocusLeft(left => Math.max(0, left - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning]);

  useEffect(() => {
    if (focusLeft !== 0) return;
    setFocusRunning(false);
    setFocusSessions(sessions => sessions + 1);
    setFocusLeft(25 * 60);
  }, [focusLeft]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const name = (email || 'there').split('@')[0].replace(/[0-9]+$/, '') || 'there';
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  const initial = (email?.[0] || 'J').toUpperCase();
  const online = data.devices.filter(device => {
    const heartbeat = heartbeatByDevice.get(device.id);
    return heartbeat && Date.now() - Date.parse(heartbeat.received_at) < 5 * 60_000;
  }).length;
  const openReminders = data.reminders.filter(reminder => !reminder.completed_at);
  const doneReminders = data.reminders.filter(reminder => reminder.completed_at);
  const todayEvents = data.events.filter(event => event.starts_at && sameDay(new Date(event.starts_at), now));
  const todayReminders = openReminders.filter(reminder => !reminder.due_at || sameDay(new Date(reminder.due_at), now));
  const todayItems = [
    ...todayReminders.slice(0, 3).map(reminder => ({ kind: 'reminder' as const, row: reminder })),
    ...todayEvents.slice(0, 2).map(event => ({ kind: 'event' as const, row: event })),
  ].slice(0, 3);

  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, index) => {
      const day = new Date();
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - (6 - index));
      return day;
    });
    const counts = days.map(day => data.activity.filter(row => row.created_at && sameDay(new Date(row.created_at), day)).length);
    const max = Math.max(1, ...counts);
    return { days, counts, max, total: counts.reduce((sum, count) => sum + count, 0) };
  }, [data.activity]);

  const visibleWorkspace = WORKSPACES.find(item => item.id === workspace) || WORKSPACES[0];
  const matches = (title: string, keywords: string) => {
    const needle = widgetQuery.trim().toLowerCase();
    return !needle || `${title} ${keywords}`.toLowerCase().includes(needle);
  };

  const widgetCards: { id: string; title: string; keywords: string; spaces: Workspace[]; content: React.ReactNode }[] = [];

  if (matches('Today', 'today reminders tasks calendar schedule')) widgetCards.push({
    id: 'today', title: 'Today', keywords: 'reminders tasks calendar schedule', spaces: ['work', 'personal'],
    content: <section className="desk-widget desk-today" key="today">
      <header className="desk-widget-head">
        <span className="desk-widget-icon coral"><CalendarDays size={16} /></span>
        <h3>Today</h3>
        <small>{doneReminders.length} of {data.reminders.length} done</small>
      </header>
      <div className="desk-timeline">
        {todayItems.length ? todayItems.map(item => {
          const row = item.row;
          const done = item.kind === 'reminder' && Boolean(row.completed_at);
          return <div className={`desk-task ${done ? 'done' : ''}`} key={`${item.kind}-${row.id}`}>
            {item.kind === 'reminder'
              ? <button className="desk-check" onClick={() => onReminderDone(row)} aria-label={done ? 'Reopen reminder' : 'Complete reminder'}>{done && <Check size={11} />}</button>
              : <span className="desk-check event"><Circle size={7} /></span>}
            <span className="desk-task-copy"><b>{row.title}</b><small>{clockTime(row.due_at || row.starts_at)}</small></span>
          </div>;
        }) : <div className="desk-empty"><span>Your day is clear.</span><small>Add a reminder or event to fill the timeline.</small></div>}
      </div>
      <button className="desk-text-action" onClick={() => onNavigate('productivity')}><Plus size={13} />Add a task</button>
    </section>,
  });

  if (matches('Focus', 'focus timer deep work pomodoro')) widgetCards.push({
    id: 'focus', title: 'Focus', keywords: 'focus timer deep work pomodoro', spaces: ['work', 'personal'],
    content: <section className="desk-widget desk-focus" key="focus">
      <header className="desk-widget-head">
        <span className="desk-widget-icon peach"><TimerReset size={16} /></span>
        <h3>Focus</h3>
        <small>{focusSessions} sessions</small>
      </header>
      <div className="desk-focus-body">
        <div className="desk-focus-ring" style={{ background: `conic-gradient(#ff5a2f ${(1 - focusLeft / (25 * 60)) * 360}deg, #f0ede8 0deg)` }}>
          <div className="desk-focus-inner">
            <b>{String(Math.floor(focusLeft / 60)).padStart(2, '0')}:{String(focusLeft % 60).padStart(2, '0')}</b>
            <small>{focusRunning ? 'Deep work' : 'Ready'}</small>
          </div>
        </div>
        <div className="desk-focus-actions">
          <button className="desk-pill dark" onClick={() => { if (focusLeft === 0) setFocusLeft(25 * 60); setFocusRunning(running => !running); }}>{focusRunning ? 'Pause' : 'Start'}</button>
          <button className="desk-pill" onClick={() => { setFocusRunning(false); setFocusLeft(25 * 60); }}>Reset</button>
        </div>
      </div>
      <div className="desk-sessions">{[0, 1, 2, 3].map(index => <i key={index} className={index < focusSessions ? 'on' : ''} />)}<small>25 min blocks</small></div>
    </section>,
  });

  if (matches('Smart Notes', 'notes ideas write capture')) widgetCards.push({
    id: 'notes', title: 'Smart Notes', keywords: 'notes ideas write capture', spaces: ['work', 'personal', 'content'],
    content: <section className="desk-widget desk-notes" key="notes">
      <header className="desk-widget-head">
        <span className="desk-widget-icon yellow"><NotebookPen size={16} /></span>
        <h3>Smart Notes</h3>
        <small>{data.notes.length} notes</small>
        <button className="desk-icon-button" onClick={() => onNavigate('productivity')} aria-label="Open notes"><Plus size={15} /></button>
      </header>
      {data.notes.length ? <div className="desk-note-list">{data.notes.slice(0, 4).map(note => <button key={note.id} onClick={() => onNavigate('productivity')}><i /><span><b>{note.title}</b><small>{note.body ? String(note.body).slice(0, 54) : 'No details yet'}</small></span><time>{shortRelative(note.updated_at)}</time></button>)}</div> : <div className="desk-empty"><span>No notes yet.</span><small>Capture an idea from here.</small></div>}
    </section>,
  });

  if (matches('This week', 'week activity chart actions')) widgetCards.push({
    id: 'week', title: 'This week', keywords: 'week activity chart actions', spaces: ['work', 'content'],
    content: <section className="desk-widget desk-week" key="week">
      <header className="desk-widget-head">
        <span className="desk-widget-icon violet"><Activity size={16} /></span>
        <h3>This week</h3>
        <small>{week.total} actions</small>
      </header>
      <div className="desk-chart" aria-label="Activity over the last seven days">
        {week.counts.map((count, index) => <div className="desk-bar" key={week.days[index].toISOString()}><span style={{ height: `${Math.max(8, Math.round((count / week.max) * 100))}%` }} className={sameDay(week.days[index], now) ? 'today' : ''} /></div>)}
      </div>
      <div className="desk-chart-labels">{week.days.map(day => <span key={day.toISOString()}>{WEEKDAY_INITIALS[day.getDay()]}</span>)}</div>
      <p className="desk-widget-foot">{week.total ? `${week.total} actions logged in your workspace this week.` : 'Your activity will appear here as you use JARVIS.'}</p>
    </section>,
  });

  if (matches('Fleet', 'devices phones tv heartbeats battery online')) widgetCards.push({
    id: 'fleet', title: 'Fleet', keywords: 'devices phones tv heartbeats battery online', spaces: ['work'],
    content: <section className="desk-widget desk-fleet" key="fleet">
      <header className="desk-widget-head">
        <span className="desk-widget-icon blue"><Smartphone size={16} /></span>
        <h3>Fleet</h3>
        <small>{online} online</small>
      </header>
      {data.devices.length ? <div className="desk-fleet-list">{data.devices.slice(0, 4).map(device => {
        const heartbeat = heartbeatByDevice.get(device.id);
        const fresh = heartbeat && Date.now() - Date.parse(heartbeat.received_at) < 5 * 60_000;
        return <button key={device.id} onClick={() => onNavigate('devices')}>
          <i className={fresh ? 'on' : ''} />
          <span><b>{device.display_name}</b><small>{device.platform}{device.os_version ? ` · Android ${device.os_version}` : ''}</small></span>
          <em>{heartbeat?.battery_percent == null ? '—' : `${heartbeat.battery_percent}%`}</em>
        </button>;
      })}</div> : <div className="desk-empty"><span>No devices yet.</span><small>Pair a phone or the TV box.</small></div>}
      <button className="desk-text-action" onClick={() => onNavigate('devices')}>Manage devices <ArrowUpRight size={13} /></button>
    </section>,
  });

  if (matches('Google', 'google calendar gmail mail connected')) widgetCards.push({
    id: 'google', title: 'Google', keywords: 'google calendar gmail mail connected', spaces: ['personal'],
    content: <section className="desk-widget desk-google" key="google">
      <header className="desk-widget-head">
        <span className="desk-widget-icon red"><Mail size={16} /></span>
        <h3>Google</h3>
        <small className={googleIntegration?.connected ? 'desk-online' : ''}>{googleIntegration?.connected ? 'Connected' : 'Not connected'}</small>
      </header>
      <div className="desk-google-body">
        <span className="desk-google-mark">G</span>
        <div><b>{googleIntegration?.connected ? googleIntegration.accountEmail : 'Read-only workspace'}</b><small>Calendar events and Gmail headers. No message bodies.</small></div>
      </div>
      <button className="desk-text-action" onClick={() => onNavigate('productivity')}>Open integrations <ChevronRight size={13} /></button>
    </section>,
  });

  if (matches('Memories', 'memories context approved personal')) widgetCards.push({
    id: 'memories', title: 'Memories', keywords: 'memories context approved personal', spaces: ['personal'],
    content: <section className="desk-widget desk-memories" key="memories">
      <header className="desk-widget-head">
        <span className="desk-widget-icon mint"><Brain size={16} /></span>
        <h3>Memories</h3>
        <small>{data.memories.filter(memory => memory.enabled).length} approved</small>
      </header>
      {data.memories.length ? <div className="desk-memory-list">{data.memories.slice(0, 2).map(memory => <p key={memory.id}>{String(memory.content).slice(0, 110)}</p>)}</div> : <div className="desk-empty"><span>Nothing saved.</span><small>Add context you want JARVIS to remember.</small></div>}
      <button className="desk-text-action" onClick={() => onNavigate('memory')}>Manage memories <ChevronRight size={13} /></button>
    </section>,
  });

  if (matches('Skills', 'skills tools automation zap')) widgetCards.push({
    id: 'skills', title: 'Skills', keywords: 'skills tools automation zap', spaces: ['content'],
    content: <section className="desk-widget desk-skills" key="skills">
      <header className="desk-widget-head">
        <span className="desk-widget-icon amber"><Zap size={16} /></span>
        <h3>Skills</h3>
        <small>{data.skills.filter(skill => skill.enabled).length} of {data.skills.length} enabled</small>
      </header>
      {data.skills.length ? <div className="desk-skill-list">{data.skills.slice(0, 3).map(skill => <div key={skill.id}><span>{skill.name}</span><em className={skill.enabled ? 'on' : ''}>{skill.enabled ? 'On' : 'Off'}</em></div>)}</div> : <div className="desk-empty"><span>No skills configured.</span><small>Register a tool adapter when ready.</small></div>}
      <button className="desk-text-action" onClick={() => onNavigate('skills')}>Open registry <ChevronRight size={13} /></button>
    </section>,
  });

  if (matches('Quick note', 'quick note capture idea')) widgetCards.push({
    id: 'quick', title: 'Quick note', keywords: 'quick note capture idea', spaces: ['work', 'personal', 'content'],
    content: <section className="desk-widget desk-quick" key="quick">
      <header className="desk-widget-head">
        <span className="desk-widget-icon lime"><NotebookPen size={16} /></span>
        <h3>Quick note</h3>
        <small>{data.notes.length} saved</small>
      </header>
      <form className="desk-quick-form" onSubmit={event => { event.preventDefault(); if (!quickNote.trim()) return; onQuickNote(quickNote.trim()); setQuickNote(''); }}>
        <input ref={noteRef} value={quickNote} onChange={event => setQuickNote(event.target.value)} placeholder="Jot something down…" maxLength={500} aria-label="Quick note" />
        <button type="submit" disabled={!quickNote.trim()} aria-label="Save quick note"><Plus size={16} /></button>
      </form>
      <p className="desk-widget-foot">Saved privately to your workspace. No files are uploaded.</p>
    </section>,
  });

  if (matches('New in Jarvis', 'new updates voice beep persona forks')) widgetCards.push({
    id: 'new', title: 'New in Jarvis', keywords: 'new updates voice beep persona forks', spaces: ['work', 'content'],
    content: <section className="desk-widget desk-new" key="new">
      <header className="desk-widget-head">
        <span className="desk-widget-icon spark"><Sparkles size={16} /></span>
        <h3>New in Jarvis</h3>
        <small className="desk-new-badge">Live</small>
      </header>
      <div className="desk-news">
        <div><b>Desktop workspace</b><small>These widgets are wired to your real JARVIS data.</small></div>
        <div><b>Silent wake word</b><small>“Jarvis …” on the Redmi, vibration only — no beep.</small></div>
        <div><b>OpenJarvis persona</b><small>Calm, dry-witted British tone, adapted under Apache-2.0.</small></div>
        <a href="https://github.com/aliasgar134/OpenJarvis" target="_blank" rel="noreferrer"><b>Forked labs</b><small>OpenJarvis, Roamies and Jarvis Starter on GitHub.</small><ArrowUpRight size={12} /></a>
      </div>
    </section>,
  });

  const widgets = widgetCards.filter(card => card.spaces.includes(workspace));
  const activeWidgetCount = widgets.length;

  const startVoice = () => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition || listening) return;
    const recognition = new Recognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setCommand(transcript);
        commandRef.current?.focus();
      }
    };
    try { recognition.start(); } catch { setListening(false); }
  };

  const submitCommand = (event: React.FormEvent) => {
    event.preventDefault();
    const text = command.trim();
    if (!text) return;
    setCommand('');
    onAsk(text);
  };

  return <div className="desk-shell">
    <aside className="desk-rail">
      <button className="desk-logo" onClick={onRefresh} title="JARVIS home" aria-label="JARVIS home"><span>J</span><i /></button>
      <nav className="desk-rail-nav" aria-label="Workspace sections">
        <button className="active" title="Desktop" aria-label="Desktop"><House size={18} /></button>
        <button onClick={() => onNavigate('chat')} title="Assistant" aria-label="Assistant"><MessageSquare size={18} /></button>
        <button onClick={() => onNavigate('voice')} title="Voice" aria-label="Voice"><Mic size={18} /></button>
        <button onClick={() => onNavigate('devices')} title="Devices" aria-label="Devices"><Smartphone size={18} /></button>
        <button onClick={() => onNavigate('productivity')} title="Planner" aria-label="Planner"><CalendarDays size={18} /></button>
        <button onClick={() => onNavigate('memory')} title="Memory" aria-label="Memory"><Brain size={18} /></button>
        <button onClick={() => onNavigate('skills')} title="Skills" aria-label="Skills"><Zap size={18} /></button>
        <button onClick={() => onNavigate('settings')} title="Settings" aria-label="Settings"><Settings2 size={18} /></button>
      </nav>
      <div className="desk-rail-bottom">
        <button onClick={onRefresh} title="Refresh data" aria-label="Refresh data"><RefreshCcw size={17} /></button>
        <button className="desk-avatar" onClick={() => onNavigate('settings')} title={email || 'Account'} aria-label="Account">{initial}</button>
        <button onClick={onLogout} title="Sign out" aria-label="Sign out"><LogOut size={16} /></button>
      </div>
    </aside>

    <div className="desk-stage">
      <header className="desk-topbar">
        <div className="desk-tabs" role="tablist" aria-label="Workspaces">
          {WORKSPACES.map(item => <button key={item.id} role="tab" aria-selected={workspace === item.id} className={workspace === item.id ? 'active' : ''} onClick={() => setWorkspace(item.id)}>{item.label}</button>)}
        </div>
        <label className="desk-search">
          <Search size={16} />
          <input ref={searchRef} value={widgetQuery} onChange={event => setWidgetQuery(event.target.value)} placeholder="Search widgets" aria-label="Search widgets" />
          <kbd>⌘K</kbd>
        </label>
        <div className="desk-top-actions">
          <span className="desk-date">{WEEKDAYS[now.getDay()]}, {MONTHS[now.getMonth()]} {now.getDate()}</span>
          <span className={`desk-status ${loading ? 'syncing' : ''}`} title={loading ? 'Syncing private data' : 'Cloud connected'}><i className={health?.ok ? 'on' : ''} />{loading ? 'SYNCING' : 'JARVIS'}</span>
          <button className="desk-top-avatar" onClick={() => onNavigate('settings')} aria-label="Account">{initial}</button>
        </div>
      </header>

      <main className="desk-main">
        {error && <div className="desk-alert" role="alert"><CircleAlert size={15} /><span>{error}</span><button onClick={onDismissError} aria-label="Dismiss error">Dismiss</button></div>}

        <section className="desk-hero">
          <div className="desk-hero-copy">
            <p className="desk-kicker"><span /> PERSONAL DEVICE ECOSYSTEM <span className="desk-kicker-dim">/ {environment}</span></p>
            <h1>{greeting(now.getHours())}, {displayName}.<br /><span>What should Jarvis handle today?</span></h1>
            <form className="desk-command" onSubmit={submitCommand}>
              <div className="desk-command-row">
                <input ref={commandRef} value={command} onChange={event => setCommand(event.target.value)} placeholder="Ask Jarvis anything, like “plan my day” or “open termux”" aria-label="Ask Jarvis" />
                <button type="button" className={`desk-round ${listening ? 'listening' : ''}`} onClick={startVoice} disabled={!voiceSupported} title={voiceSupported ? 'Voice input' : 'Voice input is not supported in this browser'} aria-label="Voice input"><Mic size={17} /></button>
                <button type="submit" className="desk-send" disabled={!command.trim()} aria-label="Send to Jarvis"><ArrowUpRight size={18} /></button>
              </div>
              <div className="desk-command-actions">
                <button type="button" onClick={() => { setQuickNote(''); noteRef.current?.focus(); document.querySelector('.desk-quick')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}><Layers size={14} />Make a widget</button>
                <button type="button" onClick={() => { setCommand('Plan my day. '); commandRef.current?.focus(); }}><CalendarDays size={14} />Plan my day</button>
                <button type="button" onClick={() => { setCommand('Deep research: '); commandRef.current?.focus(); }}><Search size={14} />Deep research</button>
              </div>
            </form>
          </div>

          <button className="desk-ready" onClick={() => { noteRef.current?.focus(); document.querySelector('.desk-quick')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} aria-label="Build another widget">
            <span className="desk-orb" aria-hidden><i className="orb-glow" /><i className="orb-sphere" /><i className="orb-shine" /></span>
            <b>Jarvis is ready</b>
            <small>{activeWidgetCount} widget{activeWidgetCount === 1 ? '' : 's'} on {visibleWorkspace.label} · tap to build another</small>
          </button>
        </section>

        <div className="desk-grid-head">
          <div><h2>Widgets</h2><span>{activeWidgetCount}</span></div>
          <div className="desk-grid-actions">
            <span className="desk-toggle"><i />Auto-arrange</span>
            <button onClick={() => setWidgetQuery('')}>Organize</button>
            <button className="dark" onClick={() => { noteRef.current?.focus(); document.querySelector('.desk-quick')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}><Plus size={14} />New widget</button>
          </div>
        </div>

        {widgets.length ? <section className="desk-widgets">{widgets.map(card => card.content)}</section> : <div className="desk-no-results"><Search size={19} /><b>No widgets match “{widgetQuery}”.</b><button onClick={() => setWidgetQuery('')}>Clear search</button></div>}

        <footer className="desk-foot">
          <span><ShieldCheck size={13} />Private workspace · RLS enabled</span>
          <span><Cpu size={13} />{activeProvider ? `${activeProvider.provider} · ${activeProvider.model}` : 'No default model route'}</span>
          <span><Activity size={13} />{data.executions.filter(row => row.status === 'queued' || row.status === 'running').length} queued operations</span>
          <span><BatteryMedium size={13} />{online} of {data.devices.length} devices online</span>
        </footer>
      </main>
    </div>
  </div>;
}
