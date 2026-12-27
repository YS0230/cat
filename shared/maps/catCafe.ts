import { MapBuilder } from './mapBuilder.ts';

/** 22 x 16 m. Bar north-west with a staff aisle loop, raised lounge north-east, central cat tower, street windows south. */
const m = new MapBuilder();
const DECK = 0.28;

// --- raised lounge
m.place('platform', 7.9, -4.9, { variant: '6.2x6.2x0.28', id: 'lounge' });
m.place('step', 4.6, -5.6, { variant: '0.4x2.2x0.14', id: 'lounge_step_w' });
m.place('ramp', 9.9, -1.15, { variant: '1.2x1.3x0.28', rot: 180, id: 'lounge_ramp' });
m.place('step', 6.6, -1.6, { variant: '2.2x0.4x0.14', id: 'lounge_step_s' });
m.place('rug', 8.1, -4.9, { y: DECK, variant: 'lounge', id: 'rug_lounge' });
m.use('sofa', '粉紅絲絨沙發', 'sofa', 8.1, -7.3, { y: DECK, variant: 'velvet', id: 'velvet_sofa', radius: 1.9 });
m.use('table', '大理石茶几', 'coffee_table', 8.1, -5.4, { y: DECK, variant: 'marble', id: 'marble_table', radius: 1.6 });
m.use('dessert', '馬卡龍塔', 'food_plate', 8.4, -5.4, { y: DECK + 0.42, variant: 'macaron', id: 'macaron' });
m.place('armchair', 10.1, -4.6, { y: DECK, rot: -80, variant: 'velvet', id: 'lounge_chair' });
m.place('cat_tree', 5.6, -7.1, { y: DECK, id: 'lounge_tree' });
m.place('plant', 10.4, -7.4, { y: DECK, variant: 'palm', id: 'plant_lounge' });
m.place('floor_lamp', 6.35, -7.5, { y: DECK, variant: 'arc', id: 'lounge_lamp' });

// --- bar: counter line with a 1.7 m staff aisle behind, open at both ends
m.use('cabinet', '吧檯抽屜', 'counter', -6.6, -5.1, { variant: '3.2', id: 'counter_1', radius: 2.0 });
m.place('counter', -3.4, -5.1, { variant: '3.2', id: 'counter_2' });
m.use('dessert', '甜點櫃', 'dessert_case', -0.95, -5.1, { id: 'dessert_case', radius: 1.7 });
m.use('coffee_machine', '義式咖啡機', 'coffee_machine', -6.7, -5.2, { y: 1.0, id: 'espresso', radius: 1.8 });
m.use('dessert', '草莓蛋糕', 'food_plate', -4.3, -5.05, { y: 1.0, variant: 'cake', id: 'cake', radius: 1.7 });
m.use('item', '小費罐', 'item', -3.3, -4.95, { y: 1.0, variant: 'tipjar', id: 'tip_jar', radius: 1.7 });
m.place('back_bar', -7.2, -7.7, { id: 'back_bar_1' });
m.use('cabinet', '咖啡豆櫃', 'back_bar', -4.8, -7.7, { id: 'back_bar_2', radius: 1.6 });
m.place('fridge', -3.1, -7.6, { variant: 'retro', id: 'cafe_fridge' });
m.use('trash', '吧檯垃圾桶', 'trash', -9.0, -7.5, { variant: 'pedal', id: 'bar_trash' });
m.place('wall_shelf', -0.7, -7.8, { y: 0.8, variant: '1.4', id: 'walk_n1' });
m.place('wall_shelf', 0.9, -7.8, { y: 1.35, variant: '1.4', id: 'walk_n2' });
m.place('wall_shelf', 2.6, -7.8, { y: 1.9, variant: '1.6', id: 'walk_n3' });
m.use('vase', '乾燥花瓶', 'vase', 1.3, -7.8, { y: 1.35, variant: 'gold', id: 'vase_walk', radius: 1.8 });

// --- west banquette
m.use('sofa', '長沙發座', 'banquette', -10.62, 1.4, { rot: 90, variant: '5.2', id: 'banquette', radius: 2.0 });
m.use('table', '雙人桌', 'round_table', -9.4, 0.1, { id: 'table_w1', radius: 1.5 });
m.place('round_table', -9.4, 2.8, { id: 'table_w2' });
m.use('cup', '拿鐵', 'cup', -9.35, 2.75, { y: 0.74, variant: 'latte', id: 'latte_w', radius: 1.5 });
m.place('chair', -8.3, 0.1, { rot: -90, variant: 'bistro' });
m.place('chair', -8.3, 2.85, { rot: -96, variant: 'bistro' });
m.place('wall_shelf', -10.8, -3.3, { y: 0.9, rot: 90, variant: '1.4', id: 'walk_w1' });
m.place('wall_shelf', -10.8, -1.6, { y: 1.6, rot: 90, variant: '1.6', id: 'walk_w2' });

