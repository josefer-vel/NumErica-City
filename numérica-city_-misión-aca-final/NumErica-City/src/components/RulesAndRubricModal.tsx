import React from 'react';
import { BookOpen, CheckCircle2, FileSpreadsheet, FileText, X } from 'lucide-react';

interface Props {
  onClose: () => void;
}

const RUBRIC_ROWS = [
  { criterion: 'Trabajo grupal (3 a 5 integrantes y registro de aportes)', weight: '10%', max: '0.50' },
  { criterion: 'Presentación y entrega (4 puntos de control completos)', weight: '20%', max: '1.00' },
  { criterion: 'Uso de GeoGebra (4 pantallazos adjuntos de verificación)', weight: '15%', max: '0.75' },
  { criterion: 'Uso de Excel (evidencia .xlsx con fórmulas editables)', weight: '15%', max: '0.75' },
  { criterion: 'Procedimiento matemático paso a paso', weight: '20%', max: '1.00' },
  { criterion: 'Precisión e interpretación de resultados numéricos', weight: '20%', max: '1.00' },
];

export const RulesAndRubricModal: React.FC<Props> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-xl font-bold text-white">Guía de Misión y Rúbrica ACA Final</h2>
              <p className="text-xs text-slate-400">Análisis Numérico · Escala oficial 1.0 a 5.0</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Cerrar guía"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-sm text-slate-300">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/70 space-y-2">
              <div className="font-semibold text-white">1. Explora los 4 Puntos de Control</div>
              <p className="text-xs leading-relaxed text-slate-300">
                Desplázate por Numérica City con <strong className="text-white">WASD / Flechas</strong> o haciendo clic en el mapa.
                Acércate a cada estación y pulsa <strong className="text-white">E</strong> o haz clic en el edificio para resolver:
              </p>
              <ul className="text-xs space-y-1 text-slate-300 pt-1">
                <li>1. Planta Industrial: Optimización Numérica (Hessiano)</li>
                <li>2. Centro de Simulación: Método de Euler</li>
                <li>3. Laboratorio de Precisión: Runge-Kutta 4.º Orden (RK4)</li>
                <li>4. Observatorio de Datos: Mínimos Cuadrados</li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/70 space-y-2">
              <div className="font-semibold text-white">2. Entrega Obligatoria en Cdigital</div>
              <p className="text-xs leading-relaxed text-slate-300">
                Al completar los 4 puntos en el juego, debes generar tu informe formal y entregar <strong className="text-emerald-400">dos archivos</strong> en la plataforma Cdigital:
              </p>
              <div className="space-y-2 pt-1 text-xs">
                <div className="flex items-start gap-2">
                  <FileText className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span><strong className="text-white">Informe PDF:</strong> Generado automáticamente desde el botón de progreso con portada, integrantes, procedimientos y capturas GeoGebra.</span>
                </div>
                <div className="flex items-start gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span><strong className="text-white">Excel (.xlsx) con fórmulas editables:</strong> Puedes descargar la plantilla base de 4 pestañas, completarla y adjuntarla.</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-base font-semibold text-white mb-3">Rúbrica Oficial de Evaluación (1.0 a 5.0)</h3>
            <div className="overflow-hidden rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Criterio de Evaluación</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Peso</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Puntaje Máx.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                  {RUBRIC_ROWS.map((row) => (
                    <tr key={row.criterion}>
                      <td className="px-4 py-2.5 text-slate-200">{row.criterion}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">{row.weight}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-400 font-semibold">{row.max}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={onClose}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              Entendido, comenzar exploración
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
