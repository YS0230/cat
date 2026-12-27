import { MAPS } from '@shared/maps/index.ts';
import type { CreateNpcController } from '../npcController.ts';
import { CatController } from './controller.ts';
import { navGraphFor } from './nav/navGraph.ts';

export const createCatNpcs: CreateNpcController = (world, bodies, now) => new CatController(world, bodies, now);

// Building a graph takes ~0.2 s. Done right after start-up, one map at a time, no match has to wait for it.
for (const map of Object.values(MAPS)) setTimeout(() => navGraphFor(map), 50).unref();
