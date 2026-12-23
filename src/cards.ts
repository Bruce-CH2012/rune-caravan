import {
  AttackRange,
  AttackType,
  BoardSide,
  CardDef,
  CardIconKey,
  FacingDirection,
  UnitAttribute,
  VehicleDef,
  VehicleId,
} from './types';

export const ATTACK_TYPE_LABEL: Record<AttackType, string> = {
  melee: '近接',
  ranged: '射撃',
  aoe: '範囲',
};

export const ATTACK_TYPE_ICON: Record<AttackType, string> = {
  melee: '⚔',
  ranged: '➤',
  aoe: '✦',
};

export const ATTACK_RANGE_LABEL: Record<AttackRange, string> = {
  front: '正面',
  line: '直線',
  around: '周囲',
};

export const ATTRIBUTE_LABEL: Record<UnitAttribute, string> = {
  ground: '地上',
  air: '空中',
};

export const ATTRIBUTE_ICON: Record<UnitAttribute, string> = {
  ground: '▲',
  air: '✧',
};

export const FACING_LABEL: Record<FacingDirection, string> = {
  north: '北面',
  east: '東面',
  south: '南面',
  west: '西面',
};

export const FACING_SHORT_LABEL: Record<FacingDirection, string> = {
  north: '北',
  east: '東',
  south: '南',
  west: '西',
};

export const FACING_SUBLABEL: Record<FacingDirection, string> = {
  north: '上段3マス',
  east: '右列3マス',
  south: '下段3マス',
  west: '左列3マス',
};

export const FACING_CELLS: Record<FacingDirection, [number, number, number]> = {
  north: [0, 1, 2],
  east: [2, 5, 8],
  south: [6, 7, 8],
  west: [0, 3, 6],
};

export const INITIAL_BASE_DECK_SIZE = 12;
export const DRAFT_PICK_COUNT = 3;
export const INITIAL_TOTAL_DECK_SIZE = INITIAL_BASE_DECK_SIZE + DRAFT_PICK_COUNT;

export function getBoardRotationDeg(
  side: BoardSide,
  facing: FacingDirection | null,
  verticalLayout = false
): number {
  if (!facing) return 0;
  if (verticalLayout) {
    // Portrait stacked layout: Enemy on top (chosen face -> bottom/south edge),
    // Player on bottom (chosen face -> top/north edge).
    if (side === 'player') {
      switch (facing) {
        case 'north':
          return 0;
        case 'west':
          return 90;
        case 'east':
          return -90;
        case 'south':
          return 180;
      }
    } else {
      switch (facing) {
        case 'south':
          return 0;
        case 'east':
          return 90;
        case 'west':
          return -90;
        case 'north':
          return 180;
      }
    }
  }

  if (side === 'player') {
    switch (facing) {
      case 'east':
        return 0;
      case 'north':
        return 90;
      case 'south':
        return -90;
      case 'west':
        return 180;
    }
  } else {
    switch (facing) {
      case 'west':
        return 0;
      case 'north':
        return -90;
      case 'south':
        return 90;
      case 'east':
        return -180;
    }
  }
}

export function getOrderedFaceCells(
  side: BoardSide,
  facing: FacingDirection
): [number, number, number] {
  if (side === 'player') {
    switch (facing) {
      case 'east':
        return [2, 5, 8];
      case 'north':
        return [0, 1, 2];
      case 'south':
        return [8, 7, 6];
      case 'west':
        return [6, 3, 0];
    }
  } else {
    switch (facing) {
      case 'west':
        return [0, 3, 6];
      case 'north':
        return [2, 1, 0];
      case 'south':
        return [6, 7, 8];
      case 'east':
        return [8, 5, 2];
    }
  }
}

export function getOpposingFaceCell(
  attackerSide: BoardSide,
  cellIndex: number,
  attackerFacing: FacingDirection,
  defenderFacing: FacingDirection
): number {
  const defenderSide: BoardSide = attackerSide === 'player' ? 'enemy' : 'player';
  const attackerOrdered = getOrderedFaceCells(attackerSide, attackerFacing);
  const defenderOrdered = getOrderedFaceCells(defenderSide, defenderFacing);
  const slotIdx = attackerOrdered.indexOf(cellIndex);
  if (slotIdx === -1) return defenderOrdered[1];
  return defenderOrdered[slotIdx];
}

export function getForwardLineCells(
  attackerSide: BoardSide,
  cellIndex: number,
  attackerFacing: FacingDirection,
  defenderFacing: FacingDirection
): [number, number, number] {
  const startCell = getOpposingFaceCell(attackerSide, cellIndex, attackerFacing, defenderFacing);
  let step = 0;
  switch (defenderFacing) {
    case 'north':
      step = 3;
      break;
    case 'south':
      step = -3;
      break;
    case 'west':
      step = 1;
      break;
    case 'east':
      step = -1;
      break;
  }
  return [startCell, startCell + step, startCell + step * 2];
}

export interface TraitBadgeInfo {
  text: string;
  tipKey: string;
  cssClass?: string;
}

