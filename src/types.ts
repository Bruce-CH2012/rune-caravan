export type AttackType = 'melee' | 'ranged' | 'aoe';
export type AttackRange = 'front' | 'line' | 'around';
export type UnitAttribute = 'ground' | 'air';
export type BoardSide = 'player' | 'enemy';
export type FacingDirection = 'north' | 'east' | 'south' | 'west';
export type VehicleId = 'standard' | 'heavy' | 'support' | 'armed' | 'command' | 'carrier';
export type DraftStage = 'vehicle' | 'cards';

export type CardIconKey =
  | 'knight'
  | 'lancer'
  | 'archer'
  | 'mage'
  | 'griffin'
  | 'wyvern'
  | 'valkyrie'
  | 'golem'
  | 'assassin'
  | 'fairy'
  | 'shield'
  | 'crusader'
  | 'cannon'
  | 'sniper'
  | 'sage'
  | 'ballista'
  | 'axe'
  | 'phoenix'
  | 'dragon_knight'
  | 'siege_golem'
  | 'blade_saint'
  | 'sky_lord'
  | 'archmage'
  | 'ancient_dragon'
  | 'mythic_titan'
  | 'vehicle'
  | 'vehicle_heavy'
  | 'vehicle_support'
  | 'vehicle_armed'
  | 'vehicle_command'
  | 'vehicle_carrier';

export type GameScreen = 'title' | 'draft' | 'playing' | 'reward' | 'gameover';
export type TurnPhase =
  | 'deploy'
  | 'cpu_deploy'
  | 'facing_reveal'
  | 'battle'
  | 'turn_end'
  | 'victory'
  | 'defeat';

export interface AdjacentBuffDef {
  at?: number;
  hp?: number;
}

export interface OnKillEffectDef {
  type: 'gain_mana' | 'heal_vehicle' | 'damage_vehicle' | 'buff_self_at';
  amount: number;
}

export interface CardDef {
  id: string;
  name: string;
  shortName: string;
  cost: number;
  at: number;
  hp: number;
  attackType: AttackType;
  attackRange: AttackRange;
  attribute: UnitAttribute;
  icon: CardIconKey;
  desc: string;
  rarity?: 'normal' | 'elite' | 'legend';
  armor?: number;
  antiAirBonus?: number;
  antiGroundBonus?: number;
  firstStrike?: boolean;
  pierce?: boolean;
  adjacentBuff?: AdjacentBuffDef;
  onKillEffect?: OnKillEffectDef;
}

export interface VehicleDef {
  id: VehicleId;
  name: string;
  shortName: string;
  badge: string;
  shortBadge: string;
  hp: number;
  at: number;
  armor?: number;
  firstStrike?: boolean;
  healAdjacent?: number;
  maxCostDelta?: number;
  startCostDelta?: number;
  dismissHpCost?: number;
  airCostDelta?: number;
  airAtDelta?: number;
  groundAtDelta?: number;
  icon: CardIconKey;
  accent: string;
  merit: string;
  demerit: string;
  desc: string;
}

export interface HandCard {
  uid: string;
  def: CardDef;
  fromDraft?: boolean;
  fromReward?: boolean;
}

export interface BoardUnit {
  uid: string;
  def: CardDef;
  side: BoardSide;
  isVehicle: boolean;
  vehicleId?: VehicleId;
  vehicleDef?: VehicleDef;
  cellIndex: number; // 0..8 (4 is center Core Vehicle)
  hp: number;
  maxHp: number;
  at: number;
  baseAt?: number;
  permanentAtBonus?: number;
  attackType: AttackType;
  attackRange: AttackRange;
  attribute: UnitAttribute;
  armor?: number;
  antiAirBonus?: number;
  antiGroundBonus?: number;
  firstStrike?: boolean;
  pierce?: boolean;
  adjacentBuff?: AdjacentBuffDef;
  onKillEffect?: OnKillEffectDef;
  justDeployed?: boolean;
  deployedFromDraft?: boolean;
  deployedFromReward?: boolean;
  paidCost?: number;
}

export interface BattleLogEntry {
  id: number;
  stage: number;
  turn: number;
  text: string;
  kind: 'info' | 'player' | 'enemy' | 'facing' | 'system';
}

export interface CombatTargetHit {
  side: BoardSide;
  cell: number;
  amount: number;
  bonusText?: string;
  killed?: boolean;
}

