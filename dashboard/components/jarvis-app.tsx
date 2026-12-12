'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlarmClock, ArrowDown, ArrowLeft, ArrowUp, AudioLines, Bot, Check, CheckCheck,
  ChevronDown, CircleAlert, CircleHelp, Clock3, Cpu, Database, FileText, Headphones,
  LayoutDashboard, LoaderCircle, LogOut, Menu, MessageSquare, Mic, Moon, Plus, Radio,
  RefreshCw, Search, Send, Settings2, Shield, ShieldCheck, Smartphone, Sparkles, Sun,
  Trash2, Volume2, X, Zap,
} from 'lucide-react';
import { getBrowserSupabase } from '../lib/supabase-browser';

type Section = 'overview' | 'chat' | 'voice' | 'devices' | 'memory' | 'productivity' | 'skills' | 'settings';
type Row = Record<string, any>;
type Snapshot = { devices: Row[]; heartbeats: Row[]; conversations: Row[]; memories: Row[]; notes: Row[]; reminders: Row[]; events: Row[]; skills: Row[]; executions: Row[]; providers: Row[]; usage: Row[]; activity: Row[]; settings: Row | null; pairings: Row[]; pdxFiles: Row[]; syncEvents: Row[]; pdxReady: boolean };
const EMPTY: Snapshot = { devices: [], heartbeats: [], conversations: [], memories: [], notes: [], reminders: [], events: [], skills: [], executions: [], providers: [], usage: [], activity: [], settings: null, pairings: [], pdxFiles: [], syncEvents: [], pdxReady: false };
const sections: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'chat', label: 'Assistant', icon: MessageSquare },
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
async function sha256Hex(data: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// 128 bits of entropy from 16 random bytes, grouped for typing on a device.
function randomPairingCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let code = ''; let acc = 0; let bits = 0;
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; code += alphabet[(acc >> bits) & 31]; } }
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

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
  const [skillName, setSkillName] = useState('');
  const [providerName, setProviderName] = useState('groq');
  const [modelName, setModelName] = useState('');
  const [budget, setBudget] = useState('0');
  const [pairCode, setPairCode] = useState<{ code: string; expires: string } | null>(null);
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
      // PDX device-backend tables are additive (migration 20261213120000).
      // Loaded tolerantly: until that migration is applied to the live
      // project these queries fail and the Devices section says so honestly,
      // instead of breaking the whole dashboard.
      let pairings: Row[] = []; let pdxFiles: Row[] = []; let syncEvents: Row[] = []; let pdxReady = false;
      try {
        const [pr, fr, er] = await Promise.all([
          supabase.from('pdx_pairing_codes').select('id,expires_at,used_at,used_by_device_id,created_at').order('created_at', { ascending: false }).limit(10),
          supabase.from('pdx_files').select('*').is('deleted_at', null).order('updated_at', { ascending: false }).limit(100),
          supabase.from('pdx_sync_events').select('*').order('created_at', { ascending: false }).limit(50),
        ]);
        if (!pr.error && !fr.error && !er.error) pdxReady = true;
        pairings = (pr.data as Row[]) ?? []; pdxFiles = (fr.data as Row[]) ?? []; syncEvents = (er.data as Row[]) ?? [];
      } catch { /* tables not migrated yet — Devices section reports pdxReady=false */ }
      setData({ devices: devices as Row[], heartbeats: heartbeats as Row[], conversations: conversations as Row[], memories: memories as Row[], notes: notes as Row[], reminders: reminders as Row[], events: events as Row[], skills: skills as Row[], executions: executions as Row[], providers: providers as Row[], usage: usage as Row[], activity: activity as Row[], settings, pairings, pdxFiles, syncEvents, pdxReady });
      const prefs = settings.values || {};
      setPersonality(prefs.personality || 'Helpful, calm, intelligent, direct, honest about uncertainty.');
      setLanguage(prefs.language || 'en'); setMemoryEnabled(prefs.memory_enabled !== false); setBudget(String(prefs.daily_ai_limit_usd ?? 0));
      setThemeDark(prefs.theme !== 'light');
    } catch (e) { setError(errorText(e)); }
    finally { loadingGuard.current = false; setLoading(false); }
  }, [supabase, user]);

  useEffect(() => { if (user) void load(); else { setData(EMPTY); setMessages([]); setActiveConversation(null); } }, [user, load]);
  useEffect(() => { document.documentElement.dataset.theme = themeDark ? 'dark' : 'light'; try { localStorage.setItem('pdx-theme', themeDark ? 'dark' : 'light'); } catch {} }, [themeDark]);
  useEffect(() => { if (!user) return; fetch('/api/health', { cache: 'no-store' }).then(r => r.json()).then(setHealth).catch(() => setHealth(null));
    const sessionPromise = supabase!.auth.getSession(); sessionPromise.then(({ data: { session } }) => { if (!session) return; fetch('/api/assistant/chat', { headers: { Authorization: `Bearer ${session.access_token}` } }).then(r => r.ok ? r.json() : null).then(v => setProviderReady(!!v?.configured)).catch(() => setProviderReady(false)); });
  }, [user, supabase]);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3400); };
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
  const logout = async () => { await supabase?.auth.signOut(); setUser(null); };
  const changeSection = (v: Section) => { setSection(v); setMenuOpen(false); setError(''); };
  const addMemory = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !memoryDraft.trim()) return; await mutate(async () => { await checked(supabase.from('memories').insert({ user_id: user.id, content: memoryDraft.trim(), category: memoryCategory, source: 'user-approved' })); await log('memory.saved', 'Saved an approved memory'); }, 'Memory saved'); setMemoryDraft(''); };
  const addNote = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !noteTitle.trim()) return; await mutate(async () => { await checked(supabase.from('notes').insert({ user_id: user.id, title: noteTitle.trim(), body: noteBody.trim() })); await log('note.created', 'Created a note'); }, 'Note saved'); setNoteTitle(''); setNoteBody(''); };
  const editNote = async (note: Row) => { if (!supabase) return; const title = window.prompt('Edit note title', note.title); if (title === null || !title.trim()) return; const body = window.prompt('Edit note details', note.body || ''); if (body === null) return; await mutate(async () => { await checked(supabase.from('notes').update({ title: title.trim(), body }).eq('id', note.id)); }, 'Note updated'); };
  const addReminder = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !reminderTitle.trim()) return; await mutate(async () => { await checked(supabase.from('reminders').insert({ user_id: user.id, title: reminderTitle.trim(), due_at: reminderDate ? new Date(reminderDate).toISOString() : null })); await log('reminder.created', 'Created a reminder'); }, 'Reminder created'); setReminderTitle(''); setReminderDate(''); };
  const addCalendarEvent = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !eventTitle.trim() || !eventStart) return; await mutate(async () => { await checked(supabase.from('calendar_events').insert({ user_id: user.id, title: eventTitle.trim(), starts_at: new Date(eventStart).toISOString(), source: 'manual' })); await log('calendar_event.created', 'Created a local calendar event'); }, 'Event saved'); setEventTitle(''); setEventStart(''); };
  const addDevice = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !deviceName.trim()) return; await mutate(async () => { await checked(supabase.from('device_nodes').insert({ user_id: user.id, display_name: deviceName.trim(), platform: devicePlatform })); await log('device.registered', `Registered ${deviceName.trim()}`); }, 'Device registered (awaiting first agent check-in)'); setDeviceName(''); };
  const generatePairingCode = async () => { if (!supabase || !user) return; await mutate(async () => { await checked(supabase.from('pdx_pairing_codes').delete().eq('user_id', user.id).is('used_at', null)); const code = randomPairingCode(); const codeHash = await sha256Hex(code.replace(/[\s-]/g, '')); const expires = new Date(Date.now() + 15 * 60_000).toISOString(); await checked(supabase.from('pdx_pairing_codes').insert({ user_id: user.id, code_hash: codeHash, expires_at: expires })); setPairCode({ code, expires }); await log('device.pairing_created', 'Created a one-time device pairing code'); }, 'Pairing code created (shown once) — enter it on the device within 15 minutes'); };
  const downloadPdxFile = async (f: Row) => { if (!supabase) return; const { data: signed, error: signErr } = await supabase.storage.from('shared-files').createSignedUrl(f.storage_path, 600, { download: f.name }); if (signErr || !signed) { setError(signErr?.message || 'Could not create a download link for this file.'); return; } window.open(signed.signedUrl, '_blank', 'noopener'); };
  const addSkill = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !skillName.trim()) return; const slug = skillName.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, ''); await mutate(async () => { await checked(supabase.from('skills').insert({ user_id: user.id, name: skillName.trim(), slug, enabled: false })); }, 'Skill placeholder saved disabled'); setSkillName(''); };
  const addProvider = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user || !modelName.trim()) return; await mutate(async () => { const isDefault = data.providers.length === 0; if (isDefault) await checked(supabase.from('ai_providers').update({ is_default: false }).eq('user_id', user.id)); await checked(supabase.from('ai_providers').insert({ user_id: user.id, provider: providerName, model: modelName.trim(), enabled: true, is_default: isDefault })); }, 'Model configuration saved'); setModelName(''); };
  const savePreferences = async (event: React.FormEvent) => { event.preventDefault(); if (!supabase || !user) return; await mutate(async () => { const values = { ...(data.settings?.values || {}), personality, language, memory_enabled: memoryEnabled, theme: themeDark ? 'dark' : 'light', daily_ai_limit_usd: Math.max(0, Number(budget) || 0) }; await checked(supabase.from('settings').upsert({ user_id: user.id, values })); }, 'Preferences updated'); };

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
      const recent = await checked(supabase.from('messages').select('role,content').eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(30)) as Row[];
      const approved = memoryEnabled ? data.memories.filter(m => m.enabled).map(m => `${m.category}: ${m.content}`).slice(0, 30) : [];
      const response = await fetch('/api/assistant/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ provider: provider.provider, model: provider.model, conversationId, messages: recent.map(m => ({ role: m.role, content: m.content })), personality, memories: approved, userDailyLimit: Number(budget) || 0 }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Assistant request failed (${response.status})`);
      await checked(supabase.from('messages').insert({ conversation_id: conversationId, user_id: user.id, role: 'assistant', content: result.content, provider: provider.provider, model: provider.model, usage: result.usage || null }));
      if (result.usage) await checked(supabase.from('model_usage').insert({ user_id: user.id, provider: provider.provider, model: provider.model, input_tokens: result.usage.input_tokens ?? null, output_tokens: result.usage.output_tokens ?? null, cost_usd: result.usage.cost_usd ?? null, latency_ms: result.usage.latency_ms ?? null, status: 'succeeded' }));
      await log('assistant.response', 'JARVIS generated a response', { provider: provider.provider, model: provider.model });
      setMessages(prev => [...prev, { role: 'assistant', content: result.content, created_at: new Date().toISOString(), provider: provider.provider, model: provider.model }]); await load();
    } catch (e) { const message = errorText(e); const content = `I couldn't complete that request. ${message}`; setError(message); const failedAt = new Date().toISOString(); let saved: Row | null = null; if (conversationId) { const result = await supabase.from('messages').insert({ conversation_id: conversationId, user_id: user.id, role: 'assistant', content, provider: activeProvider?.provider || null, model: activeProvider?.model || null }).select('*').maybeSingle(); saved = result.data as Row | null; if (activeProvider) await supabase.from('model_usage').insert({ user_id: user.id, provider: activeProvider.provider, model: activeProvider.model, status: 'failed' }); await log('assistant.error', 'JARVIS request failed', { provider: activeProvider?.provider, model: activeProvider?.model }); } setMessages(prev => [...prev, saved || { role: 'assistant', content, error: true, created_at: failedAt }]); }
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

  return <div className="jarvis-app">
    <aside className={`j-sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="j-brand"><Mark /><span><b>JARVIS</b><small>PERSONAL ASSISTANT</small></span><button className="j-icon mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
      <div className="j-side-label">WORKSPACE</div><Nav active={section} setActive={changeSection} />
      <div className="j-sidebar-bottom"><div className="secure-box"><ShieldCheck size={17} /><span><b>Private workspace</b><small>Protected by Supabase RLS</small></span></div><button className="j-user" onClick={logout}><span className="user-avatar">{(user.email?.[0] || 'J').toUpperCase()}</span><span className="user-label"><b>{user.email}</b><small>Signed in</small></span><LogOut size={16} /></button></div>
    </aside>
    {menuOpen && <button className="j-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <div className="j-main-wrap">
      <header className="j-topbar"><div className="topbar-left"><button className="j-icon mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div><p className="j-eyebrow">PERSONAL DEVICE ECOSYSTEM <span>/</span> {sections.find(s => s.id === section)?.label.toUpperCase()}</p><h1>{section === 'overview' ? 'Your command centre' : sections.find(s => s.id === section)?.label}</h1></div></div><div className="top-actions"><Badge color={health?.ok ? 'good' : 'warn'}>{health?.ok ? 'Cloud connected' : 'Cloud check needed'}</Badge><span className="env-pill">{environment}</span><button className="j-icon" title={themeDark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setThemeDark(!themeDark)}>{themeDark ? <Sun size={18} /> : <Moon size={18} />}</button><button className="j-icon" title="Refresh data" onClick={() => void load()} disabled={loading}><RefreshCw size={17} className={loading ? 'spin' : ''} /></button></div></header>
      <main className="j-content">
        {error && <div className="j-alert error global-error"><CircleAlert size={17} /><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
        {loading && <div className="loading-line"><LoaderCircle className="spin" size={15} />Syncing your private data…</div>}

        {section === 'overview' && <>
          <section className="hero-panel"><div className="hero-copy"><p className="j-eyebrow"><span className="live-dot" /> JARVIS IS READY</p><h2>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}.</h2><p>Your private assistant workspace, at a glance.</p><div className="hero-meta"><span><Cpu size={14} />{activeProvider ? `${activeProvider.provider} · ${activeProvider.model}` : 'AI model not configured'}</span><span><ShieldCheck size={14} />Your data, your control</span></div></div><div className="hero-art"><div className="hero-ring ring-one" /><div className="hero-ring ring-two" /><div className="hero-core"><Mark /></div><div className="orbit-dot dot-a" /><div className="orbit-dot dot-b" /><div className="orbit-dot dot-c" /></div><div className="hero-glow" /></section>
          <div className="stat-grid"><article className="j-stat"><span className="stat-icon blue"><Smartphone size={18} /></span><small>Registered devices</small><strong>{data.devices.length}</strong><span className="stat-foot">{data.devices.filter(d => { const h = heartbeatByDevice.get(d.id); return h && Date.now() - Date.parse(h.received_at) < 5 * 60_000; }).length} recently online</span></article><article className="j-stat"><span className="stat-icon purple"><Sparkles size={18} /></span><small>Approved memories</small><strong>{data.memories.filter(m => m.enabled).length}</strong><span className="stat-foot">No conversation is saved automatically</span></article><article className="j-stat"><span className="stat-icon amber"><AlarmClock size={18} /></span><small>Open reminders</small><strong>{openReminders.length}</strong><span className="stat-foot">{openReminders[0] ? `Next: ${openReminders[0].title}` : 'Nothing due yet'}</span></article><article className="j-stat"><span className="stat-icon mint"><Activity size={18} /></span><small>Pending operations</small><strong>{pending.length}</strong><span className="stat-foot">{pending.length ? 'Awaiting a device agent' : 'No operations in queue'}</span></article></div>
          <div className="j-home-grid"><section className="j-panel"><PanelTitle eyebrow="YOUR DEVICE CLUSTER" title="Devices" action={<button className="j-text-link" onClick={() => changeSection('devices')}>Manage <ArrowUp size={14} /></button>} />{data.devices.length === 0 ? <Empty icon={<Smartphone size={19} />} title="No devices registered" desc="Add a device node to start building your personal cluster." action={<Button onClick={() => changeSection('devices')}><Plus size={15} />Add a device</Button>} /> : <div className="device-mini-list">{data.devices.slice(0, 4).map(d => { const h = heartbeatByDevice.get(d.id); const online = h && Date.now() - Date.parse(h.received_at) < 5 * 60_000; return <div className="device-mini" key={d.id}><span className="device-mini-icon"><Smartphone size={17} /></span><span className="grow"><b>{d.display_name}</b><small>{d.platform}{d.os_version ? ` · Android ${d.os_version}` : ''}</small></span><span className="device-mini-state"><i className={online ? 'on' : ''} />{online ? 'Online' : h ? 'Stale' : 'Waiting'}</span></div>; })}</div>}</section>
          <section className="j-panel"><PanelTitle eyebrow="COMING UP" title="Reminders" action={<button className="j-text-link" onClick={() => changeSection('productivity')}>Planner <ArrowUp size={14} /></button>} />{openReminders.length === 0 ? <Empty icon={<AlarmClock size={19} />} title="Your day is clear" desc="Add a reminder or a to-do for later." action={<Button onClick={() => changeSection('productivity')}><Plus size={15} />Add a reminder</Button>} /> : <div className="reminder-mini-list">{openReminders.slice(0, 4).map(r => <div className="reminder-mini" key={r.id}><span className="reminder-dot" /><span><b>{r.title}</b><small>{when(r.due_at)}</small></span></div>)}</div>}</section></div>
          <div className="j-home-grid lower"><section className="j-panel"><PanelTitle eyebrow="RECENTLY SAVED" title="Notes" action={<button className="j-text-link" onClick={() => changeSection('productivity')}>Open notes <ArrowUp size={14} /></button>} />{data.notes.length ? data.notes.slice(0, 4).map(n => <div className="note-row" key={n.id}><FileText size={16} /><span><b>{n.title}</b><small>{n.body ? n.body.slice(0, 90) : 'No additional text'}</small></span><time>{relative(n.updated_at)}</time></div>) : <p className="j-muted empty-inline">No notes saved yet.</p>}</section><section className="j-panel"><PanelTitle eyebrow="LATEST EVENTS" title="Activity" />{data.activity.length ? data.activity.slice(0, 4).map(a => <div className="activity-row" key={a.id}><span className="activity-symbol"><Activity size={14} /></span><span><b>{a.summary}</b><small>{when(a.created_at)}</small></span></div>) : <p className="j-muted empty-inline">Your actions will appear here as you use JARVIS.</p>}</section></div>
          <div className="j-note-banner"><CircleHelp size={17} /><span><b>Honest by design.</b> Device readings appear only after a real agent reports them. Queued commands are never shown as completed before a device acknowledges them.</span></div>
        </>}

        {section === 'chat' && <div className="chat-layout"><aside className="conversation-panel j-panel"><div className="conversation-heading"><div><small>PRIVATE HISTORY</small><b>Conversations</b></div><Button onClick={newConversation} title="New conversation"><Plus size={17} /></Button></div><label className="search-field"><Search size={15} /><input placeholder="Search conversations" value={search} onChange={e => setSearch(e.target.value)} /></label><div className="conversation-list">{data.conversations.filter(c => c.title.toLowerCase().includes(search.toLowerCase())).map(c => <button key={c.id} className={c.id === activeConversation ? 'active' : ''} onClick={() => void openConversation(c.id)}><MessageSquare size={15} /><span><b>{c.title}</b><small>{relative(c.updated_at)}</small></span></button>)}{!data.conversations.length && <p className="j-muted tiny">No conversations yet.</p>}</div><div className="chat-provider-note"><Cpu size={14} />{activeProvider ? <span>{activeProvider.provider} / {activeProvider.model}</span> : <button className="j-text-link" onClick={() => changeSection('settings')}>Set up a model</button>}</div></aside><section className="chat-main j-panel"><div className="chat-title"><div className="assistant-avatar"><Bot size={19} /></div><div><b>JARVIS</b><small>{activeProvider ? `Configured · ${activeProvider.provider}` : 'Provider setup required'}</small></div><span className="chat-safe"><ShieldCheck size={14} />Private</span></div><div className="chat-messages" key={activeConversation || 'new'}>{!messages.length && <div className="chat-welcome"><div className="welcome-glow"><Mark /></div><p className="j-eyebrow">YOUR PERSONAL ASSISTANT</p><h2>How can I help?</h2><p className="j-muted">I can answer questions and use only the approved information you choose to share.</p><div className="starter-prompts">{['Help me plan my day', 'Summarize my approved memories', 'What can you do?'].map(v => <button key={v} onClick={() => void sendMessage(v)}>{v}<ArrowUp size={14} /></button>)}</div>{!providerReady && <p className="j-alert warning"><CircleAlert size={15} />AI requests remain disabled until server-side provider credentials and a spending limit are configured.</p>}</div>}{messages.map((m, i) => <div className={`message-row ${m.role === 'user' ? 'from-user' : ''}`} key={m.id || `${m.created_at}-${i}`}><span className={`message-avatar ${m.role === 'user' ? 'user' : ''}`}>{m.role === 'user' ? (user.email?.[0] || 'U').toUpperCase() : <Bot size={15} />}</span><div className={`message-bubble ${m.error ? 'message-error' : ''}`}><small>{m.role === 'user' ? 'You' : `JARVIS${m.model ? ` · ${m.model}` : ''}`}</small><p>{m.content}</p></div></div>)}{chatBusy && <div className="message-row"><span className="message-avatar"><Bot size={15} /></span><div className="message-bubble"><small>JARVIS</small><p className="typing"><i /><i /><i /> Thinking…</p></div></div>}</div><form className="chat-composer" onSubmit={e => { e.preventDefault(); void sendMessage(); }}><textarea rows={1} value={chatText} onChange={e => setChatText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} placeholder="Message JARVIS…" aria-label="Message JARVIS" /><div><small>Enter to send · Shift + Enter for a new line</small><Button type="submit" variant="primary" disabled={chatBusy || !chatText.trim()}><Send size={16} />Send</Button></div></form></section></div>}

        {section === 'voice' && <><div className="page-intro"><p>Use push-to-talk in a browser that supports speech recognition. No always-on microphone or background recording.</p></div><VoicePanel value={voiceText} setTranscript={setVoiceText} onTranscript={text => { setChatText(text); setSection('chat'); void sendMessage(text); }} speak={speakLast} /></>}

        {section === 'devices' && <><div className="page-intro"><p>Device status is computed from real heartbeats. Adding a node does not install an agent or imply it is connected. Pairing below issues a real per-device token to a real agent.</p></div><section className="j-panel"><PanelTitle eyebrow="DEVICE PAIRING" title="Pair a phone or Jio box" />{!data.pdxReady ? <p className="j-muted">Cloud pairing is not available on this project yet (migration <code>20261213120000_pdx_device_pairing</code> has not been applied). Manual registration below still works, and agents keep working over LAN/local queues.</p> : <><p className="j-muted tiny">Create a one-time code (15 minutes, shown only once). Run registration on the device with this code; the device receives its own revocable token — never the Supabase secret key. Generating a new code deletes unused ones.</p><div className="device-card-actions"><Button variant="primary" onClick={() => void generatePairingCode()} disabled={busy}><Plus size={15} />Generate pairing code</Button></div>{pairCode && <p className="j-alert warning">Pairing code: <b>{pairCode.code}</b> — expires {when(pairCode.expires)}</p>}{data.pairings.length > 0 && <p className="j-muted tiny">Recent codes: {data.pairings.map(p => `${p.used_at ? 'used' : new Date(p.expires_at).getTime() < Date.now() ? 'expired' : 'pending'} ${relative(p.created_at)}`).join(' · ')}</p>}</>}</section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.pdxFiles.length} FILES`} title="Cloud shared files" />{!data.pdxReady ? <p className="j-muted empty-inline">Not available until the pairing migration is applied.</p> : data.pdxFiles.length === 0 ? <p className="j-muted empty-inline">No files synced to the cloud yet. Files appear here after a paired device agent uploads from its explicit shared folder.</p> : <div className="memory-list">{data.pdxFiles.map(f => <article className="memory-item" key={f.id}><p><b>{f.relative_path}</b></p><div className="memory-meta"><span>{bytes(f.size_bytes)} · version {f.version} · updated {when(f.updated_at)}</span><Button onClick={() => void downloadPdxFile(f)}><ArrowDown size={14} />Download</Button></div></article>)}</div>}</section><section className="j-panel table-panel"><PanelTitle eyebrow="CLOUD SYNC" title="Recent sync events" />{!data.pdxReady ? <p className="j-muted empty-inline">Not available until the pairing migration is applied.</p> : data.syncEvents.length === 0 ? <p className="j-muted empty-inline">No cloud sync events yet.</p> : <div className="memory-list">{data.syncEvents.slice(0, 10).map(e => <article className="memory-item" key={e.id}><p><b>{e.relative_path || e.action}</b></p><div className="memory-meta"><span>{e.action} · {e.device_key} · {when(e.created_at)}{e.error ? ` · error: ${e.error}` : ''}</span><Badge color={e.status === 'completed' ? 'good' : e.status === 'failed' || e.status === 'conflict' ? 'warn' : 'neutral'}>{e.status}</Badge></div></article>)}</div>}</section><section className="j-panel add-device-panel"><PanelTitle eyebrow="DEVICE REGISTRY" title="Register a device" /><form className="inline-form device-form" onSubmit={addDevice}><label>Device name<input required maxLength={80} placeholder="e.g. Redmi 8A Dual" value={deviceName} onChange={e => setDeviceName(e.target.value)} /></label><label>Platform<select value={devicePlatform} onChange={e => setDevicePlatform(e.target.value)}><option>Android</option><option>Android TV</option><option>Linux</option><option>Other</option></select></label><Button type="submit" variant="primary" disabled={busy}><Plus size={16} />Register node</Button></form></section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.devices.length} REGISTERED`} title="Device nodes" action={<Button onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</Button>} />{data.devices.length === 0 ? <Empty icon={<Smartphone size={19} />} title="No devices yet" desc="Register your first device. It will remain in the waiting state until an authenticated companion agent sends a heartbeat." /> : <div className="device-table">{data.devices.map(d => { const h = heartbeatByDevice.get(d.id); const fresh = !!h && Date.now() - Date.parse(h.received_at) < 5 * 60_000; const stale = !!h && Date.now() - Date.parse(h.received_at) < 24 * 60 * 60_000; return <article className="device-card" key={d.id}><div className="device-card-head"><span className="device-large-icon"><Smartphone size={21} /></span><div className="grow"><h3>{d.display_name}</h3><p>{d.platform}{d.os_version ? ` · ${d.os_version}` : ''}{d.agent_version ? ` · agent ${d.agent_version}` : ''}{d.device_key ? ` · ${d.device_key}` : ''}{h?.payload?.model ? ` · ${h.payload.model}` : ''}</p></div><Badge color={fresh ? 'good' : stale ? 'warn' : 'neutral'}>{fresh ? 'Online' : stale ? 'Stale' : h ? 'Offline' : 'Awaiting check-in'}</Badge></div><div className="device-metrics"><span><small>LAST HEARTBEAT</small><b>{h ? relative(h.received_at) : 'No readings yet'}</b></span><span><small>BATTERY</small><b>{h?.battery_percent == null ? '—' : `${h.battery_percent}%`}</b></span><span><small>FREE STORAGE</small><b>{bytes(h?.storage_free_bytes)}</b></span><span><small>MEMORY AVAILABLE</small><b>{bytes(h?.memory_available_bytes)}</b></span><span><small>DEVICE IP</small><b>{h?.payload?.ip ?? '—'}</b></span></div><div className="device-card-actions"><Button onClick={() => void requestDeviceStatus(d)} disabled={busy}><Radio size={15} />Request status</Button><Button variant="danger" onClick={() => void deleteRow('device_nodes', d, d.display_name)}><Trash2 size={15} />Remove</Button></div></article>; })}</div>}</section><section className="j-panel"><PanelTitle eyebrow="COMMAND AUDIT" title="Recent operations" />{data.executions.length ? data.executions.map(e => <div className="operation-row" key={e.id}><span><b>{e.tool_name}</b><small>{when(e.requested_at)}</small></span><Badge color={e.status === 'succeeded' ? 'good' : e.status === 'failed' ? 'warn' : 'neutral'}>{e.status}</Badge><span className="j-muted">{e.input_summary?.device_name || '—'}</span></div>) : <p className="j-muted empty-inline">No device operations have been requested.</p>}<p className="j-muted tiny">Status requests remain queued until a paired phone agent is installed and acknowledges them. No Android/Jio device is connected in this environment.</p></section></>}

        {section === 'memory' && <><div className="page-intro"><p>Only memories you deliberately add are saved here. Conversation history is separate. Disable or delete anything at any time.</p></div><div className="memory-top-grid"><section className="j-panel"><PanelTitle eyebrow="USER-APPROVED CONTEXT" title="Add a memory" /><form className="j-form" onSubmit={addMemory}><label>Category<select value={memoryCategory} onChange={e => setMemoryCategory(e.target.value)}><option value="preference">Preference</option><option value="routine">Routine</option><option value="project">Project context</option><option value="device">Device role</option><option value="personal">Personal context</option></select></label><label>What should JARVIS remember?<textarea rows={3} maxLength={4000} required value={memoryDraft} onChange={e => setMemoryDraft(e.target.value)} placeholder="Example: Please keep answers concise unless I ask for detail." /></label><div className="form-footer"><span className="j-muted tiny">Source: explicitly approved by you</span><Button type="submit" variant="primary" disabled={busy || !memoryDraft.trim()}><Plus size={15} />Save memory</Button></div></form></section><section className="j-panel memory-control"><span className="stat-icon purple"><Sparkles size={19} /></span><h3>Memory control</h3><p className="j-muted">Choose whether approved memories may be included as context in AI requests.</p><button className={`toggle ${memoryEnabled ? 'active' : ''}`} aria-pressed={memoryEnabled} onClick={() => void setMemoryContext()}><i />{memoryEnabled ? 'Memory context on' : 'Memory context off'}</button><small>Turning this off never deletes saved memories.</small></section></div><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.memories.length} SAVED`} title="Your memories" />{data.memories.length === 0 ? <Empty icon={<Sparkles size={19} />} title="No permanent memories" desc="Nothing is stored until you choose to add it." /> : <div className="memory-list">{data.memories.map(m => <article key={m.id} className={`memory-item ${!m.enabled ? 'disabled' : ''}`}><div className="memory-category">{m.category}</div>{editingMemory === m.id ? <div className="memory-edit"><textarea rows={3} maxLength={4000} value={editMemoryText} onChange={e => setEditMemoryText(e.target.value)} /><div><Button onClick={() => setEditingMemory(null)}>Cancel</Button><Button variant="primary" disabled={busy || !editMemoryText.trim()} onClick={() => void saveMemoryEdit(m)}><Check size={14} />Save edit</Button></div></div> : <p>{m.content}</p>}<div className="memory-meta"><span>Added {when(m.created_at)} · {m.source}</span><div>{editingMemory !== m.id && <Button onClick={() => { setEditingMemory(m.id); setEditMemoryText(m.content); }}>Edit</Button>}<Button onClick={() => void setMemoryEnabledRow(m)}>{m.enabled ? 'Disable' : 'Enable'}</Button><Button variant="danger" onClick={() => void deleteRow('memories', m, 'memory')}><Trash2 size={14} />Delete</Button></div></div></article>)}</div>}</section></>}

        {section === 'productivity' && <><div className="page-intro"><p>Private notes and reminders stored in your Supabase account. Calendar sync requires an authorized Google OAuth integration, which is not connected yet.</p></div><div className="planner-grid"><section className="j-panel"><PanelTitle eyebrow="PERSONAL ORGANIZER" title="New reminder" /><form className="j-form" onSubmit={addReminder}><label>Reminder<input required maxLength={300} value={reminderTitle} onChange={e => setReminderTitle(e.target.value)} placeholder="What should I remind you about?" /></label><label>Due date and time<input type="datetime-local" value={reminderDate} onChange={e => setReminderDate(e.target.value)} /></label><div className="form-footer"><span className="j-muted tiny">Stored in your personal account</span><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Create reminder</Button></div></form></section><section className="j-panel"><PanelTitle eyebrow="QUICK CAPTURE" title="Save a note" /><form className="j-form" onSubmit={addNote}><label>Title<input required maxLength={200} value={noteTitle} onChange={e => setNoteTitle(e.target.value)} placeholder="Give this note a title" /></label><label>Details<textarea rows={3} maxLength={30000} value={noteBody} onChange={e => setNoteBody(e.target.value)} placeholder="Write a thought, instruction, or useful detail…" /></label><div className="form-footer"><span className="j-muted tiny">No files are uploaded</span><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Save note</Button></div></form></section></div><div className="planner-grid"><section className="j-panel table-panel"><PanelTitle eyebrow={`${openReminders.length} OPEN`} title="Reminders" />{data.reminders.length ? <div className="productivity-list">{data.reminders.map(r => <article className={`productivity-item ${r.completed_at ? 'completed' : ''}`} key={r.id}><button className="check-circle" onClick={() => void setReminderDone(r)} aria-label={r.completed_at ? 'Reopen reminder' : 'Complete reminder'}>{r.completed_at && <Check size={13} />}</button><span className="grow"><b>{r.title}</b><small>{r.due_at ? when(r.due_at) : 'No due date'}{r.completed_at ? ` · completed ${when(r.completed_at)}` : ''}</small></span><button className="j-icon danger-icon" onClick={() => void deleteRow('reminders', r, 'reminder')} aria-label="Delete reminder"><Trash2 size={15} /></button></article>)}</div> : <p className="j-muted empty-inline">No reminders added yet.</p>}</section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.notes.length} NOTES`} title="Notes" />{data.notes.length ? <div className="notes-list">{data.notes.map(n => <article className="saved-note" key={n.id}><div className="saved-note-head"><FileText size={16} /><b>{n.title}</b><button className="j-icon" onClick={() => void editNote(n)} aria-label="Edit note"><Settings2 size={15} /></button><button className="j-icon danger-icon" onClick={() => void deleteRow('notes', n, 'note')} aria-label="Delete note"><Trash2 size={15} /></button></div><p>{n.body || <span className="j-muted">No details</span>}</p><small>Updated {when(n.updated_at)}</small></article>)}</div> : <p className="j-muted empty-inline">No notes saved yet.</p>}</section></div><section className="j-panel calendar-notice"><span className="stat-icon blue"><Clock3 size={19} /></span><div><h3>Calendar integration</h3><p className="j-muted">Google Calendar is not connected. These manually entered events stay private here and do not sync to Google until OAuth is authorized.</p></div><Badge>Google not connected</Badge></section><div className="planner-grid calendar-grid"><section className="j-panel"><PanelTitle eyebrow="PERSONAL SCHEDULE" title="Add calendar event" /><form className="j-form" onSubmit={addCalendarEvent}><label>Event title<input required maxLength={240} value={eventTitle} onChange={e => setEventTitle(e.target.value)} placeholder="Add an appointment or plan" /></label><label>Starts at<input type="datetime-local" required value={eventStart} onChange={e => setEventStart(e.target.value)} /></label><div className="form-footer"><span className="j-muted tiny">Local event · no external sync</span><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Add event</Button></div></form></section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.events.length} EVENTS`} title="Schedule" />{data.events.length ? data.events.map(ev => <div className="productivity-item" key={ev.id}><span className="stat-icon blue"><Clock3 size={15} /></span><span className="grow"><b>{ev.title}</b><small>{when(ev.starts_at)} · {ev.source}</small></span><button className="j-icon danger-icon" onClick={() => void deleteRow('calendar_events', ev, 'calendar event')} aria-label="Delete event"><Trash2 size={15} /></button></div>) : <p className="j-muted empty-inline">No events in your schedule.</p>}</section></div></>}

        {section === 'skills' && <><div className="page-intro"><p>Configuration and execution are separate. Skills registered here do not run code by themselves; tool adapters must be explicitly installed and permissioned.</p></div><section className="j-panel skill-add"><PanelTitle eyebrow="EXTENSIBLE TOOL REGISTRY" title="Add a skill configuration" /><form className="inline-form" onSubmit={addSkill}><label>Skill name<input required maxLength={100} value={skillName} onChange={e => setSkillName(e.target.value)} placeholder="e.g. My calendar helper" /></label><Button type="submit" variant="primary" disabled={busy}><Plus size={15} />Add disabled</Button></form></section><section className="j-panel table-panel"><PanelTitle eyebrow={`${data.skills.length} CONFIGURED`} title="Skills" />{data.skills.length ? <div className="skills-list">{data.skills.map(s => <article className="skill-row" key={s.id}><span className="skill-icon"><Zap size={18} /></span><span className="grow"><b>{s.name}</b><small>{s.slug} · no execution adapter assigned</small></span><Badge color={s.enabled ? 'good' : 'neutral'}>{s.enabled ? 'Enabled' : 'Disabled'}</Badge><button className={`toggle small ${s.enabled ? 'active' : ''}`} aria-label={s.enabled ? 'Disable skill' : 'Enable skill'} onClick={() => void mutate(async () => { await checked(supabase!.from('skills').update({ enabled: !s.enabled }).eq('id', s.id)); }, s.enabled ? 'Skill disabled' : 'Skill enabled')}><i /></button><button className="j-icon danger-icon" onClick={() => void deleteRow('skills', s, s.name)} aria-label="Delete skill"><Trash2 size={15} /></button></article>)}</div> : <Empty icon={<Zap size={19} />} title="No skills configured" desc="Add a configuration to define a future integration. There are no built-in actions installed yet." />}</section><section className="j-panel"><PanelTitle eyebrow="AUDIT TRAIL" title="Tool execution history" />{data.executions.length ? data.executions.map(e => <div className="operation-row" key={e.id}><span><b>{e.tool_name}</b><small>{when(e.requested_at)}</small></span><Badge color={e.status === 'succeeded' ? 'good' : e.status === 'failed' ? 'warn' : 'neutral'}>{e.status}</Badge><span className="j-muted">{e.error_code || ''}</span></div>) : <p className="j-muted empty-inline">No tool execution records exist.</p>}</section></>}

        {section === 'settings' && <><div className="page-intro"><p>Personalize JARVIS and configure a model route. Provider credentials are never stored in this database.</p></div><div className="settings-grid"><section className="j-panel"><PanelTitle eyebrow="ASSISTANT IDENTITY" title="Personality & privacy" /><form className="j-form" onSubmit={savePreferences}><label>Assistant name<input value={data.settings?.values?.assistant_name || 'JARVIS'} maxLength={40} onChange={e => setData(prev => ({ ...prev, settings: { ...(prev.settings || {}), values: { ...(prev.settings?.values || {}), assistant_name: e.target.value } } }))} /></label><label>Personality instructions<textarea rows={4} maxLength={2500} value={personality} onChange={e => setPersonality(e.target.value)} placeholder="Helpful, calm, direct…" /></label><label>Preferred language<select value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English</option><option value="hi">Hindi</option><option value="en-IN">English (India)</option></select></label><label>Maximum daily AI spend (USD)<input type="number" min="0" step="0.01" value={budget} onChange={e => setBudget(e.target.value)} /><small className="j-muted">Default is $0; AI requests are blocked until you explicitly set a limit. A server-side cap and model price rates are also required.</small></label><div className="settings-toggle-row"><span><b>Include approved memories in AI context</b><small>Conversations are never automatically converted to memories.</small></span><button type="button" className={`toggle ${memoryEnabled ? 'active' : ''}`} onClick={() => setMemoryEnabled(!memoryEnabled)} aria-pressed={memoryEnabled}><i /></button></div><div className="settings-toggle-row"><span><b>Require confirmation for sensitive operations</b><small>Destructive tool execution is not enabled in this build.</small></span><Badge color="good">Always on</Badge></div><div className="form-footer"><span className="j-muted tiny">Saved to your account settings</span><Button type="submit" variant="primary" disabled={busy}><Check size={15} />Save preferences</Button></div></form></section><section className="j-panel"><PanelTitle eyebrow="MODEL ROUTER" title="AI providers" action={<Badge color={providerReady ? 'good' : 'warn'}>{providerReady ? 'Server configured' : 'Server not configured'}</Badge>} /><p className="j-muted settings-description">Choose a provider and model identifier. Only a server administrator can configure API keys. Model IDs are entered by you, not hardcoded.</p><form className="provider-form" onSubmit={addProvider}><label>Provider<select value={providerName} onChange={e => setProviderName(e.target.value)}><option value="gemini">Gemini</option><option value="groq">Groq</option><option value="openrouter">OpenRouter</option><option value="openai_compatible">OpenAI-compatible</option></select></label><label>Exact model ID<input required value={modelName} onChange={e => setModelName(e.target.value)} placeholder="Enter a currently supported model ID" /></label><Button type="submit" variant="primary" disabled={busy || !modelName.trim()}><Plus size={15} />Add model</Button></form><div className="provider-list">{data.providers.length ? data.providers.map(p => <article className="provider-row" key={p.id}><span className="provider-logo"><Cpu size={16} /></span><span className="grow"><b>{p.model}</b><small>{p.provider} · key stored on server only</small></span>{p.is_default ? <Badge color="good">Default</Badge> : <Button onClick={() => void setProviderDefault(p)}>Make default</Button>}<button className="j-icon danger-icon" aria-label="Remove provider" onClick={() => void deleteRow('ai_providers', p, 'provider')}><Trash2 size={15} /></button></article>) : <p className="j-muted empty-inline">No model routes set up.</p>}</div><div className="provider-setup-note"><ShieldCheck size={16} /><span>For AI calls, configure a server-side provider key, daily global spend cap, and a model-specific price card. Without all three, this app blocks the request.</span></div><div className="j-divider" /><PanelTitle eyebrow="USAGE" title="Recent model usage" />{data.usage.length ? data.usage.slice(0, 8).map(u => <div className="usage-row" key={u.id}><span><b>{u.model}</b><small>{when(u.created_at)} · {u.latency_ms == null ? 'timing unavailable' : `${u.latency_ms} ms`}</small></span><span>{u.cost_usd == null ? 'Cost unknown' : `$${Number(u.cost_usd).toFixed(5)}`}</span></div>) : <p className="j-muted empty-inline">No model requests yet.</p>}</section></div><section className="j-panel security-panel"><span className="security-icon"><ShieldCheck size={20} /></span><div><b>Security baseline</b><p className="j-muted">Supabase Auth, per-user row-level security, server-only provider secrets, typed request validation, and owner-scoped execution records. Never place a secret key in browser settings.</p></div><Badge color="good">RLS enabled</Badge></section></>}
      </main><footer className="j-footer"><span><Mark /> JARVIS <i>·</i> Personal workspace</span><span>Cloud status: {health?.ok ? 'Connected' : 'Not verified'} · <button onClick={() => void load()}>Refresh data</button></span></footer>
    </div><Nav active={section} setActive={changeSection} compact />{toast && <div className="j-toast"><CheckCheck size={17} />{toast}</div>}
  </div>;
}

function Empty({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc: string; action?: React.ReactNode }) {
  return <div className="j-empty"><span>{icon}</span><b>{title}</b><p>{desc}</p>{action}</div>;
}

export { JarvisApp };
