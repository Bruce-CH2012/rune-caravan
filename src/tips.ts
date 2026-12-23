export interface KeywordTipDef {
  key: string;
  label: string;
  icon: string;
  category: 'keyword' | 'attack' | 'range' | 'attribute';
  shortDesc: string;
  detailDesc: string;
}

export const KEYWORD_TIPS: Record<string, KeywordTipDef> = {
  heavy_armor: {
    key: 'heavy_armor',
    label: '重装',
    icon: '🛡',
    category: 'keyword',
    shortDesc: '受けるダメージを数値分軽減（最低1）',
    detailDesc:
      '【重装-N】敵から受けるダメージをN軽減する（最低1ダメージは受ける）。ただし「貫通」を持つ攻撃には軽減が無効化される。',
  },
  first_strike: {
    key: 'first_strike',
    label: '先制',
    icon: '⚡',
    category: 'keyword',
    shortDesc: '通常ユニットより先に攻撃する',
    detailDesc:
      '【先制】交戦時、通常ユニットや通常ビークルより先に攻撃を行う。先制攻撃で敵を撃破すれば、その敵からの攻撃を受けずに済む。',
  },
  pierce: {
    key: 'pierce',
    label: '貫通',
    icon: '➶',
    category: 'keyword',
    shortDesc: '重装を無視＆余剰ダメが敵ビークルへ貫通',
    detailDesc:
      '【貫通】相手の「重装」によるダメージ軽減を完全に無視する。さらに正面攻撃で敵ユニットを撃破した際、余剰ダメージがそのまま敵ビークルに貫通する。',
  },
  anti_air: {
    key: 'anti_air',
    label: '対空',
    icon: '◎',
    category: 'keyword',
    shortDesc: '空中ユニットへのダメージが増加',
    detailDesc:
      '【対空+N】「空中」属性のユニットを攻撃する際、ダメージが+N増加する。射撃ユニットは標準で対空+2を持つ。',
  },
  anti_ground: {
    key: 'anti_ground',
    label: '対地',
    icon: '❖',
    category: 'keyword',
    shortDesc: '地上ユニット・ビークルへのダメージ増加',
    detailDesc:
      '【対地+N】「地上」属性のユニットおよび中央ビークルを攻撃する際、ダメージが+N増加する。',
  },
  adjacent_buff: {
    key: 'adjacent_buff',
    label: '隣接バフ',
    icon: '✧',
    category: 'keyword',
    shortDesc: '上下左右に隣接する味方を強化',
    detailDesc:
      '【隣接バフ】自軍盤面で上下左右に隣接する味方ユニットを強化する。AT強化は場にいる間ずっと有効なオーラ効果、HP強化は配置時に付与される。',
  },
  on_kill: {
    key: 'on_kill',
    label: '撃破時',
    icon: '★',
    category: 'keyword',
    shortDesc: '敵ユニット撃破時に追加効果が発動',
    detailDesc:
      '【撃破時効果】自身の攻撃で敵ユニットを撃破した際、次ターンコスト増加・自軍ビークル回復・敵ビークル追撃・自己AT強化などの特殊効果が発動する。',
  },
  melee: {
    key: 'melee',
    label: '近接',
    icon: '⚔',
    category: 'attack',
    shortDesc: '高火力だが地上近接は空中に届かない',
    detailDesc:
      '【近接】直接斬り込む攻撃種別。地上ユニットの近接攻撃は「空中」ユニットに命中しない。空中ユニットの近接攻撃は地上・空中どちらにも命中する。',
  },
  ranged: {
    key: 'ranged',
    label: '射撃',
    icon: '➤',
    category: 'attack',
    shortDesc: '地上・空中両対応＆標準で対空+2',
    detailDesc:
      '【射撃】遠距離から矢や魔弾を放つ攻撃種別。地上・空中どちらにも命中し、空中ユニットに対しては標準で「対空+2」のボーナスを得る。',
  },
  aoe: {
    key: 'aoe',
    label: '範囲',
    icon: '✦',
    category: 'attack',
    shortDesc: '地上・空中を問わず複数目標を攻撃',
    detailDesc:
      '【範囲】広域魔法やブレスによる攻撃種別。地上・空中を問わず命中し、範囲指定（周囲・直線）内の複数の敵を同時に攻撃できる。',
  },
  front: {
    key: 'front',
    label: '正面',
    icon: '▸',
    category: 'range',
    shortDesc: '向かい合う正面の敵1体を攻撃',
    detailDesc:
      '【正面】回転後に真正面で対峙する敵1体を攻撃する。正面が空いている場合は、交戦面の別の敵や敵ビークルを攻撃する。',
  },
  line: {
    key: 'line',
    label: '直線',
    icon: '⇒',
    category: 'range',
    shortDesc: '前方直線3マスを一斉攻撃',
    detailDesc:
      '【直線】交戦面から前方へ続く直線上の3マスを一斉攻撃する。角・端の列からはその直線3マスを攻撃し、中央ビークルと並ぶ列（辺の中央マス）に配置した時のみビークルにも命中する。',
  },
  around: {
    key: 'around',
    label: '周囲',
    icon: '◎',
    category: 'range',
    shortDesc: '敵交戦面の3マス全体を同時攻撃',
    detailDesc:
      '【周囲】敵の交戦面3マスにいる全てのユニットを同時攻撃する。敵交戦面の生存ユニットが1体以下の場合、敵ビークルも巻き込む。',
  },
  ground: {
    key: 'ground',
    label: '地上',
    icon: '▲',
    category: 'attribute',
    shortDesc: '基本属性。高耐久ユニットが多い',
    detailDesc:
      '【地上】大地に立つユニット属性。全ての攻撃種別の対象となるが、HPや重装に優れたユニットが多い。',
  },
  air: {
    key: 'air',
    label: '空中',
    icon: '✧',
    category: 'attribute',
    shortDesc: '地上近接を完全回避するが対空に弱い',
    detailDesc:
      '【空中】空を飛ぶユニット属性。敵の「地上・近接」攻撃を完全に回避できる。ただし「射撃（対空+2）」や対空特効ユニットから大ダメージを受けやすい。',
  },
};

export const KEYWORD_TIP_LIST: KeywordTipDef[] = [
  KEYWORD_TIPS.first_strike,
  KEYWORD_TIPS.heavy_armor,
  KEYWORD_TIPS.pierce,
  KEYWORD_TIPS.adjacent_buff,
  KEYWORD_TIPS.on_kill,
  KEYWORD_TIPS.anti_air,
  KEYWORD_TIPS.anti_ground,
  KEYWORD_TIPS.melee,
  KEYWORD_TIPS.ranged,
  KEYWORD_TIPS.aoe,
  KEYWORD_TIPS.front,
  KEYWORD_TIPS.line,
  KEYWORD_TIPS.around,
  KEYWORD_TIPS.ground,
  KEYWORD_TIPS.air,
];

export function getTipDef(key: string): KeywordTipDef | undefined {
  return KEYWORD_TIPS[key];
}
