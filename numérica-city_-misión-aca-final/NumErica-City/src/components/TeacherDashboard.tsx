import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  LogOut,
  Power,
  RefreshCw,
  Search,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { downloadTeacherGradesExcel } from '../lib/excelTemplates';
import { getEvidenceBlob } from '../lib/evidenceAccess';
import { CHECKPOINTS } from '../lib/mathValidation';
import type { ActivitySettings, TeacherStudentRow } from '../types';
import { CountdownClock } from './CountdownClock';

interface Props {
  token: string;
  initialSettings: ActivitySettings;
  onSettingsUpdated: (s: ActivitySettings) => void;
  onLogout: () => void;
}

export const TeacherDashboard: React.FC<Props> = ({
  token,
  initialSettings,
  onSettingsUpdated,
  onLogout,
}) => {
  const [rows, setRows] = useState<TeacherStudentRow[]>([]);
  const [settings, setSettings] = useState<ActivitySettings>(initialSettings);
  const [onlineCount, setOnlineCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const [isActiveInput, setIsActiveInput] = useState(initialSettings.isActive);
  const [startDateInput, setStartDateInput] = useState(initialSettings.startDate.slice(0, 16));
  const [durationDaysInput, setDurationDaysInput] = useState(initialSettings.durationDays);

  const [searchTerm, setSearchTerm] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [progressFilter, setProgressFilter] = useState('ALL');
  const [selectedRow, setSelectedRow] = useState<TeacherStudentRow | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [evidenceError, setEvidenceError] = useState('');
  useEffect(() => () => { if (zoomImageUrl) URL.revokeObjectURL(zoomImageUrl); }, [zoomImageUrl]);
  async function openEvidence(ref: string, filename?: string) {
    setEvidenceError('');
    try {
      const blob = await getEvidenceBlob(ref, token);
      const url = URL.createObjectURL(blob);
      if (!filename) { setZoomImageUrl(url); return; }
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (err) { setEvidenceError(err instanceof Error ? err.message : 'No se pudo abrir el archivo.'); }
  }

  // Database reset modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetTimerOption, setResetTimerOption] = useState(true);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resettingDb, setResettingDb] = useState(false);
  const [resetError, setResetError] = useState('');
  const [statusBanner, setStatusBanner] = useState('');

  // Single student deletion modal state
  const [studentToDelete, setStudentToDelete] = useState<TeacherStudentRow | null>(null);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [deleteStudentError, setDeleteStudentError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRows(data.rows || []);
        setOnlineCount(data.onlineCount || 0);
        if (data.settings) {
          setSettings(data.settings);
          setIsActiveInput(data.settings.isActive);
          setStartDateInput(data.settings.startDate.slice(0, 16));
          setDurationDaysInput(data.settings.durationDays);
          onSettingsUpdated(data.settings);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [token, onSettingsUpdated]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          isActive: isActiveInput,
          startDate: new Date(startDateInput).toISOString(),
          durationDays: Number(durationDaysInput) || 21,
        }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        setSettings(data.settings);
        onSettingsUpdated(data.settings);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetConfirmText.trim().toUpperCase() !== 'LIMPIAR') {
      setResetError('Escribe LIMPIAR en mayúsculas para confirmar.');
      return;
    }
    setResetError('');
    setResettingDb(true);
    try {
      const res = await fetch('/api/admin/reset-database', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ resetTimer: resetTimerOption }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data.error || 'No se pudo limpiar la base de datos.');
        return;
      }

      setRows([]);
      setOnlineCount(0);
      setSelectedRow(null);
      setGroupFilter('ALL');
      setProgressFilter('ALL');
      setSearchTerm('');
      if (data.settings) {
        setSettings(data.settings);
        setIsActiveInput(data.settings.isActive);
        setStartDateInput(data.settings.startDate.slice(0, 16));
        setDurationDaysInput(data.settings.durationDays);
        onSettingsUpdated(data.settings);
      }
      setShowResetModal(false);
      setResetConfirmText('');
      setStatusBanner(
        `Base de datos limpiada: se eliminaron ${data.deletedStudents ?? 0} estudiantes y ${data.deletedSubmissions ?? 0} entregas. Lista para una nueva clase.`
      );
    } catch {
      setResetError('Error de conexión al limpiar la base de datos.');
    } finally {
      setResettingDb(false);
    }
  };

  const handleDeleteStudent = async () => {
    if (!studentToDelete) return;
    setDeleteStudentError('');
    setDeletingStudent(true);
    try {
      const targetId = studentToDelete.student.id;
      const targetName = studentToDelete.student.fullName;
      const res = await fetch(`/api/admin/students/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteStudentError(data.error || 'No se pudo quitar al estudiante.');
        return;
      }

      if (selectedRow?.student.id === targetId) {
        setSelectedRow(null);
      }
      setStudentToDelete(null);
      await loadDashboard();
      setStatusBanner(`Se eliminó a ${targetName} y sus evidencias de la base de datos.`);
    } catch {
      setDeleteStudentError('Error de conexión al eliminar al estudiante.');
    } finally {
      setDeletingStudent(false);
    }
  };

  const groups = useMemo(() => {
    const set = new Set(rows.map((r) => r.student.groupCode));
    return ['ALL', ...Array.from(set).sort()];
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return rows.filter((r) => {
      if (groupFilter !== 'ALL' && r.student.groupCode !== groupFilter) return false;
      if (progressFilter !== 'ALL' && String(r.completedCount) !== progressFilter) return false;
      if (q) {
        const hay = `${r.student.fullName} ${r.student.institutionalCode} ${r.student.email} ${r.student.groupCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, groupFilter, progressFilter, searchTerm]);

  const stats = useMemo(() => {
    const total = rows.length;
    const completedAll = rows.filter((r) => r.completedCount === 4).length;
    const avgGrade =
      total > 0
        ? (rows.reduce((acc, r) => acc + r.rubric.finalGrade, 0) / total).toFixed(2)
        : '0.00';
    return { total, completedAll, avgGrade };
  }, [rows]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Panel Docente · Numérica City ACA Final</h1>
          <p className="text-xs text-slate-400">
            Control de ventana de 3 semanas, monitoreo en tiempo real (+200 estudiantes) y calificación automática
          </p>
        </div>
        <div className="flex items-center gap-3">
          <CountdownClock settings={settings} />
          <button
            onClick={() => downloadTeacherGradesExcel(filteredRows)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Descargar Reporte de Calificaciones (.xlsx)</span>
          </button>
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        {/* Control de Activación y Temporizador de 3 Semanas */}
        <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Estado de la Plataforma</span>
              <button
                type="button"
                onClick={() => setIsActiveInput((v) => !v)}
                className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm border transition-colors ${
                  isActiveInput
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/60 text-rose-300'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{isActiveInput ? 'Activa (Abierta)' : 'Cerrada (Bloqueada)'}</span>
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className="block text-xs text-slate-400">Fecha y Hora de Inicio</span>
              <input
                type="datetime-local"
                value={startDateInput}
                onChange={(e) => setStartDateInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs text-slate-400">Duración (predeterminado: 21 días)</span>
              <input
                type="number"
                min={1}
                max={90}
                value={durationDaysInput}
                onChange={(e) => setDurationDaysInput(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
            >
              {savingSettings ? 'Aplicando...' : 'Aplicar Ventana de Tiempo'}
            </button>
          </form>
        </section>

        {statusBanner && (
          <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-600/60 text-xs text-emerald-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button
              onClick={() => setStatusBanner('')}
              className="p-1 rounded hover:bg-emerald-900/60 text-emerald-300"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-xs text-slate-400">Estudiantes Registrados</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{stats.total}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-xs text-slate-400">Conectados Ahora</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-cyan-400 mt-1">{onlineCount}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-xs text-slate-400">Misión Completa (4/4)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">{stats.completedAll}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-xs text-slate-400">Nota Promedio (1.0–5.0)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">{stats.avgGrade}</div>
          </div>
        </section>

        {/* Filters & Table */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por nombre, código, correo o grupo..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g === 'ALL' ? 'Todos los grupos' : `Grupo ${g}`}
                  </option>
                ))}
              </select>

              <select
                value={progressFilter}
                onChange={(e) => setProgressFilter(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="ALL">Todos los avances (0/4 - 4/4)</option>
                <option value="4">Completado (4/4)</option>
                <option value="3">3/4 puntos</option>
                <option value="2">2/4 puntos</option>
                <option value="1">1/4 puntos</option>
                <option value="0">0/4 puntos</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={loadDashboard}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>

              <button
                onClick={() => {
                  setResetError('');
                  setResetConfirmText('');
                  setResetTimerOption(true);
                  setShowResetModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-700/70 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Limpiar Base de Datos</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/80 text-slate-300 sticky top-0">
                <tr>
                  <th className="px-4 py-3 font-semibold">Código</th>
                  <th className="px-4 py-3 font-semibold">Estudiante</th>
                  <th className="px-4 py-3 font-semibold">Grupo</th>
                  <th className="px-4 py-3 font-semibold text-center">Avance</th>
                  <th className="px-4 py-3 font-semibold text-center">GeoGebra</th>
                  <th className="px-4 py-3 font-semibold text-center">Excel</th>
                  <th className="px-4 py-3 font-semibold text-right">Nota Est.</th>
                  <th className="px-4 py-3 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      {loading ? 'Cargando registros...' : 'No hay estudiantes que coincidan con el filtro.'}
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-300">{row.student.institutionalCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{row.student.fullName}</div>
                        <div className="text-[11px] text-slate-400">{row.student.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {row.student.groupCode} ({row.teamMembersCount})
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums font-semibold text-emerald-400">
                        {row.completedCount}/4
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-200">
                        {row.geogebraCount}/4
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-200">
                        {row.excelCount}/4
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-amber-300">
                        {row.rubric.finalGrade.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedRow(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Revisar</span>
                          </button>
                          <button
                            onClick={() => {
                              setDeleteStudentError('');
                              setStudentToDelete(row);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-800/60 text-xs text-rose-200 transition-colors whitespace-nowrap"
                            title={`Quitar a ${row.student.fullName} de la base de datos`}
                          >
                            <UserMinus className="w-3.5 h-3.5 text-rose-400" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Student Inspection Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-white">{selectedRow.student.fullName}</h2>
                <p className="text-xs text-slate-400 font-mono">
                  {selectedRow.student.institutionalCode} · Grupo {selectedRow.student.groupCode} · Nota Rúbrica: {selectedRow.rubric.finalGrade.toFixed(2)} / 5.00
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setDeleteStudentError('');
                    setStudentToDelete(selectedRow);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-700/70 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap"
                >
                  <UserMinus className="w-3.5 h-3.5 text-rose-400" />
                  <span>Quitar Estudiante</span>
                </button>
                <button
                  onClick={() => setSelectedRow(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Users className="w-4 h-4 text-cyan-400" />
                  <span>Grupo ({selectedRow.teamMembersCount} integrantes): {selectedRow.teamMembersNames.join(', ')}</span>
                </div>
                <div className="text-slate-300">
                  <strong>Aporte individual:</strong> {selectedRow.student.contribution || 'No registrado'}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 font-mono tabular-nums">
                  <div className="p-2 rounded bg-slate-950">Grupal: {selectedRow.rubric.grupal}</div>
                  <div className="p-2 rounded bg-slate-950">Entrega: {selectedRow.rubric.entrega}</div>
                  <div className="p-2 rounded bg-slate-950">GeoGebra: {selectedRow.rubric.geogebra}</div>
                  <div className="p-2 rounded bg-slate-950">Excel: {selectedRow.rubric.excel}</div>
                  <div className="p-2 rounded bg-slate-950">Proc.: {selectedRow.rubric.procedimiento}</div>
                  <div className="p-2 rounded bg-slate-950">Precisión: {selectedRow.rubric.precision}</div>
                </div>
              </div>

              {CHECKPOINTS.map((cp) => {
                const sub = selectedRow.submissions.find((s) => s.checkpointId === cp.id);
                return (
                  <div key={cp.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold text-sm text-white">
                        Punto {cp.id}: {cp.locationName} — {cp.title}
                      </div>
                      <span className={`font-mono font-semibold ${sub?.isValidated ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {sub ? (sub.isValidated ? 'Validado (100%)' : `Parcial (${sub.validationScore}%)`) : 'Sin entrega'}
                      </span>
                    </div>
                    {sub && (
                      <>
                        <div className="font-mono text-[11px] text-cyan-300">
                          Respuestas: {JSON.stringify(sub.answers)}
                        </div>
                        <p className="text-slate-300 whitespace-pre-wrap">{sub.procedureText || 'Sin procedimiento.'}</p>
                        <div className="flex flex-wrap items-center gap-4 pt-1">
                          {sub.geogebraImageRef && (
                            <button
                              onClick={() => void openEvidence(sub.geogebraImageRef)}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Ver Captura GeoGebra</span>
                            </button>
                          )}
                          {sub.excelFileRef && (
                            <button
                              type="button"
                              onClick={() => void openEvidence(sub.excelFileRef, sub.excelFilename || 'evidencia.xlsx')}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Descargar Excel ({sub.excelFilename})</span>
                            </button>
                          )}
                          {sub.excelSummary && <span className="text-slate-400">{sub.excelSummary}</span>}
                          {evidenceError && <p role="alert" className="text-rose-300">{evidenceError}</p>}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {zoomImageUrl && (
        <div
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-slate-950/90 cursor-zoom-out"
        >
          <img
            src={zoomImageUrl}
            alt="Captura de GeoGebra ampliada"
            className="max-w-full max-h-full rounded-xl border border-slate-700 shadow-2xl"
          />
        </div>
      )}

      {/* Database Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-rose-700/70 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
                <h2 className="text-lg font-bold text-white">Limpiar Base de Datos para Nueva Clase</h2>
              </div>
              <button
                onClick={() => setShowResetModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-800/70 text-xs text-rose-100 space-y-1.5 leading-relaxed">
              <p>
                Esta acción eliminará permanentemente los <strong>{stats.total} estudiantes</strong> registrados, todos los grupos, entregas matemáticas, capturas de GeoGebra y archivos de Excel subidos.
              </p>
              <p className="text-rose-200/90">
                Tu clave de acceso docente se conservará intacta para la siguiente clase.
              </p>
            </div>

            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => downloadTeacherGradesExcel(rows)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/50 text-emerald-300 text-xs font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Descargar Respaldo de Calificaciones (.xlsx) antes de limpiar</span>
              </button>
            )}

            <form onSubmit={handleResetDatabase} className="space-y-4">
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetTimerOption}
                  onChange={(e) => setResetTimerOption(e.target.checked)}
                  className="mt-0.5 rounded border-slate-600 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
                />
                <span>
                  Reiniciar también el temporizador de 3 semanas (21 días activos a partir de este momento)
                </span>
              </label>

              <label className="block space-y-1.5">
                <span className="block text-xs text-slate-300">
                  Para confirmar, escribe <strong className="font-mono text-rose-300">LIMPIAR</strong>:
                </span>
                <input
                  required
                  type="text"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="LIMPIAR"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-rose-400 focus:outline-none"
                />
              </label>

              {resetError && (
                <div className="p-3 rounded-lg bg-rose-950/80 border border-rose-700 text-xs text-rose-200">
                  {resetError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resettingDb || resetConfirmText.trim().toUpperCase() !== 'LIMPIAR'}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-bold text-white transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{resettingDb ? 'Limpiando...' : 'Confirmar Limpieza'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Student Removal Confirmation Modal */}
      {studentToDelete && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-slate-950/85">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-rose-700/70 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserMinus className="w-5 h-5 text-rose-400" />
                <h2 className="text-base font-bold text-white">Quitar Estudiante de la Base de Datos</h2>
              </div>
              <button
                onClick={() => setStudentToDelete(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
              <div className="font-bold text-white text-sm">{studentToDelete.student.fullName}</div>
              <div className="font-mono text-slate-400">
                Código: {studentToDelete.student.institutionalCode} · Grupo: {studentToDelete.student.groupCode}
              </div>
              <div className="text-slate-400">{studentToDelete.student.email}</div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Se eliminará este estudiante junto con sus {studentToDelete.submissions.length} entregas, capturas de GeoGebra y archivos de Excel asociados. Los demás integrantes de su grupo conservarán sus registros.
            </p>

            {deleteStudentError && (
              <div className="p-3 rounded-lg bg-rose-950/80 border border-rose-700 text-xs text-rose-200">
                {deleteStudentError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setStudentToDelete(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingStudent}
                onClick={handleDeleteStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-bold text-white transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingStudent ? 'Eliminando...' : 'Quitar Estudiante'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