// --- floor tables
m.use('table', '圓桌', 'round_table', -4.6, -0.6, { id: 'table_m1', radius: 1.5 });
m.place('chair', -5.6, -0.7, { rot: 88, variant: 'bistro' });
m.place('chair', -3.6, -0.5, { rot: -95, variant: 'bistro' });
m.place('round_table', -4.2, 3.4, { id: 'table_m2' });
m.use('vase', '桌上玫瑰', 'vase', -4.2, 3.4, { y: 0.74, variant: 'white', id: 'vase_table', radius: 1.5 });
m.place('chair', -5.2, 3.5, { rot: 92, variant: 'bistro' });
m.place('chair', -3.9, 4.4, { rot: 190, variant: 'bistro' });
m.place('round_table', 6.6, 2.2, { id: 'table_e' });
m.use('cup', '抹茶拿鐵', 'cup', 6.6, 2.2, { y: 0.74, variant: 'matcha', id: 'matcha', radius: 1.5 });
m.place('chair', 5.6, 2.1, { rot: 86, variant: 'bistro' });
m.place('chair', 6.9, 3.2, { rot: 200, variant: 'bistro' });
m.place('chair', 7.5, 1.7, { rot: -60, variant: 'bistro' });

// --- centrepiece and dividers
m.place('rug', 1.2, 0.6, { variant: 'round', id: 'rug_center' });
m.place('cat_tower', 1.2, 0.6, { id: 'cat_tower' });
m.place('planter', -1.6, -2.4, { id: 'planter_1' });
m.place('planter', 3.4, 4.1, { rot: 90, id: 'planter_2' });
m.use('item', '立牌菜單', 'item', -1.6, 1.6, { variant: 'sandwich', id: 'menu_board' });

// --- street side: window bench, entrance, feeding corner
m.use('sofa', '窗邊軟墊', 'bench', -5.6, 7.67, { rot: 180, variant: '4.6', id: 'window_bench', radius: 2.5 });
m.place('side_table', -2.8, 7.3, { id: 'window_table' });
m.use('item', '繪本', 'item', -2.8, 7.3, { y: 0.55, variant: 'books', id: 'picture_books' });
m.place('bench', 1.4, 7.67, { rot: 180, variant: '3.4', id: 'window_bench_2' });
m.use('trash', '門口垃圾桶', 'trash', 5.2, 7.4, { variant: 'pedal', id: 'door_trash' });
m.place('plant', 8.9, 7.4, { variant: 'fig', id: 'plant_door' });
m.place('cube_shelf', 10.75, 5.9, { rot: -90, id: 'cube_shelf' });
m.use('box', '貓咪藤籃', 'box', 9.9, 3.3, { rot: -70, variant: 'basket', id: 'basket' });
m.use('food', '貓咪鮮食碗', 'food_bowl', 10.45, 0.9, { rot: -90, variant: 'can', id: 'bowl_a' });
m.use('food', '貓咪乾糧碗', 'food_bowl', 10.45, 1.75, { rot: -90, variant: 'kibble', id: 'bowl_b' });
m.use('box', '咖啡豆木箱', 'box', -9.9, -5.6, { rot: 80, variant: 'crate', id: 'bean_crate' });
m.use('box', '外送紙箱', 'box', 1.6, 5.5, { rot: -20, variant: 'open', id: 'delivery_box' });
m.place('plant', -10.4, 5.0, { variant: 'monstera', id: 'plant_w' });
m.place('rug', -4.4, 1.45, { variant: 'lounge', id: 'rug_open' });
m.place('bean_bag', -6.3, 0.9, { id: 'bean_bag_1' });
m.place('bean_bag', -2.8, 2.2, { variant: 'pink', id: 'bean_bag_2' });
m.place('cat_bed', -7.0, 3.9, { id: 'bed_1' });
m.place('cat_bed', 3.0, -0.4, { variant: 'teal', id: 'bed_2' });
m.place('bookshelf', -10.79, 6.7, { rot: 90, id: 'bookshelf' });
m.place('round_table', 2.3, -5.2, { id: 'table_n' });
m.place('chair', 1.3, -5.3, { rot: 84, variant: 'bistro' });
m.place('chair', 2.7, -4.2, { rot: 200, variant: 'bistro' });
m.place('cat_tree', 3.75, 7.35, { rot: 180, id: 'window_tree' });
m.place('plinth', 4.1, -1.4, { id: 'plinth' });
m.use('vase', '藝術花瓶', 'vase', 4.1, -1.4, { y: 0.62, variant: 'coral', id: 'vase_plinth', radius: 1.5 });
m.use('auto_toy', '旋轉逗貓機', 'auto_toy', -1.4, 4.4, { id: 'spinner' });
m.place('tunnel', -7.6, 5.5, { rot: 80, id: 'tunnel' });
m.place('scratch_post', 8.7, 5.0, { id: 'scratch_post' });
m.place('toy', 3.0, 2.3, { variant: 'yarn', id: 'toy_yarn' });
m.place('toy', -5.4, 2.0, { variant: 'mouse', id: 'toy_mouse' });

