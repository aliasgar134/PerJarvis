'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlarmClock, ArrowDown, ArrowLeft, ArrowUp, AudioLines, Bot, Check, CheckCheck,
  ChevronDown, CircleAlert, CircleHelp, Clock3, Cpu, Database, FileText, Headphones,
  LayoutDashboard, LoaderCircle, LogOut, Mail, Menu, MessageSquare, Mic, Moon, Plus, Radio,
  RefreshCw, Search, Send, Settings2, Shield, ShieldCheck, Smartphone, Sparkles, Sun,
  Trash2, Volume2, X, Zap,
} from 'lucide-react';
import { getBrowserSupabase } from '../lib/supabase-browser';
import { DesktopHome } from './desktop-home';

type Section = 'overview' | 'chat' | 'voice' | 'devices' | 'memory' | 'productivity' | 'skills' | 'settings';
type Row = Record<string, any>;
type Snapshot = { devices: Row[]; heartbeats: Row[]; conversations: Row[]; memories: Row[]; notes: Row[]; reminders: Row[]; events: Row[]; skills: Row[]; executions: Row[]; providers: Row[]; usage: Row[]; activity: Row[]; settings: Row | null };
const EMPTY: Snapshot = { devices: [], heartbeats: [], conversations: [], memories: [], notes: [], reminders: [], events: [], skills: [], executions: [], providers: [], usage: [], activity: [], settings: null };
const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Desktop', icon: LayoutDashboard }, { id: 'chat', label: 'Assistant', icon: MessageSquare },
  { id: 'voice', label: 'Voice', icon: AudioLines }, { id: 'devices', label: 'Devices', icon: Smartphone },
  { id: 'memory', label: 'Memory', icon: Sparkles }, { id: 'productivity', label: 'Planner', icon: AlarmClock },
  { id: 'skills', label: 'Skills', icon: Zap }, { id: 'settings', label: 'Settings', icon: Settings2 },
];
const when = (value?: string | null) => value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
const relative = (value?: string | null) => {
  if (!value) return 'Never connected';
  const age = Date.now() - Date.parse(value);
  if (!Number.isFinite(age)) return 'Unknown';
  if (age < 60_000) return 'Just now';
  if (age < 3_600_000) return `${Math.floor(age / 60_000)} min ago`;
  if (age < 86_400_000) return `${Math.floor(age / 3_600_000)} hr ago`;
  return `${Math.floor(age / 86_400_000)} days ago`;
};
const bytes = (n?: number | null) => n == null ? '—' : n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${(n / 1e6).toFixed(0)} MB`;
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please retry.';

async function checked<T>(promise: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw new Error(error.message || 'Database request failed');
  return data;
}

function Mark() { return <div className="jarvis-mark"><span>J</span><i /></div>; }
function Button({ children, onClick, disabled, variant = 'secondary', className = '', type = 'button', title }: any) {
  return <button type={type} title={title} disabled={disabled} onClick={onClick} className={`j-button ${variant} ${className}`}>{children}</button>;
}
function Badge({ children, color = 'neutral' }: { children: React.ReactNode; color?: 'good' | 'warn' | 'neutral' | 'blue' }) {
  return <span className={`j-badge ${color}`}><i />{children}</span>;
}
function PanelTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: React.ReactNode }) {
  return <div className="j-panel-title"><div>{eyebrow && <small>{eyebrow}</small>}<h2>{title}</h2></div>{action}</div>;
}

function AuthGate({ onLoggedIn }: { onLoggedIn: () => void }) {
  const supabase = getBrowserSupabase();
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  if (!supabase) return <div className="auth-shell"><div className="auth-card"><Mark /><p className="j-eyebrow">PERSONAL DEVICE ECOSYSTEM</p><h1>Connect JARVIS</h1><p className="j-muted">This dashboard needs your Supabase project URL and publishable key. Add them to <code>dashboard/.env.local</code> and reload.</p><div className="config-list"><span><b>NEXT_PUBLIC_SUPABASE_URL</b><code>https://…supabase.co</code></span><span><b>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</b><code>sb_publishable_…</code></span></div><p className="j-muted tiny">Never paste a service-role or secret key here. Personal records are protected by Supabase Auth and row-level security.</p></div></div>;
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (signup) {
        const result = await supabase!.auth.signUp({ email: email.trim(), password, options: { data: { display_name: email.split('@')[0] || 'JARVIS User' } } });
        if (result.error) throw result.error;
        if (result.data.session) onLoggedIn();
        else setNotice('Check your email to confirm your account, then sign in.');
      } else {
        const result = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        onLoggedIn();
      }
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return <div className="auth-shell"><div className="auth-card"><Mark /><p className="j-eyebrow">PERSONAL DEVICE ECOSYSTEM</p><h1>Good to see you.</h1><p className="j-muted">Sign in to your private JARVIS workspace.</p><form onSubmit={submit} className="j-form auth-form"><label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label><label>Password<input type="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={8} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" /></label>{error && <p className="j-alert error"><CircleAlert size={16} />{error}</p>}{notice && <p className="j-alert success"><Check size={16} />{notice}</p>}<Button type="submit" variant="primary" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <ShieldCheck size={17} />}{signup ? 'Create secure account' : 'Sign in securely'}</Button></form><button className="j-link auth-switch" onClick={() => { setSignup(!signup); setError(''); setNotice(''); }}>{signup ? 'Already registered? Sign in' : 'New here? Create an account'}</button><p className="j-muted tiny auth-privacy"><Shield size={14} />Your data stays in your Supabase project. We never store your password.</p></div></div>;
}

function Nav({ active, setActive, compact = false }: { active: Section; setActive: (v: Section) => void; compact?: boolean }) {
  return <nav className={compact ? 'j-bottom-nav' : 'j-nav'} aria-label="Main navigation">{sections.map(({ id, label, icon: Icon }) => <button key={id} className={active === id ? 'selected' : ''} onClick={() => setActive(id)}><Icon size={18} /><span>{label}</span>{active === id && !compact && <i />}</button>)}</nav>;
}

function VoicePanel({ value, setTranscript, onTranscript, speak }: { value: string; setTranscript: (text: string) => void; onTranscript: (text: string) => void; speak: () => void }) {
  const [active, setActive] = useState(false);
  const [language, setLanguage] = useState('en-IN');
  const [supported, setSupported] = useState(false);
  const recognizer = useRef<any>(null);
  useEffect(() => { setSupported(!!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)); }, []);
  function toggle() {
    const API = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!API) return;
    if (active) { recognizer.current?.stop(); setActive(false); return; }
    const recognition = new API(); recognizer.current = recognition; recognition.lang = language; recognition.continuous = false; recognition.interimResults = true;
    recognition.onresult = (event: any) => { let final = ''; let partial = ''; for (let i = event.resultIndex; i < event.results.length; i++) { if (event.results[i].isFinal) final += event.results[i][0].transcript; else partial += event.results[i][0].transcript; } setTranscript(final || partial); if (final) { setActive(false); onTranscript(final.trim()); } };
    recognition.onerror = () => setActive(false); recognition.onend = () => setActive(false);
    try { recognition.start(); setActive(true); } catch { setActive(false); }
  }
  return <div className="j-voice-grid"><section className="j-panel voice-panel"><div className={`voice-orb ${active ? 'listening' : ''}`}><div className="orb-core"><AudioLines size={29} /></div><span /><span /><span /></div><p className="j-eyebrow">PUSH TO TALK · {active ? 'MICROPHONE ACTIVE' : 'MICROPHONE OFF'}</p><h2>{active ? 'Listening…' : 'Talk to JARVIS'}</h2><p className="j-muted">Recognition uses your browser's speech service; some browsers may process audio with their provider. JARVIS receives the transcript only. No background listening.</p><div className="voice-controls"><label className="j-select"><span>Spoken language</span><select value={language} onChange={e => setLanguage(e.target.value)}><option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option><option value="en-US">English (US)</option></select><ChevronDown size={15} /></label><Button variant={active ? 'danger' : 'primary'} onClick={toggle} disabled={!supported}>{active ? <X size={18} /> : <Mic size={18} />}{active ? 'Stop listening' : 'Start listening'}</Button></div>{!supported && <p className="j-alert warning">This browser does not expose Web Speech recognition. Try an up-to-date Chrome browser, or type in Assistant.</p>}</section><section className="j-panel voice-text"><PanelTitle eyebrow="LIVE TRANSCRIPTION" title="What I heard" action={<Badge color={active ? 'good' : 'neutral'}>{active ? 'Listening' : 'Ready'}</Badge>} /><div className="transcript-box">{value || <span className="j-muted">Your transcription will appear here after you speak.</span>}</div><div className="voice-text-actions"><Button onClick={() => value && setTranscript('')} disabled={!value}><Trash2 size={15} />Clear</Button><Button onClick={speak}><Volume2 size={16} />Speak last response</Button></div><p className="j-muted tiny">No wake-word service is installed. This page only listens after you press the microphone button and follows the browser's permission indicator.</p></section></div>;
}

function JarvisApp({ environment }: { environment: string }) {
  const supabase = getBrowserSupabase();
  const [user, setUser] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [section, setSection] = useState<Section>('overview');
  const [data, setData] = useState<Snapshot>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [voiceText, setVoiceText] = useState('');
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<Row[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [health, setHealth] = useState<any>(null);
  const [providerReady, setProviderReady] = useState(false);
  const [search, setSearch] = useState('');
  const [themeDark, setThemeDark] = useState(true);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryCategory, setMemoryCategory] = useState('preference');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState('');
  const [editingMemory, setEditingMemory] = useState<string | null>(null);
  const [editMemoryText, setEditMemoryText] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [devicePlatform, setDevicePlatform] = useState('Android');
  const [pairingCode, setPairingCode] = useState('');
  const [pairingExpiresAt, setPairingExpiresAt] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [skillName, setSkillName] = useState('');
  const [providerName, setProviderName] = useState('mock');
  const [modelName, setModelName] = useState('mock-v1');
  const [budget, setBudget] = useState('0');
  const [monthlyBudget, setMonthlyBudget] = useState('0');
  const [paidProviderAccess, setPaidProviderAccess] = useState(false);
  const [providerStatus, setProviderStatus] = useState<any>(null);
  const [googleIntegration, setGoogleIntegration] = useState<any>(null);
  const [googleEvents, setGoogleEvents] = useState<Row[]>([]);
  const [gmailMetadata, setGmailMetadata] = useState<Row[]>([]);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [language, setLanguage] = useState('en');
  const [personality, setPersonality] = useState('');
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const loadingGuard = useRef(false);

  useEffect(() => { if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data: { session } }) => { setUser(session?.user ?? null); setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  const load = useCallback(async () => {
    if (!supabase || !user || loadingGuard.current) return;
    loadingGuard.current = true; setLoading(true); setError('');
    try {
      const [devices, heartbeats, conversations, memories, notes, reminders, events, skills, executions, providers, usage, activity, settingsRows] = await Promise.all([
        checked(supabase.from('device_nodes').select('*').is('revoked_at', null).order('created_at', { ascending: false })),
        checked(supabase.from('device_heartbeats').select('*').order('received_at', { ascending: false }).limit(200)),
        checked(supabase.from('conversations').select('*').is('archived_at', null).order('updated_at', { ascending: false }).limit(50)),
        checked(supabase.from('memories').select('*').order('updated_at', { ascending: false })),
        checked(supabase.from('notes').select('*').order('updated_at', { ascending: false }).limit(100)),
        checked(supabase.from('reminders').select('*').order('due_at', { ascending: true, nullsFirst: false }).limit(100)),
        checked(supabase.from('calendar_events').select('*').order('starts_at', { ascending: true }).limit(100)),
        checked(supabase.from('skills').select('*').order('created_at', { ascending: false })),
        checked(supabase.from('tool_executions').select('*').order('requested_at', { ascending: false }).limit(20)),
        checked(supabase.from('ai_providers').select('*').order('created_at', { ascending: true })),
        checked(supabase.from('model_usage').select('*').order('created_at', { ascending: false }).limit(100)),
        checked(supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(30)),
        checked(supabase.from('settings').select('*').eq('user_id', user.id).maybeSingle()),
      ]);
      let settings = settingsRows as Row | null;
      if (!settings) settings = await checked(supabase.from('settings').upsert({ user_id: user.id }).select('*').single()) as Row;
      setData({ devices: devices as Row[], heartbeats: heartbeats as Row[], conversations: conversations as Row[], memories: memories as Row[], notes: notes as Row[], reminders: reminders as Row[], events: events as Row[], skills: skills as Row[], executions: executions as Row[], providers: providers as Row[], usage: usage as Row[], activity: activity as Row[], settings });
      const prefs = settings.values || {};
      setPersonality(prefs.personality || 'Helpful, calm, intelligent, direct, honest about uncertainty.');
      setLanguage(prefs.language || 'en'); setMemoryEnabled(prefs.memory_enabled !== false); setBudget(String(prefs.daily_ai_limit_usd ?? 0));
      setMonthlyBudget(String(prefs.monthly_ai_limit_usd ?? 0)); setPaidProviderAccess(prefs.paid_provider_access === true);
      setThemeDark(prefs.theme !== 'light');
    } catch (e) { setError(errorText(e)); }
    finally { loadingGuard.current = false; setLoading(false); }
  }, [supabase, user]);

  useEffect(() => { if (user) void load(); else { setData(EMPTY); setMessages([]); setActiveConversation(null); } }, [user, load]);
  useEffect(() => {
    if (!user || !supabase || section !== 'devices') return;
    let active = true;
    let refreshing = false;
    const refreshDevices = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const [devices, heartbeats, executions] = await Promise.all([
          checked(supabase.from('device_nodes').select('*').is('revoked_at', null).order('created_at', { ascending: false })),
          checked(supabase.from('device_heartbeats').select('*').order('received_at', { ascending: false }).limit(200)),
          checked(supabase.from('tool_executions').select('*').order('requested_at', { ascending: false }).limit(20)),
        ]);
        if (active) setData(prev => ({ ...prev, devices: devices as Row[], heartbeats: heartbeats as Row[], executions: executions as Row[] }));
      } catch (e) { if (active) setError(errorText(e)); }
      finally { refreshing = false; }
    };
    void refreshDevices();
    const timer = window.setInterval(() => void refreshDevices(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user, supabase, section]);
  useEffect(() => { document.documentElement.dataset.theme = themeDark ? 'dark' : 'light'; try { localStorage.setItem('pdx-theme', themeDark ? 'dark' : 'light'); } catch {} }, [themeDark]);
  useEffect(() => { if (!user) { setGoogleIntegration(null); setGoogleEvents([]); setGmailMetadata([]); return; } fetch('/api/health', { cache: 'no-store' }).then(r => r.json()).then(setHealth).catch(() => setHealth(null));
    const sessionPromise = supabase!.auth.getSession(); sessionPromise.then(({ data: { session } }) => { if (!session) return; const headers = { Authorization: `Bearer ${session.access_token}` }; fetch('/api/assistant/chat', { headers, cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => { setProviderStatus(v); setProviderReady(!!v?.configured); }).catch(() => { setProviderReady(false); setProviderStatus(null); }); fetch('/api/integrations/google/status', { headers, cache: 'no-store' }).then(r => r.json()).then(setGoogleIntegration).catch(() => setGoogleIntegration(null)); });
  }, [user, supabase]);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3400); };
  useEffect(() => { const result = new URLSearchParams(window.location.search).get('google'); if (!result) return; if (result === 'connected') notify('Google connected with read-only access'); else if (result === 'cancelled') notify('Google connection cancelled'); else setGoogleError(result === 'scope' ? 'Google did not grant both requested read-only scopes.' : 'Google connection could not be completed. Check server configuration and try again.'); const url = new URL(window.location.href); url.searchParams.delete('google'); window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`); }, []);
  const log = async (event_type: string, summary: string, metadata: Row = {}) => {
    if (!supabase || !user) return;
    await supabase.from('activity_logs').insert({ user_id: user.id, event_type, summary, metadata });
  };
  const mutate = async (job: () => Promise<unknown>, message: string) => {
    setBusy(true); setError('');
    try { await job(); await load(); notify(message); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  const googleApi = async (path: string, method: 'POST' | 'DELETE' = 'POST') => {
    if (!supabase) throw new Error('Sign in to use Google integrations.');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Your session expired. Sign in again.');
    const response = await fetch(path, { method, headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Google integration request failed (${response.status}).`);
    return result;
  };
  const connectGoogle = async () => { setGoogleBusy(true); setGoogleError(''); try { const result = await googleApi('/api/integrations/google/authorize'); if (typeof result.authorizationUrl !== 'string') throw new Error('Google authorization URL is missing.'); window.location.assign(result.authorizationUrl); } catch (e) { setGoogleError(errorText(e)); setGoogleBusy(false); } };
  const refreshGoogleCalendar = async () => { setGoogleBusy(true); setGoogleError(''); try { const result = await googleApi('/api/integrations/google/calendar'); setGoogleEvents(Array.isArray(result.events) ? result.events : []); } catch (e) { setGoogleError(errorText(e)); } finally { setGoogleBusy(false); } };
  const refreshGmail = async () => { setGoogleBusy(true); setGoogleError(''); try { const result = await googleApi('/api/integrations/google/gmail'); setGmailMetadata(Array.isArray(result.messages) ? result.messages : []); } catch (e) { setGoogleError(errorText(e)); } finally { setGoogleBusy(false); } };
  const disconnectGoogle = async () => { if (!window.confirm('Disconnect Google from JARVIS? Local encrypted credentials will be deleted and revocation will be requested.')) return; setGoogleBusy(true); setGoogleError(''); try { const result = await googleApi('/api/integrations/google/status', 'DELETE'); setGoogleIntegration({ configured: true, connected: false }); setGoogleEvents([]); setGmailMetadata([]); notify(result.revocationConfirmed ? 'Google disconnected and revocation confirmed' : 'Google disconnected from JARVIS; provider revocation was not confirmed'); } catch (e) { setGoogleError(errorText(e)); } finally { setGoogleBusy(false); } };
  const logout = async () => { await supabase?.auth.signOut(); setUser(null); };
  const changeSection = (v: Section) => { setSection(v); setMenuOpen(false); setError(''); };
  const addMemory = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !memoryDraft.trim()) return; await mutate(async () => { await checked(supabase.from('memories').insert({ user_id: user.id, content: memoryDraft.trim(), category: memoryCategory, source: 'user-approved' })); await log('memory.saved', 'Saved an approved memory'); }, 'Memory saved'); setMemoryDraft(''); };
  const addNote = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !noteTitle.trim()) return; await mutate(async () => { await checked(supabase.from('notes').insert({ user_id: user.id, title: noteTitle.trim(), body: noteBody.trim() })); await log('note.created', 'Created a note'); }, 'Note saved'); setNoteTitle(''); setNoteBody(''); };
  const addQuickNote = async (text: string) => { if (!supabase || !user || !text.trim()) return; await mutate(async () => { const body = text.trim(); await checked(supabase.from('notes').insert({ user_id: user.id, title: body.slice(0, 80), body })); await log('note.created', 'Created a quick note from the desktop'); }, 'Quick note saved'); };
  const askFromDesktop = (text: string) => { if (!text.trim()) return; setSection('chat'); setError(''); void sendMessage(text); };
  const editNote = async (note: Row) => { if (!supabase) return; const title = window.prompt('Edit note title', note.title); if (title === null || !title.trim()) return; const body = window.prompt('Edit note details', note.body || ''); if (body === null) return; await mutate(async () => { await checked(supabase.from('notes').update({ title: title.trim(), body }).eq('id', note.id)); }, 'Note updated'); };
  const addReminder = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !reminderTitle.trim()) return; await mutate(async () => { await checked(supabase.from('reminders').insert({ user_id: user.id, title: reminderTitle.trim(), due_at: reminderDate ? new Date(reminderDate).toISOString() : null })); await log('reminder.created', 'Created a reminder'); }, 'Reminder created'); setReminderTitle(''); setReminderDate(''); };
  const addCalendarEvent = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !eventTitle.trim() || !eventStart) return; await mutate(async () => { await checked(supabase.from('calendar_events').insert({ user_id: user.id, title: eventTitle.trim(), starts_at: new Date(eventStart).toISOString(), source: 'manual' })); await log('calendar_event.created', 'Created a local calendar event'); }, 'Event saved'); setEventTitle(''); setEventStart(''); };
  const addDevice = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !deviceName.trim()) return; await mutate(async () => { await checked(supabase.from('device_nodes').insert({ user_id: user.id, display_name: deviceName.trim(), platform: devicePlatform })); await log('device.registered', `Registered ${deviceName.trim()}`); }, 'Device registered (awaiting first agent check-in)'); setDeviceName(''); };
  const createPairingCode = async () => { if (!supabase) return; setPairingBusy(true); setError(''); try { const { data: { session } } = await supabase.auth.getSession(); if (!session) throw new Error('Sign in again to pair a device.'); const response = await fetch('/api/devices/pair', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } }); const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || `Pairing could not start (${response.status}).`); setPairingCode(result.code); setPairingExpiresAt(result.expiresAt); } catch (e) { setError(errorText(e)); } finally { setPairingBusy(false); } };
  const copyPairingCode = async () => { try { await navigator.clipboard.writeText(pairingCode); notify('One-time pairing code copied'); } catch { notify('Clipboard access is unavailable; read the code from this screen'); } };
  const addSkill = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !skillName.trim()) return; const slug = skillName.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, ''); await mutate(async () => { await checked(supabase.from('skills').insert({ user_id: user.id, name: skillName.trim(), slug, enabled: false })); }, 'Skill placeholder saved disabled'); setSkillName(''); };
  const addProvider = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !modelName.trim()) return; const nonBillable = providerName === 'mock' || providerName === 'ollama'; await mutate(async () => { const isDefault = nonBillable && !data.providers.some(p => p.is_default && p.enabled); if (isDefault) await checked(supabase.from('ai_providers').update({ is_default: false }).eq('user_id', user.id)); await checked(supabase.from('ai_providers').insert({ user_id: user.id, provider: providerName, model: modelName.trim(), enabled: nonBillable, is_default: isDefault })); }, nonBillable ? 'Non-billable model route saved' : 'Remote route saved disabled; no API requests are permitted'); setModelName(''); };
  const setProviderEnabled = async (p: Row) => { if (!supabase || !user) return; const next = !p.enabled; if (next && !['mock', 'ollama'].includes(p.provider) && !window.confirm('Remote providers may incur charges even on a free tier. Enable this route for your account? It remains blocked until you separately authorize paid access and the server budget safety switch is enabled.')) return; await mutate(async () => { await checked(supabase.from('ai_providers').update({ enabled: next, is_default: next ? p.is_default : false }).eq('id', p.id)); }, next ? 'Provider route enabled in your account' : 'Provider route disabled'); };

  const savePreferences = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user) return; await mutate(async () => { const daily = Number(budget); const monthly = Number(monthlyBudget); const values = { ...(data.settings?.values || {}), personality, language, memory_enabled: memoryEnabled, theme: themeDark ? 'dark' : 'light', daily_ai_limit_usd: Number.isFinite(daily) ? Math.max(0, daily) : 0, monthly_ai_limit_usd: Number.isFinite(monthly) ? Math.max(0, monthly) : 0, paid_provider_access: paidProviderAccess, automatic_paid_fallback: false }; await checked(supabase.from('settings').upsert({ user_id: user.id, values })); }, 'Preferences updated'); };

  const heartbeatByDevice = useMemo(() => { const map = new Map<string, Row>(); for (const h of data.heartbeats) if (!map.has(h.device_id)) map.set(h.device_id, h); return map; }, [data.heartbeats]);
  const pending = data.executions.filter(e => e.status === 'queued' || e.status === 'running');
  const openReminders = data.reminders.filter(r => !r.completed_at);
  const activeProvider = data.providers.find(p => p.is_default && p.enabled);

  const openConversation = async (id: string) => {
    if (!supabase) return;
    setActiveConversation(id); setSection('chat'); setError('');
    try { setMessages(await checked(supabase.from('messages').select('*').eq('conversation_id', id).order('created_at', { ascending: true }).limit(100)) as Row[]); }
    catch (e) { setError(errorText(e)); }
  };
  const newConversation = async () => {
    if (!supabase || !user) return;
    try { const c = await checked(supabase.from('conversations').insert({ user_id: user.id, title: 'New conversation' }).select('*').single()) as Row; await load(); setActiveConversation(c.id); setMessages([]); setSection('chat'); }
    catch (e) { setError(errorText(e)); }
  };
  const sendMessage = async (override?: string) => {
    const text = (override ?? chatText).trim(); if (!text || !supabase || !user || chatBusy) return;
    let conversationId = activeConversation;
    setChatText(''); setChatBusy(true); setError('');
    try {
      if (!conversationId) { const c = await checked(supabase.from('conversations').insert({ user_id: user.id, title: text.slice(0, 72) }).select('*').single()) as Row; conversationId = c.id; setActiveConversation(c.id); }
      await checked(supabase.from('messages').insert({ conversation_id: conversationId, user_id: user.id, role: 'user', content: text }));
      setMessages(prev => [...prev, { role: 'user', content: text, created_at: new Date().toISOString() }]);
      const provider = activeProvider;
      if (!provider) throw new Error('Choose a provider and model in Settings before asking JARVIS.');
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Your session expired. Sign in again.');
      const response = await fetch('/api/assistant/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ provider: provider.provider, model: provider.model, conversationId }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Assistant request failed (${response.status})`);
      await checked(supabase.from('messages').insert({ conversation_id: conversationId, user_id: user.id, role: 'assistant', content: result.content, provider: provider.provider, model: provider.model, usage: result.usage || null }));
      if (result.usage?.recorded === false) notify('JARVIS replied, but its usage record could not be saved.');
      await log('assistant.response', 'JARVIS generated a response', { provider: provider.provider, model: provider.model });
      setMessages(prev => [...prev, { role: 'assistant', content: result.content, created_at: new Date().toISOString(), provider: provider.provider, model: provider.model }]); await load();
    } catch (e) { const message = errorText(e); const content = `I couldn't complete that request. ${message}`; setError(message); const failedAt = new Date().toISOString(); let saved: Row | null = null; if (conversationId) { const result = await supabase.from('messages').insert({ conversation_id: conversationId, user_id: user.id, role: 'assistant', content, provider: activeProvider?.provider || null, model: activeProvider?.model || null }).select('*').maybeSingle(); saved = result.data as Row | null; await log('assistant.error', 'JARVIS request failed', { provider: activeProvider?.provider, model: activeProvider?.model }); } setMessages(prev => [...prev, saved || { role: 'assistant', content, error: true, created_at: failedAt }]); }
    finally { setChatBusy(false); }
  };
  const requestDeviceStatus = async (device: Row) => {
    if (!supabase || !user) return;
    await mutate(async () => { const row = await checked(supabase.from('tool_executions').insert({ user_id: user.id, tool_name: 'device.request_status', status: 'queued', input_summary: { device_id: device.id, device_name: device.display_name } }).select('id').single()) as Row; await checked(supabase.from('sync_jobs').insert({ user_id: user.id, device_id: device.id, job_type: 'status_request', payload: { execution_id: row.id } })); await log('device.status_requested', `Queued a status request for ${device.display_name}`); }, 'Request queued; awaiting a paired device agent');
  };
  const speakLast = () => { const last = [...messages].reverse().find(m => m.role === 'assistant' && !m.error); if (!last || !('speechSynthesis' in window)) return; window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(last.content)); };
  const deleteRow = async (table: string, row: Row, label: string) => { if (!supabase || !window.confirm(`Delete ${label}? This cannot be undone.`)) return; await mutate(async () => { await checked(supabase.from(table).delete().eq('id', row.id)); }, `${label} deleted`); };
  const setMemoryEnabledRow = async (memory: Row) => { if (!supabase) return; await mutate(async () => { await checked(supabase.from('memories').update({ enabled: !memory.enabled }).eq('id', memory.id)); }, memory.enabled ? 'Memory disabled' : 'Memory enabled'); };
  const setMemoryContext = async () => { if (!supabase || !user) return; const next = !memoryEnabled; await mutate(async () => { const values = { ...(data.settings?.values || {}), memory_enabled: next }; await checked(supabase.from('settings').upsert({ user_id: user.id, values })); setMemoryEnabled(next); }, next ? 'Approved memory context enabled' : 'Approved memory context disabled'); };
  const saveMemoryEdit = async (memory: Row) => { if (!supabase || !editMemoryText.trim()) return; await mutate(async () => { await checked(supabase.from('memories').update({ content: editMemoryText.trim() }).eq('id', memory.id)); }, 'Memory updated'); setEditingMemory(null); };
  const setReminderDone = async (r: Row) => { if (!supabase) return; await mutate(async () => { await checked(supabase.from('reminders').update({ completed_at: r.completed_at ? null : new Date().toISOString() }).eq('id', r.id)); }, r.completed_at ? 'Reminder reopened' : 'Reminder completed'); };
  const setProviderDefault = async (p: Row) => { if (!supabase || !user) return; await mutate(async () => { await checked(supabase.from('ai_providers').update({ is_default: false }).eq('user_id', user.id)); await checked(supabase.from('ai_providers').update({ is_default: true }).eq('id', p.id)); }, 'Default model changed'); };

  if (!authReady) return <div className="j-loading"><LoaderCircle className="spin" />Loading secure session…</div>;
  if (!user) return <AuthGate onLoggedIn={() => { void supabase?.auth.getUser().then(({ data }) => setUser(data.user)); }} />;

  return <div className={`jarvis-app ${section === 'overview' ? 'desk-active' : ''}`}>
    <aside className={`j-sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="j-brand"><Mark /><span><b>JARVIS</b><small>PERSONAL ASSISTANT</small></span><button className="j-icon mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
      <div className="j-side-label">WORKSPACE</div><Nav active={section} setActive={changeSection} />
      <div className="j-sidebar-bottom"><div className="secure-box"><ShieldCheck size={17} /><span><b>Private workspace</b><small>Protected by Supabase RLS</small></span></div><button className="j-user" onClick={logout}><span className="user-avatar">{(user.email?.[0] || 'J').toUpperCase()}</span><span className="user-label"><b>{user.email}</b><small>Signed in</small></span><LogOut size={16} /></button></div>
    </aside>
    {menuOpen && <button className="j-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <div className="j-main-wrap">
      <header className="j-topbar"><div className="topbar-left"><button className="j-icon mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div><p className="j-eyebrow">PERSONAL DEVICE ECOSYSTEM <span>/</span> {sections.find(s => s.id === section)?.label.toUpperCase()}</p><h1>{section === 'overview' ? 'Your command centre' : sections.find(s => s.id === section)?.label}</h1></div></div><div className="top-actions"><Badge color={health?.ok ? 'good' : 'warn'}>{health?.ok ? 'Cloud connected' : 'Cloud check needed'}</Badge><span className="env-pill">{environment}</span><button className="j-icon" title={themeDark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setThemeDark(!themeDark)}>{themeDark ? <Sun size={18} /> : <Moon size={18} />}</button><button className="j-icon" title="Refresh data" onClick={() => void load()} disabled={loading}><RefreshCw size={17} className={loading ? 'spin' : ''} /></button></div></header>
      <main className="j-content">
        {section !== 'overview' && error && <div className="j-alert error global-error"><CircleAlert size={17} /><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
        {section !== 'overview' && loading && <div className="loading-line"><LoaderCircle className="spin" size={15} />Syncing your private data.</div>}

        {section === 'overview' && <DesktopHome
          email={user.email}
          environment={environment}
          data={data}
          heartbeatByDevice={heartbeatByDevice}
          activeProvider={activeProvider}
          health={health}
          googleIntegration={googleIntegration}
          error={error}
          loading={loading}
          onDismissError={() => setError('')}
          onNavigate={changeSection}
          onAsk={askFromDesktop}
          onReminderDone={r => void setReminderDone(r)}
          onQuickNote={text => void addQuickNote(text)}
          onRefresh={() => void load()}
          onLogout={() => void logout()}
        />}

        {section === 'chat' && <div className="chat-layout"><aside className="conversation-panel j-panel"><div className="conversation-heading"><div><small>PRIVATE HISTORY</small><b>Conversations</b></div><Button onClick={newConversation} title="New conversation"><Plus size={17} /></Button></div><label className="search-field"><Search size={15} /><input placeholder="Search conversations" value={search} onChange={e => setSearch(e.target.value)} /></label><div className="conversation-list">{data.conversations.filter(c => c.title.toLowerCase().includes(search.toLowerCase())).map(c => <button key={c.id} className={c.id === activeConversation ? 'active' : ''} onClick={() => void openConversation(c.id)}><MessageSquare size={15} /><span><b>{c.title}</b><small>{relative(c.updated_at)}</small></span></button>)}{!data.conversations.length && <p className="j-muted tiny">No conversations yet.</p>}</div><div className="chat-provider-note"><Cpu size={14} />{activeProvider ? <span>{activeProvider.provider} / {activeProvider.model}</span> : <button className="j-text-link" onClick={() => changeSection('settings')}>Set up a model</button>}</div></aside><section className="chat-main j-panel"><div className="chat-title"><div className="assistant-avatar"><Bot size={19} /></div><div><b>JARVIS</b><small>{activeProvider ? `Configured · ${activeProvider.provider}` : 'Provider setup required'}</small></div><span className="chat-safe"><ShieldCheck size={14} />Private</span></div><div className="chat-messages" key={activeConversation || 'new'}>{!messages.length && <div className="chat-welcome"><div className="welcome-glow"><Mark /></div><p className="j-eyebrow">YOUR PERSONAL ASSISTANT</p><h2>How can I help?</h2><p className="j-muted">I can answer questions and use only the approved information you choose to share.</p><div className="starter-prompts">{['Help me plan my day', 'Summarize my approved memories', 'What can you do?'].map(v => <button key={v} onClick={() => void sendMessage(v)}>{v}<ArrowUp size={14} /></button>)}</div>{!providerReady && <p className="j-alert warning"><CircleAlert size={15} />Remote AI stays disabled. Mock mode is simulation only; real non-billable inference requires Ollama on the JARVIS server.</p>}</div>}{messages.map((m, i) => <div className={`message-row ${m.role === 'user' ? 'from-user' : ''}`} key={m.id || `${m.created_at}-${i}`}><span className={`message-avatar ${m.role === 'user' ? 'user' : ''}`}>{m.role === 'user' ? (user.email?.[0] || 'U').toUpperCase() : <Bot size={15} />}</span><div className={`message-bubble ${m.error ? 'message-error' : ''}`}><small>{m.role === 'user' ? 'You' : `JARVIS${m.model ? ` · ${m.model}` : ''}`}</small><p>{m.content}</p></div></div>)}{chatBusy && <div className="message-row"><span className="message-avatar"><Bot size={15} /></span><div className="message-bubble"><small>JARVIS</small><p className="typing"><i /><i /><i /> Thinking…</p></div></div>}</div><form className="chat-composer" onSubmit={e => { e.preventDefault(); void sendMessage(); }}><textarea rows={1} value={chatText} onChange={e => setChatText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} placeholder="Message JARVIS…" aria-label="Message JARVIS" /><div><small>Enter to send · Shift + Enter for a new line</small><Button type="submit" variant="primary" disabled={chatBusy || !chatText.trim()}><Send size={16} />Send</Button></div></form></section></div>}

        {section === 'voice' && <><div className="page-intro"><p>Use push-to-talk in a browser that supports speech recognition. No always-on microphone or background recording.</p></div><VoicePanel value={voiceText} setTranscript={setVoiceText} onTranscript={text => { setChatText(text); setSection('chat'); void sendMessage(text); }} speak={speakLast} /></>}

        {section === 'devices' && <><div className="page-intro"><p>Device status is computed from real heartbeats. Adding a node does not install an agent or imply it is connected.</p></div><section className="j-panel"><PanelTitle eyebrow="SECURE ONE-TIME PAIRING" title="Universal Android companion" action={<Button variant="primary" onClick={() => void createPairingCode()} disabled={pairingBusy}>{pairingBusy ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />}Generate 10-minute code</Button>} /><p className="j-muted">Use the same companion APK on supported Android phones. Pairing issues a one-time code; the app identifies its model and sends only opt-in operational telemetry. No commands, microphone, GPS, contacts, or app inventory are collected.</p>{pairingCode && <div className="pairing-code"><code>{pairingCode}</code><Button onClick={() => void copyPairingCode()}><FileText size={14} />Copy code</Button><small>Expires {when(pairingExpiresAt)} · enter once in the companion on the device you are pairing.</small></div>}<p className="j-muted tiny">Pairing stays unavailable until the secure server-side Supabase key and database migration are configured. No device has been paired or tested from this workspace.</p></section><section className="j-panel add-device-panel"><PanelTitle eyebrow="DEVICE REGISTRY" title="Add a manual placeholder" /><form className="inline-form device-form" onSubmit={addDevice}><label>Device name<input required maxLength={80} placeholder="e.g. Redmi 8A Dual" value={deviceName} onChange={e => setDeviceName(e.target.value)} /></label><label>Platform<select value={devicePlatform} onChange={e => setDevicePlatform(e.target.value)}><option>Android</option><option>Android TV</option><option>Linux</option><option>Other</option></select></label><Button type="submit" variant="primary" disabled={busy}><Plus size={16} />Register node</Button></form></section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.devices.length} REGISTERED`} title="Device nodes" action={<Button onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</Button>} />{data.devices.length === 0 ? <Empty icon={<Smartphone size={19} />} title="No devices yet" desc="Register your first device. It will remain in the waiting state until an authenticated companion agent sends a heartbeat." /> : <div className="device-table">{data.devices.map(d => { const h = heartbeatByDevice.get(d.id); const fresh = !!h && Date.now() - Date.parse(h.received_at) < 5 * 60_000; const stale = !!h && Date.now() - Date.parse(h.received_at) < 24 * 60 * 60_000; return <article className="device-card" key={d.id}><div className="device-card-head"><span className="device-large-icon"><Smartphone size={21} /></span><div className="grow"><h3>{d.display_name}</h3><p>{d.platform}{d.os_version ? ` · ${d.os_version}` : ''}{d.agent_version ? ` · agent ${d.agent_version}` : ''}</p></div><Badge color={fresh ? 'good' : stale ? 'warn' : 'neutral'}>{fresh ? 'Online' : stale ? 'Stale' : h ? 'Offline' : 'Awaiting check-in'}</Badge></div><div className="device-metrics"><span><small>LAST HEARTBEAT</small><b>{h ? relative(h.received_at) : 'No readings yet'}</b></span><span><small>BATTERY</small><b>{h?.battery_percent == null ? '—' : `${h.battery_percent}%`}</b></span><span><small>FREE STORAGE</small><b>{bytes(h?.storage_free_bytes)}</b></span><span><small>MEMORY AVAILABLE</small><b>{bytes(h?.memory_available_bytes)}</b></span></div><div className="device-card-actions"><Button onClick={() => void requestDeviceStatus(d)} disabled={busy}><Radio size={15} />Request status</Button><Button variant="danger" onClick={() => void deleteRow('device_nodes', d, d.display_name)}><Trash2 size={15} />Remove</Button></div></article>; })}</div>}</section><section className="j-panel"><PanelTitle eyebrow="COMMAND AUDIT" title="Recent operations" />{data.executions.length ? data.executions.map(e => <div className="operation-row" key={e.id}><span><b>{e.tool_name}</b><small>{when(e.requested_at)}</small></span><Badge color={e.status === 'succeeded' ? 'good' : e.status === 'failed' ? 'warn' : 'neutral'}>{e.status}</Badge><span className="j-muted">{e.input_summary?.device_name || '—'}</span></div>) : <p className="j-muted empty-inline">No device operations have been requested.</p>}<p className="j-muted tiny">A status request is read-only and is fulfilled by the paired agent's next scheduled heartbeat; it sends no command. Device data refreshes while this page is open. No Android/Jio device is connected in this environment.</p></section></>}

        {section === 'memory' && <><div className="page-intro"><p>Only memories you deliberately add are saved here. Conversation history is separate. Disable or delete anything at any time.</p></div><div className="memory-top-grid"><section className="j-panel"><PanelTitle eyebrow="USER-APPROVED CONTEXT" title="Add a memory" /><form className="j-form" onSubmit={addMemory}><label>Category<select value={memoryCategory} onChange={e => setMemoryCategory(e.target.value)}><option value="preference">Preference</option><option value="routine">Routine</option><option value="project">Project context</option><option value="device">Device role</option><option value="personal">Personal context</option></select></label><label>What should JARVIS remember?<textarea rows={3} maxLength={4000} required value={memoryDraft} onChange={e => setMemoryDraft(e.target.value)} placeholder="Example: Please keep answers concise unless I ask for detail." /></label><div className="form-footer"><span className="j-muted tiny">Source: explicitly approved by you</span><Button type="submit" variant="primary" disabled={busy || !memoryDraft.trim()}><Plus size={15} />Save memory</Button></div></form></section><section className="j-panel memory-control"><span className="stat-icon purple"><Sparkles size={19} /></span><h3>Memory control</h3><p className="j-muted">Choose whether approved memories may be included as context in AI requests.</p><button className={`toggle ${memoryEnabled ? 'active' : ''}`} aria-pressed={memoryEnabled} onClick={() => void setMemoryContext()}><i />{memoryEnabled ? 'Memory context on' : 'Memory context off'}</button><small>Turning this off never deletes saved memories.</small></section></div><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.memories.length} SAVED`} title="Your memories" />{data.memories.length === 0 ? <Empty icon={<Sparkles size={19} />} title="No permanent memories" desc="Nothing is stored until you choose to add it." /> : <div className="memory-list">{data.memories.map(m => <article key={m.id} className={`memory-item ${!m.enabled ? 'disabled' : ''}`}><div className="memory-category">{m.category}</div>{editingMemory === m.id ? <div className="memory-edit"><textarea rows={3} maxLength={4000} value={editMemoryText} onChange={e => setEditMemoryText(e.target.value)} /><div><Button onClick={() => setEditingMemory(null)}>Cancel</Button><Button variant="primary" disabled={busy || !editMemoryText.trim()} onClick={() => void saveMemoryEdit(m)}><Check size={14} />Save edit</Button></div></div> : <p>{m.content}</p>}<div className="memory-meta"><span>Added {when(m.created_at)} · {m.source}</span><div>{editingMemory !== m.id && <Button onClick={() => { setEditingMemory(m.id); setEditMemoryText(m.content); }}>Edit</Button>}<Button onClick={() => void setMemoryEnabledRow(m)}>{m.enabled ? 'Disable' : 'Enable'}</Button><Button variant="danger" onClick={() => void deleteRow('memories', m, 'memory')}><Trash2 size={14} />Delete</Button></div></div></article>)}</div>}</section></>}

        {section === 'productivity' && <><div className="page-intro"><p>Private notes and reminders stored in your Supabase account. Google Calendar and Gmail access is read-only, on-demand, and never saved into JARVIS automatically.</p></div><div className="planner-grid"><section className="j-panel"><PanelTitle eyebrow="PERSONAL ORGANIZER" title="New reminder" /><form className="j-form" onSubmit={addReminder}><label>Reminder<input required maxLength={300} value={reminderTitle} onChange={e => setReminderTitle(e.target.value)} placeholder="What should I remind you about?" /></label><label>Due date and time<input type="datetime-local" value={reminderDate} onChange={e => setReminderDate(e.target.value)} /></label><div className="form-footer"><span className="j-muted tiny">Stored in your personal account</span><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Create reminder</Button></div></form></section><section className="j-panel"><PanelTitle eyebrow="QUICK CAPTURE" title="Save a note" /><form className="j-form" onSubmit={addNote}><label>Title<input required maxLength={200} value={noteTitle} onChange={e => setNoteTitle(e.target.value)} placeholder="Give this note a title" /></label><label>Details<textarea rows={3} maxLength={30000} value={noteBody} onChange={e => setNoteBody(e.target.value)} placeholder="Write a thought, instruction, or useful detail…" /></label><div className="form-footer"><span className="j-muted tiny">No files are uploaded</span><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Save note</Button></div></form></section></div><div className="planner-grid"><section className="j-panel table-panel"><PanelTitle eyebrow={`${openReminders.length} OPEN`} title="Reminders" />{data.reminders.length ? <div className="productivity-list">{data.reminders.map(r => <article className={`productivity-item ${r.completed_at ? 'completed' : ''}`} key={r.id}><button className="check-circle" onClick={() => void setReminderDone(r)} aria-label={r.completed_at ? 'Reopen reminder' : 'Complete reminder'}>{r.completed_at && <Check size={13} />}</button><span className="grow"><b>{r.title}</b><small>{r.due_at ? when(r.due_at) : 'No due date'}{r.completed_at ? ` · completed ${when(r.completed_at)}` : ''}</small></span><button className="j-icon danger-icon" onClick={() => void deleteRow('reminders', r, 'reminder')} aria-label="Delete reminder"><Trash2 size={15} /></button></article>)}</div> : <p className="j-muted empty-inline">No reminders added yet.</p>}</section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.notes.length} NOTES`} title="Notes" />{data.notes.length ? <div className="notes-list">{data.notes.map(n => <article className="saved-note" key={n.id}><div className="saved-note-head"><FileText size={16} /><b>{n.title}</b><button className="j-icon" onClick={() => void editNote(n)} aria-label="Edit note"><Settings2 size={15} /></button><button className="j-icon danger-icon" onClick={() => void deleteRow('notes', n, 'note')} aria-label="Delete note"><Trash2 size={15} /></button></div><p>{n.body || <span className="j-muted">No details</span>}</p><small>Updated {when(n.updated_at)}</small></article>)}</div> : <p className="j-muted empty-inline">No notes saved yet.</p>}</section></div><section className="j-panel google-integrations"><PanelTitle eyebrow="GOOGLE · READ ONLY" title="Calendar and Gmail" action={<Badge color={googleIntegration?.connected ? 'good' : 'neutral'}>{googleIntegration?.connected ? `Connected · ${googleIntegration.accountEmail}` : googleIntegration?.configured ? 'Not connected' : 'Server setup required'}</Badge>} /><p className="j-muted">Google Calendar uses read-only event access. Gmail access is limited to inbox headers (From, Subject, Date), not message bodies. No data is fetched until you press a button, and results are not saved to JARVIS. OAuth credentials are separate from Arena connector credentials.</p>{googleError && <p className="j-alert warning"><CircleAlert size={15} />{googleError}</p>}<div className="calendar-notice">{googleIntegration?.connected ? <><Button variant="primary" disabled={googleBusy} onClick={() => void refreshGoogleCalendar()}><RefreshCw size={15} />Load calendar events</Button><Button disabled={googleBusy} onClick={() => void refreshGmail()}><Mail size={15} />Load inbox headers</Button><Button variant="danger" disabled={googleBusy} onClick={() => void disconnectGoogle()}><X size={15} />Disconnect Google</Button></> : <Button variant="primary" disabled={googleBusy || !googleIntegration?.configured} onClick={() => void connectGoogle()}>{googleBusy ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />}Connect Google (read-only)</Button>}</div>{googleEvents.length > 0 && <div className="google-data-list"><h3>Upcoming Google Calendar events</h3>{googleEvents.map(event => <div className="productivity-item" key={event.id}><span className="stat-icon blue"><Clock3 size={15} /></span><span className="grow"><b>{event.title}</b><small>{event.startsAt ? when(event.startsAt) : 'Date unavailable'}</small></span></div>)}</div>}{gmailMetadata.length > 0 && <div className="google-data-list"><h3>Gmail inbox headers</h3>{gmailMetadata.map(message => <div className="google-mail-row" key={message.id}><b>{message.subject}</b><small>{message.from}{message.date ? ` · ${message.date}` : ''}</small></div>)}</div>}<p className="j-muted tiny">Only read-only scopes are requested. Revoke access at any time here or in your Google Account. The JARVIS server must be configured with an OAuth client and encrypted token storage first.</p></section><div className="planner-grid calendar-grid"><section className="j-panel"><PanelTitle eyebrow="PERSONAL SCHEDULE" title="Add calendar event" /><form className="j-form" onSubmit={addCalendarEvent}><label>Event title<input required maxLength={240} value={eventTitle} onChange={e => setEventTitle(e.target.value)} placeholder="Add an appointment or plan" /></label><label>Starts at<input type="datetime-local" required value={eventStart} onChange={e => setEventStart(e.target.value)} /></label><div className="form-footer"><span className="j-muted tiny">Local event · no external sync</span><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Add event</Button></div></form></section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.events.length} EVENTS`} title="Schedule" />{data.events.length ? data.events.map(ev => <div className="productivity-item" key={ev.id}><span className="stat-icon blue"><Clock3 size={15} /></span><span className="grow"><b>{ev.title}</b><small>{when(ev.starts_at)} · {ev.source}</small></span><button className="j-icon danger-icon" onClick={() => void deleteRow('calendar_events', ev, 'calendar event')} aria-label="Delete event"><Trash2 size={15} /></button></div>) : <p className="j-muted empty-inline">No events in your schedule.</p>}</section></div></>}

        {section === 'skills' && <><div className="page-intro"><p>Configuration and execution are separate. Skills registered here do not run code by themselves; tool adapters must be explicitly installed and permissioned.</p></div><section className="j-panel skill-add"><PanelTitle eyebrow="EXTENSIBLE TOOL REGISTRY" title="Add a skill configuration" /><form className="inline-form" onSubmit={addSkill}><label>Skill name<input required maxLength={100} value={skillName} onChange={e => setSkillName(e.target.value)} placeholder="e.g. My calendar helper" /></label><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Add disabled</Button></form></section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.skills.length} CONFIGURED`} title="Skills" />{data.skills.length ? <div className="skills-list">{data.skills.map(s => <article className="skill-row" key={s.id}><span className="skill-icon"><Zap size={18} /></span><span className="grow"><b>{s.name}</b><small>{s.slug} · no execution adapter assigned</small></span><Badge color={s.enabled ? 'good' : 'neutral'}>{s.enabled ? 'Enabled' : 'Disabled'}</Badge><button className={`toggle small ${s.enabled ? 'active' : ''}`} aria-label={s.enabled ? 'Disable skill' : 'Enable skill'} onClick={() => void mutate(async () => { await checked(supabase!.from('skills').update({ enabled: !s.enabled }).eq('id', s.id)); }, s.enabled ? 'Skill disabled' : 'Skill enabled')}><i /></button><button className="j-icon danger-icon" onClick={() => void deleteRow('skills', s, s.name)} aria-label="Delete skill"><Trash2 size={15} /></button></article>)}</div> : <Empty icon={<Zap size={19} />} title="No skills configured" desc="Add a configuration to define a future integration. There are no built-in actions installed yet." />}</section><section className="j-panel"><PanelTitle eyebrow="AUDIT TRAIL" title="Tool execution history" />{data.executions.length ? data.executions.map(e => <div className="operation-row" key={e.id}><span><b>{e.tool_name}</b><small>{when(e.requested_at)}</small></span><Badge color={e.status === 'succeeded' ? 'good' : e.status === 'failed' ? 'warn' : 'neutral'}>{e.status}</Badge><span className="j-muted">{e.error_code || ''}</span></div>) : <p className="j-muted empty-inline">No tool execution records exist.</p>}</section></>}

        {section === 'settings' && <><div className="page-intro"><p>Personalize JARVIS and configure a model route. Provider credentials are never stored in this database.</p></div><div className="settings-grid"><section className="j-panel"><PanelTitle eyebrow="ASSISTANT IDENTITY" title="Personality & privacy" /><form className="j-form" onSubmit={savePreferences}><label>Assistant name<input value={data.settings?.values?.assistant_name || 'JARVIS'} maxLength={40} onChange={e => setData(prev => ({ ...prev, settings: { ...(prev.settings || {}), values: { ...(prev.settings?.values || {}), assistant_name: e.target.value } } }))} /></label><label>Personality instructions<textarea rows={4} maxLength={2500} value={personality} onChange={e => setPersonality(e.target.value)} placeholder="Helpful, calm, direct…" /></label><label>Preferred language<select value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English</option><option value="hi">Hindi</option><option value="en-IN">English (India)</option></select></label><label>Daily AI spending limit (USD)<input type="number" min="0" step="0.01" value={budget} onChange={e => setBudget(e.target.value)} /><small className="j-muted">$0 means ₹0 spend. Current policy: remote paid inference disabled.</small></label><label>Monthly AI spending limit (USD)<input type="number" min="0" step="0.01" value={monthlyBudget} onChange={e => setMonthlyBudget(e.target.value)} /><small className="j-muted">$0 means ₹0 spend. Both limits are enforced server-side before any remote request.</small></label><div className="settings-toggle-row"><span><b>Allow potentially billable remote providers</b><small>Off by default; server-side global switch is also required. Free-tier quotas can change, so no automatic paid fallback is ever used.</small></span><button type="button" className={`toggle ${paidProviderAccess ? 'active' : ''}`} aria-pressed={paidProviderAccess} onClick={() => { if (paidProviderAccess) setPaidProviderAccess(false); else if (Number(budget) > 0 && Number(monthlyBudget) > 0 && window.confirm('Remote API calls may incur charges even when advertised as free-tier. Enable user authorization? The separate server kill switch and budgets must also be configured.')) setPaidProviderAccess(true); }}><i /></button></div><div className="settings-toggle-row"><span><b>Include approved memories in AI context</b><small>Conversations are never automatically converted to memories.</small></span><button type="button" className={`toggle ${memoryEnabled ? 'active' : ''}`} onClick={() => setMemoryEnabled(!memoryEnabled)} aria-pressed={memoryEnabled}><i /></button></div><div className="settings-toggle-row"><span><b>Require confirmation for sensitive operations</b><small>Destructive tool execution is not enabled in this build.</small></span><Badge color="good">Always on</Badge></div><div className="form-footer"><span className="j-muted tiny">Saved to your account settings</span><Button type="submit" variant="primary" disabled={busy}><Check size={15} />Save preferences</Button></div></form></section><section className="j-panel"><PanelTitle eyebrow="MODEL ROUTER" title="AI providers" action={<Badge color={providerStatus?.providers?.some((item: Row) => item.id === 'ollama' && item.available) || providerReady ? 'good' : 'warn'}>{providerStatus?.providers?.some((item: Row) => item.id === 'ollama' && item.available) ? 'Local Ollama ready' : providerReady ? 'Remote enabled' : 'Paid routes disabled'}</Badge>} /><p className="j-muted settings-description">Mock responses make no inference/network call. Ollama is used only on the JARVIS server's loopback interface. Remote API routes stay disabled unless you enable them here and an administrator separately configures a kill switch, nonzero caps, secrets, and a verified rate card. Automatic paid fallback is always off.</p><form className="provider-form" onSubmit={addProvider}><label>Provider<select value={providerName} onChange={e => { setProviderName(e.target.value); setModelName(e.target.value === 'mock' ? 'mock-v1' : ''); }}><option value="mock">Mock · development only</option><option value="ollama">Ollama · local on JARVIS server</option><option value="gemini">Gemini · remote (off)</option><option value="groq">Groq · remote (off)</option><option value="openrouter">OpenRouter · remote (off)</option><option value="openai_compatible">OpenAI-compatible · remote (off)</option></select></label><label>Exact model ID<input required value={modelName} list="jarvis-ollama-models" onChange={e => setModelName(e.target.value)} placeholder={providerName === 'mock' ? 'mock-v1' : 'Enter a current model ID'} /><datalist id="jarvis-ollama-models">{(providerStatus?.providers?.find((item: Row) => item.id === 'ollama')?.models || []).map((model: string) => <option key={model} value={model} />)}</datalist></label><Button type="submit" variant="primary" disabled={busy || !modelName.trim()}><Plus size={15} />Add model</Button></form><div className="provider-list">{data.providers.length ? data.providers.map(p => <article className="provider-row" key={p.id}><span className="provider-logo"><Cpu size={16} /></span><span className="grow"><b>{p.model}</b><small>{p.provider} · key stored on server only</small></span><Badge color={p.enabled ? 'good' : 'warn'}>{p.enabled ? (p.is_default ? 'Enabled · default' : 'Enabled') : 'Disabled'}</Badge>{p.enabled && !p.is_default && <Button onClick={() => void setProviderDefault(p)}>Make default</Button>}<Button onClick={() => void setProviderEnabled(p)}>{p.enabled ? 'Disable' : 'Enable'}</Button><button className="j-icon danger-icon" aria-label="Remove provider" onClick={() => void deleteRow('ai_providers', p, 'provider')}><Trash2 size={15} /></button></article>) : <p className="j-muted empty-inline">No model routes set up.</p>}</div><div className="provider-setup-note"><ShieldCheck size={16} /><span>Current safeguards: daily limit $0, monthly limit $0, paid providers off, automatic fallback off. Requests to remote providers are blocked server-side before network access.</span></div><div className="provider-availability">{providerStatus?.providers?.map((provider: Row) => <div className="operation-row" key={provider.id}><span><b>{provider.id}</b><small>{provider.mode === 'local' ? `Models: ${(provider.models || []).join(', ') || 'none detected'}` : provider.mode === 'remote' ? `${provider.reason}${provider.models?.length ? ` · Rate-card models: ${provider.models.join(', ')}` : ''}` : provider.reason}</small></span><Badge color={provider.available ? 'good' : 'warn'}>{provider.available ? 'Available' : 'Disabled'}</Badge></div>) || <p className="j-muted empty-inline">Provider availability has not been verified in this session.</p>}</div><div className="j-divider" /><PanelTitle eyebrow="USAGE" title="Recent model usage" />{data.usage.length ? data.usage.slice(0, 8).map(u => <div className="usage-row" key={u.id}><span><b>{u.model}</b><small>{u.provider} · {u.status || 'recorded'} · {when(u.created_at)} · {u.latency_ms == null ? 'timing unavailable' : `${u.latency_ms} ms`}{u.input_tokens == null && u.output_tokens == null ? '' : ` · ${u.input_tokens ?? '?'} in / ${u.output_tokens ?? '?'} out tokens`}</small></span><span>{u.cost_usd == null ? 'Cost unknown' : `${u.status === 'succeeded_estimated' ? '≈' : ''}$${Number(u.cost_usd).toFixed(5)}`}</span></div>) : <p className="j-muted empty-inline">No model requests yet.</p>}</section></div><section className="j-panel security-panel"><span className="security-icon"><ShieldCheck size={20} /></span><div><b>Security baseline</b><p className="j-muted">Supabase Auth, per-user row-level security, server-only provider secrets, typed request validation, and owner-scoped execution records. Never place a secret key in browser settings.</p></div><Badge color="good">RLS enabled</Badge></section></>}
      </main><footer className="j-footer"><span><Mark /> JARVIS <i>·</i> Personal workspace</span><span>Cloud status: {health?.ok ? 'Connected' : 'Not verified'} · <button onClick={() => void load()}>Refresh data</button></span></footer>
    </div><Nav active={section} setActive={changeSection} compact />{toast && <div className="j-toast"><CheckCheck size={17} />{toast}</div>}
  </div>;
}

function Empty({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc: string; action?: React.ReactNode }) {
  return <div className="j-empty"><span>{icon}</span><b>{title}</b><p>{desc}</p>{action}</div>;
}

export { JarvisApp };