export function getCardTraitBadges(c: CardDef): TraitBadgeInfo[] {
  const list: TraitBadgeInfo[] = [];
  if (c.firstStrike) {
    list.push({ text: '⚡先制', tipKey: 'first_strike', cssClass: 'pill-first-strike' });
  }
  if (c.armor && c.armor > 0) {
    list.push({ text: `🛡重装-${c.armor}`, tipKey: 'heavy_armor', cssClass: 'pill-armor' });
  }
  if (c.pierce) {
    list.push({ text: '➶貫通', tipKey: 'pierce', cssClass: 'pill-pierce' });
  }
  if (c.antiAirBonus && c.antiAirBonus > 2) {
    list.push({ text: `◎対空+${c.antiAirBonus}`, tipKey: 'anti_air', cssClass: 'pill-trait' });
  } else if (c.antiAirBonus && c.antiAirBonus > 0 && c.attackType !== 'ranged') {
    list.push({ text: `◎対空+${c.antiAirBonus}`, tipKey: 'anti_air', cssClass: 'pill-trait' });
  }
  if (c.antiGroundBonus && c.antiGroundBonus > 0) {
    list.push({ text: `❖対地+${c.antiGroundBonus}`, tipKey: 'anti_ground', cssClass: 'pill-trait' });
  }
  if (c.adjacentBuff) {
    const parts: string[] = [];
    if (c.adjacentBuff.at) parts.push(`AT+${c.adjacentBuff.at}`);
    if (c.adjacentBuff.hp) parts.push(`HP+${c.adjacentBuff.hp}`);
    list.push({ text: `✧隣接${parts.join('/')}`, tipKey: 'adjacent_buff', cssClass: 'pill-buff' });
  }
  if (c.onKillEffect) {
    const ok = c.onKillEffect;
    let label = '★撃破時';
    if (ok.type === 'gain_mana') label = `★撃破:ｺｽﾄ+${ok.amount}`;
    else if (ok.type === 'heal_vehicle') label = `★撃破:回復+${ok.amount}`;
    else if (ok.type === 'damage_vehicle') label = `★撃破:追撃${ok.amount}`;
    else if (ok.type === 'buff_self_at') label = `★撃破:AT+${ok.amount}`;
    list.push({ text: label, tipKey: 'on_kill', cssClass: 'pill-onkill' });
  }
  return list;
}

export function getCardTraitBadge(c: CardDef): string | null {
  const badges = getCardTraitBadges(c).filter((b) => b.tipKey !== 'first_strike');
  return badges.length > 0 ? badges[0].text : null;
}

export const DEFAULT_VEHICLE_DEF: VehicleDef = {
  id: 'standard',
  name: '汎用ビークル',
  shortName: '汎用コア',
  badge: 'AT2 / HP25 / 能力なし',
  shortBadge: '能力なし',
  hp: 25,
  at: 2,
  icon: 'vehicle',
  accent: '#e9c46a',
  merit: '扱いやすい標準スペック（AT 2 / HP 25）',
  demerit: '特殊能力なし（特殊ビークル5種はドラフトモード専用）',
  desc: '特殊能力を持たない標準の汎用ビークル（AT 2 / HP 25）。毎ターン交戦面へ援護砲撃を行う。',
};

export const VEHICLE_DEFS: VehicleDef[] = [
  {
    id: 'heavy',
    name: '重装甲要塞',
    shortName: '重装甲要塞',
    badge: 'HP45・重装-1 / 最大ｺｽﾄ-1',
    shortBadge: '🛡重装-1',
    hp: 45,
    at: 3,
    armor: 1,
    maxCostDelta: -1,
    icon: 'vehicle_heavy',
    accent: '#f0b86e',
    merit: '初期HP45 ＆ 自身に被ダメージ-1「重装」',
    demerit: '最大コスト上限が1低い（上限7）',
    desc: '初期HP45と「重装-1」で圧倒的耐久を誇る要塞。ただし最大コスト上限が7（-1）に制限される持久戦特化型。',
  },
  {
    id: 'support',
    name: '聖域の祭壇',
    shortName: '聖域祭壇',
    badge: '毎T隣接回復+2 / AT0',
    shortBadge: '✦回復+2',
    hp: 30,
    at: 0,
    healAdjacent: 2,
    icon: 'vehicle_support',
    accent: '#5ce6a0',
    merit: '毎ターン終了時に周囲味方全員のHPを2回復',
    demerit: 'ビークル自体の攻撃・反撃力が0',
    desc: '毎ターン終了時に隣接する味方全員のHPを2回復する支援型。自身は攻撃力0のためユニットの維持力が鍵となる。',
  },
  {
    id: 'armed',
    name: '紅蓮の突撃戦車',
    shortName: '紅蓮戦車',
    badge: 'AT4・⚡先制 / HP20',
    shortBadge: '⚡先制AT4',
    hp: 20,
    at: 4,
    firstStrike: true,
    icon: 'vehicle_armed',
    accent: '#ff7b6b',
    merit: '自身がAT4・⚡先制を持ち交戦面へ先制砲撃',
    demerit: '初期HP20と非常に脆い',
    desc: 'ビークル自体がAT4と「先制」を持ち、敵より先に交戦面を焼き払う超攻撃型。初期HP20と脆いため短期決戦を狙え。',
  },
  {
    id: 'command',
    name: '魔導司令艦',
    shortName: '魔導司令艦',
    badge: '開始&上限ｺｽﾄ+1 / HP22・消去HP2',
    shortBadge: 'ｺｽﾄ+1',
    hp: 22,
    at: 3,
    startCostDelta: 1,
    maxCostDelta: 1,
    dismissHpCost: 2,
    icon: 'vehicle_command',
    accent: '#5cd6ff',
    merit: '毎ターン開始コスト＆最大コスト上限が+1（4〜9）',
    demerit: '初期HP22 ＆ 強制消去のHP代償が2に増加',
    desc: '毎ターンの開始・最大コストが+1される大型加速型。ただし初期HP22と低く、ユニット強制消去の代償もHP2に増える。',
  },
  {
    id: 'carrier',
    name: '天空母艦',
    shortName: '天空母艦',
    badge: '空中ｺｽﾄ-1&AT+1 / 地上AT-1',
    shortBadge: '✧空特化',
    hp: 30,
    at: 3,
    airCostDelta: -1,
    airAtDelta: 1,
    groundAtDelta: -1,
    icon: 'vehicle_carrier',
    accent: '#c78dff',
    merit: '味方「空中」ユニットのコスト-1（最低1）＆AT+1',
    demerit: '味方「地上」ユニットのATが-1される（最低1）',
    desc: '味方の「空中」ユニットをコスト-1・AT+1で大幅強化する空戦特化母艦。代わりに「地上」ユニットのATが-1される。',
  },
];

