import React from 'react';
import { CHECKPOINTS } from '../lib/mathValidation';
import type { CheckpointSubmission } from '../types';
import { GRID_SIZE } from '../game/cityMap';

interface Props {
  playerX: number;
  playerZ: number;
  submissions: CheckpointSubmission[];
}

export const MiniRadar: React.FC<Props> = ({ playerX, playerZ, submissions }) => {
  const completedSet = new Set(submissions.filter((s) => s.isValidated).map((s) => s.checkpointId));
  const pxPct = (playerX / GRID_SIZE) * 100;
  const pzPct = (playerZ / GRID_SIZE) * 100;

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1 bg-slate-900/95 border border-slate-700 rounded-xl p-2 shadow-xl">
      <div className="relative w-28 h-24 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
        {/* Roads crossbars */}
        <div className="absolute top-0 bottom-0 left-[31%] w-1.5 bg-slate-700/80" />
        <div className="absolute top-0 bottom-0 left-[62.5%] w-1.5 bg-slate-700/80" />
        <div className="absolute left-0 right-0 top-[31%] h-1.5 bg-slate-700/80" />
        <div className="absolute left-0 right-0 top-[62.5%] h-1.5 bg-slate-700/80" />

        {/* 4 Checkpoint markers */}
        {CHECKPOINTS.map((cp) => {
          const done = completedSet.has(cp.id);
          return (
            <div
              key={cp.id}
              className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80"
              style={{
                left: `${((cp.tileX + 0.5) / GRID_SIZE) * 100}%`,
                top: `${((cp.tileY + 0.5) / GRID_SIZE) * 100}%`,
                backgroundColor: done ? '#10b981' : cp.accentColor,
              }}
              title={cp.locationName}
            />
          );
        })}

        {/* Active Player indicator */}
        <div
          className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-2 ring-emerald-400"
          style={{ left: `${pxPct}%`, top: `${pzPct}%` }}
        />
      </div>
      <div className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
        Radar 3D · Q/R Rotar
      </div>
    </div>
  );
};
