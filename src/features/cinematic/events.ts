export const CINEMATIC_ENTER_EVENT = 'musicxo:enter-cinematic';
export const CINEMATIC_EXIT_EVENT = 'musicxo:exit-cinematic';

export function triggerEnterCinematicMode(): void {
  window.dispatchEvent(new CustomEvent(CINEMATIC_ENTER_EVENT));
}
