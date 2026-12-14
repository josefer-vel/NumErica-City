import React, { useEffect, useState } from 'react';
import { Clock, Lock } from 'lucide-react';
import type { ActivitySettings } from '../types';

export const CountdownClock: React.FC<{ settings: ActivitySettings; compact?: boolean }> = ({
  settings,
  compact = false,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const endMs = new Date(settings.endDate).getTime();
  const remainingMs = Math.max(0, endMs - nowMs);
  const isClosed = !settings.isActive || remainingMs === 0;

  const days = Math.floor(remainingMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((remainingMs / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((remainingMs / (1000 * 60)) % 60);
  const secs = Math.floor((remainingMs / 1000) % 60);

  const pad = (n: number) => String(n).padStart(2, '0');

  if (compact) {
    return (
      <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
        {isClosed ? (
          <>
            <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="text-rose-300 font-semibold">ACTIVIDAD CERRADA</span>
          </>
        ) : (
          <>
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-slate-200">
              {days}d {pad(hours)}:{pad(mins)}:{pad(secs)}
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700/80">
      {isClosed ? (
        <Lock className="w-4 h-4 text-rose-400 shrink-0" />
      ) : (
        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
      )}
      <div className="leading-tight">
        <div className="text-[11px] text-slate-400">
          {isClosed ? 'Ventana finalizada' : `Cierre en (${settings.durationDays} días)`}
        </div>
        <div className="font-mono text-sm font-semibold tabular-nums text-slate-100">
          {isClosed ? 'Bloqueada por docente' : `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`}
        </div>
      </div>
    </div>
  );
};
