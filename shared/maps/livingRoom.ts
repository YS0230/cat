import { MapBuilder } from './mapBuilder.ts';

/** 20 x 15 m. TV lounge west, study and window seat north-east, raised dining/kitchen south-east, play corner south-west. */
const m = new MapBuilder();
const DECK = 0.28;

// --- raised dining deck
m.place('platform', 7.1, 4.4, { variant: '5.8x6.2x0.28', id: 'deck' });
m.place('step', 4.0, 5.2, { variant: '0.4x2x0.14', id: 'deck_step_w' });
m.place('ramp', 8.7, 0.65, { variant: '1.1x1.3x0.28', id: 'deck_ramp' });
m.place('step', 6.2, 1.1, { variant: '2x0.4x0.14', id: 'deck_step_n' });

// --- TV lounge
m.place('rug', -3, -4.1, { variant: 'lounge', id: 'rug_lounge' });
m.place('tv_cabinet', -3, -7.2, { id: 'tv_cabinet' });
m.use('tv', '電視', 'tv', -3, -7.25, { y: 0.5, id: 'tv', radius: 1.9 });
m.use('item', '相框', 'item', -4.0, -7.15, { y: 0.5, variant: 'frame', id: 'photo_frame' });
m.use('sofa', '珊瑚色大沙發', 'sofa', -3, -1.75, { rot: 180, id: 'sofa', radius: 1.9 });
m.place('console', -3, -0.96, { id: 'console' });
m.use('vase', '青瓷花瓶', 'vase', -3.6, -0.96, { y: 0.8, variant: 'teal', id: 'vase_console', radius: 1.5 });
m.use('item', '招財貓', 'item', -2.4, -0.96, { y: 0.8, variant: 'lucky', id: 'lucky_cat', radius: 1.5 });
m.use('table', '茶几', 'coffee_table', -3, -4.1, { id: 'coffee_table', radius: 1.6 });
m.use('food', '手工餅乾', 'food_plate', -2.7, -4.15, { y: 0.42, variant: 'cookies', id: 'cookies' });
m.use('sofa', '單人沙發', 'armchair', -5.9, -4.3, { rot: 80, id: 'armchair', radius: 1.6 });
m.place('side_table', -5.0, -1.9, { id: 'side_table_1' });
m.place('floor_lamp', -0.95, -2.0, { id: 'lamp_lounge' });
m.place('fireplace', -9.72, -3.4, { rot: 90, id: 'fireplace' });
m.use('vase', '壁爐花瓶', 'vase', -9.72, -2.85, { y: 1.15, variant: 'gold', id: 'vase_mantel', radius: 1.8 });
m.use('item', '老時鐘', 'item', -9.72, -3.9, { y: 1.15, rot: 90, variant: 'clock', id: 'mantel_clock', radius: 1.8 });
m.place('cube_shelf', -9.75, -5.75, { rot: 90, id: 'cube_shelf' });
m.place('cat_tree', -7.4, -6.7, { id: 'cat_tree' });
m.place('plant', -9.2, -6.95, { variant: 'monstera', id: 'plant_nw' });

// --- library and study under the north window
m.place('bookshelf', 0.1, -7.28, { id: 'bookshelf_1' });
m.place('bookshelf', 1.5, -7.28, { id: 'bookshelf_2' });
m.place('item', 3.0, -7.0, { y: 0.55, variant: 'globe', id: 'globe' });
m.place('side_table', 3.0, -7.0, { id: 'side_table_2' });
m.use('table', '書桌', 'desk', 6.2, -7.05, { id: 'desk', radius: 1.6 });
m.use('cup', '熱可可', 'cup', 6.75, -7.0, { y: 0.76, variant: 'cocoa', id: 'cocoa' });
m.place('chair', 6.1, -5.8, { rot: 165, variant: 'desk', id: 'desk_chair' });
m.use('trash', '廢紙簍', 'trash', 4.9, -7.0, { variant: 'wire', id: 'paper_bin' });
m.use('sofa', '窗邊臥榻', 'bench', 9.67, -3.4, { rot: -90, variant: '3.4', id: 'window_seat', radius: 2.0 });
m.place('plant', 9.4, -6.8, { variant: 'fig', id: 'plant_ne' });
m.place('plinth', 9.6, -0.95, { id: 'plinth' });
m.use('vase', '高腳花瓶', 'vase', 9.6, -0.95, { y: 0.62, variant: 'coral', id: 'vase_plinth', radius: 1.5 });
m.place('rug', 5.7, -3.4, { variant: 'study', id: 'rug_study' });
m.place('ottoman', 6.9, -3.1, { id: 'ottoman_1' });
m.use('box', '搬家紙箱', 'box', 3.0, -3.9, { rot: 24, variant: 'open', id: 'box_study' });