export function getVehicleDefById(id: VehicleId): VehicleDef {
  return VEHICLE_DEFS.find((v) => v.id === id) ?? DEFAULT_VEHICLE_DEF;
}

export function getRandomVehicleDef(): VehicleDef {
  return VEHICLE_DEFS[Math.floor(Math.random() * VEHICLE_DEFS.length)];
}

export function getEffectiveCardCostForVehicle(card: CardDef, veh: VehicleDef): number {
  let cost = card.cost;
  if (card.attribute === 'air' && veh.airCostDelta) {
    cost = Math.max(1, cost + veh.airCostDelta);
  }
  return cost;
}

export function getEffectiveCardAtForVehicle(card: CardDef, veh: VehicleDef): number {
  let at = card.at;
  if (card.attribute === 'air' && veh.airAtDelta) {
    at += veh.airAtDelta;
  } else if (card.attribute === 'ground' && veh.groundAtDelta) {
    at = Math.max(1, at + veh.groundAtDelta);
  }
  return at;
}

export function buildVehicleCardDef(v: VehicleDef, side: BoardSide): CardDef {
  const prefix = side === 'player' ? '自軍' : '敵軍';
  return {
    id: `${side}_vehicle_${v.id}`,
    name: v.name,
    shortName: v.shortName,
    cost: 0,
    at: v.at,
    hp: v.hp,
    armor: v.armor,
    firstStrike: v.firstStrike,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: v.icon,
    desc: `${prefix}中央要塞【${v.badge}】：${v.desc}`,
  };
}

export const PLAYER_VEHICLE_DEF: CardDef = buildVehicleCardDef(DEFAULT_VEHICLE_DEF, 'player');
export const ENEMY_VEHICLE_DEF: CardDef = buildVehicleCardDef(DEFAULT_VEHICLE_DEF, 'enemy');