// --- green dividers and low cover, so nobody runs far in plain sight
m.place('trellis', -5.2, -2.9, { id: 'trellis_bar' });
m.place('cushion_stack', -7.9, -3.7, { id: 'cushions_1' });
m.place('carton_stack', -6.0, -5.765, { rot: 180, id: 'bar_cartons' });
m.place('cat_house', -3.8, -5.9, { rot: 90, id: 'bar_house' });
m.place('ottoman', 6.9, -2.7, { y: DECK, id: 'lounge_pouf' });
m.place('cat_house', 8.3, -2.9, { y: DECK, id: 'lounge_house' });
m.place('trellis', 8.3, 0.3, { id: 'trellis_east' });
m.place('low_shelf', 0.4, 3.6, { rot: 90, id: 'magazine_shelf' });
m.place('cat_house', -0.6, 5.9, { id: 'street_house' });

m.poi('food', 9.8, 0.9, 90); m.poi('food', 9.8, 1.75, 90); m.poi('food', -1.0, -4.1, 180); m.poi('food', 8.1, -4.4, 180, DECK);
m.poi('sleep', 7.5, -7.2, 0, DECK + 0.44); m.poi('sleep', -10.5, 0.6, 90, 0.46); m.poi('sleep', -5.2, 7.6, 180, 0.46);
m.poi('sleep', 10.0, -4.6, -80, DECK + 0.44); m.poi('sleep', 3.0, -0.4, 200); m.poi('sleep', -7.0, 3.9, 40); m.poi('sleep', 1.0, 7.6, 180, 0.46);
m.poi('play', -1.4, 3.6, 0); m.poi('play', -0.6, 4.8, -110); m.poi('play', 8.1, 4.8, 80); m.poi('play', 2.7, 2.8, 150); m.poi('play', -5.0, 1.6, 30);
m.poi('groom', -2.0, -3.4, 0); m.poi('groom', 4.9, 0.4, -90); m.poi('groom', -7.0, -1.8, 45); m.poi('groom', 6.0, -3.4, 90, DECK);
m.poi('groom', 0.2, -1.4, 0); m.poi('groom', 8.6, 6.3, 200);
m.poi('look', -3.4, 6.2, 0); m.poi('look', 6.9, 6.8, 0); m.poi('look', -0.5, 6.7, 0); m.poi('look', -6.2, -3.9, 180); m.poi('look', 3.2, -6.6, 180);
m.poi('look', 10.1, -2.8, 90, DECK);
m.poi('perch', 1.62, 0.18, 0, 1.84); m.poi('perch', 5.92, -7.34, 45, DECK + 1.4); m.poi('perch', -10.75, -1.6, 90, 1.6);
m.poi('perch', 2.3, -7.74, 0, 1.9); m.poi('perch', 10.75, 5.41, -90, 0.44); m.poi('perch', -7.0, 7.6, 180, 0.46);

m.spawn([-9.6, -3.4], [-6.0, -6.5], [-1.8, -6.5], [0.6, -3.2], [6.0, -4.6, DECK], [9.4, -2.4, DECK], [4.0, 0.8], [8.6, 3.4],
  [6.6, 5.4], [2.4, 6.4], [-1.9, 6.0], [-6.5, 4.4], [-7.0, -2.6], [-2.4, 0.4]);

export const CAT_CAFE = m.build({
  id: 'cat_cafe', name: { zh: '高級貓咪咖啡廳', en: 'Cat Café' },
  description: '墨綠牆板、黃銅吊燈與滿櫃甜點，優雅的店裡藏著不優雅的貓。',
  bounds: { minX: -11, maxX: 11, minZ: -8, maxZ: 8, height: 3.8 },
  humanSpawn: { x: 6.9, y: 0, z: 6.1 }, npcCount: 14,
});
