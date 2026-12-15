import React, { useEffect, useMemo, useState } from 'react';
import { getEvidenceBlob } from '../lib/evidenceAccess';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Save,
  X,
} from 'lucide-react';
import { soundFx } from '../game/soundFx';
import { inspectUploadedExcel } from '../lib/excelTemplates';
import { CHECKPOINTS, validateCheckpoint } from '../lib/mathValidation';
import type { CheckpointSubmission } from '../types';

interface Props {
  checkpointId: 1 | 2 | 3 | 4;
  existing?: CheckpointSubmission;
  token: string;
  isLocked: boolean;
  onSaved: (submissions: CheckpointSubmission[]) => void;
  onClose: () => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo cargar la imagen'));
      el.src = bitmapUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas no disponible');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Error leyendo el archivo'));
    reader.readAsDataURL(file);
  });
}

export const CheckpointModal: React.FC<Props> = ({
  checkpointId,
  existing,
  token,
  isLocked,
  onSaved,
  onClose,
}) => {
  const cp = CHECKPOINTS.find((c) => c.id === checkpointId)!;

  const [answers, setAnswers] = useState<Record<string, string>>(() => existing?.answers || {});
  const [procedureText, setProcedureText] = useState(() => existing?.procedureText || '');
  const [newPreview, setGeogebraPreview] = useState('');
  const [savedPreview, setSavedPreview] = useState('');
  const geogebraPreview = newPreview || savedPreview;
  useEffect(() => {
    setSavedPreview('');
    const ref = existing?.geogebraImageRef;
    if (!ref) return;
    const abort = new AbortController();
    let objectUrl = '';
    void getEvidenceBlob(ref, token, abort.signal).then(blob => {
      if (abort.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSavedPreview(objectUrl);
    }).catch(() => {});
    return () => { abort.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [existing?.geogebraImageRef, token]);
  const [geogebraBase64, setGeogebraBase64] = useState('');
  const [geogebraFilename, setGeogebraFilename] = useState(() => existing?.geogebraFilename || '');
  const [excelBase64, setExcelBase64] = useState('');
  const [excelFilename, setExcelFilename] = useState(() => existing?.excelFilename || '');
  const [excelSummary, setExcelSummary] = useState(() => existing?.excelSummary || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const liveValidation = useMemo(
    () => validateCheckpoint(checkpointId, answers, procedureText),
    [checkpointId, answers, procedureText]
  );

  const setField = (key: string, val: string) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
    setSavedMsg('');
  };

  const handleGeogebraUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setGeogebraBase64(compressed);
      setGeogebraPreview(compressed);
      setGeogebraFilename(file.name.replace(/\.[^.]+$/, '') + '.jpg');
    } catch {
      setErrorMsg('No se pudo procesar la imagen de GeoGebra. Usa formato PNG, JPG o WEBP.');
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setErrorMsg('Por favor adjunta un archivo en formato Excel (.xlsx) con fórmulas editables.');
      return;
    }
    try {
      const [{ summary }, b64] = await Promise.all([inspectUploadedExcel(file), fileToBase64(file)]);
      setExcelBase64(b64);
      setExcelFilename(file.name);
      setExcelSummary(summary);
    } catch {
      setErrorMsg('No se pudo leer el archivo .xlsx. Verifica que sea un libro de Excel válido.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setSubmitting(true);
    setErrorMsg('');
    setSavedMsg('');
    try {
      const res = await fetch(`/api/student/checkpoints/${checkpointId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          procedureText,
          answers,
          geogebraBase64: geogebraBase64 || undefined,
          geogebraFilename: geogebraFilename || undefined,
          excelBase64: excelBase64 || undefined,
          excelFilename: excelFilename || undefined,
          excelSummary: excelSummary || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        soundFx.playError();
        setErrorMsg(data.error || 'Error guardando la misión.');
        return;
      }

      if (data.validation?.isValid) {
        soundFx.playMissionSuccess();
        setSavedMsg('Misión validada al 100% y guardada en la base de datos.');
      } else {
        soundFx.playError();
        setSavedMsg('Avance guardado. Revisa los valores numéricos resaltados para completar la validación.');
      }
      setGeogebraBase64('');
      setExcelBase64('');
      onSaved(data.submissions);
    } catch {
      soundFx.playError();
      setErrorMsg('Error de conexión con el servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/85">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div>
            <div className="text-xs font-mono text-slate-400">
              Punto {cp.id} de 4 · {cp.locationName} · {cp.methodName}
            </div>
            <h2 className="text-xl font-bold text-white">{cp.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Cerrar misión"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Problem + Live Validation */}
          <div className="lg:col-span-5 space-y-5">
            <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700/70 space-y-3">
              <div className="text-xs font-semibold text-amber-300">Enunciado del Problema</div>
              <p className="text-sm text-slate-100 leading-relaxed">{cp.problemSummary}</p>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-emerald-300">
                {cp.formulaLatexText}
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-semibold text-slate-300">Actividades requeridas:</div>
                <ul className="space-y-1 text-xs text-slate-300">
                  {cp.activities.map((act, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="font-mono text-slate-500">{String.fromCharCode(97 + idx)})</span>
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/70 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Validación en Tiempo Real</span>
                <span
                  className={`font-mono text-xs font-bold tabular-nums ${
                    liveValidation.isValid ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {liveValidation.score}% validado
                </span>
              </div>
              <div className="space-y-2">
                {liveValidation.checks.map((chk) => (
                  <div
                    key={chk.label}
                    className="flex items-start gap-2 text-xs"
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className={chk.passed ? 'text-emerald-300 font-medium' : 'text-slate-200'}>
                        {chk.label}
                      </div>
                      {!chk.passed && (
                        <div className="text-[11px] text-slate-400">{chk.expectedHint}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Numeric Inputs + Procedure + Uploads */}
          <div className="lg:col-span-7 space-y-5">
            {/* Numeric inputs tailored to each checkpoint */}
            <div className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/70 space-y-4">
              <div className="text-xs font-semibold text-slate-200">Resultados Numéricos Clave</div>

              {checkpointId === 1 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Punto crítico x</span>
                    <input
                      type="text"
                      value={answers.x || ''}
                      onChange={(e) => setField('x', e.target.value)}
                      placeholder="Ej. 4"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Punto crítico y</span>
                    <input
                      type="text"
                      value={answers.y || ''}
                      onChange={(e) => setField('y', e.target.value)}
                      placeholder="Ej. 3"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Valor mínimo f(x,y)</span>
                    <input
                      type="text"
                      value={answers.fMin || ''}
                      onChange={(e) => setField('fMin', e.target.value)}
                      placeholder="Ej. -10"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Segunda derivada fxx</span>
                    <input
                      type="text"
                      value={answers.fxx || ''}
                      onChange={(e) => setField('fxx', e.target.value)}
                      placeholder="Ej. 2"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Determinante Hessiano H</span>
                    <input
                      type="text"
                      value={answers.hessianDet || ''}
                      onChange={(e) => setField('hessianDet', e.target.value)}
                      placeholder="Ej. 4"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Clasificación</span>
                    <select
                      value={answers.classification || ''}
                      onChange={(e) => setField('classification', e.target.value)}
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="">Seleccionar...</option>
                      <option value="minimo">Mínimo</option>
                      <option value="maximo">Máximo</option>
                      <option value="silla">Punto de silla</option>
                    </select>
                  </label>
                </div>
              )}

              {checkpointId === 2 && (
                <div className="space-y-3">
                  <div className="text-xs text-slate-400">Tabla iterativa del Método de Euler (h = 0.1, y(0) = 1):</div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { k: 'y1', label: 'y(0.1)' },
                      { k: 'y2', label: 'y(0.2)' },
                      { k: 'y3', label: 'y(0.3)' },
                      { k: 'y4', label: 'y(0.4)' },
                      { k: 'y5', label: 'y(0.5)' },
                    ].map((item) => (
                      <label key={item.k} className="block space-y-1">
                        <span className="text-xs font-mono text-slate-400">{item.label}</span>
                        <input
                          type="text"
                          value={answers[item.k] || ''}
                          onChange={(e) => setField(item.k, e.target.value)}
                          placeholder="0.0000"
                          disabled={isLocked}
                          className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {checkpointId === 3 && (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Coeficientes RK4 de la primera iteración (x0 = 0, y0 = 2, h = 0.2):</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {['k1', 'k2', 'k3', 'k4'].map((k) => (
                        <label key={k} className="block space-y-1">
                          <span className="text-xs font-mono text-slate-400">{k}</span>
                          <input
                            type="text"
                            value={answers[k] || ''}
                            onChange={(e) => setField(k, e.target.value)}
                            placeholder="0.000"
                            disabled={isLocked}
                            className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Valores iterativos RK4 hasta x = 1.0:</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {[
                        { k: 'y1', label: 'y(0.2)' },
                        { k: 'y2', label: 'y(0.4)' },
                        { k: 'y3', label: 'y(0.6)' },
                        { k: 'y4', label: 'y(0.8)' },
                        { k: 'y5', label: 'y(1.0)' },
                      ].map((item) => (
                        <label key={item.k} className="block space-y-1">
                          <span className="text-xs font-mono text-slate-400">{item.label}</span>
                          <input
                            type="text"
                            value={answers[item.k] || ''}
                            onChange={(e) => setField(item.k, e.target.value)}
                            placeholder="0.0000"
                            disabled={isLocked}
                            className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {checkpointId === 4 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Pendiente (m)</span>
                    <input
                      type="text"
                      value={answers.m || ''}
                      onChange={(e) => setField('m', e.target.value)}
                      placeholder="Ej. 1.2"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-rose-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Ordenada (b)</span>
                    <input
                      type="text"
                      value={answers.b || ''}
                      onChange={(e) => setField('b', e.target.value)}
                      placeholder="Ej. 1.0"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-rose-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Coeficiente R²</span>
                    <input
                      type="text"
                      value={answers.r2 || ''}
                      onChange={(e) => setField('r2', e.target.value)}
                      placeholder="Ej. 0.837"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-rose-400 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Predicción y(6)</span>
                    <input
                      type="text"
                      value={answers.pred6 || ''}
                      onChange={(e) => setField('pred6', e.target.value)}
                      placeholder="Ej. 8.2"
                      disabled={isLocked}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-sm text-white focus:border-rose-400 focus:outline-none"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Step-by-step math procedure */}
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-200">
                Procedimiento Matemático Paso a Paso e Interpretación
              </span>
              <textarea
                rows={5}
                value={procedureText}
                onChange={(e) => {
                  setProcedureText(e.target.value);
                  setSavedMsg('');
                }}
                disabled={isLocked}
                placeholder="Escribe aquí las derivadas, sustituciones, iteraciones o análisis de resultados..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </label>

            {/* Uploads: GeoGebra & Excel */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* GeoGebra */}
              <div className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/70 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Captura de GeoGebra</div>
                <p className="text-[11px] text-slate-400 leading-snug">{cp.evidenceGuide.geogebra}</p>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer transition-colors">
                  <ImagePlus className="w-4 h-4 text-emerald-400" />
                  <span>{geogebraPreview ? 'Cambiar captura' : 'Subir pantallazo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleGeogebraUpload}
                    disabled={isLocked}
                    className="hidden"
                  />
                </label>
                {geogebraPreview && (
                  <div className="mt-2 rounded-lg overflow-hidden border border-slate-700 bg-slate-950">
                    <img
                      src={geogebraPreview}
                      alt={`Captura GeoGebra Punto ${cp.id}`}
                      className="w-full h-28 object-cover"
                    />
                    <div className="px-2 py-1 text-[11px] text-slate-400 truncate">
                      {geogebraFilename || 'Captura adjunta'}
                    </div>
                  </div>
                )}
              </div>

              {/* Excel */}
              <div className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/70 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Evidencia de Excel (.xlsx)</div>
                <p className="text-[11px] text-slate-400 leading-snug">{cp.evidenceGuide.excel}</p>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer transition-colors">
                  <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                  <span>{excelFilename ? 'Actualizar .xlsx' : 'Adjuntar archivo .xlsx'}</span>
                  <input
                    type="file"
                    accept=".xlsx"
                    onChange={handleExcelUpload}
                    disabled={isLocked}
                    className="hidden"
                  />
                </label>
                {excelFilename && (
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] space-y-0.5">
                    <div className="font-medium text-amber-300 truncate">{excelFilename}</div>
                    <div className="text-slate-400">{excelSummary}</div>
                  </div>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
            {savedMsg && (
              <div className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-700 text-xs text-emerald-200">
                {savedMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-200 transition-colors"
              >
                Cerrar
              </button>
              <button
                type="submit"
                disabled={submitting || isLocked}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Validar y Guardar Misión</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
