import { MapBuilder } from './mapBuilder.ts';

/** 26 x 20 m. Three aisles in the west, two-door storage room north-east, tower podium east, open plaza by the south entrance. */
const m = new MapBuilder();
const DECK = 0.28;

// --- storage room (two doorways, so it is a loop and not a trap)
m.place('partition', 6.9, -4.4, { variant: '2.2x3x0.16', id: 'storage_wall_s1' });
m.place('partition', 11.5, -4.4, { variant: '3x3x0.16', id: 'storage_wall_s2' });
m.place('partition', 5.8, -8.3, { rot: 90, variant: '3.4x3x0.16', id: 'storage_wall_w' });
m.use('shelf', '倉庫層架', 'storage_rack', 8.0, -9.65, { id: 'storage_rack_1', radius: 1.7 });
m.place('storage_rack', 10.2, -9.65, { id: 'storage_rack_2' });
m.use('box', '外出籠', 'box', 12.2, -9.1, { rot: -30, variant: 'carrier', id: 'carrier_storage' });
m.place('carton_stack', 12.6, -7.0, { rot: -90, id: 'cartons_1' });
m.use('box', '進貨紙箱', 'box', 6.7, -6.0, { rot: 12, variant: 'open', id: 'stock_box' });
m.use('feed_bag', '倉庫飼料袋', 'feed_sack', 7.0, -7.4, { rot: 90, variant: 'blue', id: 'feed_storage' });
m.use('cabinet', '工具櫃', 'shoe_cabinet', 11.6, -4.72, { rot: 180, variant: 'locker', id: 'tool_cabinet' });
m.place('litter_stack', 9.4, -7.2, { variant: '2', rot: 6, id: 'litter_storage' });

// --- north wall: litter section, then food section
m.place('wall_rack', -11.4, -9.7, { variant: 'litter', id: 'rack_litter' });
m.place('wall_rack', -9.2, -9.7, { variant: 'litter', id: 'rack_litter_2' });
m.place('wall_rack', -7.0, -9.7, { variant: 'food', id: 'rack_food_1' });
m.use('shelf', '罐頭貨架', 'wall_rack', -4.8, -9.7, { variant: 'cans', id: 'rack_cans', radius: 1.6 });
m.place('wall_rack', -2.6, -9.7, { variant: 'food', id: 'rack_food_2' });
m.use('cabinet', '鮮食冰箱', 'fridge', -0.9, -9.6, { variant: 'cooler', id: 'cooler', radius: 1.5 });
m.place('aquarium', 1.6, -9.7, { id: 'aquarium' });
m.use('item', '魚飼料罐', 'item', 3.0, -9.6, { y: 0.55, variant: 'can', id: 'fish_food' });
m.place('side_table', 3.0, -9.6, { id: 'fish_table' });

// --- aisles
const row = (x: number, z: number, v: string, id: string) => m.place('gondola', x, z, { rot: 90, variant: v, id });
row(-9.2, -5.2, 'litter', 'aisle_1n');
m.use('shelf', '零食貨架', 'gondola', -9.2, -1.4, { rot: 90, variant: 'treats', id: 'aisle_1s', radius: 1.9 });
row(-5.4, -5.2, 'cans', 'aisle_2n'); row(-5.4, -1.4, 'food', 'aisle_2s');
row(-1.6, -5.2, 'toys', 'aisle_3n');
m.use('shelf', '玩具貨架', 'gondola', -1.6, -1.4, { rot: 90, variant: 'toys', id: 'aisle_3s', radius: 1.9 });
m.use('feed_bag', '鮭魚飼料', 'feed_sack', -7.3, -7.2, { variant: 'orange', id: 'feed_salmon' });
m.use('trash', '走道垃圾桶', 'trash', -12.6, -3.3, { variant: 'pedal', id: 'aisle_trash' });
m.place('cart', -7.3, -3.0, { rot: 12, id: 'cart_1' });
m.place('litter_stack', -12.3, -7.3, { rot: 90, variant: '1', id: 'litter_1' });
m.place('litter_stack', -12.3, 0.4, { rot: 90, variant: '2', id: 'litter_2' });
m.place('litter_stack', -12.3, 1.6, { rot: 90, variant: '3', id: 'litter_3' });
m.place('litter_stack', 2.4, -5.0, { variant: '1', rot: 90, id: 'litter_4' });
m.place('litter_stack', 3.25, -5.0, { variant: '2', rot: 90, id: 'litter_5' });
m.place('item', 3.25, -5.1, { y: 0.6, variant: 'scoop', id: 'litter_scoop' });