// --- dining and kitchen on the deck
m.use('table', '餐桌', 'dining_table', 7.1, 4.1, { y: DECK, id: 'dining_table', radius: 1.9 });
m.use('food', '烤魚大餐', 'food_plate', 6.6, 4.0, { y: DECK + 0.78, variant: 'fish', id: 'fish_plate', radius: 1.7 });
m.use('vase', '餐桌花瓶', 'vase', 7.5, 4.2, { y: DECK + 0.78, variant: 'white', id: 'vase_dining', radius: 1.7 });
for (const [x, z, r] of [[6.4, 3.1, 4], [7.8, 3.08, -6], [6.4, 5.12, 178], [7.85, 5.15, 190]] as const) m.place('chair', x, z, { y: DECK, rot: r });
m.place('chair', 5.35, 4.15, { y: DECK, rot: 85 });
m.use('cabinet', '廚房櫥櫃', 'kitchen_counter', 7.1, 7.15, { y: DECK, rot: 180, id: 'kitchen_1', radius: 1.7 });
m.use('food', '剛出爐吐司', 'food_plate', 7.7, 7.12, { y: DECK + 0.9, rot: 180, variant: 'bread', id: 'bread', radius: 1.7 });
m.place('fridge', 9.5, 7.1, { y: DECK, rot: 180, id: 'fridge' });
m.use('trash', '廚房垃圾桶', 'trash', 5.3, 7.1, { y: DECK, variant: 'pedal', id: 'kitchen_trash' });

// --- entrance and play corner
m.use('cabinet', '玄關鞋櫃', 'shoe_cabinet', 1.7, 7.25, { rot: 180, id: 'shoe_cabinet' });
m.place('coat_rack', 0.35, 7.1, { id: 'coat_rack' });
m.place('wall_shelf', -4.0, 7.3, { y: 0.75, rot: 180, variant: '1.1', id: 'cat_shelf_1' });
m.place('wall_shelf', -5.5, 7.3, { y: 1.35, rot: 180, variant: '1.1', id: 'cat_shelf_2' });
m.place('wall_shelf', -7.2, 7.3, { y: 1.85, rot: 180, variant: '1.4', id: 'cat_shelf_3' });
m.place('rug', -6.4, 4.4, { variant: 'play', id: 'rug_play' });
m.place('piano', -9.7, 4.75, { rot: 90, id: 'piano' });
m.place('stool', -8.8, 4.75, { id: 'piano_stool' });
m.place('teepee', 3.2, -0.5, { rot: -28, id: 'teepee' });
m.place('planter', -6.5, 0.1, { rot: 8, id: 'planter' });
m.place('bean_bag', -1.9, 3.9, { id: 'bean_bag' });
m.place('cat_bed', -4.6, -5.6, { id: 'bed_1' });
m.place('cat_bed', -8.7, -2.0, { variant: 'teal', id: 'bed_2' });
m.place('armchair', 7.6, -4.7, { rot: -150, variant: 'mustard', id: 'reading_chair' });
m.place('floor_lamp', 7.0, -5.5, { id: 'reading_lamp' });
m.place('scratch_post', -9.3, 2.9, { id: 'scratch_post' });
m.place('tunnel', -5.2, 4.7, { rot: 62, id: 'tunnel' });
m.use('toy_bin', '玩具籃', 'toy_basket', -7.4, 3.0, { id: 'toy_basket' });
m.use('box', '大紙箱', 'box', -8.9, 6.6, { rot: -14, variant: 'open', id: 'box_play' });
m.use('box', '寫著「勿碰」的箱子', 'box', -2.2, 6.75, { rot: 8, variant: 'label', id: 'box_door' });
m.place('toy', -6.6, 5.6, { variant: 'ball', id: 'toy_ball' });
m.place('toy', -3.6, 3.4, { variant: 'mouse', id: 'toy_mouse' });
m.place('toy', 1.5, 1.2, { variant: 'yarn', id: 'toy_yarn' });
m.use('food', '乾乾碗', 'food_bowl', -9.45, 0.55, { rot: 90, variant: 'kibble', id: 'bowl_kibble' });
m.use('food', '罐罐碗', 'food_bowl', -9.45, 1.4, { rot: 90, variant: 'can', id: 'bowl_can' });
m.place('rug', 1.1, 2.6, { variant: 'round', id: 'rug_round' });
m.place('ottoman', 0.4, 3.0, { id: 'ottoman_2' });