export function renderCardSvgIcon(icon: CardIconKey): string {
  switch (icon) {
    case 'knight':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M24 6 L38 12 V24 C38 33 31 39 24 43 C17 39 10 33 10 24 V12 Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2.6"/>
        <path d="M24 12 V34 M16 22 H32" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
      </svg>`;
    case 'assassin':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M12 36 L36 10 L32 22 L22 32 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M10 14 L22 26 M26 22 L38 34" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="13" cy="35" r="2.5" fill="currentColor"/>
      </svg>`;
    case 'fairy':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M24 22 C16 10 6 12 8 22 C10 29 18 28 24 25 C30 28 38 29 40 22 C42 12 32 10 24 22 Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.3"/>
        <path d="M24 25 C18 32 13 38 18 40 C22 41 24 34 24 30 C24 34 26 41 30 40 C35 38 30 32 24 25 Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2"/>
        <circle cx="24" cy="18" r="3" fill="currentColor"/>
      </svg>`;
    case 'shield':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 10 H38 V26 C38 35 24 42 24 42 C24 42 10 35 10 26 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <rect x="19" y="16" width="10" height="14" rx="2" fill="currentColor" fill-opacity="0.55" stroke="currentColor" stroke-width="2"/>
      </svg>`;
    case 'crusader':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M13 14 C13 8 35 8 35 14 V30 C35 37 24 42 24 42 C24 42 13 37 13 30 Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2.8"/>
        <path d="M14 21 H34 M24 12 V36" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M18 16 H30" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    case 'lancer':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 38 L34 14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M39 9 L35 22 L26 13 Z" fill="currentColor"/>
        <path d="M16 26 L22 32" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    case 'archer':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M16 10 C32 14 32 34 16 38" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <line x1="16" y1="10" x2="16" y2="38" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>
        <line x1="12" y1="24" x2="38" y2="24" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <polygon points="41,24 33,19 33,29" fill="currentColor"/>
      </svg>`;
    case 'sniper':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="14" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.4"/>
        <circle cx="24" cy="24" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/>
        <path d="M24 5 V15 M24 33 V43 M5 24 H15 M33 24 H43" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    case 'ballista':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M9 28 L24 14 L39 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="24" y1="8" x2="24" y2="40" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <polygon points="24,5 18,15 30,15" fill="currentColor"/>
        <path d="M13 38 L24 32 L35 38" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    case 'cannon':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 28 L30 14 L37 22 L17 36 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="17" cy="35" r="5" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2.4"/>
        <circle cx="38" cy="12" r="4" fill="currentColor"/>
      </svg>`;
    case 'mage':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="14" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2" stroke-dasharray="5 3"/>
        <polygon points="24,8 28,20 40,24 28,28 24,40 20,28 8,24 20,20" fill="currentColor"/>
      </svg>`;
    case 'sage':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,6 40,34 8,34" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2"/>
        <polygon points="24,42 40,14 8,14" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2"/>
        <circle cx="24" cy="24" r="5" fill="currentColor"/>
      </svg>`;
    case 'griffin':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M8 28 C12 16 20 12 24 20 C28 12 36 16 40 28 C33 25 28 28 24 34 C20 28 15 25 8 28 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="24" cy="15" r="3.5" fill="currentColor"/>
      </svg>`;
    case 'wyvern':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M6 22 L18 12 L24 22 L30 12 L42 22 L32 32 L24 26 L16 32 Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M26 24 L20 33 H26 L22 42" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'valkyrie':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 18 L24 26 L38 18 L34 30 L24 24 L14 30 Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/>
        <path d="M24 8 V38 M18 16 H30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
    case 'golem':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,7 38,15 38,33 24,41 10,33 10,15" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>
        <rect x="18" y="18" width="12" height="12" rx="2" fill="currentColor"/>
      </svg>`;
    case 'axe':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <line x1="24" y1="8" x2="24" y2="42" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M24 14 C32 10 40 12 40 20 C40 26 32 28 24 24 C16 28 8 26 8 20 C8 12 16 10 24 14 Z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>`;
    case 'phoenix':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M24 7 C28 14 38 14 41 24 C34 24 31 29 24 38 C17 29 14 24 7 24 C10 14 20 14 24 7 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M24 14 L27 23 L24 31 L21 23 Z" fill="currentColor"/>
      </svg>`;
    case 'dragon_knight':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M7 26 L18 11 L24 19 L30 11 L41 26 L31 28 L24 23 L17 28 Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M12 40 L38 10" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
        <polygon points="41,7 37,19 29,11" fill="currentColor"/>
      </svg>`;
    case 'siege_golem':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,4 42,13 42,33 24,44 6,33 6,13" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <path d="M14 17 H34 V31 H14 Z" fill="currentColor" fill-opacity="0.36" stroke="currentColor" stroke-width="2.4"/>
        <path d="M18 24 H30 M24 18 V30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
    case 'blade_saint':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M9 39 L37 9" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M20 8 C30 12 36 18 40 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 3"/>
        <path d="M13 28 L20 35" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <polygon points="40,6 37,16 30,9" fill="currentColor"/>
      </svg>`;
    case 'sky_lord':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M5 25 C11 12 19 10 24 18 C29 10 37 12 43 25 C35 23 30 28 24 38 C18 28 13 23 5 25 Z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        <polygon points="24,6 28,14 24,18 20,14" fill="currentColor"/>
        <path d="M16 14 L24 9 L32 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`;
    case 'archmage':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="17" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.2" stroke-dasharray="5 3"/>
        <polygon points="24,5 29,18 43,24 29,30 24,43 19,30 5,24 19,18" fill="currentColor" fill-opacity="0.38" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="4.5" fill="currentColor"/>
      </svg>`;
    case 'ancient_dragon':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M4 21 L16 8 L24 18 L32 8 L44 21 L35 33 L24 27 L13 33 Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M18 14 L24 24 L30 14 M24 24 L20 35 H28 L24 43" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="24" cy="18" r="3" fill="currentColor"/>
      </svg>`;
    case 'mythic_titan':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,4 39,12 43,28 33,42 15,42 5,28 9,12" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>
        <polygon points="24,11 33,20 24,35 15,20" fill="currentColor" fill-opacity="0.48" stroke="currentColor" stroke-width="2.2"/>
        <circle cx="24" cy="21" r="3.5" fill="currentColor"/>
      </svg>`;
    case 'vehicle_heavy':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,5 41,13 41,31 24,43 7,31 7,13" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="24,12 34,17 34,28 24,35 14,28 14,17" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="2"/>
        <path d="M24 16 V30 M18 22 H30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
    case 'vehicle_support':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="17" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2.6"/>
        <path d="M20 12 H28 V20 H36 V28 H28 V36 H20 V28 H12 V20 H20 Z" fill="currentColor" fill-opacity="0.55" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;
    case 'vehicle_armed':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,6 40,16 36,36 12,36 8,16" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M13 13 L35 35 M35 13 L13 35" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <circle cx="24" cy="24" r="5" fill="currentColor"/>
      </svg>`;
    case 'vehicle_command':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,5 30,17 43,19 33,28 36,41 24,34 12,41 15,28 5,19 18,17" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="5.5" fill="currentColor"/>
      </svg>`;
    case 'vehicle_carrier':
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M6 26 L18 14 L24 20 L30 14 L42 26 L34 34 L24 28 L14 34 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M24 8 V38 M17 14 L24 8 L31 14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'vehicle':
    default:
      return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,5 41,14 41,34 24,43 7,34 7,14" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="9" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="2.5"/>
        <circle cx="24" cy="24" r="4" fill="currentColor"/>
      </svg>`;
  }
}

/**
 * Full 50-unit original fantasy card roster across Costs 1 to 8:
 * Cost 1 (6), Cost 2 (8), Cost 3 (9), Cost 4 (8), Cost 5 (7), Cost 6 (5), Cost 7 (4), Cost 8 (3) = 50 total
 */
