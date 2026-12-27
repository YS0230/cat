import type { PropBuilder } from '../kit/propBuild.ts';
import { CABINETS } from './cabinets.ts';
import { CAT_FURNITURE } from './catFurniture.ts';
import { COVER } from './cover.ts';
import { EXTRAS } from './extras.ts';
import { SEATING } from './seating.ts';
import { SMALL } from './small.ts';
import { STORE } from './store.ts';
import { TABLES } from './tables.ts';

export const PROP_BUILDERS: Record<string, PropBuilder> = { ...SEATING, ...TABLES, ...CABINETS, ...SMALL, ...CAT_FURNITURE, ...STORE, ...EXTRAS, ...COVER };
