import type { InteractableDef, InteractableKind, WorldEvent } from '@shared/types/index.ts';
import type { AudioSystem, SfxName, VfxName, VfxSystem } from '../contracts.ts';
import type { EntityManager } from '../npcs/entityManager.ts';

/** What breaking each kind of thing looks and sounds like. */
const OBJECT_FX: Record<InteractableKind, [VfxName, SfxName]> = {
  food: ['food_crumbs', 'eat'], dessert: ['food_crumbs', 'eat'], feed_bag: ['food_crumbs', 'rustle'],
  vase: ['vase_shards', 'glass'], cup: ['coffee_splash', 'glass'], trash: ['trash_burst', 'thud'], shelf: ['trash_burst', 'thud'],
  toy_bin: ['toy_burst', 'toy'], auto_toy: ['toy_burst', 'toy'], sofa: ['scratch', 'scratch'], table: ['smoke_puff', 'thud'],
  cabinet: ['smoke_puff', 'rustle'], tv: ['sparkle', 'tv'], coffee_machine: ['coffee_splash', 'machine'], item: ['smoke_puff', 'thud'], box: ['smoke_puff', 'rustle'],
};

export interface EventContext {
  selfId: number;
  entities: EntityManager;
  vfx: VfxSystem;
  audio: AudioSystem;
  objects: ReadonlyMap<string, InteractableDef>;
  shake(amount: number): void;
  dashed(): void;
}

/** Turns one-shot server events into effects. */
export function playWorldEvent(ev: WorldEvent, c: EventContext): void {
  const { vfx, audio } = c;
  switch (ev.e) {
    case 'noise': {
      if (ev.kind !== 'meow') { audio.noise(ev.kind, ev.pos); return; }
      const cat = ev.entityId === undefined ? undefined : c.entities.entities.get(ev.entityId);
      if (cat?.shown.kind === 'cat') audio.play(`meow_${cat.shown.skin}`, ev.pos); else audio.noise('meow', ev.pos);
      vfx.play('music_notes', { ...ev.pos, y: ev.pos.y + 0.55 });
      return;
    }
    case 'skill': {
      const mine = ev.entityId === c.selfId;
      if (!ev.ok) { if (mine) audio.play('ui_error'); return; }
      const object = ev.objectId ? c.objects.get(ev.objectId) : undefined;
      if (object) {
        const [effect, sound] = OBJECT_FX[object.kind];
        vfx.play(effect, object.pos); audio.play(sound, object.pos);
        if (mine && object.kind !== 'box') { audio.play('mischief_ok'); c.shake(0.25); }
      }
      if (ev.skill === 'dash') {
        const yaw = c.entities.entities.get(ev.entityId)?.shown.yaw;
        vfx.play('dash_trail', ev.pos, yaw === undefined ? {} : { yaw }); audio.play('dash', ev.pos);
        if (mine) { c.dashed(); c.shake(0.3); }
      }
      return;
    }
    case 'catch_swing': {
      const mine = ev.entityId === c.selfId;
      if (ev.result === 'miss') { vfx.play('miss_swipe', { ...ev.pos, y: ev.pos.y + 0.6 }); audio.play('catch_miss', ev.pos); }
      else { vfx.play('stars', { ...ev.pos, y: ev.pos.y + 0.5 }); audio.play(ev.result === 'hit' ? 'catch_ok' : 'surprised', ev.pos); }
      if (mine) c.shake(ev.result === 'hit' ? 0.4 : 0.2);
      return;
    }
    case 'witness': audio.play('clue', ev.pos, 0.7); return;
    case 'chase_taunt':
      vfx.play('sparkle', { ...ev.pos, y: ev.pos.y + 0.5 }); audio.play('mischief_ok', ev.pos, 0.6);
  }
}
