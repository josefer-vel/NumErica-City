import React from 'react';
import { BookOpen, CheckCircle2, FileSpreadsheet, X } from 'lucide-react';

interface Props {
  onClose: () => void;
}

export const RulesAndRubricModal: React.FC<Props> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-xl font-bold text-white">Guía de práctica · ACA Final</h2>
              <p className="text-xs text-slate-400">Análisis Numérico · El puntaje del juego no es la nota oficial</p>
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
                Formen equipos de cinco. Al terminar, solo el líder entrega un Excel con los aportes
                de todos y sus evidencias en C-Digital. No entreguen archivos en el juego.
              </p>
              <div className="flex items-start gap-2 text-xs">
                <FileSpreadsheet className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Un Excel por equipo. No se requiere PDF.</span>
              </div>
            </div>
          </div>

          <p>El juego conserva el registro y el avance. El puntaje de práctica parte de 1 y suma
             hasta un punto por cada estación según su validación.</p>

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
