import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Lock,
  LogOut,
  MapPin,
  Music,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AVATAR_OPTIONS, AvatarSprite } from './components/AvatarSprite';
import { CheckpointModal } from './components/CheckpointModal';
import { CountdownClock } from './components/CountdownClock';
import { MiniRadar } from './components/MiniRadar';
import { RulesAndRubricModal } from './components/RulesAndRubricModal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TeamAndProgressDrawer } from './components/TeamAndProgressDrawer';
import { City3DViewport } from './game/City3DViewport';
import { soundFx } from './game/soundFx';
import { CHECKPOINTS } from './lib/mathValidation';
import type {
  ActivitySettings,
  AvatarId,
  CheckpointSubmission,
  PeerPlayer,
  StudentProfile,
  TeamMember,
} from './types';

type ScreenState = 'TITLE' | 'PLAYING' | 'TEACHER_DASHBOARD';

const DEFAULT_SETTINGS: ActivitySettings = {
  isActive: true,
  startDate: new Date().toISOString(),
  durationDays: 21,
  endDate: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString(),
  isExpired: false,
  isLocked: false,
  teacherEmail: 'jose_velandia@cun.edu.co',
  updatedAt: new Date().toISOString(),
};

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('TITLE');
  const [settings, setSettings] = useState<ActivitySettings>(DEFAULT_SETTINGS);
  const [totalRegistered, setTotalRegistered] = useState(0);
  const [onlineCount, setOnlineCount] = useState(0);

  // Auth modal state on Title Screen
  const [authModal, setAuthModal] = useState<'none' | 'student' | 'teacher'>('none');

  // Student session (Bearer token kept strictly in React memory)
  const [studentToken, setStudentToken] = useState<string>('');
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [submissions, setSubmissions] = useState<CheckpointSubmission[]>([]);

  // Student form fields
  const [fullName, setFullName] = useState('');
  const [studentPasscode, setStudentPasscode] = useState('');
  const [institutionalCode, setInstitutionalCode] = useState('');
  const [email, setEmail] = useState('');
  const [groupCode, setGroupCode] = useState('');
  const [contribution, setContribution] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarId>('explorer');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Teacher auth state
  const [teacherToken, setTeacherToken] = useState<string>('');
  const [teacherPasscode, setTeacherPasscode] = useState('');
  const [showTeacherPass, setShowTeacherPass] = useState(false);
  const [teacherNeedsSetup, setTeacherNeedsSetup] = useState(true);
  const [teacherAuthError, setTeacherAuthError] = useState('');
  const [teacherAuthLoading, setTeacherAuthLoading] = useState(false);

  // In-game HUD & modals
  const [peers, setPeers] = useState<PeerPlayer[]>([]);
  const [playerPos, setPlayerPos] = useState<{ x: number; z: number }>({ x: 7.5, z: 9.5 });
  const [nearCheckpoint, setNearCheckpoint] = useState<1 | 2 | 3 | 4 | null>(null);
  const [activeCheckpoint, setActiveCheckpoint] = useState<1 | 2 | 3 | 4 | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showTeamDrawer, setShowTeamDrawer] = useState(false);
  const [muted, setMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);

  const fetchActivityStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/activity/status');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
        setTotalRegistered(Number(data.totalRegistered || 0));
        setOnlineCount(Number(data.onlineCount || 0));
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    fetchActivityStatus();
    const timer = setInterval(fetchActivityStatus, 15000);
    return () => clearInterval(timer);
  }, [fetchActivityStatus]);

  // Background music lifecycle: starts smoothly on first user interaction and pauses in Teacher Dashboard
  useEffect(() => {
    if (screen === 'TEACHER_DASHBOARD' || !musicEnabled || muted) {
      soundFx.stopMusic();
      return;
    }

    const handleFirstGesture = () => {
      soundFx.startMusic();
    };

    soundFx.startMusic();
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [screen, musicEnabled, muted]);

  useEffect(() => {
    return () => {
      soundFx.stopMusic();
    };
  }, []);

  // WebSocket real-time connection for 200+ concurrent players & live teacher lock broadcasts
  useEffect(() => {
    if (screen === 'TITLE') return;
    let closedByEffect = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      const roster = new Map<string, PeerPlayer>();
      let lastSequence = -1;
      const publish = (count: number) => {
        setOnlineCount(count);
        if (screen === 'PLAYING') setPeers([...roster.values()].filter(p => p.id !== student?.id));
      };
      wsRef.current = ws;

      ws.onopen = () => {
        if (screen === 'PLAYING' && student) {
          ws.send(
            JSON.stringify({
              event: 'join',
              data: { token: studentToken },
            })
          );
        } else if (screen === 'TEACHER_DASHBOARD' && teacherToken) {
          ws.send(JSON.stringify({ event: 'join', data: { token: teacherToken } }));
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { event: string; data: unknown };
          if (msg.event === 'players:sync' && msg.data) {
            const { players, seq, count } = msg.data as {players: PeerPlayer[]; seq: number; count: number};
            if (!Array.isArray(players)) return;
            roster.clear();
            for (const p of players) roster.set(p.id, p);
            lastSequence = seq;
            publish(count);
          } else if (msg.event === 'players:count' && msg.data) {
            setOnlineCount((msg.data as {count: number}).count);
          } else if (msg.event === 'players:delta' && msg.data) {
            const d = msg.data as {seq: number; count: number; joined: PeerPlayer[]; left: string[]; moved: [string,number,number,number][]};
            if (d.seq <= lastSequence) return;
            if (lastSequence < 0 || d.seq !== lastSequence + 1) {
              ws.send(JSON.stringify({event:'players:resync'})); return;
            }
            for (const id of d.left) roster.delete(id);
            for (const p of d.joined) roster.set(p.id, p);
            for (const [id, posX, posY, completedCount] of d.moved) {
              const old = roster.get(id);
              if (old) roster.set(id, {...old, posX, posY, completedCount});
            }
            lastSequence = d.seq;
            publish(d.count);
          } else if (msg.event === 'activity:updated' && msg.data) {
            setSettings(msg.data as ActivitySettings);
          } else if (msg.event === 'database:reset') {
            setTotalRegistered(0);
            setOnlineCount(0);
            setPeers([]);
            if (screen === 'PLAYING') {
              setStudentToken('');
              setStudent(null);
              setSubmissions([]);
              setTeamMembers([]);
              setActiveCheckpoint(null);
              setShowTeamDrawer(false);
              setShowRulesModal(false);
              setScreen('TITLE');
            }
          } else if (msg.event === 'student:removed' && msg.data) {
            const removedId = (msg.data as { studentId?: string }).studentId;
            if (student && removedId === student.id && screen === 'PLAYING') {
              setStudentToken('');
              setStudent(null);
              setSubmissions([]);
              setTeamMembers([]);
              setActiveCheckpoint(null);
              setShowTeamDrawer(false);
              setShowRulesModal(false);
              setScreen('TITLE');
              fetchActivityStatus();
            }
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = (event) => {
        if (!closedByEffect && event.code !== 4001 && event.code !== 1008) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [screen, student?.id, studentToken, teacherToken]);

  const handleOpenTeacherModal = async () => {
    setTeacherAuthError('');
    setTeacherPasscode('');
    setShowTeacherPass(false);
    setAuthModal('teacher');
    try {
      const res = await fetch('/api/admin/auth-status');
      if (res.ok) {
        const data = await res.json();
        setTeacherNeedsSetup(Boolean(data.needsSetup));
      }
    } catch {
      setTeacherAuthError('No se pudo verificar el estado de acceso docente.');
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          institutionalCode,
          passcode: studentPasscode,
          email,
          groupCode,
          avatarId,
          contribution,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.settings) setSettings(data.settings);
        setAuthError(data.error || 'No fue posible iniciar sesión.');
        return;
      }
      setStudentToken(data.token);
      setStudentPasscode('');
      setStudent(data.student);
      setSubmissions(data.submissions || []);
      setTeamMembers(data.teamMembers || []);
      if (data.settings) setSettings(data.settings);
      setAuthModal('none');
      setScreen('PLAYING');
      setShowRulesModal(true);
    } catch {
      setAuthError('Error de conexión con el servidor.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherAuthError('');
    setTeacherAuthLoading(true);
    try {
      const endpoint = teacherNeedsSetup ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: teacherPasscode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeacherAuthError(data.error || 'Acceso denegado.');
        return;
      }
      setTeacherToken(data.token);
      setAuthModal('none');
      setScreen('TEACHER_DASHBOARD');
    } catch {
      setTeacherAuthError('Error de conexión con el servidor.');
    } finally {
      setTeacherAuthLoading(false);
    }
  };

  const handleMovePosition = useCallback((x: number, y: number) => {
    setPlayerPos({ x, z: y });
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event: 'move', data: { posX: x, posY: y } }));
    }
  }, []);

  const handleSavedSubmissions = useCallback(
    (nextSubs: CheckpointSubmission[]) => {
      setSubmissions(nextSubs);
      const count = nextSubs.filter((s) => s.isValidated).length;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ event: 'progress', data: { completedCount: count } }));
      }
    },
    []
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFx.setMuted(next);
    if (!next && musicEnabled && screen !== 'TEACHER_DASHBOARD') {
      soundFx.startMusic();
    }
  };

  const toggleMusic = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    if (next && muted) {
      setMuted(false);
      soundFx.setMuted(false);
    }
    soundFx.setMusicEnabled(next);
  };

  const handleLogout = () => {
    setStudentToken('');
    setStudent(null);
    setTeacherToken('');
    setSubmissions([]);
    setTeamMembers([]);
    setActiveCheckpoint(null);
    setShowTeamDrawer(false);
    setShowRulesModal(false);
    setScreen('TITLE');
  };

  if (screen === 'TEACHER_DASHBOARD' && teacherToken) {
    return (
      <TeacherDashboard
        token={teacherToken}
        initialSettings={settings}
        onSettingsUpdated={setSettings}
        onLogout={handleLogout}
      />
    );
  }

  const completedCount = submissions.filter((s) => s.isValidated).length;
  const subMap = new Map(submissions.map((s) => [s.checkpointId, s]));
  const nearCpObj = nearCheckpoint ? CHECKPOINTS.find((c) => c.id === nearCheckpoint) : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none">
      {/* Live 60fps 3D City Viewport */}
      <City3DViewport
        mode={screen === 'PLAYING' ? 'playing' : 'title'}
        playerName={student?.fullName || 'Explorador'}
        avatarId={student?.avatarId || 'explorer'}
        initialX={student?.posX ?? 7.5}
        initialY={student?.posY ?? 9.5}
        submissions={submissions}
        peers={peers}
        isLocked={settings.isLocked}
        onMovePosition={handleMovePosition}
        onSelectCheckpoint={(id) => setActiveCheckpoint(id)}
        onNearCheckpointChange={setNearCheckpoint}
      />

      {/* === TITLE SCREEN OVERLAY === */}
      {screen === 'TITLE' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-transparent">
          {/* Top metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pointer-events-auto">
            <div className="text-xs text-slate-300 font-medium">
              Análisis Numérico · {totalRegistered} estudiantes registrados · {onlineCount} en línea
            </div>
            <div className="flex items-center gap-3">
              <CountdownClock settings={settings} />
              <button
                onClick={toggleMusic}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  musicEnabled && !muted
                    ? 'bg-emerald-950/85 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/80'
                    : 'bg-slate-900/90 border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
                aria-label={musicEnabled && !muted ? 'Pausar música de fondo' : 'Activar música de fondo'}
                title={musicEnabled && !muted ? 'Pausar música de fondo' : 'Activar música de fondo'}
              >
                <Music className="w-4 h-4" />
                <span>{musicEnabled && !muted ? 'Música' : 'Sin música'}</span>
              </button>
              <button
                onClick={handleOpenTeacherModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <span>Acceso Docente</span>
              </button>
            </div>
          </div>

          {/* Left Hero Lockup over calm negative space */}
          <div className="max-w-xl space-y-6 pointer-events-auto my-auto">
            <svg width="340" height="58" viewBox="0 0 340 58" fill="none" className="max-w-full" aria-hidden="true">
              <rect x="0" y="6" width="44" height="44" rx="10" fill="#10b981" />
              <path d="M22 14L33 28L22 42L11 28L22 14Z" fill="#ecfdf5" />
              <path d="M22 20L27 28L22 36L17 28L22 20Z" fill="#059669" />
              <text x="58" y="25" fill="#34d399" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                MISIÓN ACA FINAL · ANÁLISIS NUMÉRICO
              </text>
              <text x="58" y="47" fill="#ffffff" fontSize="26" fontWeight="800" fontFamily="Bricolage Grotesque, sans-serif">
                Numérica City
              </text>
            </svg>

            <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight leading-tight text-balance">
              Explora la ciudad y domina los 4 métodos numéricos
            </h1>

            <p className="text-sm md:text-base text-slate-300 leading-relaxed max-w-lg">
              Recorre la mini ciudad isométrica con tu equipo de 3 a 5 integrantes, resuelve Optimización, Euler, RK4 y Mínimos Cuadrados, adjunta tus capturas de GeoGebra y genera tu informe PDF oficial para Cdigital.
            </p>

            {settings.isLocked ? (
              <div className="p-4 rounded-xl bg-rose-950/90 border border-rose-700 flex items-start gap-3 max-w-md">
                <Lock className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-200 leading-relaxed">
                  <strong className="block text-sm text-white mb-0.5">Actividad Cerrada</strong>
                  El plazo de 3 semanas ha finalizado o el docente cerró el acceso para estudiantes.
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setAuthError('');
                    setAuthModal('student');
                  }}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg transition-colors whitespace-nowrap"
                >
                  <GraduationCap className="w-5 h-5" />
                  <span>Ingresar como Estudiante</span>
                </button>
              </div>
            )}
          </div>

          {/* Flat control hint */}
          <div className="text-xs text-slate-300 font-mono">
            WASD / Flechas Mover · Clic Derecho / Q-R Rotar Cámara 3D · Rueda Zoom · Clic / E Estación
          </div>
        </div>
      )}

      {/* === PLAYING HUD OVERLAY (Pointer-events-none wrapper, >=85% unobstructed) === */}
      {screen === 'PLAYING' && student && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4">
          {/* Top Perimeter Clusters */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            {/* Left Cluster: Avatar, Progress 0/4 & Station Shortcuts */}
            <div className="pointer-events-auto flex flex-col gap-2 bg-slate-900/95 border border-slate-700 rounded-xl p-3 shadow-lg">
              <div className="flex items-center gap-3">
                <AvatarSprite avatarId={student.avatarId} size={40} />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate max-w-[180px]">{student.fullName}</div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {student.institutionalCode} · Grupo {student.groupCode}
                  </div>
                </div>
                <div className="pl-3 border-l border-slate-700 text-right">
                  <div className="text-[11px] text-slate-400">Avance</div>
                  <div className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                    {completedCount}/4
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                {CHECKPOINTS.map((cp) => {
                  const done = Boolean(subMap.get(cp.id)?.isValidated);
                  return (
                    <button
                      key={cp.id}
                      onClick={() => {
                        soundFx.playStationOpen();
                        setActiveCheckpoint(cp.id);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
                        done
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                      }`}
                      title={`${cp.locationName}: ${cp.title}`}
                    >
                      {done ? `✓ P${cp.id}` : `P${cp.id}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Cluster: Timer, Team/PDF, Rules, Mute, Logout */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-slate-900/95 border border-slate-700 rounded-xl px-3.5 py-2.5 shadow-lg">
              <CountdownClock settings={settings} compact />
              <span className="text-slate-700" aria-hidden="true">|</span>
              <span className="text-xs font-mono text-cyan-300 tabular-nums">{onlineCount} en línea</span>

              <button
                onClick={() => setShowTeamDrawer(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Equipo y PDF</span>
              </button>

              <button
                onClick={() => setShowRulesModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>Guía</span>
              </button>

              <button
                onClick={toggleMusic}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  musicEnabled && !muted
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border border-transparent'
                }`}
                aria-label={musicEnabled && !muted ? 'Pausar música de fondo' : 'Activar música de fondo'}
                title={musicEnabled && !muted ? 'Pausar música de fondo' : 'Activar música de fondo'}
              >
                <Music className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{musicEnabled && !muted ? 'Música' : 'Música Off'}</span>
              </button>

              <button
                onClick={toggleMute}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors shrink-0"
                aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                title={muted ? 'Activar sonido' : 'Silenciar sonido'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                onClick={handleLogout}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 transition-colors"
                aria-label="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bottom Interaction Prompt, Controls & MiniRadar */}
          <div className="flex items-end justify-between gap-4">
            <div className="px-3.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-300 hidden md:block">
              WASD / Flechas Mover · Clic Derecho / Q-R Rotar Cámara 3D · Rueda Zoom · Clic / E Estación
            </div>

            <div className="flex flex-col items-center gap-2 mx-auto md:mx-0">
              {settings.isLocked && (
                <div className="pointer-events-auto px-4 py-2.5 rounded-xl bg-rose-950/95 border border-rose-600 text-xs text-rose-100 flex items-center gap-2 shadow-xl">
                  <Lock className="w-4 h-4 text-rose-400" />
                  <span>El tiempo de la actividad ha finalizado. El envío de respuestas está bloqueado, pero aún puedes exportar tu PDF.</span>
                </div>
              )}

              {nearCpObj && !settings.isLocked && (
                <button
                  onClick={() => {
                    soundFx.playStationOpen();
                    setActiveCheckpoint(nearCpObj.id);
                  }}
                  className="pointer-events-auto inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 border-2 border-emerald-400 text-white text-sm font-semibold shadow-2xl transition-transform active:scale-95"
                >
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  <span>
                    Pulsa <strong className="font-mono text-emerald-300">E</strong> o haz clic para entrar a{' '}
                    {nearCpObj.locationName} ({nearCpObj.title})
                  </span>
                </button>
              )}
            </div>

            <MiniRadar playerX={playerPos.x} playerZ={playerPos.z} submissions={submissions} />
          </div>
        </div>
      )}

      {/* === STUDENT LOGIN / REGISTRATION MODAL === */}
      {authModal === 'student' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Registro de Jugador y Equipo</h2>
                <p className="text-xs text-slate-400">
                  Usa el mismo código de grupo con tus compañeros (3 a 5 integrantes)
                </p>
              </div>
              <button
                onClick={() => setAuthModal('none')}
                className="px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleStudentSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Nombre Completo</span>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Laura Gómez Pérez"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Código / ID Institucional</span>
                  <input
                    required
                    type="text"
                    value={institutionalCode}
                    onChange={(e) => setInstitutionalCode(e.target.value)}
                    placeholder="Ej. 10023456"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Tu clave personal del juego</span>
                  <input required type="password" minLength={10} maxLength={72} value={studentPasscode}
                    onChange={(e) => setStudentPasscode(e.target.value)} autoComplete="off"
                    placeholder="10 caracteres o más; no uses la clave institucional"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white" />
                  <span className="text-[10px] text-slate-400">Crea una clave la primera vez y usa la misma al regresar.</span>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Correo Institucional</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@cun.edu.co"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Código de Grupo (3–5 integrantes)</span>
                  </span>
                  <input
                    required
                    type="text"
                    value={groupCode}
                    onChange={(e) => setGroupCode(e.target.value.toUpperCase())}
                    placeholder="Ej. GRUPO-01"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-slate-300">Aporte en el equipo (para el informe PDF)</span>
                <input
                  type="text"
                  value={contribution}
                  onChange={(e) => setContribution(e.target.value)}
                  placeholder="Ej. Resolución de Euler y RK4, graficación en GeoGebra y tabla en Excel"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </label>

              {/* Avatar Selector */}
              <div className="space-y-2">
                <span className="block text-xs text-slate-300">Selecciona tu Personaje</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {AVATAR_OPTIONS.map((av) => {
                    const selected = avatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setAvatarId(av.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col items-center gap-1.5 ${
                          selected
                            ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-400/30'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <AvatarSprite avatarId={av.id} size={44} />
                        <div className="text-[11px] font-semibold text-white text-center leading-tight">
                          {av.label}
                        </div>
                        <div className="text-[10px] text-slate-400 text-center">{av.role}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors"
              >
                {authLoading ? 'Ingresando a Numérica City...' : 'Entrar a la Ciudad'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* === TEACHER AUTH MODAL === */}
      {authModal === 'teacher' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-cyan-400" />
                <h2 className="text-lg font-bold text-white">
                  {teacherNeedsSetup ? 'Configurar Clave Docente Inicial' : 'Acceso Panel Docente'}
                </h2>
              </div>
              <button
                onClick={() => setAuthModal('none')}
                className="px-2.5 py-1 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {teacherNeedsSetup
                ? 'Aún no se ha definido una clave docente. Escribe la clave que deseas usar (mínimo 6 caracteres) para crear tu acceso y entrar al panel administrativo.'
                : 'Ingresa la clave docente que configuraste para gestionar el temporizador de 3 semanas, revisar evidencias y descargar calificaciones.'}
            </p>

            <form onSubmit={handleTeacherSubmit} className="space-y-4">
              <div className="relative">
                <input
                  required
                  type={showTeacherPass ? 'text' : 'password'}
                  minLength={6}
                  value={teacherPasscode}
                  onChange={(e) => setTeacherPasscode(e.target.value)}
                  placeholder={teacherNeedsSetup ? 'Nueva clave docente (mín. 6 caracteres)' : 'Clave docente'}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowTeacherPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200"
                  aria-label={showTeacherPass ? 'Ocultar clave' : 'Mostrar clave'}
                >
                  {showTeacherPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {teacherAuthError && (
                <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
                  {teacherAuthError}
                </div>
              )}

              <button
                type="submit"
                disabled={teacherAuthLoading}
                className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors"
              >
                {teacherAuthLoading
                  ? 'Verificando...'
                  : teacherNeedsSetup
                    ? 'Guardar Clave y Entrar'
                    : 'Ingresar al Panel Docente'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* === GAME MODALS === */}
      {showRulesModal && <RulesAndRubricModal onClose={() => setShowRulesModal(false)} />}

      {activeCheckpoint && student && (
        <CheckpointModal
          checkpointId={activeCheckpoint}
          existing={subMap.get(activeCheckpoint)}
          token={studentToken}
          isLocked={settings.isLocked}
          onSaved={handleSavedSubmissions}
          onClose={() => setActiveCheckpoint(null)}
        />
      )}

      {showTeamDrawer && student && (
        <TeamAndProgressDrawer
          student={student}
          teamMembers={teamMembers}
          submissions={submissions}
          token={studentToken}
          isLocked={settings.isLocked}
          onUpdateStudent={(nextStudent, nextTeam) => {
            setStudent(nextStudent);
            setTeamMembers(nextTeam);
          }}
          onOpenCheckpoint={(id) => setActiveCheckpoint(id)}
          onClose={() => setShowTeamDrawer(false)}
        />
      )}
    </div>
  );
}
