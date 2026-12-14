import { CHECKPOINTS } from '../lib/mathValidation';

export type TileKind = 'grass' | 'road_h' | 'road_v' | 'cross' | 'plaza' | 'building' | 'station';

export type BuildingStyle =
  | 'apartment'
  | 'house'
  | 'clocktower'
  | 'skyline'
  | 'factory_p1'
  | 'sim_p2'
  | 'lab_p3'
  | 'obs_p4';

export interface CityBuilding {
  tileX: number;
  tileY: number;
  height: number;
  wallColor: string;
  shadeColor: string;
  roofColor: string;
  accentColor: string;
  floors: number;
  style: BuildingStyle;
  hasAwning?: boolean;
  label?: string;
  checkpointId?: 1 | 2 | 3 | 4;
}

export interface CityTree {
  tileX: number;
  tileY: number;
  scale: number;
  variant: 'round' | 'pine' | 'flower';
}

export interface CityCar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  kind: 'sedan' | 'bus' | 'van';
}

export const GRID_SIZE = 16;

export function getTileKind(x: number, y: number): TileKind {
  const isRoadX = x === 5 || x === 10;
  const isRoadY = y === 5 || y === 10;
  if (isRoadX && isRoadY) return 'cross';
  if (isRoadX) return 'road_v';
  if (isRoadY) return 'road_h';
  if (x >= 7 && x <= 8 && y >= 7 && y <= 8) return 'plaza';
  return 'grass';
}

export const CITY_BUILDINGS: CityBuilding[] = [
  // 4 Iconic Landmark Checkpoints (Misiones 1..4)
  {
    tileX: CHECKPOINTS[0].tileX,
    tileY: CHECKPOINTS[0].tileY,
    height: 78,
    wallColor: '#f97316',
    shadeColor: '#c2410c',
    roofColor: '#fed7aa',
    accentColor: '#f59e0b',
    floors: 3,
    style: 'factory_p1',
    hasAwning: true,
    label: '1 · Planta Industrial',
    checkpointId: 1,
  },
  {
    tileX: CHECKPOINTS[1].tileX,
    tileY: CHECKPOINTS[1].tileY,
    height: 96,
    wallColor: '#0ea5e9',
    shadeColor: '#0369a1',
    roofColor: '#bae6fd',
    accentColor: '#06b6d4',
    floors: 4,
    style: 'sim_p2',
    hasAwning: true,
    label: '2 · Centro Simulación',
    checkpointId: 2,
  },
  {
    tileX: CHECKPOINTS[2].tileX,
    tileY: CHECKPOINTS[2].tileY,
    height: 88,
    wallColor: '#10b981',
    shadeColor: '#047857',
    roofColor: '#a7f3d0',
    accentColor: '#10b981',
    floors: 4,
    style: 'lab_p3',
    hasAwning: true,
    label: '3 · Lab. Precisión RK4',
    checkpointId: 3,
  },
  {
    tileX: CHECKPOINTS[3].tileX,
    tileY: CHECKPOINTS[3].tileY,
    height: 80,
    wallColor: '#f43f5e',
    shadeColor: '#be123c',
    roofColor: '#fecdd3',
    accentColor: '#f43f5e',
    floors: 3,
    style: 'obs_p4',
    hasAwning: true,
    label: '4 · Observatorio Datos',
    checkpointId: 4,
  },

  // Decorative vibrant city buildings inspired by the isometric illustration
  { tileX: 1, tileY: 1, height: 76, wallColor: '#f8fafc', shadeColor: '#cbd5e1', roofColor: '#94a3b8', accentColor: '#38bdf8', floors: 4, style: 'apartment', hasAwning: true },
  { tileX: 2, tileY: 1, height: 60, wallColor: '#fb923c', shadeColor: '#ea580c', roofColor: '#ffedd5', accentColor: '#facc15', floors: 3, style: 'apartment', hasAwning: true },
  { tileX: 1, tileY: 3, height: 40, wallColor: '#ef4444', shadeColor: '#b91c1c', roofColor: '#38bdf8', accentColor: '#fef08a', floors: 2, style: 'house' },

  { tileX: 7, tileY: 1, height: 102, wallColor: '#0284c7', shadeColor: '#075985', roofColor: '#7dd3fc', accentColor: '#38bdf8', floors: 5, style: 'skyline', hasAwning: true },
  { tileX: 8, tileY: 2, height: 72, wallColor: '#f59e0b', shadeColor: '#b45309', roofColor: '#fef3c7', accentColor: '#ef4444', floors: 3, style: 'clocktower' },
  { tileX: 13, tileY: 1, height: 82, wallColor: '#f1f5f9', shadeColor: '#cbd5e1', roofColor: '#38bdf8', accentColor: '#0284c7', floors: 4, style: 'apartment', hasAwning: true },
  { tileX: 14, tileY: 3, height: 64, wallColor: '#0d9488', shadeColor: '#115e59', roofColor: '#99f6e4', accentColor: '#2dd4bf', floors: 3, style: 'skyline' },

  { tileX: 7, tileY: 7, height: 68, wallColor: '#ffffff', shadeColor: '#cbd5e1', roofColor: '#0ea5e9', accentColor: '#f97316', floors: 3, style: 'clocktower', hasAwning: true },
  { tileX: 2, tileY: 7, height: 42, wallColor: '#fb7185', shadeColor: '#e11d48', roofColor: '#0284c7', accentColor: '#fef3c7', floors: 2, style: 'house' },
  { tileX: 1, tileY: 8, height: 78, wallColor: '#f8fafc', shadeColor: '#94a3b8', roofColor: '#f97316', accentColor: '#38bdf8', floors: 4, style: 'apartment', hasAwning: true },

  { tileX: 13, tileY: 7, height: 92, wallColor: '#0284c7', shadeColor: '#0369a1', roofColor: '#6ee7b7', accentColor: '#10b981', floors: 5, style: 'skyline', hasAwning: true },
  { tileX: 14, tileY: 8, height: 62, wallColor: '#ea580c', shadeColor: '#9a3412', roofColor: '#fed7aa', accentColor: '#facc15', floors: 3, style: 'apartment', hasAwning: true },

  { tileX: 1, tileY: 12, height: 68, wallColor: '#f8fafc', shadeColor: '#cbd5e1', roofColor: '#475569', accentColor: '#38bdf8', floors: 3, style: 'apartment', hasAwning: true },
  { tileX: 2, tileY: 14, height: 38, wallColor: '#38bdf8', shadeColor: '#0284c7', roofColor: '#ef4444', accentColor: '#facc15', floors: 2, style: 'house' },
  { tileX: 7, tileY: 13, height: 58, wallColor: '#f97316', shadeColor: '#c2410c', roofColor: '#ffedd5', accentColor: '#38bdf8', floors: 3, style: 'apartment', hasAwning: true },
  { tileX: 14, tileY: 13, height: 74, wallColor: '#0ea5e9', shadeColor: '#0369a1', roofColor: '#bae6fd', accentColor: '#fef08a', floors: 4, style: 'skyline', hasAwning: true },
];