export const CARD_POOL: CardDef[] = [
  // ==================== COST 1 (6種) ====================
  {
    id: 'vanguard_squire',
    name: '魔導従騎士',
    shortName: '魔導従士',
    cost: 1,
    at: 3,
    hp: 4,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'knight',
    desc: '軽量コストで展開できる前衛兵。序盤の面埋めと正面斬撃に活躍。',
  },
  {
    id: 'shadow_scout',
    name: '影歩きの斥候',
    shortName: '影斥候',
    cost: 1,
    at: 4,
    hp: 2,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'assassin',
    firstStrike: true,
    desc: '【先制】通常ユニットより先に攻撃。低耐久ながら高火力の1コスト速攻枠。',
  },
  {
    id: 'wind_fairy',
    name: '疾風の妖精斥候',
    shortName: '妖精斥候',
    cost: 1,
    at: 2,
    hp: 3,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'air',
    icon: 'fairy',
    firstStrike: true,
    desc: '【先制】通常ユニットより先に攻撃。1コストの軽量飛行偵察、対空+2。',
  },
  {
    id: 'rune_acolyte',
    name: 'ルーン見習い僧',
    shortName: '見習い僧',
    cost: 1,
    at: 2,
    hp: 4,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'sage',
    adjacentBuff: { at: 1 },
    desc: '【隣接バフ】上下左右に隣接する味方ユニットのATを+1強化する軽量支援術師。',
  },
  {
    id: 'moss_sentinel',
    name: '苔むす小盾兵',
    shortName: '小盾兵',
    cost: 1,
    at: 1,
    hp: 6,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'shield',
    armor: 1,
    desc: '【重装-1】1コストで置ける堅牢な盾役。被ダメージを1軽減して序盤を守る。',
  },
  {
    id: 'ember_imp',
    name: '熾火の小悪魔',
    shortName: '小悪魔',
    cost: 1,
    at: 3,
    hp: 2,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'air',
    icon: 'phoenix',
    onKillEffect: { type: 'damage_vehicle', amount: 1 },
    desc: '【撃破時】敵を撃破すると敵ビークルへ追加で1ダメージを与える炎の飛行小鬼。',
  },

  // ==================== COST 2 (8種) ====================
  {
    id: 'sky_scout',
    name: '蒼翼の偵察騎士',
    shortName: '偵察騎士',
    cost: 2,
    at: 3,
    hp: 4,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'air',
    icon: 'valkyrie',
    firstStrike: true,
    desc: '【先制】地上近接を回避する飛行射手。対空+2で空戦の主導権を握る。',
  },
  {
    id: 'elven_archer',
    name: '精霊の弓使い',
    shortName: '弓使い',
    cost: 2,
    at: 3,
    hp: 4,
    attackType: 'ranged',
    attackRange: 'line',
    attribute: 'ground',
    icon: 'archer',
    desc: '【直線】前方直線3マスを一斉射撃する魔力矢。中央列ならビークルにも命中。対空+2。',
  },
  {
    id: 'iron_bastion',
    name: '鉄壁の盾兵',
    shortName: '鉄壁盾兵',
    cost: 2,
    at: 2,
    hp: 8,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'shield',
    armor: 1,
    desc: '【重装-1】被ダメージを1軽減する重装盾兵。低コストで交戦面を堅守する。',
  },
  {
    id: 'paladin_knight',
    name: '聖騎士パラディン',
    shortName: '聖騎士',
    cost: 2,
    at: 4,
    hp: 7,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'knight',
    desc: '高耐久の前衛の要。交戦面の盾となり敵ビークルへの突破を防ぐ。',
  },
  {
    id: 'pierce_fencer',
    name: '銀閃の細剣士',
    shortName: '細剣士',
    cost: 2,
    at: 4,
    hp: 4,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'assassin',
    firstStrike: true,
    pierce: true,
    desc: '【先制】【貫通】重装を無視し、撃破時の余剰ダメージを敵ビークルへ貫通させる剣士。',
  },
  {
    id: 'war_drummer',
    name: '戦鼓の鼓舞兵',
    shortName: '鼓舞兵',
    cost: 2,
    at: 2,
    hp: 6,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'crusader',
    adjacentBuff: { at: 1 },
    desc: '【隣接バフ】上下左右の味方ユニットのATを+1する戦場の鼓手。角以外の辺マスが強力。',
  },
  {
    id: 'bounty_hunter',
    name: '賞金稼ぎの狩人',
    shortName: '賞金狩人',
    cost: 2,
    at: 4,
    hp: 4,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'sniper',
    onKillEffect: { type: 'gain_mana', amount: 1 },
    desc: '【撃破時】敵ユニットを撃破すると次ターン開始時のコストが+1増加する狩人。',
  },
  {
    id: 'cloud_herald',
    name: '雲海の伝令鳥',
    shortName: '伝令鳥',
    cost: 2,
    at: 3,
    hp: 5,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'air',
    icon: 'griffin',
    adjacentBuff: { at: 1 },
    desc: '【空中】【隣接バフ】空から味方を鼓舞し、上下左右の隣接味方のATを+1強化。',
  },

  // ==================== COST 3 (9種) ====================
  {
    id: 'royal_lancer',
    name: '蒼穹の竜槍兵',
    shortName: '竜槍兵',
    cost: 3,
    at: 5,
    hp: 7,
    attackType: 'melee',
    attackRange: 'line',
    attribute: 'ground',
    icon: 'lancer',
    desc: '【直線】前方直線3マスの地上敵を一斉に穿つ長槍突撃。中央列ならビークルにも命中。',
  },
  {
    id: 'flame_bomber',
    name: '紅蓮の魔導砲手',
    shortName: '魔導砲手',
    cost: 3,
    at: 4,
    hp: 4,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'cannon',
    antiGroundBonus: 1,
    desc: '【範囲】【対地+1】交戦面全体へ魔導砲弾を撃ち込む。地上敵に強い砲撃枠。',
  },
  {
    id: 'sky_griffin',
    name: '天空のグリフォン',
    shortName: 'グリフォン',
    cost: 3,
    at: 5,
    hp: 5,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'air',
    icon: 'griffin',
    firstStrike: true,
    desc: '【先制】【空中】地上近接を受け付けない飛行騎兵。先制の一撃で敵前衛を崩す。',
  },
  {
    id: 'celestial_valkyrie',
    name: '星翼のヴァルキリー',
    shortName: '戦乙女',
    cost: 3,
    at: 4,
    hp: 5,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'air',
    icon: 'valkyrie',
    desc: '空中から高精度の魔導弩を放つ。対空+2の制空ユニット。',
  },
  {
    id: 'flak_ballista',
    name: '対空魔導バリスタ',
    shortName: 'バリスタ',
    cost: 3,
    at: 4,
    hp: 5,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'ballista',
    antiAirBonus: 4,
    desc: '【対空+4】空中ユニットを徹底撃墜する対空特化兵器。',
  },
  {
    id: 'earth_shaker',
    name: '地裂の重斧戦士',
    shortName: '重斧戦士',
    cost: 3,
    at: 5,
    hp: 6,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'axe',
    antiGroundBonus: 2,
    pierce: true,
    desc: '【貫通】【対地+2】重装を粉砕し地上敵・ビークルに大打撃を与える戦斧戦士。',
  },
  {
    id: 'sanctuary_cleric',
    name: '聖堂の治癒術師',
    shortName: '治癒術師',
    cost: 3,
    at: 3,
    hp: 6,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'sage',
    onKillEffect: { type: 'heal_vehicle', amount: 2 },
    desc: '【撃破時】敵ユニットを撃破すると自軍ビークルのHPを2回復する祈りの術師。',
  },
  {
    id: 'banner_captain',
    name: '黄金旗の指揮官',
    shortName: '指揮官',
    cost: 3,
    at: 3,
    hp: 7,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'knight',
    adjacentBuff: { at: 2 },
    rarity: 'elite',
    desc: '【隣接バフ】上下左右に隣接する味方ユニットのATを+2も引き上げる精鋭指揮官。',
  },
  {
    id: 'frost_harpy',
    name: '氷翼のハーピー',
    shortName: 'ハーピー',
    cost: 3,
    at: 4,
    hp: 5,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'air',
    icon: 'fairy',
    firstStrike: true,
    rarity: 'elite',
    desc: '【先制】【空中】【範囲】凍てつく暴風で敵交戦面全体を最速で薙ぎ払う怪鳥。',
  },

  // ==================== COST 4 (8種) ====================
  {
    id: 'fortress_crusader',
    name: '鋼鉄の重装騎士',
    shortName: '重騎士',
    cost: 4,
    at: 5,
    hp: 10,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'crusader',
    armor: 1,
    rarity: 'elite',
    desc: '【重装-1】被ダメージ-1の重鎧を纏う鉄壁の騎士。角マス配置で2面を同時防衛。',
  },
  {
    id: 'arcane_mage',
    name: '紅蓮の魔導師',
    shortName: '魔導師',
    cost: 4,
    at: 4,
    hp: 5,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'mage',
    desc: '【範囲】敵の交戦面3マス全体を業火で焼く。地上・空中を問わず命中。',
  },
  {
    id: 'astral_sniper',
    name: '星詠みの狙撃手',
    shortName: '狙撃手',
    cost: 4,
    at: 6,
    hp: 5,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'sniper',
    antiAirBonus: 3,
    pierce: true,
    rarity: 'elite',
    desc: '【貫通】【対空+3】重装を無視し、撃破時の余剰ダメージを敵ビークルへ貫通させる狙撃手。',
  },
  {
    id: 'storm_wyvern',
    name: '雷鳴のワイバーン',
    shortName: 'ワイバーン',
    cost: 4,
    at: 4,
    hp: 7,
    attackType: 'aoe',
    attackRange: 'line',
    attribute: 'air',
    icon: 'wyvern',
    rarity: 'elite',
    desc: '【空中】【直線】前方直線3マスへ雷撃ブレスを放つ飛竜。地上・空中を問わず一斉攻撃。',
  },
  {
    id: 'vampire_duelist',
    name: '深紅の血剣士',
    shortName: '血剣士',
    cost: 4,
    at: 6,
    hp: 6,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'blade_saint',
    firstStrike: true,
    onKillEffect: { type: 'heal_vehicle', amount: 2 },
    rarity: 'elite',
    desc: '【先制】【撃破時】最速の剣閃で敵を斬り伏せ、撃破時に自軍ビークルHPを2回復。',
  },
  {
    id: 'aegis_warden',
    name: '聖盾の守護者',
    shortName: '守護者',
    cost: 4,
    at: 3,
    hp: 10,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'shield',
    armor: 1,
    adjacentBuff: { hp: 2 },
    rarity: 'elite',
    desc: '【重装-1】【隣接バフ】配置時に上下左右の味方ユニットの最大HPとHPを+2強化する守護者。',
  },
  {
    id: 'gale_falconer',
    name: '烈風の鷹匠',
    shortName: '烈風鷹匠',
    cost: 4,
    at: 5,
    hp: 6,
    attackType: 'ranged',
    attackRange: 'front',
    attribute: 'air',
    icon: 'archer',
    antiAirBonus: 3,
    onKillEffect: { type: 'gain_mana', amount: 1 },
    rarity: 'elite',
    desc: '【空中】【対空+3】【撃破時】敵を撃墜すると次ターンのコストが+1増加する制空狩人。',
  },
  {
    id: 'rune_breaker',
    name: '破鎧のルーン騎士',
    shortName: '破鎧騎士',
    cost: 4,
    at: 6,
    hp: 7,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'axe',
    pierce: true,
    onKillEffect: { type: 'buff_self_at', amount: 1 },
    rarity: 'elite',
    desc: '【貫通】【撃破時】重装を砕き、敵を撃破するたびに自身のATが永続+1される成長騎士。',
  },

  // ==================== COST 5 (7種) ====================
  {
    id: 'runic_golem',
    name: '古代ルーンゴーレム',
    shortName: 'ゴーレム',
    cost: 5,
    at: 6,
    hp: 12,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'golem',
    armor: 1,
    rarity: 'elite',
    desc: '【重装-1】【範囲】被ダメージ-1の圧倒的耐久と、交戦面全体への衝撃波を放つ古代巨兵。',
  },
  {
    id: 'cataclysm_sage',
    name: '破滅の賢者',
    shortName: '破滅賢者',
    cost: 5,
    at: 6,
    hp: 6,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'sage',
    rarity: 'elite',
    desc: '【範囲】交戦面全体とビークルを巻き込む禁呪の使い手。',
  },
  {
    id: 'solar_phoenix',
    name: '陽炎の鳳凰騎士',
    shortName: '鳳凰騎士',
    cost: 5,
    at: 6,
    hp: 7,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'air',
    icon: 'phoenix',
    antiGroundBonus: 2,
    rarity: 'elite',
    desc: '【空中】【範囲】【対地+2】空から地上軍を焼き払う伝説の飛翔体。',
  },
  {
    id: 'thunder_halberdier',
    name: '雷槍の近衛将軍',
    shortName: '雷槍将軍',
    cost: 5,
    at: 7,
    hp: 8,
    attackType: 'melee',
    attackRange: 'line',
    attribute: 'ground',
    icon: 'lancer',
    firstStrike: true,
    rarity: 'elite',
    desc: '【先制】【直線】雷光を纏う最速の前方直線3マス槍撃。中央列なら敵ビークルも穿つ。',
  },
  {
    id: 'sky_admiral',
    name: '蒼天の艦隊提督',
    shortName: '艦隊提督',
    cost: 5,
    at: 5,
    hp: 9,
    attackType: 'ranged',
    attackRange: 'line',
    attribute: 'air',
    icon: 'valkyrie',
    adjacentBuff: { at: 2 },
    rarity: 'elite',
    desc: '【空中】【直線】【隣接バフ】前方直線3マス射撃と隣接味方AT+2を併せ持つ空戦艦隊の指揮官。',
  },
  {
    id: 'obsidian_reaper',
    name: '黒曜の死神騎士',
    shortName: '死神騎士',
    cost: 5,
    at: 7,
    hp: 7,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'assassin',
    pierce: true,
    onKillEffect: { type: 'damage_vehicle', amount: 2 },
    rarity: 'elite',
    desc: '【貫通】【撃破時】敵を葬ると敵ビークルへ2ダメージの追撃呪詛を叩き込む死神。',
  },
  {
    id: 'flak_fortress',
    name: '対空要塞砲台',
    shortName: '対空砲台',
    cost: 5,
    at: 5,
    hp: 11,
    attackType: 'ranged',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'ballista',
    armor: 1,
    antiAirBonus: 4,
    rarity: 'elite',
    desc: '【重装-1】【対空+4】交戦面全体へ対空弾幕を浴びせる重装迎撃要塞。',
  },

  // ==================== COST 6 (5種) ====================
  {
    id: 'azure_dragon_knight',
    name: '蒼穹の竜騎士',
    shortName: '竜騎士',
    cost: 6,
    at: 7,
    hp: 10,
    attackType: 'melee',
    attackRange: 'line',
    attribute: 'air',
    icon: 'dragon_knight',
    firstStrike: true,
    rarity: 'legend',
    desc: '【先制】【空中】【直線】空を駆ける竜騎士。最速の突撃で前方直線3マスを一斉に穿つ切り札。',
  },
  {
    id: 'siege_colossus',
    name: '攻城ゴーレム',
    shortName: '攻城巨兵',
    cost: 6,
    at: 7,
    hp: 15,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'siege_golem',
    armor: 2,
    antiGroundBonus: 2,
    rarity: 'legend',
    desc: '【重装-2】【範囲】【対地+2】被ダメージを2軽減する攻城巨兵。交戦面全体を粉砕。',
  },
  {
    id: 'flash_blade_saint',
    name: '閃光の剣聖',
    shortName: '閃光剣聖',
    cost: 6,
    at: 8,
    hp: 10,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'blade_saint',
    firstStrike: true,
    pierce: true,
    antiGroundBonus: 2,
    rarity: 'legend',
    desc: '【先制】【貫通】【対地+2】神速の剣閃で重装を断ち切り、余剰ダメージを敵ビークルへ貫通させる剣聖。',
  },
  {
    id: 'radiant_seraph',
    name: '熾天使セラフィム',
    shortName: '熾天使',
    cost: 6,
    at: 6,
    hp: 11,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'air',
    icon: 'phoenix',
    adjacentBuff: { at: 2 },
    onKillEffect: { type: 'heal_vehicle', amount: 3 },
    rarity: 'legend',
    desc: '【空中】【隣接バフ】【撃破時】隣接味方AT+2＆敵撃破で自軍ビークルHPを3回復する聖天使。',
  },
  {
    id: 'inferno_cannon',
    name: '業火の魔導巨砲',
    shortName: '魔導巨砲',
    cost: 6,
    at: 8,
    hp: 9,
    attackType: 'ranged',
    attackRange: 'line',
    attribute: 'ground',
    icon: 'cannon',
    onKillEffect: { type: 'damage_vehicle', amount: 2 },
    rarity: 'legend',
    desc: '【直線】【撃破時】前方直線3マスを焼き払う魔導巨砲。撃破ごとに敵ビークルへ2追撃。',
  },

  // ==================== COST 7 (4種) ====================
  {
    id: 'sky_overlord',
    name: '天空の覇王',
    shortName: '天空覇王',
    cost: 7,
    at: 8,
    hp: 11,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'air',
    icon: 'sky_lord',
    firstStrike: true,
    antiAirBonus: 3,
    rarity: 'legend',
    desc: '【先制】【空中】【範囲】【対空+3】蒼穹を統べる覇王。最速の烈風で交戦面全体を制圧。',
  },
  {
    id: 'grand_archmage',
    name: '星界の大魔導師',
    shortName: '大魔導師',
    cost: 7,
    at: 8,
    hp: 9,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'ground',
    icon: 'archmage',
    antiAirBonus: 2,
    antiGroundBonus: 2,
    rarity: 'legend',
    desc: '【範囲】【対空+2】【対地+2】星辰の禁呪を操る大魔導師。全属性に特効の広域殲滅魔法。',
  },
  {
    id: 'immortal_paladin',
    name: '不滅の聖王騎士',
    shortName: '聖王騎士',
    cost: 7,
    at: 8,
    hp: 15,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'ground',
    icon: 'crusader',
    armor: 2,
    adjacentBuff: { at: 2 },
    rarity: 'legend',
    desc: '【重装-2】【隣接バフ】不落の聖鎧と隣接味方AT+2の威光で戦線を支配する伝説の聖王。',
  },
  {
    id: 'void_assassin',
    name: '虚無の影皇',
    shortName: '虚無影皇',
    cost: 7,
    at: 9,
    hp: 9,
    attackType: 'melee',
    attackRange: 'front',
    attribute: 'air',
    icon: 'assassin',
    firstStrike: true,
    pierce: true,
    onKillEffect: { type: 'gain_mana', amount: 1 },
    rarity: 'legend',
    desc: '【先制】【空中】【貫通】【撃破時】重装を無視する必殺の一閃で余剰ダメを貫通。撃破で次ターンコスト+1。',
  },

  // ==================== COST 8 (3種) ====================
  {
    id: 'apocalypse_dragon',
    name: '終末の古龍',
    shortName: '終末古龍',
    cost: 8,
    at: 10,
    hp: 14,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'air',
    icon: 'ancient_dragon',
    firstStrike: true,
    armor: 1,
    rarity: 'legend',
    desc: '【先制】【空中】【範囲】【重装-1】終末を告げる古龍。最速の滅びの業火で敵交戦面を焦土と化す。',
  },
  {
    id: 'mythic_titan',
    name: '神話の巨神',
    shortName: '神話巨神',
    cost: 8,
    at: 11,
    hp: 18,
    attackType: 'ranged',
    attackRange: 'line',
    attribute: 'ground',
    icon: 'mythic_titan',
    armor: 2,
    antiGroundBonus: 2,
    rarity: 'legend',
    desc: '【直線】【重装-2】【対地+2】神代より蘇りし巨神。光条砲で前方直線3マスを一斉に殲滅する。',
  },
  {
    id: 'celestial_emperor',
    name: '星辰の創世皇帝',
    shortName: '創世皇帝',
    cost: 8,
    at: 9,
    hp: 16,
    attackType: 'aoe',
    attackRange: 'around',
    attribute: 'air',
    icon: 'sky_lord',
    armor: 1,
    adjacentBuff: { at: 2 },
    onKillEffect: { type: 'heal_vehicle', amount: 3 },
    rarity: 'legend',
    desc: '【空中】【範囲】【重装-1】【隣接バフ】【撃破時】万象を統べる皇帝。味方強化・広域殲滅・ビークル回復を全てこなす。',
  },
];

