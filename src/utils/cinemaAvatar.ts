export interface CinemaAvatar {
  id: string;
  label: string;
  emoji: string;
  bg: string;
}

export const CINEMA_AVATARS: CinemaAvatar[] = [
  { id: 'clapper', label: 'Claqueta', emoji: '🎬', bg: 'from-rose-600 to-orange-500' },
  { id: 'popcorn', label: 'Palomitas', emoji: '🍿', bg: 'from-amber-400 to-rose-500' },
  { id: 'camera', label: 'Cámara', emoji: '🎥', bg: 'from-sky-500 to-indigo-600' },
  { id: 'reel', label: 'Rollo 35mm', emoji: '🎞️', bg: 'from-zinc-700 to-slate-900' },
  { id: 'masks', label: 'Drama', emoji: '🎭', bg: 'from-purple-600 to-fuchsia-600' },
  { id: 'ticket', label: 'Boleto VIP', emoji: '🎟️', bg: 'from-emerald-500 to-teal-600' },
  { id: 'oscar', label: 'Premio', emoji: '🏆', bg: 'from-yellow-400 to-amber-600' },
  { id: 'scifi', label: 'Sci-Fi', emoji: '🛸', bg: 'from-cyan-500 to-blue-700' },
  { id: 'horror', label: 'Terror', emoji: '👻', bg: 'from-violet-700 to-zinc-900' },
  { id: 'glasses', label: '3D / Culto', emoji: '🕶️', bg: 'from-pink-600 to-rose-700' },
];

export function getCinemaAvatar(avatarId?: string | null): CinemaAvatar | null {
  if (!avatarId) return null;
  return CINEMA_AVATARS.find((a) => a.id === avatarId) || null;
}
