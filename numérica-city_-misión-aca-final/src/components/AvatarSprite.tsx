import React from 'react';
import type { AvatarId } from '../types';

export const AVATAR_OPTIONS: { id: AvatarId; label: string; role: string; color: string }[] = [
  { id: 'explorer', label: 'Explorador Urbano', role: 'Navegante de Campo', color: '#0284c7' },
  { id: 'scientist', label: 'Científica de Datos', role: 'Modelado y RK4', color: '#06b6d4' },
  { id: 'engineer', label: 'Ingeniero Industrial', role: 'Optimización', color: '#f97316' },
  { id: 'analyst', label: 'Analista Numérica', role: 'Mínimos Cuadrados', color: '#8b5cf6' },
];

export const AvatarSprite: React.FC<{ avatarId: AvatarId; size?: number }> = ({ avatarId, size = 48 }) => {
  const palette = {
    explorer: {
      bg: '#0ea5e9',
      bgDark: '#0369a1',
      jacket: '#0284c7',
      trim: '#38bdf8',
      headgear: '#0ea5e9',
      skin: '#e8b98a',
      pack: '#b45309',
    },
    scientist: {
      bg: '#06b6d4',
      bgDark: '#155e75',
      jacket: '#f8fafc',
      trim: '#06b6d4',
      headgear: '#38bdf8',
      skin: '#f6cfa6',
      pack: '#0284c7',
    },
    engineer: {
      bg: '#f97316',
      bgDark: '#9a3412',
      jacket: '#f97316',
      trim: '#fef08a',
      headgear: '#facc15',
      skin: '#e0ac69',
      pack: '#78350f',
    },
    analyst: {
      bg: '#8b5cf6',
      bgDark: '#4c1d95',
      jacket: '#8b5cf6',
      trim: '#fda4af',
      headgear: '#f43f5e',
      skin: '#f6cfa6',
      pack: '#6d28d9',
    },
  }[avatarId];

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`av-grad-${avatarId}`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={palette.bg} />
          <stop offset="100%" stopColor={palette.bgDark} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#av-grad-${avatarId})`} />
      {/* Backpack straps / silhouette */}
      <rect x="13" y="34" width="38" height="22" rx="8" fill={palette.pack} stroke="#0f172a" strokeWidth="2" />
      {/* Torso */}
      <path
        d="M17 56C17 44 22.5 38 32 38C41.5 38 47 44 47 56H17Z"
        fill={palette.jacket}
        stroke="#0f172a"
        strokeWidth="2.2"
      />
      {/* Center jacket accent */}
      <rect x="29.5" y="39" width="5" height="16" rx="2" fill={palette.trim} />
      {/* Head */}
      <circle cx="32" cy="26" r="11" fill={palette.skin} stroke="#0f172a" strokeWidth="2.2" />
      {/* Cheek blush */}
      <circle cx="25.5" cy="28" r="1.8" fill="#fb7185" fillOpacity="0.45" />
      <circle cx="38.5" cy="28" r="1.8" fill="#fb7185" fillOpacity="0.45" />
      {/* Expressive eyes */}
      <circle cx="28" cy="25.5" r="1.8" fill="#0f172a" />
      <circle cx="36" cy="25.5" r="1.8" fill="#0f172a" />
      <circle cx="28.6" cy="24.8" r="0.6" fill="#ffffff" />
      <circle cx="36.6" cy="24.8" r="0.6" fill="#ffffff" />
      {/* Smile */}
      <path d="M29 30C30.5 31.8 33.5 31.8 35 30" stroke="#7c2d12" strokeWidth="1.8" strokeLinecap="round" />

      {/* Headgear per archetype */}
      {avatarId === 'engineer' ? (
        <>
          <path d="M20 22C20 14.5 25 11 32 11C39 11 44 14.5 44 22H20Z" fill="#facc15" stroke="#0f172a" strokeWidth="2.2" />
          <rect x="18" y="20.5" width="28" height="4" rx="2" fill="#eab308" stroke="#0f172a" strokeWidth="1.8" />
        </>
      ) : avatarId === 'scientist' ? (
        <>
          <path d="M21 22C21 15 25.5 11.5 32 11.5C38.5 11.5 43 15 43 22H21Z" fill="#3b2417" stroke="#0f172a" strokeWidth="2" />
          <rect x="22" y="16" width="20" height="6" rx="3" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
          <line x1="32" y1="16" x2="32" y2="22" stroke="#0f172a" strokeWidth="2" />
        </>
      ) : (
        <>
          <path d="M21 22C21 15 25.5 11.5 32 11.5C38.5 11.5 43 15 43 22H21Z" fill={palette.headgear} stroke="#0f172a" strokeWidth="2.2" />
          <rect x="30" y="19" width="16" height="4" rx="2" fill={palette.headgear} stroke="#0f172a" strokeWidth="1.8" />
        </>
      )}
    </svg>
  );
};