export interface CombatEvent {
  attackerUid: string;
  attackerSide: BoardSide;
  attackerCell: number;
  attackerIsVehicle: boolean;
  attackerFirstStrike?: boolean;
  attackType: AttackType;
  hits: CombatTargetHit[];
  counterHits?: CombatTargetHit[];
  counterLogText?: string;
  counterLogKind?: BattleLogEntry['kind'];
  extraLogs?: { text: string; kind: BattleLogEntry['kind'] }[];
  logText: string;
  logKind: BattleLogEntry['kind'];
}

export interface HealEffect {
  side: BoardSide;
  cell: number;
  amount: number;
  unitName: string;
}

export interface StageClearSummary {
  stage: number;
  turnsUsed: number;
  decisiveAttack: string;
  clearBonus: number;
  speedBonus: number;
  hpBonus: number;
  stageTotalBonus: number;
  totalScore: number;
  hpBeforeHeal: number;
  hpAfterHeal: number;
  hpMax: number;
  healAmount: number;
  rewardChoices: CardDef[];
}

export interface MatchReport {
  outcome: 'victory' | 'defeat';
  decisiveAttack: string;
  stageReached: number;
  stagesCleared: number;
  totalTurns: number;
  totalRunTurns: number;
  enemiesDefeated: number;
  playerVehicleName: string;
  playerVehicleHp: number;
  playerVehicleMaxHp: number;
  enemyVehicleName: string;
  enemyVehicleHp: number;
  enemyVehicleMaxHp: number;
  score: number;
  isNewBestScore?: boolean;
  acquiredCards: string[];
}

export type TutorialStep =
  | 'inactive'
  | 't1_vehicle'
  | 't1_hand'
  | 't1_deploy'
  | 't2_battle_btn'
  | 't3_clash_1'
  | 't3_clash_2'
  | 't4_turn_end';

export interface GameHandle {
  state: {
    screen: GameScreen;
    phase: TurnPhase;
    draftStage: DraftStage;
    stage: number;
    stagesCleared: number;
    turn: number;
    maxTurns: number;
    score: number;
    bestScore: number;
    bestStage: number;
    enemiesDefeated: number;
    rewardChoicesCount: number;
    lives: number;
    playerHp: number;
    playerVehicleHp: number;
    playerVehicleMaxHp: number;
    playerVehicleId: VehicleId;
    enemyVehicleHp: number;
    enemyVehicleMaxHp: number;
    enemyVehicleId: VehicleId;
    coreHp: number;
    coreMaxHp: number;
    currentFacing: FacingDirection | null;
    playerFacing: FacingDirection | null;
    enemyFacing: FacingDirection | null;
    playerBoardRot: number;
    enemyBoardRot: number;
    isVerticalClash: boolean;
    isQuickStart: boolean;
    tutorialStep: TutorialStep;
    tutorialCompleted: boolean;
    flavorOverlayOpen: boolean;
    currentFlavorText: string;
    pendingStageEnd: 'victory' | 'defeat' | null;
    logEnabled: boolean;
    bgmEnabled: boolean;
    seEnabled: boolean;
    cardPoolSize: number;
    deckRemaining: number;
    deckTotal: number;
    mana: number;
    maxMana: number;
    handCount: number;
    playerUnits: number;
    enemyUnits: number;
    selectedTitle?: string;
    unlockedAchievementsCount?: number;
    totalAchievementsCount?: number;
    achievementsModalOpen?: boolean;
    player: { x: number; y: number; hp: number };
    [key: string]: unknown;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startQuickBattle(): void;
  startDraftMode(): void;
  deployCard(handIndex: number, cellIndex: number): boolean;
  repositionUnit?(fromCell: number, toCell: number): boolean;
  recallUnit(cellIndex: number): boolean;
  dismissUnit(cellIndex: number): boolean;
  startBattlePhase(): void;
  pickRewardCard(index: number): boolean;
  toggleLog(): boolean;
  toggleBgm(): boolean;
  toggleSe(): boolean;
  skipTutorial?(): void;
  proceedToResult?(): void;
  dismissFlavorOverlay?(): void;
  openDeckModal?(): void;
  openHelpModal?(): void;
  openRankingModal?(): void;
  openAchievementsModal?(): void;
  selectTitle?(title: string): boolean;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
