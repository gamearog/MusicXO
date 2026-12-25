import { Track } from '../types/music';

export function handleSongDragStart(e: React.DragEvent, track: Track) {
  e.stopPropagation();
  try {
    e.dataTransfer.setData('application/json', JSON.stringify(track));
    e.dataTransfer.setData('text/plain', track.id);
    e.dataTransfer.effectAllowed = 'copy';
  } catch {}
}