// --- low cover across the open middle, so nobody runs far in plain sight
m.place('low_shelf', -3.0, 1.6, { id: 'divider_shelf' });
m.place('cat_house', 0.0, 4.6, { rot: 90, id: 'cat_house_1' });
m.place('carton_stack', 2.6, 5.6, { rot: 90, id: 'moving_boxes' });
m.place('folding_screen', -8.0, 1.2, { rot: 90, id: 'screen_play' });
m.place('cushion_stack', -9.3, -1.1, { id: 'cushions_1' });
m.place('cat_house', 0.7, -4.9, { id: 'cat_house_2' });
m.place('planter', 0.9, -1.0, { rot: 90, id: 'planter_2' });
m.place('foam_blocks', 7.0, -1.1, { rot: 8, id: 'foam_blocks' });
m.place('cushion_stack', -3.3, 4.9, { id: 'cushions_2' });

// --- things NPCs do here
m.poi('food', -8.8, 0.55, -90); m.poi('food', -8.8, 1.4, -90);
m.poi('food', -3.0, -3.3, 180); m.poi('food', 6.3, 6.3, 0, DECK);
m.poi('sleep', -2.5, -1.95, 180, 0.44); m.poi('sleep', -5.8, -4.3, 80, 0.44); m.poi('sleep', 9.6, -4.2, -90, 0.46);
m.poi('sleep', -4.6, -5.6, 30); m.poi('sleep', 1.6, 3.3, 200); m.poi('sleep', -8.7, -2.0, 90);
m.poi('play', -8.6, 2.9, -90); m.poi('play', -6.7, 3.2, -100); m.poi('play', -6.3, 5.1, 60); m.poi('play', 1.9, 1.6, 220);
m.poi('play', -3.4, 2.8, 0); m.poi('play', 3.6, -3.1, 200);
m.poi('groom', -1.3, -4.6, 0); m.poi('groom', 5.0, -4.2, 90); m.poi('groom', -0.2, 5.4, 180); m.poi('groom', 4.8, 2.4, -90, DECK);
m.poi('groom', -7.6, -1.0, 45);
m.poi('look', 8.6, -2.6, 90); m.poi('look', 5.2, -6.0, 180); m.poi('look', -2.4, 5.7, 0); m.poi('look', -3.3, -6.3, 180);
m.poi('look', 9.3, 2.9, 90, DECK); m.poi('look', 4.6, -1.4, 90);
m.poi('perch', -7.08, -6.94, 0, 1.4); m.poi('perch', 9.6, -2.6, -90, 0.46); m.poi('perch', -7.2, 7.24, 180, 1.85);
m.poi('perch', -9.75, -6.21, 90, 1.32); m.poi('perch', 0.4, 3.0, 0, 0.38); m.poi('perch', -3, -0.96, 0, 0.8);

m.spawn([-8.3, -1.0], [-1.0, -5.8], [2.8, -5.4], [5.6, -5.2], [2.2, -1.9], [4.9, 3.4, DECK], [8.9, 2.4, DECK],
  [-0.4, 0.8], [-4.4, 1.2], [-7.4, 1.6], [-4.0, 6.0], [-7.4, 6.4], [2.9, 4.0], [-7.6, -4.9]);

export const LIVING_ROOM = m.build({
  id: 'living_room', name: { zh: '溫馨家庭客廳', en: 'Cozy Living Room' },
  description: '午後陽光灑進客廳，沙發、餐桌與紙箱都是貓咪的遊樂場。',
  bounds: { minX: -10, maxX: 10, minZ: -7.5, maxZ: 7.5, height: 3.6 },
  humanSpawn: { x: -1.3, y: 0, z: 5.2 }, npcCount: 12,
});
