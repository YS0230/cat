import { CATCH, PAWS, PEACE, SCORE, TRANSFORM } from '@shared/constants/index.ts';
import type { BotDifficulty, CatSkinId, DetectSkillId, MapId, MimicAction, RoleWish, SkillId } from '@shared/types/index.ts';
import type { IconName } from './components/Icon.tsx';

/** Case-file remark for each suspect, describing its signature idle. */
export const CAT_FILE: Record<CatSkinId, { note: string; habit: string }> = {
  orange: { note: '聲稱自己還沒吃晚餐。這是他今天第四次這麼說。', habit: '聞到食物就舔嘴，肚子跟著抖' },
  white: { note: '拒絕回答任何問題，並把頭轉了過去。', habit: '抬高下巴，閉眼不理人' },
  black: { note: '案發當時沒人看見他，這正是可疑之處。', habit: '壓低身體，左右掃視' },
  calico: { note: '對偵訊燈非常感興趣，已經拍倒兩次。', habit: '歪頭盯著新奇的東西' },
  tabby: { note: '堅稱花瓶是自己跳下去的。', habit: '扭屁股，準備撲向空氣' },
  ragdoll: { note: '偵訊到一半睡著，案情陷入膠著。', habit: '打一個差點翻倒的大哈欠' },
  british: { note: '表情從頭到尾沒有變過。', habit: '穩穩坐下，再慢慢眨一次眼' },
  tuxedo: { note: '穿得最正式，前科也最多。', habit: '確認沒有目擊者，再伸出一掌' },
  siamese: { note: '替自己辯護了四十分鐘，邏輯完美。', habit: '伸長身體，發表長篇大論' },
  persian: { note: '要求換一張更軟的椅子才肯開口。', habit: '蓬起毛，嘆口氣表示不滿' },
  cow: { note: '自稱是一頭牛，但叫聲對不上。', habit: '吐著舌頭搖屁股，眼睛各看各的' },
  gray: { note: '沒有人記得他長什麼樣子。', habit: '定住、瞄一眼，再把自己縮小' },
};

export const MIMICS: readonly { action: Exclude<MimicAction, 'none'>; name: string; icon: IconName }[] = [
  { action: 'sit', name: '坐下', icon: 'sit' }, { action: 'sleep', name: '睡覺', icon: 'sleep' }, { action: 'groom', name: '舔毛', icon: 'groom' },
  { action: 'eat', name: '吃東西', icon: 'eat' }, { action: 'play', name: '玩耍', icon: 'play' },
];

export const MAP_SHORT: Record<MapId, string> = { living_room: '家庭客廳', cat_cafe: '貓咪咖啡廳', pet_store: '寵物用品店' };

export const DIFFICULTY: Record<BotDifficulty, { name: string; note: string }> = {
  easy: { name: '簡單', note: '動作慢，常常看錯' }, normal: { name: '普通', note: '會起疑，也會看走眼' }, hard: { name: '困難', note: '動作快，很少看錯' },
};
export const ROLE_WISH: Record<RoleWish, string> = { random: '隨機', cat: '貓咪', human: '人類' };

/** What a skill has to be close to. */
export const NEEDS: Partial<Record<SkillId, string>> = {
  steal_food: '食物旁', break_vase: '花瓶、杯子旁', topple_trash: '垃圾桶、貨架旁', scratch_sofa: '沙發旁', climb_table: '桌子旁',
  open_cabinet: '櫃子、電器旁', poke_item: '小物品旁', hide_box: '紙箱旁',
};

/** E prompt verb: what pressing E does here. */
export const CAT_VERB: Partial<Record<SkillId, string>> = {
  steal_food: '偷吃', break_vase: '打翻', topple_trash: '推倒', scratch_sofa: '抓', climb_table: '跳上', open_cabinet: '亂動', poke_item: '撥掉', hide_box: '躲進',
};
export const DETECT_SHORT: Record<DetectSkillId, string> = { sound_trace: '聽聲音', inspect_objects: '找異常', focus: '專注', food_check: '查食物', area_scan: '掃描' };