// --- cat tower podium
m.place('platform', 10.1, 0.6, { variant: '5.4x5.4x0.28', id: 'podium' });
m.place('step', 7.2, 0.6, { variant: '0.4x2.6x0.14', id: 'podium_step' });
m.place('ramp', 11.4, 3.95, { variant: '1.3x1.3x0.28', rot: 180, id: 'podium_ramp' });
m.place('cat_tower', 11.6, -1.0, { y: DECK, id: 'tower_1' });
m.place('cat_tree', 8.6, -1.3, { y: DECK, variant: 'pink', id: 'tower_2' });
m.place('cat_tree', 11.9, 1.9, { y: DECK, rot: -90, variant: 'blue', id: 'tower_3' });
m.use('auto_toy', '自動逗貓棒', 'auto_toy', 9.6, 1.4, { y: DECK, id: 'auto_wand' });
m.use('sofa', '寵物沙發展示品', 'armchair', 8.3, 2.5, { y: DECK, rot: 150, variant: 'pet', id: 'pet_sofa', radius: 1.6 });

// --- plaza by the entrance
m.use('table', '特價展示桌', 'display_table', 2.4, 0.4, { id: 'promo_table', radius: 1.8 });
m.use('vase', '貓臉陶罐', 'vase', 2.75, 0.55, { y: 0.6, variant: 'white', id: 'vase_promo', radius: 1.6 });
m.use('item', '罐頭金字塔', 'item', 2.0, 0.3, { y: 0.6, variant: 'cans', id: 'can_pyramid', radius: 1.6 });
m.use('toy_bin', '毛球特賣籃', 'toy_bin', -1.8, 3.2, { id: 'toy_bin_1' });
m.use('toy_bin', '玩具老鼠籃', 'toy_bin', 5.3, 2.6, { variant: 'mice', id: 'toy_bin_2' });
m.place('feed_pile', -4.6, 3.6, { rot: 8, id: 'feed_pile_1' });
m.place('feed_pile', -5.6, 3.5, { rot: 95, id: 'feed_pile_2', variant: 'high' });
m.use('feed_bag', '特級雞肉飼料', 'feed_sack', -4.7, 4.5, { rot: -8, variant: 'green', id: 'feed_chicken' });
m.use('food', '試吃碗', 'food_bowl', 0.5, 5.4, { variant: 'kibble', id: 'sample_a' });
m.place('food_bowl', 1.4, 5.4, { variant: 'can', id: 'sample_b' });
m.place('rug', 0.95, 5.5, { variant: 'mat', id: 'sample_mat' });
m.use('auto_toy', '電動老鼠', 'auto_toy', 4.4, 6.1, { variant: 'mouse', id: 'auto_mouse' });
m.use('box', '木製展示箱', 'box', -2.2, 6.4, { rot: 18, variant: 'crate', id: 'plaza_crate' });
m.place('tunnel', 6.9, 5.3, { rot: 35, id: 'tunnel' });

m.place('rug', 4.9, -2.3, { variant: 'study', id: 'rug_beds' });
m.place('teepee', 5.0, -3.0, { rot: 8, variant: 'store', id: 'teepee' });
m.place('cat_bed', 4.0, -1.7, { id: 'bed_1' });
m.place('cat_bed', 5.0, -1.6, { variant: 'teal', id: 'bed_2' });
m.place('cat_bed', 5.9, -1.8, { variant: 'pink', id: 'bed_3' });
m.place('wall_rack', -12.73, -5.05, { rot: 90, variant: 'food', id: 'rack_west' });
m.place('display_table', 4.3, -7.0, { rot: 90, id: 'new_table' });
m.place('bean_bag', 8.2, 6.2, { id: 'bean_bag' });
m.place('feed_pile', -0.2, -7.6, { id: 'feed_pile_3' });

// --- checkout
m.use('table', '結帳櫃台', 'checkout', -8.2, 6.1, { rot: 90, id: 'checkout_1', radius: 1.8 });
m.place('checkout', -10.7, 6.1, { rot: 90, id: 'checkout_2', variant: 'b' });
m.use('food', '收銀台肉泥條', 'food_plate', -8.15, 5.4, { y: 0.9, variant: 'treats', id: 'treat_jar', radius: 1.6 });
m.place('item', -10.7, 5.6, { y: 0.9, rot: 90, variant: 'lucky', id: 'lucky_cat' });
m.place('cube_shelf', -12.75, 4.6, { rot: 90, id: 'impulse_shelf' });
m.place('plant', -12.4, 9.3, { variant: 'fig', id: 'plant_sw' });
m.place('cart', -5.5, 8.9, { rot: 90, id: 'cart_2' });
m.place('cart', -4.9, 8.9, { rot: 90, id: 'cart_3' });