// Spec guard: 「直線」(line) and 「貫通」(pierce) are mutually exclusive on any unit.
for (const card of CARD_POOL) {
  if (card.attackRange === 'line' && card.pierce) {
    throw new Error(`Invalid card "${card.id}": attackRange 'line' and pierce cannot be combined.`);
  }
}

export const HIGH_COST_CARDS: CardDef[] = CARD_POOL.filter((c) => c.cost >= 6);

export function getCpuPoolForStage(stage: number): CardDef[] {
  // Stage 1: Cost 1-5; Stage 2: up to Cost 6; Stage 3: up to Cost 7; Stage 4+: up to Cost 8
  const maxCost = stage <= 1 ? 5 : stage === 2 ? 6 : stage === 3 ? 7 : 8;
  return CARD_POOL.filter((c) => c.cost <= maxCost);
}

/**
 * Builds the explicit 12-card base starter deck across costs 1-6
 * (so Base 12 + Draft 3 = 15 cards total).
 */
export function buildStarterDeck(): CardDef[] {
  const pickRandom = (cost: number, count: number, used: Set<string>): CardDef[] => {
    const candidates = CARD_POOL.filter((c) => c.cost === cost && !used.has(c.id));
    const shuffled = [...candidates].sort(() => Math.random() - 0.5);
    const picked = shuffled.slice(0, count);
    picked.forEach((c) => used.add(c.id));
    return picked;
  };

  const used = new Set<string>();
  const deck: CardDef[] = [
    ...pickRandom(1, 3, used),
    ...pickRandom(2, 3, used),
    ...pickRandom(3, 2, used),
    ...pickRandom(4, 2, used),
    ...pickRandom(5, 1, used),
    ...pickRandom(6, 1, used),
  ];
  return deck;
}

