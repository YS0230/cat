import { CAT_SKIN_IDS, type CatSkinId } from '@shared/types/index.ts';
import type { CharacterFactory, CharacterView } from '../contracts.ts';
import { type CharacterAsset, loadCharacter } from './assets.ts';
import { CatView } from './catView.ts';
import { HumanView } from './humanView.ts';
import { CAT_BOUND, HUMAN_BOUND } from './looks.ts';

const BASE = `${import.meta.env.BASE_URL}models/characters/`;

class Factory implements CharacterFactory {
  private readonly cats = new Map<CatSkinId, CharacterAsset>();
  private human: CharacterAsset | null = null;
  private loading: Promise<void> | null = null;

  preload(): Promise<void> {
    this.loading ??= this.load().catch((e: unknown) => {
      // Allow a retry after a network failure.
      this.loading = null;
      throw e;
    });
    return this.loading;
  }

  private async load(): Promise<void> {
    await Promise.all([
      ...CAT_SKIN_IDS.map(async (id) => { this.cats.set(id, await loadCharacter(`${BASE}cat_${id}`, CAT_BOUND)); }),
      loadCharacter(`${BASE}human`, HUMAN_BOUND).then((a) => { this.human = a; }),
    ]);
  }

  createCat(skin: CatSkinId): CharacterView {
    const a = this.cats.get(skin);
    if (!a) throw new Error('characterFactory.preload() must resolve before createCat()');
    return new CatView(skin, a);
  }

  createHuman(): CharacterView {
    if (!this.human) throw new Error('characterFactory.preload() must resolve before createHuman()');
    return new HumanView(this.human);
  }
}

export const characterFactory: CharacterFactory = new Factory();
