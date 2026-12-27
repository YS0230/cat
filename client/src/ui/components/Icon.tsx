import type { DetectSkillId, SkillId } from '@shared/types/index.ts';

/** Original icon set on a 24 px grid: round 2.2 px strokes with solid accents (class "f"). */
const D = {
  steal_food: <><path d="M3 12q5-7 11-4l5-3-1 7 1 7-5-3Q8 19 3 12Z" /><circle className="f" cx="8" cy="11" r="1.3" /></>,
  break_vase: <><path d="M9 3h6M10 3v4q-5 3-4 8 1 6 6 6t6-6q1-5-4-8V3" /><path d="m8 13 3 2 2-3 3 3" /></>,
  topple_trash: <><path d="m4 11 11-6 5 10-11 5Z" /><path d="m13 3 5 10M3 20h4M9 12l3 5" /></>,
  scratch_sofa: <><path d="M6 3q1 9-2 17M12 3q1 9-2 18M18 3q1 9-2 17" /></>,
  climb_table: <><path d="M3 14h18M6 14v7M18 14v7" /><path className="f" d="M8 11V5l2.5 2h3L16 5v6Z" /></>,
  open_cabinet: <><path d="M5 3h14v18H5ZM12 3v18" /><circle className="f" cx="9.4" cy="12" r="1.3" /><circle className="f" cx="14.6" cy="12" r="1.3" /></>,
  poke_item: <><path className="f" d="M12 12c3.5 0 6 3 6 5.600 0 2-1.500 3-3 3-1.200 0-2-.6-3-.6s-1.800.6-3 .6c-1.500 0-3-1-3-3C6 15 8.500 12 12 12Z" /><circle className="f" cx="5" cy="11" r="2" /><circle className="f" cx="9.300" cy="6.500" r="2.200" /><circle className="f" cx="14.700" cy="6.500" r="2.200" /><circle className="f" cx="19" cy="11" r="2" /></>,
  meow: <><path d="M3 10v4l4 .5L13 19V5L7 9.500Z" /><path d="M16.500 9q2 3 0 6M19.500 6q4 6 0 12" /></>,
  fake_sleep: <><path d="M4 7h7l-7 9h7" /><path d="M14 4h6l-6 7h6" /></>,
  dash: <><path d="m13 3-8 11h6l-1 7 9-12h-7Z" /></>,
  hide_box: <><path d="M4 10h16v10H4Z" /><path d="m4 10 3-5h10l3 5" /><path className="f" d="M8.500 17v-4l1.700 1.300h3.600L15.500 13v4Z" /></>,
  act_npc: <><path d="M4 4q8 3 16 0 1 12-8 17Q3 16 4 4Z" /><path d="M8 10q1.500-1.500 3 0M13 10q1.500-1.500 3 0M9 14.500q3 2.500 6 0" /></>,
  sound_trace: <><path d="M7 9a5.500 5.500 0 0 1 11 0c0 4-3.500 4.500-4 8-.3 2.500-1.500 4-3.500 4S7 19.500 7 18" /><path d="M10 10a2.500 2.500 0 0 1 5 0c0 1.500-2 2-2 3.500" /></>,
  inspect_objects: <><circle cx="10" cy="10" r="6.500" /><path d="m15 15 6 6M10 7v3.500M10 13v.01" /></>,
  focus: <><path d="M2 12q10-13 20 0-10 13-20 0Z" /><circle className="f" cx="12" cy="12" r="3.200" /></>,
  food_check: <><path d="M3 12h18q-1 8-9 8t-9-8Z" /><path d="M8 8q-1.500-2 0-4M12 8q-1.500-2 0-4M16 8q-1.500-2 0-4" /></>,
  area_scan: <><circle cx="12" cy="12" r="9" /><path d="M12 12 18 6" /><circle cx="12" cy="12" r="4.200" /><circle className="f" cx="8" cy="15" r="1.400" /></>,
  transform: <><path d="M4 11a8 8 0 0 1 14-4.500M20 13a8 8 0 0 1-14 4.500" /><path d="M18.500 2.500v4.500H14M5.500 21.500V17H10" /></>,
  catch: <><circle cx="9.500" cy="9" r="6" /><path d="M4 11.500q1 8 5.500 8.500 4.500-.5 5.500-8.500M14 13l7 8M5 7.500h9M9.500 3v17" /></>,
  suspect: <><circle cx="12" cy="10" r="8" /><path d="M9.500 8a2.500 2.500 0 1 1 3.800 2.200Q12 11 12 12M12 14.500v.01M9 17l3 5 3-5" /></>,
  goal: <><path d="M6 21V4" /><path className="f" d="m6 4 13 4.500L6 13Z" /></>,
  paw: <><path className="f" d="M12 12c3.500 0 6 3 6 5.600 0 2-1.500 3-3 3-1.200 0-2-.6-3-.6s-1.800.6-3 .6c-1.500 0-3-1-3-3C6 15 8.500 12 12 12Z" /><circle className="f" cx="5" cy="11" r="2" /><circle className="f" cx="9.300" cy="6.500" r="2.200" /><circle className="f" cx="14.700" cy="6.500" r="2.200" /><circle className="f" cx="19" cy="11" r="2" /></>,
  crouch: <><path d="M3 18h18M5 14q3-5 9-4l4-3 1 5-3 3" /></>,
  sit: <><path d="M8 4 9 8h5l1-4 1 6q4 5 1 10H8q-3-5 0-9Z" /><path d="M17 18q4 0 4-4" /></>,
  sleep: <><path d="M4 17q0-7 8-7t8 7q0 2-2 2H6q-2 0-2-2Z" /><path d="m5 12-.5-3.500L8 10.500" /><path d="M14 3h4l-4 4h4" /></>,
  groom: <><path d="M7 3h10v6a5 5 0 0 1-10 0Z" /><path d="M12 14v7M9 21h6M10 6.500h4" /></>,
  eat: <><path d="M3 13h18l-2 7H5Z" /><path className="f" d="M7 10a5 5 0 0 1 10 0Z" /></>,
  play: <><circle cx="12" cy="12" r="8" /><path d="M5 9q7 0 11 10M9 4.500q8 3 10.500 10M4.500 14q5-1 7 5.500" /></>,
  crown: <path className="f" d="M3 7l5 4 4-7 4 7 5-4-2 12H5Z" />,
  copy: <><path d="M8 8h12v12H8Z" /><path d="M5 15H4V4h11v1" /></>,
  link: <><path d="M10 14a4 4 0 0 0 6 0l3-3a4.200 4.200 0 0 0-6-6l-1 1" /><path d="M14 10a4 4 0 0 0-6 0l-3 3a4.200 4.200 0 0 0 6 6l1-1" /></>,
  check: <path d="m4 13 5 5L20 6" />,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  plus: <path d="M12 4v16M4 12h16" />,
  bot: <><path d="M5 9h14v11H5ZM12 9V5" /><circle className="f" cx="12" cy="4" r="1.500" /><circle className="f" cx="9.200" cy="13.500" r="1.400" /><circle className="f" cx="14.800" cy="13.500" r="1.400" /><path d="M9.500 17h5" /></>,
  back: <path d="M20 12H5M11 5l-7 7 7 7" />,
  next: <path d="m9 5 7 7-7 7" />,
  gear: <><circle cx="12" cy="12" r="3.200" /><path d="M12 2.500v3.300M12 18.200v3.300M2.500 12h3.300M18.200 12h3.300M5.300 5.300l2.300 2.300M16.400 16.400l2.300 2.300M18.700 5.300l-2.300 2.300M7.600 16.400l-2.300 2.300" /></>,
  help: <><path d="M8 8.500a4 4 0 1 1 5.500 3.700Q12 13 12 15" /><circle className="f" cx="12" cy="19.500" r="1.400" /></>,
  door: <><path d="M13 4H5v16h8M10 12h11M17 8l4 4-4 4" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3q-8 9 0 18 8-9 0-18" /></>,
  lock: <><path d="M5 11h14v10H5Z" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  plug: <><path d="M8 3v5M16 3v5M5 8h14v3a7 7 0 0 1-14 0ZM12 18v3" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.500 2" /></>,
  shield: <path d="M12 3l8 3q0 11-8 15Q4 17 4 6Z" />,
  mouse: <><path d="M6 10a6 6 0 0 1 12 0v5a6 6 0 0 1-12 0Z" /><path d="M12 4v6M6 10.500h12" /></>,
  list: <path d="M4 6h16M4 12h16M4 18h10" />,
  run: <path d="M3 9h7M2 14h6M14 6l6 6-6 6" />,
} as const;

export type IconName = keyof typeof D | SkillId | DetectSkillId;

export const Icon = ({ name, className = '' }: { name: IconName; className?: string }) => (
  <svg className={`icon ${className}`} viewBox="0 0 24 24" aria-hidden="true">{D[name]}</svg>
);