export function getDraftChoices(excludeIds: Set<string> = new Set()): CardDef[] {
  const available = CARD_POOL.filter((c) => !excludeIds.has(c.id));
  const pool = available.length >= 3 ? available : [...CARD_POOL];
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
}

export function getStageRewardChoices(stage: number): CardDef[] {
  const highPool = [...HIGH_COST_CARDS].sort(() => Math.random() - 0.5);
  const midPool = CARD_POOL.filter((c) => c.cost >= 3 && c.cost <= 5).sort(() => Math.random() - 0.5);
  const lowPool = CARD_POOL.filter((c) => c.cost <= 2).sort(() => Math.random() - 0.5);

  const picks: CardDef[] = [];
  const usedIds = new Set<string>();
  const addFrom = (arr: CardDef[]) => {
    const found = arr.find((c) => !usedIds.has(c.id));
    if (found) {
      usedIds.add(found.id);
      picks.push(found);
    }
  };

  addFrom(highPool);
  if (stage >= 2) {
    addFrom(highPool);
    addFrom(Math.random() < 0.7 ? midPool : lowPool);
  } else {
    addFrom(midPool);
    addFrom(Math.random() < 0.5 ? highPool : lowPool);
  }

  const allShuffled = [...CARD_POOL].sort(() => Math.random() - 0.5);
  while (picks.length < 3) {
    addFrom(allShuffled);
  }
  return picks;
}