export const TIPS: readonly string[] = [
  '普通的貓不會一直跑。走路、停下、舔毛，才像在過日子。',
  '搗蛋完別急著逃。坐下來，裝作什麼都沒發生。',
  '喵一聲，附近的 NPC 貓也會跟著叫，人類很難分辨是誰。',
  '人類抓錯貓會手忙腳亂一陣子，那是搗蛋的好時機。',
  '按 F 會變成離你最近那隻貓的樣子。旁邊有長得一樣的貓，人類就難分辨了。',
  '打翻花瓶、偷吃、推倒垃圾桶會弄髒腳掌，走過的地方會留下腳印。變身可以洗乾淨。',
  '完成任務後，走過的地方會一直留下腳印。按 F 變身才會停。',
  '別的貓踩過剛弄髒的地方，也會留下腳印。腳印是線索，不是證據。',
  '抓沙發、跳桌子、開櫃子不會弄髒腳掌。',
  '被抓到不會出局。換個地方、換個樣子，再來一次。',
  '躲進紙箱最多二十秒，人類也知道貓喜歡紙箱。',
  '被人類看著搗蛋，分數只有一半。等他轉身再動手。',
  '大家都乖乖躲著，人類就會因為家裡平靜而一直加分。總得有貓出手。',
  '最後一分鐘所有分數加倍，落後也能翻盤。',
  '人類按住右鍵可以拉近鏡頭，看清楚貓在做什麼。',
  '不知道任務要去哪裡？跟著腳邊的箭頭走。',
];

export const HELP = {
  cat: {
    goal: '混進 NPC 貓群，邊裝普通邊搗蛋。分數越高越好，被抓到會重生，不會出局。',
    keys: [
      ['W A S D', '移動'], ['滑鼠', '轉動視角'], ['Shift', '奔跑，會消耗體力'], ['空白鍵', '跳躍'], ['C', '壓低身體潛行'], ['Q', '做任務或搗蛋，不用自己選'], ['E', '對附近的東西搗蛋、進出紙箱'],
      ['R', '開啟技能選單'], ['F', `變成最近那隻貓的樣子，冷卻 ${TRANSFORM.COOLDOWN_MS / 1000} 秒`], ['1 – 5', '擺出普通貓的姿勢'], ['Tab', '查看計分板'], ['Esc', '暫停選單'],
    ],
    scores: [['偷吃食物', SCORE.STEAL_FOOD], ['弄壞東西', SCORE.BREAK_OBJECT], ['騙過人類', SCORE.DECEIVE], ['成功逃脫', SCORE.ESCAPE], ['完成任務', SCORE.CAT_TASK], ['全程沒被抓', SCORE.SURVIVE]],
    warning: `弄出一地髒亂後，腳掌會留下腳印約 ${PAWS.DIRTY_MS / 1000} 秒；完成任務後會一直留下，直到變身。`,
  },
  human: {
    goal: '專心找出由玩家控制的貓，抓住他們。看行為、跟腳印，不要只看外表，他們隨時能換一身毛。',
    keys: [
      ['W A S D', '移動'], ['滑鼠', '轉動視角'], ['Q', '抓捕眼前鎖定的貓'], ['按住右鍵', '拉近觀察'], ['Shift', '奔跑，會消耗體力'],
      ['E', '搜查紙箱'], ['Tab', '查看計分板'], ['Esc', '暫停選單'],
    ],
    scores: [['抓到玩家貓', SCORE.CATCH], [`${PEACE.MS / 1000} 秒沒有貓搗蛋`, PEACE.SCORE]],
    warning: `抓到 NPC 貓會被纏住 ${CATCH.NPC_STUN_MS / 1000} 秒。普通貓踩過髒亂也會留下腳印，看準了再出手。`,
  },
} as const;