// --- lounge corner
m.place('rug', 10.2, 7.6, { variant: 'lounge', id: 'rug_lounge' });
m.use('sofa', '休息區長椅', 'bench', 10.2, 9.67, { rot: 180, variant: '3.6', id: 'rest_bench', radius: 2.2 });
m.place('coffee_table', 10.2, 7.9, { id: 'rest_table' });
m.use('vase', '休息區花瓶', 'vase', 10.5, 7.9, { y: 0.42, variant: 'coral', id: 'vase_rest' });
m.use('box', '航空籠', 'box', 12.3, 7.0, { rot: -80, variant: 'carrier', id: 'carrier_lounge' });
m.place('plant', 7.7, 9.4, { variant: 'palm', id: 'plant_se' });
m.place('scratch_post', 7.4, 7.6, { id: 'scratch_post' });

// --- displays that cut the plaza, the checkout front and the long north aisle into short sprints
m.place('gondola', 3.0, 4.2, { variant: 'treats', id: 'plaza_gondola' });
m.place('cat_house', 2.3, 7.0, { rot: 90, variant: 'store', id: 'house_1' });
m.place('carton_stack', 4.0, 8.1, { id: 'plaza_cartons' });
m.place('planter', -0.5, 6.9, { rot: 90, id: 'plaza_planter' });
m.place('spinner_rack', -1.9, 8.7, { id: 'spinner_door' });
m.place('spinner_rack', -9.6, 2.2, { id: 'spinner_west' });
m.place('display_table', -7.9, 3.65, { id: 'member_table' });
m.place('cat_house', -5.0, 1.7, { rot: 90, variant: 'store', id: 'house_2' });
m.place('spinner_rack', -9.3, -8.1, { id: 'spinner_litter' });
m.place('spinner_rack', -2.0, -7.9, { id: 'spinner_food' });
m.place('litter_stack', -5.4, -7.9, { variant: '2', id: 'litter_6' });
m.place('spinner_rack', 0.9, -3.4, { id: 'spinner_mid' });
m.place('cat_house', 0.9, -5.9, { variant: 'store', id: 'house_3' });
m.place('foam_blocks', 9.95, 5.5, { id: 'foam_blocks' });

m.poi('food', 0.5, 4.8, 0); m.poi('food', 1.4, 4.8, 0); m.poi('food', -4.8, -8.9, 180); m.poi('food', -4.0, 4.6, -80);
m.poi('sleep', 8.35, 2.42, 150, DECK + 0.44); m.poi('sleep', 9.6, 9.6, 180, 0.46); m.poi('sleep', -12.3, 1.6, 90, 0.9);
m.poi('sleep', 8.4, -5.6, 0); m.poi('sleep', 5.0, -1.6, -60); m.poi('sleep', -4.6, 3.6, 0, 0.36); m.poi('sleep', 5.0, 8.6, 200);
m.poi('play', 9.6, 0.6, 0, DECK); m.poi('play', 5.0, 5.6, -50); m.poi('play', -1.0, 3.9, -130); m.poi('play', 4.5, 2.6, 90);
m.poi('play', 7.4, 6.9, 0); m.poi('play', -0.4, -3.2, -90); m.poi('play', 6.0, 4.0, 40);
m.poi('groom', -7.3, 0.2, 0); m.poi('groom', -3.5, -7.4, 90); m.poi('groom', 3.0, -7.2, -90); m.poi('groom', 10.6, -6.0, 200);
m.poi('groom', -0.2, 8.4, 180); m.poi('groom', 8.0, 0.4, -90, DECK); m.poi('groom', -9.4, 3.3, 180);
m.poi('look', 1.6, -8.7, 180); m.poi('look', -3.5, -3.3, -90); m.poi('look', 2.6, 8.9, 0); m.poi('look', -7.0, 7.4, 90);
m.poi('look', -11.4, -8.5, 180); m.poi('look', 3.6, 1.6, 200);
m.poi('perch', 12.02, -1.42, 0, DECK + 1.84); m.poi('perch', 8.92, -1.54, 0, DECK + 1.4); m.poi('perch', -12.75, 5.09, 90, 0.44);
m.poi('perch', 3.25, -4.8, 0, 0.6); m.poi('perch', 12.6, -7.32, -90, 0.55); m.poi('perch', -10.7, 6.7, 90, 0.9);

m.spawn([-11.0, -7.6], [-7.3, -5.4], [-3.5, -5.6], [1.6, -7.0], [4.4, -8.6], [8.6, -5.8], [10.8, -6.6], [6.3, 0.2], [9.2, 0.2, DECK],
  [6.2, 8.0], [11.9, 4.9], [-3.4, 0.4], [-7.2, 2.4], [-11.0, 2.6], [-9.4, 8.8], [0.0, 1.6]);

export const PET_STORE = m.build({
  id: 'pet_store', name: { zh: '大型寵物用品商店', en: 'Pet Megastore' },
  description: '三條貨架走道、貓跳台展區與後場倉庫，全店商品都想試玩一遍。',
  bounds: { minX: -13, maxX: 13, minZ: -10, maxZ: 10, height: 4.2 },
  humanSpawn: { x: 0.6, y: 0, z: 8.4 }, npcCount: 16,
});
