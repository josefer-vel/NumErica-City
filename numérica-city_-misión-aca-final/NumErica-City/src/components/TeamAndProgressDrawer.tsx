import React, { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, FileText, Loader2, MapPin, Users, X } from 'lucide-react';
import { downloadStudentExcelTemplate } from '../lib/excelTemplates';
import { CHECKPOINTS } from '../lib/mathValidation';
import { generateStudentPdfReport } from '../lib/pdfGenerator';
import type { CheckpointSubmission, StudentProfile, TeamMember } from '../types';
import { AvatarSprite } from './AvatarSprite';

interface Props {
  student: StudentProfile;
  teamMembers: TeamMember[];
  submissions: CheckpointSubmission[];
  token: string;
  isLocked: boolean;
  onUpdateStudent: (student: StudentProfile, teamMembers: TeamMember[]) => void;
  onOpenCheckpoint: (id: 1 | 2 | 3 | 4) => void;
  onClose: () => void;
}

export const TeamAndProgressDrawer: React.FC<Props> = ({
  student,
  teamMembers,
  submissions,
  token,
  isLocked,
  onUpdateStudent,
  onOpenCheckpoint,
  onClose,
}) => {
  const [contribution, setContribution] = useState(student.contribution);
  const [savingContrib, setSavingContrib] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [contribMsg, setContribMsg] = useState('');

  const subMap = new Map(submissions.map((s) => [s.checkpointId, s]));
  const completedCount = submissions.filter((s) => s.isValidated).length;

  const handleSaveContribution = async () => {
    if (isLocked) return;
    setSavingContrib(true);
    setContribMsg('');
    try {
      const res = await fetch('/api/student/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ contribution }),
      });
      const data = await res.json();
      if (res.ok && data.student) {
        onUpdateStudent(data.student, data.teamMembers);
        setContribMsg('Aporte guardado para el informe PDF.');
      }
    } finally {
      setSavingContrib(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await generateStudentPdfReport(student, teamMembers, submissions, token);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75">
      <div className="w-full max-w-xl h-full bg-slate-900 border-l border-slate-700 flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-white">Progreso, Equipo y Entregables</h2>
            <p className="text-xs text-slate-400">
              Grupo {student.groupCode} · {completedCount}/4 puntos completados
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Cerrar panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Cdigital Export Actions */}
          <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 space-y-3">
            <div className="text-xs font-semibold text-emerald-400">Entregables Oficiales para Cdigital</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Genera tu informe PDF formal con tus 4 ejercicios y capturas de GeoGebra, y descarga la plantilla de Excel con fórmulas editables.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
              >
                {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                <span>Generar Informe PDF para Cdigital</span>
              </button>
              <button
                onClick={() => downloadStudentExcelTemplate(student, teamMembers)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                <span>Descargar Plantilla Excel (.xlsx)</span>
              </button>
            </div>
          </div>

          {/* 4 Checkpoints Overview */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-300">Estado de los 4 Puntos de Control</div>
            <div className="grid grid-cols-1 gap-2">
              {CHECKPOINTS.map((cp) => {
                const sub = subMap.get(cp.id);
                const done = Boolean(sub?.isValidated);
                return (
                  <button
                    key={cp.id}
                    onClick={() => {
                      onClose();
                      onOpenCheckpoint(cp.id);
                    }}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-800 hover:border-slate-600 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold text-slate-950 shrink-0"
                        style={{ backgroundColor: done ? '#10b981' : cp.accentColor }}
                      >
                        {done ? '✓' : `P${cp.id}`}
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-white">{cp.locationName}</div>
                        <div className="text-xs text-slate-400">
                          {cp.title} · {done ? 'Validado' : sub ? `Parcial (${sub.validationScore}%)` : 'Pendiente'}
                        </div>
                      </div>
                    </div>
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual contribution */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">Tu Aporte Individual en el Equipo</div>
            <textarea
              rows={2}
              value={contribution}
              onChange={(e) => setContribution(e.target.value)}
              disabled={isLocked}
              placeholder="Ej. Desarrollo analítico del punto 1, tablas de RK4 en Excel y verificación en GeoGebra..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-emerald-400 focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-emerald-400">{contribMsg}</span>
              <button
                onClick={handleSaveContribution}
                disabled={savingContrib || isLocked}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
              >
                {savingContrib ? 'Guardando...' : 'Actualizar aporte'}
              </button>
            </div>
          </div>

          {/* Group Members (3-5 target) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Users className="w-4 h-4 text-cyan-400" />
                <span>Integrantes del Grupo {student.groupCode}</span>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {teamMembers.length} / 3–5 integrantes
              </span>
            </div>
            <div className="space-y-2">
              {teamMembers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800"
                >
                  <AvatarSprite avatarId={m.avatarId} size={36} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{m.fullName}</span>
                      <span className="text-[11px] font-mono text-emerald-400 tabular-nums shrink-0">
                        {m.completedCount}/4 pts
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">{m.institutionalCode}</div>
                    <p className="text-[11px] text-slate-300 mt-1">
                      {m.contribution || 'Sin aporte registrado aún.'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {teamMembers.length < 3 && (
              <div className="flex items-center gap-2 text-[11px] text-amber-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Comparte el código {student.groupCode} con tus compañeros para reunir de 3 a 5 integrantes.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