export const CITY_TREES: CityTree[] = [
  { tileX: 0, tileY: 0, scale: 1.05, variant: 'round' },
  { tileX: 4, tileY: 1, scale: 0.95, variant: 'pine' },
  { tileX: 6, tileY: 2, scale: 1.1, variant: 'round' },
  { tileX: 9, tileY: 1, scale: 1.0, variant: 'flower' },
  { tileX: 12, tileY: 1, scale: 1.05, variant: 'round' },
  { tileX: 15, tileY: 2, scale: 0.9, variant: 'pine' },
  { tileX: 0, tileY: 6, scale: 1.0, variant: 'round' },
  { tileX: 3, tileY: 7, scale: 0.95, variant: 'flower' },
  { tileX: 6, tileY: 8, scale: 1.15, variant: 'round' },
  { tileX: 9, tileY: 8, scale: 1.05, variant: 'pine' },
  { tileX: 12, tileY: 8, scale: 0.95, variant: 'round' },
  { tileX: 15, tileY: 7, scale: 1.05, variant: 'flower' },
  { tileX: 0, tileY: 14, scale: 1.0, variant: 'round' },
  { tileX: 6, tileY: 12, scale: 0.95, variant: 'pine' },
  { tileX: 8, tileY: 14, scale: 1.1, variant: 'flower' },
  { tileX: 11, tileY: 14, scale: 0.95, variant: 'round' },
  { tileX: 15, tileY: 14, scale: 1.05, variant: 'round' },
];

export function isWalkable(x: number, y: number): boolean {
  if (x < 0.4 || x > GRID_SIZE - 0.4 || y < 0.4 || y > GRID_SIZE - 0.4) return false;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  for (const b of CITY_BUILDINGS) {
    if (b.tileX === tx && b.tileY === ty) {
      return false;
    }
  }
  return true;
}

export function createInitialCars(): CityCar[] {
  return [
    { x: 1.5, y: 5.5, vx: 1.85, vy: 0, color: '#ef4444', kind: 'sedan' },
    { x: 13.5, y: 10.5, vx: -1.55, vy: 0, color: '#facc15', kind: 'bus' },
    { x: 5.5, y: 2.0, vx: 0, vy: 1.75, color: '#38bdf8', kind: 'van' },
    { x: 10.5, y: 13.0, vx: 0, vy: -1.6, color: '#10b981', kind: 'sedan' },
    { x: 8.0, y: 5.5, vx: 1.45, vy: 0, color: '#f97316', kind: 'van' },
    { x: 5.5, y: 12.0, vx: 0, vy: 1.5, color: '#fb7185', kind: 'sedan' },
  ];
}
