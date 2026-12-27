/** The one place that picks subsystem implementations. Swap a line to go from fallback to real. */
export { characterFactory } from '../characters/index.ts';
export { createMapView } from '../maps/index.ts';
export { createVfx } from '../vfx/index.ts';
export { createAudio } from '../audio/index.ts';
