import {
  ATTACK_RANGE_LABEL,
  ATTACK_TYPE_LABEL,
  ATTRIBUTE_LABEL,
  buildStarterDeck,
  buildVehicleCardDef,
  DEFAULT_VEHICLE_DEF,
  FACING_CELLS,
  FACING_LABEL,
  getCpuPoolForStage,
  getDraftChoices,
  getEffectiveCardAtForVehicle,
  getEffectiveCardCostForVehicle,
  getForwardLineCells,
  getOpposingFaceCell,
  getRandomVehicleDef,
  getStageRewardChoices,
  getVehicleDefById,
} from './cards';
import {
  AttackType,
  BattleLogEntry,
  BoardSide,
  BoardUnit,
  CardDef,
  CombatEvent,
  CombatTargetHit,
  DraftStage,
  FacingDirection,
  GameScreen,
  HandCard,
  HealEffect,
  MatchReport,
  StageClearSummary,
  TurnPhase,
  UnitAttribute,
  VehicleDef,
  VehicleId,
} from './types';

export const CENTER_CELL = 4;
export const MAX_TURNS = 15;
export const VEHICLE_MAX_HP = DEFAULT_VEHICLE_DEF.hp;
export const MAX_HAND_SIZE = 5;
export const MAX_MANA_CAP = 8;
export const STAGE_CLEAR_HEAL = 5;
export const STAGE_ENEMY_HP_STEP = 5;

const ALL_FACINGS: FacingDirection[] = ['north', 'east', 'south', 'west'];

let uidCounter = 1;
function nextUid(prefix: string): string {
  return `${prefix}_${uidCounter++}`;
}

export function getOrthogonalNeighbors(cellIndex: number): number[] {
  const row = Math.floor(cellIndex / 3);
  const col = cellIndex % 3;
  const neighbors: number[] = [];
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of dirs) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) {
      const idx = nr * 3 + nc;
      if (idx !== CENTER_CELL) {
        neighbors.push(idx);
      }
    }
  }
  return neighbors;
}

export function canHitTarget(
  attackerType: AttackType,
  attackerAttr: UnitAttribute,
  targetAttr: UnitAttribute
): boolean {
  // Ground Melee cannot hit Air units
  if (attackerType === 'melee' && attackerAttr === 'ground' && targetAttr === 'air') {
    return false;
  }
  return true;
}

export function computeDamage(
  attacker: BoardUnit,
  target: BoardUnit
): { amount: number; bonusText?: string } {
  let dmg = attacker.at;
  const tags: string[] = [];

  // Ranged gains Anti-Air bonus against Air units (default +2, or unit-specific antiAirBonus)
  if (target.attribute === 'air') {
    const antiAir =
      attacker.antiAirBonus ?? (attacker.attackType === 'ranged' ? 2 : 0);
    if (antiAir > 0) {
      dmg += antiAir;
      tags.push(`対空+${antiAir}`);
    }
  }

  // Anti-Ground bonus against Ground units / Ground Vehicles
  if (target.attribute === 'ground' && attacker.antiGroundBonus && attacker.antiGroundBonus > 0) {
    dmg += attacker.antiGroundBonus;
    tags.push(`対地+${attacker.antiGroundBonus}`);
  }

  // Heavy armor damage reduction (min 1 damage) — bypassed by Pierce!
  if (target.armor && target.armor > 0) {
    if (attacker.pierce) {
      tags.push('貫通!');
    } else {
      const reduced = Math.max(1, dmg - target.armor);
      if (reduced < dmg) {
        dmg = reduced;
        tags.push(`重装-${target.armor}`);
      }
    }
  }

  return { amount: Math.max(0, dmg), bonusText: tags.length > 0 ? tags.join('/') : undefined };
}

export function getFacesForCell(cell: number): FacingDirection[] {
  const faces: FacingDirection[] = [];
  for (const dir of ALL_FACINGS) {
    if (FACING_CELLS[dir].includes(cell)) {
      faces.push(dir);
    }
  }
  return faces;
}

export interface StartMatchOptions {
  guaranteedOpeningHand?: CardDef[];
  playerVehicle?: VehicleDef;
  enemyVehicle?: VehicleDef;
  isQuickStart?: boolean;
}

export class GameEngine {
  public screen: GameScreen = 'title';
  public phase: TurnPhase = 'deploy';
  public stage = 1;
  public stagesCleared = 0;
  public turn = 1;
  public totalRunTurns = 0;
  public enemiesDefeated = 0;
  private baseMaxMana = 3;
  public mana = 3;
  public maxMana = 3;
  public playerNextTurnBonusMana = 0;
  public score = 0;
  public isQuickStartRun = false;
  public stageUsedHighCost = false;

  public playerVehicleDef: VehicleDef = DEFAULT_VEHICLE_DEF;
  public enemyVehicleDef: VehicleDef = DEFAULT_VEHICLE_DEF;

  public playerBoard: (BoardUnit | null)[] = Array(9).fill(null);
  public enemyBoard: (BoardUnit | null)[] = Array(9).fill(null);

  public playerFacing: FacingDirection | null = null;
  public enemyFacing: FacingDirection | null = null;

  public get currentFacing(): FacingDirection | null {
    return this.playerFacing;
  }

  // Persistent gauntlet run deck & reward state
  public runDeck: CardDef[] = [];
  public acquiredRewardCards: string[] = [];
  public stageClearSummary: StageClearSummary | null = null;
  private carriedPlayerHp: number | null = null;

  public deck: CardDef[] = [];
  public hand: HandCard[] = [];
  public selectedHandIndex: number | null = null;
  public hoveredPlayerCell: number | null = null;

  public logs: BattleLogEntry[] = [];
  private logId = 1;

  // Per-turn vehicle HP tracking for end-of-turn summary log
  private turnStartPlayerVehHp = VEHICLE_MAX_HP;
  private turnStartEnemyVehHp = VEHICLE_MAX_HP;

  // Decisive attack tracking & final report
  private lastEnemyVehicleHit = '交戦による累積ダメージ';
  private lastPlayerVehicleHit = '交戦による累積ダメージ';
  public matchReport: MatchReport | null = null;

  // Draft state
  public draftStage: DraftStage = 'vehicle';
  public draftRound = 0;
  public draftMaxRounds = 3;
  public draftChoices: CardDef[] = [];
  public draftBonusCards: CardDef[] = [];
  public selectedDraftVehicle: VehicleDef = DEFAULT_VEHICLE_DEF;
  private draftSeenIds = new Set<string>();

  constructor() {
    this.initBoards();
  }

  public getEffectiveCardCost(card: CardDef, side: BoardSide = 'player'): number {
    const veh = side === 'player' ? this.playerVehicleDef : this.enemyVehicleDef;
    return getEffectiveCardCostForVehicle(card, veh);
  }

  public getEffectiveCardAt(card: CardDef, side: BoardSide = 'player'): number {
    const veh = side === 'player' ? this.playerVehicleDef : this.enemyVehicleDef;
    return getEffectiveCardAtForVehicle(card, veh);
  }

  public getDismissHpCost(): number {
    return this.playerVehicleDef.dismissHpCost ?? 1;
  }

  public getDeckRemainingCount(): number {
    return this.deck.length;
  }

  public getDeckTotalCount(): number {
    return this.runDeck.length;
  }

  private getEnemyVehicleScaledMaxHp(): number {
    return this.enemyVehicleDef.hp + Math.max(0, this.stage - 1) * STAGE_ENEMY_HP_STEP;
  }

  private initBoards(): void {
    this.playerBoard = Array(9).fill(null);
    this.enemyBoard = Array(9).fill(null);

    const pDef = buildVehicleCardDef(this.playerVehicleDef, 'player');
    const eDef = buildVehicleCardDef(this.enemyVehicleDef, 'enemy');
    const pMaxHp = this.playerVehicleDef.hp;
    const pStartHp =
      this.carriedPlayerHp !== null
        ? Math.max(1, Math.min(pMaxHp, this.carriedPlayerHp))
        : pMaxHp;
    const eMaxHp = this.getEnemyVehicleScaledMaxHp();

    // Support Altar keeps AT 0 even on higher stages
    const enemyVehAt =
      this.enemyVehicleDef.at === 0
        ? 0
        : this.enemyVehicleDef.at + (this.stage >= 4 ? 1 : 0);

    this.playerBoard[CENTER_CELL] = {
      uid: nextUid('p_veh'),
      def: pDef,
      side: 'player',
      isVehicle: true,
      vehicleId: this.playerVehicleDef.id,
      vehicleDef: this.playerVehicleDef,
      cellIndex: CENTER_CELL,
      hp: pStartHp,
      maxHp: pMaxHp,
      at: this.playerVehicleDef.at,
      armor: this.playerVehicleDef.armor,
      firstStrike: this.playerVehicleDef.firstStrike,
      attackType: pDef.attackType,
      attackRange: pDef.attackRange,
      attribute: pDef.attribute,
    };

    this.enemyBoard[CENTER_CELL] = {
      uid: nextUid('e_veh'),
      def: { ...eDef, hp: eMaxHp, at: enemyVehAt },
      side: 'enemy',
      isVehicle: true,
      vehicleId: this.enemyVehicleDef.id,
      vehicleDef: this.enemyVehicleDef,
      cellIndex: CENTER_CELL,
      hp: eMaxHp,
      maxHp: eMaxHp,
      at: enemyVehAt,
      armor: this.enemyVehicleDef.armor,
      firstStrike: this.enemyVehicleDef.firstStrike,
      attackType: eDef.attackType,
      attackRange: eDef.attackRange,
      attribute: eDef.attribute,
    };
  }

  public syncBoardAuras(side: BoardSide): void {
    const board = this.getBoard(side);
    const veh = side === 'player' ? this.playerVehicleDef : this.enemyVehicleDef;

    for (let i = 0; i < 9; i++) {
      if (i === CENTER_CELL) continue;
      const unit = board[i];
      if (!unit || unit.isVehicle) continue;

      let auraAt = 0;
      for (const nIdx of getOrthogonalNeighbors(i)) {
        const neighbor = board[nIdx];
        if (neighbor && !neighbor.isVehicle && neighbor.hp > 0 && neighbor.adjacentBuff?.at) {
          auraAt += neighbor.adjacentBuff.at;
        }
      }

      const vehicleAdjustedAt = getEffectiveCardAtForVehicle(unit.def, veh);
      unit.baseAt = unit.def.at;
      unit.at = Math.max(1, vehicleAdjustedAt + (unit.permanentAtBonus ?? 0) + auraAt);
    }
  }

  public getBoard(side: BoardSide): (BoardUnit | null)[] {
    return side === 'player' ? this.playerBoard : this.enemyBoard;
  }

  public getOppositeSide(side: BoardSide): BoardSide {
    return side === 'player' ? 'enemy' : 'player';
  }

  public getPlayerVehicleHp(): number {
    return this.playerBoard[CENTER_CELL]?.hp ?? 0;
  }

  public getPlayerVehicleMaxHp(): number {
    return this.playerBoard[CENTER_CELL]?.maxHp ?? this.playerVehicleDef.hp;
  }

  public getEnemyVehicleHp(): number {
    return this.enemyBoard[CENTER_CELL]?.hp ?? 0;
  }

  public getEnemyVehicleMaxHp(): number {
    return this.enemyBoard[CENTER_CELL]?.maxHp ?? this.getEnemyVehicleScaledMaxHp();
  }

  public addLog(text: string, kind: BattleLogEntry['kind'] = 'info'): void {
    this.logs.unshift({
      id: this.logId++,
      stage: this.stage,
      turn: this.turn,
      text,
      kind,
    });
    if (this.logs.length > 600) {
      this.logs.length = 600;
    }
  }

  public startDraft(): void {
    this.screen = 'draft';
    this.draftStage = 'vehicle';
    this.draftRound = 0;
    this.draftBonusCards = [];
    this.draftChoices = [];
    this.draftSeenIds.clear();
  }

  public pickDraftVehicle(vehicleId: VehicleId): void {
    if (this.screen !== 'draft' || this.draftStage !== 'vehicle') return;
    this.selectedDraftVehicle = getVehicleDefById(vehicleId);
    this.draftStage = 'cards';
    this.draftRound = 1;
    this.draftChoices = getDraftChoices(this.draftSeenIds);
    this.draftChoices.forEach((c) => this.draftSeenIds.add(c.id));
  }

  public pickDraftCard(index: number): boolean {
    if (this.screen !== 'draft' || this.draftStage !== 'cards') return false;
    const card = this.draftChoices[index];
    if (!card) return false;
    this.draftBonusCards.push(card);
    if (this.draftRound >= this.draftMaxRounds) {
      this.startMatch([], {
        guaranteedOpeningHand: [...this.draftBonusCards],
        playerVehicle: this.selectedDraftVehicle,
        enemyVehicle: getRandomVehicleDef(),
        isQuickStart: false,
      });
      return true;
    }
    this.draftRound += 1;
    this.draftChoices = getDraftChoices(this.draftSeenIds);
    this.draftChoices.forEach((c) => this.draftSeenIds.add(c.id));
    return false;
  }

  public getSideMaxManaCap(side: BoardSide): number {
    const veh = side === 'player' ? this.playerVehicleDef : this.enemyVehicleDef;
    return MAX_MANA_CAP + (veh.maxCostDelta ?? 0);
  }

  private getSideMaxMana(side: BoardSide): number {
    const veh = side === 'player' ? this.playerVehicleDef : this.enemyVehicleDef;
    const startDelta = veh.startCostDelta ?? 0;
    const cap = this.getSideMaxManaCap(side);
    return Math.min(cap, this.baseMaxMana + startDelta);
  }

  public startMatch(bonusCards: CardDef[] = [], options: StartMatchOptions = {}): void {
    this.stage = 1;
    this.stagesCleared = 0;
    this.totalRunTurns = 0;
    this.enemiesDefeated = 0;
    this.score = 0;
    this.logs = [];
    this.logId = 1;
    this.matchReport = null;
    this.stageClearSummary = null;
    this.acquiredRewardCards = [];
    this.carriedPlayerHp = null;
    this.playerNextTurnBonusMana = 0;

    const isQuick =
      options.isQuickStart ??
      (!(options.guaranteedOpeningHand && options.guaranteedOpeningHand.length > 0) &&
        !options.playerVehicle);
    this.isQuickStartRun = isQuick;

    // Quick Start uses standard 汎用ビークル (AT 2 / HP 25 / no ability) for both sides;
    // the 5 special vehicles are exclusive to Draft Mode.
    this.playerVehicleDef = options.playerVehicle ?? (isQuick ? DEFAULT_VEHICLE_DEF : getRandomVehicleDef());
    this.enemyVehicleDef = options.enemyVehicle ?? (isQuick ? DEFAULT_VEHICLE_DEF : getRandomVehicleDef());

    // Quick Start: Base 12 cards; Draft Mode: Base 12 cards + 3 drafted cards = 15 cards
    const base12 = buildStarterDeck();
    let extraCards: CardDef[] = [];
    if (options.guaranteedOpeningHand && options.guaranteedOpeningHand.length > 0) {
      extraCards = [...options.guaranteedOpeningHand];
    } else if (bonusCards.length > 0) {
      extraCards = [...bonusCards];
    }

    this.runDeck = [...base12, ...extraCards];
    this.setupStageBattle(options.guaranteedOpeningHand);
  }

  private setupStageBattle(guaranteedOpeningHand?: CardDef[], newlyAcquiredCard?: CardDef): void {
    this.screen = 'playing';
    this.phase = 'deploy';
    this.turn = 1;
    this.baseMaxMana = 3;
    this.playerNextTurnBonusMana = 0;
    this.selectedHandIndex = null;
    this.hoveredPlayerCell = null;
    this.playerFacing = null;
    this.enemyFacing = null;
    this.stageClearSummary = null;
    this.stageUsedHighCost = false;
    this.lastEnemyVehicleHit = '交戦による累積ダメージ';
    this.lastPlayerVehicleHit = '交戦による累積ダメージ';

    this.maxMana = this.getSideMaxMana('player');
    this.mana = this.maxMana;

    this.initBoards();
    this.turnStartPlayerVehHp = this.getPlayerVehicleHp();
    this.turnStartEnemyVehHp = this.getEnemyVehicleHp();

    const starterPool = [...this.runDeck];
    this.hand = [];

    if (guaranteedOpeningHand && guaranteedOpeningHand.length > 0) {
      const remainingPool = [...starterPool];
      for (const drafted of guaranteedOpeningHand) {
        this.hand.push({ uid: nextUid('hand'), def: drafted, fromDraft: true });
        const remIdx = remainingPool.findIndex((c) => c.id === drafted.id);
        if (remIdx !== -1) {
          remainingPool.splice(remIdx, 1);
        }
      }
      this.deck = this.shuffle(remainingPool);

      const hasLowCost = this.hand.some((h) => this.getEffectiveCardCost(h.def, 'player') <= 2);
      if (!hasLowCost) {
        const lowIdx = this.deck.findIndex((c) => this.getEffectiveCardCost(c, 'player') <= 2);
        if (lowIdx !== -1) {
          const [card] = this.deck.splice(lowIdx, 1);
          this.hand.push({ uid: nextUid('hand'), def: card });
        }
      }
      if (this.hand.length < 4) {
        this.drawCards(4 - this.hand.length);
      }
    } else {
      const remainingPool = [...starterPool];
      if (newlyAcquiredCard) {
        const idx = remainingPool.findIndex((c) => c.id === newlyAcquiredCard.id);
        if (idx !== -1) remainingPool.splice(idx, 1);
        this.hand.push({ uid: nextUid('hand'), def: newlyAcquiredCard, fromReward: true });
      }
      this.deck = this.shuffle(remainingPool);
      const lowNeeded = Math.max(
        0,
        2 - this.hand.filter((h) => this.getEffectiveCardCost(h.def, 'player') <= 2).length
      );
      for (let k = 0; k < lowNeeded; k++) {
        const pickIdx = this.deck.findIndex((c) => this.getEffectiveCardCost(c, 'player') <= 2);
        if (pickIdx !== -1) {
          const [card] = this.deck.splice(pickIdx, 1);
          this.hand.push({ uid: nextUid('hand'), def: card });
        }
      }
      if (this.hand.length < 4) {
        this.drawCards(4 - this.hand.length);
      }
    }

    // Seed starter enemy defenders on different faces (scales with stage)
    const cpuPool = getCpuPoolForStage(this.stage);
    const starterMaxCost = this.stage <= 1 ? 2 : this.stage === 2 ? 3 : 4;
    const starterCount = this.stage >= 4 ? 3 : 2;
    const starterCells = this.shuffle([0, 1, 2, 3, 5, 6, 7, 8]).slice(0, starterCount);
    const eligibleStarters = this.shuffle(
      cpuPool.filter((c) => this.getEffectiveCardCost(c, 'enemy') <= starterMaxCost)
    );
    starterCells.forEach((cell, i) => {
      const def = eligibleStarters[i % Math.max(1, eligibleStarters.length)] ?? cpuPool[0];
      this.enemyBoard[cell] = this.createUnitFromDef(def, 'enemy', cell, false);
    });
    this.syncBoardAuras('enemy');

    const eMaxHp = this.getEnemyVehicleMaxHp();
    const enemyTierNote =
      this.stage <= 1
        ? ''
        : this.stage === 2
        ? '【コスト6強敵解禁】'
        : this.stage === 3
        ? '【コスト7強敵解禁】'
        : '【コスト8神話級解禁】';

    this.addLog(
      `═══ STAGE ${this.stage} 開戦！${enemyTierNote} 自軍【${this.playerVehicleDef.name} HP ${this.getPlayerVehicleHp()}/${this.getPlayerVehicleMaxHp()}】 vs 敵軍【${this.enemyVehicleDef.name} HP ${eMaxHp}】 (デッキ${this.runDeck.length}枚) ═══`,
      'system'
    );
    if (guaranteedOpeningHand && guaranteedOpeningHand.length > 0) {
      const names = guaranteedOpeningHand.map((c) => `「${c.name}」`).join('・');
      this.addLog(`ドラフト選出の3枚（${names}）が第1ターンの初期手札に確定！`, 'player');
    }
    if (newlyAcquiredCard) {
      this.addLog(
        `報酬カード「${newlyAcquiredCard.name}」（コスト${newlyAcquiredCard.cost}）をデッキと初期手札に追加！`,
        'player'
      );
    }
    const cellNames = starterCells.map((c) => `[${this.cellLabel(c)}]`).join('・');
    this.addLog(`敵軍が ${cellNames} に前衛を先行配置。`, 'enemy');
  }

  public pickRewardCard(index: number | null): boolean {
    if (this.screen !== 'reward' || !this.stageClearSummary) return false;
    let picked: CardDef | undefined;
    if (index !== null && index >= 0 && index < this.stageClearSummary.rewardChoices.length) {
      picked = this.stageClearSummary.rewardChoices[index];
      this.runDeck.push(picked);
      this.acquiredRewardCards.push(picked.name);
    }

    this.carriedPlayerHp = this.stageClearSummary.hpAfterHeal;
    this.stage += 1;
    this.enemyVehicleDef = this.isQuickStartRun ? DEFAULT_VEHICLE_DEF : getRandomVehicleDef();
    this.setupStageBattle(undefined, picked);
    return true;
  }

  private createUnitFromDef(
    def: CardDef,
    side: BoardSide,
    cellIndex: number,
    justDeployed: boolean,
    deployedFromDraft = false,
    deployedFromReward = false,
    paidCost?: number
  ): BoardUnit {
    const sideVehicle = side === 'player' ? this.playerVehicleDef : this.enemyVehicleDef;
    const effectiveAt = getEffectiveCardAtForVehicle(def, sideVehicle);
    return {
      uid: nextUid(side === 'player' ? 'p' : 'e'),
      def,
      side,
      isVehicle: false,
      cellIndex,
      hp: def.hp,
      maxHp: def.hp,
      at: effectiveAt,
      baseAt: def.at,
      permanentAtBonus: 0,
      attackType: def.attackType,
      attackRange: def.attackRange,
      attribute: def.attribute,
      armor: def.armor,
      antiAirBonus: def.antiAirBonus,
      antiGroundBonus: def.antiGroundBonus,
      firstStrike: def.firstStrike,
      pierce: def.attackRange === 'line' ? false : def.pierce,
      adjacentBuff: def.adjacentBuff,
      onKillEffect: def.onKillEffect,
      justDeployed,
      deployedFromDraft,
      deployedFromReward,
      paidCost: paidCost ?? getEffectiveCardCostForVehicle(def, sideVehicle),
    };
  }

  private shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  public drawCards(count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.hand.length >= MAX_HAND_SIZE) break;
      if (this.deck.length === 0) {
        this.deck = this.shuffle(this.runDeck.length > 0 ? this.runDeck : buildStarterDeck());
        this.addLog(`山札が尽きたためデッキ（全${this.deck.length}枚）を再シャッフル！`, 'info');
      }
      const next = this.deck.pop();
      if (next) {
        this.hand.push({ uid: nextUid('hand'), def: next });
      }
    }
  }

  public selectHandCard(index: number | null): void {
    if (this.phase !== 'deploy') return;
    if (index === null) {
      this.selectedHandIndex = null;
      return;
    }
    const card = this.hand[index];
    if (!card) return;
    if (this.selectedHandIndex === index) {
      this.selectedHandIndex = null;
      return;
    }
    this.selectedHandIndex = index;
  }

  public canDeployTo(handIndex: number, cellIndex: number): boolean {
    if (this.screen !== 'playing' || this.phase !== 'deploy') return false;
    if (cellIndex < 0 || cellIndex > 8 || cellIndex === CENTER_CELL) return false;
    if (this.playerBoard[cellIndex] !== null) return false;
    const card = this.hand[handIndex];
    if (!card) return false;
    const effCost = this.getEffectiveCardCost(card.def, 'player');
    return this.mana >= effCost;
  }

  public deployPlayerCard(handIndex: number, cellIndex: number): BoardUnit | null {
    if (!this.canDeployTo(handIndex, cellIndex)) return null;
    const [card] = this.hand.splice(handIndex, 1);
    const effCost = this.getEffectiveCardCost(card.def, 'player');
    this.mana -= effCost;
    this.selectedHandIndex = null;

    const unit = this.createUnitFromDef(
      card.def,
      'player',
      cellIndex,
      true,
      Boolean(card.fromDraft),
      Boolean(card.fromReward),
      effCost
    );
    this.playerBoard[cellIndex] = unit;

    // Apply on-deploy adjacent HP buff if any
    if (unit.adjacentBuff?.hp) {
      const hpBonus = unit.adjacentBuff.hp;
      const buffedNames: string[] = [];
      for (const nIdx of getOrthogonalNeighbors(cellIndex)) {
        const neighbor = this.playerBoard[nIdx];
        if (neighbor && !neighbor.isVehicle && neighbor.hp > 0) {
          neighbor.maxHp += hpBonus;
          neighbor.hp += hpBonus;
          buffedNames.push(neighbor.def.name);
        }
      }
      if (buffedNames.length > 0) {
        this.addLog(
          `【隣接バフ】「${unit.def.name}」配置効果 → 隣接味方（${buffedNames.join('・')}）のHP+${hpBonus}！`,
          'player'
        );
      }
    }

    this.syncBoardAuras('player');

    const facesStr = getFacesForCell(cellIndex)
      .map((f) => FACING_LABEL[f])
      .join('・');
    const atDiff = unit.at - unit.def.at;
    const buffStr = atDiff > 0 ? ` [AT+${atDiff}→${unit.at}]` : atDiff < 0 ? ` [AT${atDiff}→${unit.at}]` : '';
    const fsStr = unit.firstStrike ? ' [⚡先制]' : '';
    const pierceStr = unit.pierce ? ' [➶貫通]' : '';
    this.addLog(
      `自軍 [${this.cellLabel(cellIndex)}/${facesStr}] に「${unit.def.name}」(${ATTACK_TYPE_LABEL[unit.attackType]}/${ATTACK_RANGE_LABEL[unit.attackRange]}/${ATTRIBUTE_LABEL[unit.attribute]})${fsStr}${pierceStr}${buffStr} を配置！`,
      'player'
    );
    return unit;
  }

  public canRecallPlayerUnit(cellIndex: number): boolean {
    if (this.screen !== 'playing' || this.phase !== 'deploy') return false;
    if (cellIndex < 0 || cellIndex > 8 || cellIndex === CENTER_CELL) return false;
    const unit = this.playerBoard[cellIndex];
    return Boolean(unit && !unit.isVehicle && unit.justDeployed);
  }

  public recallPlayerUnit(cellIndex: number): BoardUnit | null {
    if (!this.canRecallPlayerUnit(cellIndex)) return null;
    const unit = this.playerBoard[cellIndex]!;
    const refund = unit.paidCost ?? this.getEffectiveCardCost(unit.def, 'player');
    this.playerBoard[cellIndex] = null;

    // Revert on-deploy adjacent HP buff if applicable
    if (unit.adjacentBuff?.hp) {
      const hpBonus = unit.adjacentBuff.hp;
      for (const nIdx of getOrthogonalNeighbors(cellIndex)) {
        const neighbor = this.playerBoard[nIdx];
        if (neighbor && !neighbor.isVehicle) {
          neighbor.maxHp = Math.max(1, neighbor.maxHp - hpBonus);
          neighbor.hp = Math.min(neighbor.maxHp, Math.max(1, neighbor.hp - hpBonus));
        }
      }
    }

    this.syncBoardAuras('player');
    this.mana += refund;
    this.hand.push({
      uid: nextUid('hand'),
      def: unit.def,
      fromDraft: unit.deployedFromDraft,
      fromReward: unit.deployedFromReward,
    });
    this.selectedHandIndex = null;
    this.addLog(
      `自軍 [${this.cellLabel(cellIndex)}] の「${unit.def.name}」を手札へ戻した（コスト +${refund} 返還）。`,
      'info'
    );
    return unit;
  }

  public canMovePlayerUnit(fromCell: number, toCell: number): boolean {
    if (this.screen !== 'playing' || this.phase !== 'deploy') return false;
    if (fromCell < 0 || fromCell > 8 || fromCell === CENTER_CELL) return false;
    if (toCell < 0 || toCell > 8 || toCell === CENTER_CELL || toCell === fromCell) return false;
    const unit = this.playerBoard[fromCell];
    if (!unit || unit.isVehicle || !unit.justDeployed) return false;
    return this.playerBoard[toCell] === null;
  }

  public movePlayerUnit(fromCell: number, toCell: number): BoardUnit | null {
    if (!this.canMovePlayerUnit(fromCell, toCell)) return null;
    const unit = this.playerBoard[fromCell]!;

    // Revert on-deploy adjacent HP buff at original position if applicable
    if (unit.adjacentBuff?.hp) {
      const hpBonus = unit.adjacentBuff.hp;
      for (const nIdx of getOrthogonalNeighbors(fromCell)) {
        const neighbor = this.playerBoard[nIdx];
        if (neighbor && !neighbor.isVehicle) {
          neighbor.maxHp = Math.max(1, neighbor.maxHp - hpBonus);
          neighbor.hp = Math.min(neighbor.maxHp, Math.max(1, neighbor.hp - hpBonus));
        }
      }
    }

    this.playerBoard[fromCell] = null;
    unit.cellIndex = toCell;
    this.playerBoard[toCell] = unit;

    // Re-apply on-deploy adjacent HP buff at new position if applicable
    if (unit.adjacentBuff?.hp) {
      const hpBonus = unit.adjacentBuff.hp;
      for (const nIdx of getOrthogonalNeighbors(toCell)) {
        const neighbor = this.playerBoard[nIdx];
        if (neighbor && !neighbor.isVehicle && neighbor.hp > 0) {
          neighbor.maxHp += hpBonus;
          neighbor.hp += hpBonus;
        }
      }
    }

    this.syncBoardAuras('player');

    const facesStr = getFacesForCell(toCell)
      .map((f) => FACING_LABEL[f])
      .join('・');
    this.addLog(
      `自軍 [${this.cellLabel(fromCell)}] → [${this.cellLabel(toCell)}/${facesStr}] へ「${unit.def.name}」を再配置！`,
      'player'
    );
    return unit;
  }

  public canDismissPlayerUnit(cellIndex: number): { ok: boolean; reason?: string; hpCost: number } {
    const hpCost = this.getDismissHpCost();
    if (this.screen !== 'playing' || this.phase !== 'deploy') {
      return { ok: false, reason: '配置フェーズ中のみ使用できます。', hpCost };
    }
    if (cellIndex < 0 || cellIndex > 8 || cellIndex === CENTER_CELL) {
      return { ok: false, reason: '中央ビークルは消去できません。', hpCost };
    }
    const unit = this.playerBoard[cellIndex];
    if (!unit || unit.isVehicle) {
      return { ok: false, reason: '対象ユニットが存在しません。', hpCost };
    }
    if (unit.justDeployed) {
      return { ok: false, reason: '今ターン配置したユニットは無料で手札に戻せます。', hpCost };
    }
    const minHpNeeded = hpCost + 1;
    if (this.getPlayerVehicleHp() < minHpNeeded) {
      return {
        ok: false,
        reason: `自軍ビークルのHPが不足しています（強制消去にはHP${minHpNeeded}以上が必要／消費HP${hpCost}）。`,
        hpCost,
      };
    }
    return { ok: true, hpCost };
  }

  public dismissPlayerUnit(cellIndex: number): BoardUnit | null {
    const check = this.canDismissPlayerUnit(cellIndex);
    if (!check.ok) return null;
    const unit = this.playerBoard[cellIndex]!;
    const veh = this.playerBoard[CENTER_CELL];
    if (!veh || veh.hp < check.hpCost + 1) return null;

    veh.hp -= check.hpCost;
    this.playerBoard[cellIndex] = null;
    this.syncBoardAuras('player');
    this.selectedHandIndex = null;
    this.addLog(
      `【強制消去】自軍ビークルHPを${check.hpCost}消費（残HP ${veh.hp}/${veh.maxHp}）し、[${this.cellLabel(cellIndex)}] の「${unit.def.name}」を消去！`,
      'system'
    );
    return unit;
  }

  public performCpuDeploy(): BoardUnit[] {
    const deployed: BoardUnit[] = [];
    const stageManaBonus = this.stage >= 3 ? 1 : 0;
    const cpuBudget = Math.min(
      this.getSideMaxManaCap('enemy') + 1,
      this.getSideMaxMana('enemy') + stageManaBonus
    );
    let remaining = cpuBudget;
    const maxDeploys = this.stage >= 4 && this.turn >= 5 ? 3 : this.turn >= 3 ? 2 : 1;
    const stagePool = getCpuPoolForStage(this.stage);

    for (let n = 0; n < maxDeploys; n++) {
      const emptyCells: number[] = [];
      for (let i = 0; i < 9; i++) {
        if (i !== CENTER_CELL && this.enemyBoard[i] === null) {
          emptyCells.push(i);
        }
      }
      if (emptyCells.length === 0) break;

      const affordable = stagePool.filter((c) => this.getEffectiveCardCost(c, 'enemy') <= remaining);
      if (affordable.length === 0) break;

      const highTier = affordable.filter((c) => c.cost >= 6);
      const useHighTier =
        n === 0 &&
        highTier.length > 0 &&
        this.stage >= 2 &&
        Math.random() < Math.min(0.68, 0.35 + (this.stage - 2) * 0.12);
      const pickPool = useHighTier ? highTier : affordable;
      const chosenDef = pickPool[Math.floor(Math.random() * pickPool.length)];
      const effCost = this.getEffectiveCardCost(chosenDef, 'enemy');

      const playerOccupiedEmpty = emptyCells.filter((c) => this.playerBoard[c] !== null);
      const pool =
        playerOccupiedEmpty.length > 0 && Math.random() < 0.55 ? playerOccupiedEmpty : emptyCells;
      const cell = pool[Math.floor(Math.random() * pool.length)];

      remaining -= effCost;
      const unit = this.createUnitFromDef(chosenDef, 'enemy', cell, true, false, false, effCost);
      this.enemyBoard[cell] = unit;
      if (unit.adjacentBuff?.hp) {
        const hpBonus = unit.adjacentBuff.hp;
        for (const nIdx of getOrthogonalNeighbors(cell)) {
          const neighbor = this.enemyBoard[nIdx];
          if (neighbor && !neighbor.isVehicle && neighbor.hp > 0) {
            neighbor.maxHp += hpBonus;
            neighbor.hp += hpBonus;
          }
        }
      }
      deployed.push(unit);
      this.syncBoardAuras('enemy');
      const bossTag = chosenDef.cost >= 6 ? `【★コスト${chosenDef.cost}】` : '';
      this.addLog(`敵軍が [${this.cellLabel(cell)}] に${bossTag}「${unit.def.name}」を展開！`, 'enemy');
    }

    return deployed;
  }

  public snapshotTurnStartVehicleHp(): void {
    this.turnStartPlayerVehHp = this.getPlayerVehicleHp();
    this.turnStartEnemyVehHp = this.getEnemyVehicleHp();
    if (!this.stageUsedHighCost) {
      for (const u of this.playerBoard) {
        if (u && !u.isVehicle && u.def.cost >= 4) {
          this.stageUsedHighCost = true;
          break;
        }
      }
    }
  }

  public applyTurnEndVehicleAbilities(): HealEffect[] {
    const heals: HealEffect[] = [];
    const sides: BoardSide[] = ['player', 'enemy'];

    for (const side of sides) {
      const board = this.getBoard(side);
      const veh = board[CENTER_CELL];
      const healAmt = veh?.vehicleDef?.healAdjacent ?? 0;
      if (!veh || veh.hp <= 0 || healAmt <= 0) continue;

      const healedNames: string[] = [];
      for (let i = 0; i < 9; i++) {
        if (i === CENTER_CELL) continue;
        const unit = board[i];
        if (unit && unit.hp > 0 && unit.hp < unit.maxHp) {
          const actual = Math.min(healAmt, unit.maxHp - unit.hp);
          unit.hp += actual;
          heals.push({ side, cell: i, amount: actual, unitName: unit.def.name });
          healedNames.push(unit.def.name);
        }
      }

      if (healedNames.length > 0) {
        const sideLabel = side === 'player' ? '自軍' : '敵軍';
        this.addLog(
          `【${sideLabel}・${veh.vehicleDef!.name}】隣接味方${healedNames.length}体（${healedNames.join('・')}）のHPを+${healAmt}回復！`,
          side === 'player' ? 'player' : 'enemy'
        );
      }
    }

    return heals;
  }

  public logTurnSummary(): void {
    const pNow = this.getPlayerVehicleHp();
    const pMax = this.getPlayerVehicleMaxHp();
    const eNow = this.getEnemyVehicleHp();
    const eMax = this.getEnemyVehicleMaxHp();
    const pDiff = pNow - this.turnStartPlayerVehHp;
    const eDiff = eNow - this.turnStartEnemyVehHp;
    const pDeltaStr = pDiff !== 0 ? ` (${pDiff > 0 ? '+' : ''}${pDiff})` : ' (±0)';
    const eDeltaStr = eDiff !== 0 ? ` (${eDiff > 0 ? '+' : ''}${eDiff})` : ' (±0)';
    this.addLog(
      `ターン${this.turn}結果：自軍${this.playerVehicleDef.shortName} HP ${pNow}/${pMax}${pDeltaStr} ｜ 敵軍${this.enemyVehicleDef.shortName} HP ${eNow}/${eMax}${eDeltaStr}`,
      'system'
    );
  }

  public pickRandomFacings(): { playerFacing: FacingDirection; enemyFacing: FacingDirection } {
    const playerFacing = ALL_FACINGS[Math.floor(Math.random() * ALL_FACINGS.length)];
    const enemyFacing = ALL_FACINGS[Math.floor(Math.random() * ALL_FACINGS.length)];
    this.playerFacing = playerFacing;
    this.enemyFacing = enemyFacing;
    this.addLog(
      `★ 今ターンの交戦面決定！自軍：${FACING_LABEL[playerFacing]} vs 敵軍：${FACING_LABEL[enemyFacing]}（両軍盤面が回転して正面対峙！）`,
      'facing'
    );
    return { playerFacing, enemyFacing };
  }

  public getTurnCombatQueue(): { uid: string; side: BoardSide }[] {
    if (!this.playerFacing || !this.enemyFacing) return [];
    const playerFaceCells = FACING_CELLS[this.playerFacing];
    const enemyFaceCells = FACING_CELLS[this.enemyFacing];

    const firstStrikeUnits: BoardUnit[] = [];
    const normalUnits: BoardUnit[] = [];
    const vehicles: BoardUnit[] = [];

    for (const cell of playerFaceCells) {
      const pu = this.playerBoard[cell];
      if (pu && pu.hp > 0) {
        if (pu.firstStrike) firstStrikeUnits.push(pu);
        else normalUnits.push(pu);
      }
    }
    for (const cell of enemyFaceCells) {
      const eu = this.enemyBoard[cell];
      if (eu && eu.hp > 0) {
        if (eu.firstStrike) firstStrikeUnits.push(eu);
        else normalUnits.push(eu);
      }
    }

    // Center vehicles:
    // - If AT <= 0 (e.g. Sanctuary Altar), does not attack.
    // - If firstStrike (e.g. Crimson Assault Chariot), acts in First Strike priority!
    const pVeh = this.playerBoard[CENTER_CELL];
    if (pVeh && pVeh.hp > 0 && pVeh.at > 0) {
      if (pVeh.firstStrike) firstStrikeUnits.push(pVeh);
      else vehicles.push(pVeh);
    }
    const eVeh = this.enemyBoard[CENTER_CELL];
    if (eVeh && eVeh.hp > 0 && eVeh.at > 0) {
      if (eVeh.firstStrike) firstStrikeUnits.push(eVeh);
      else vehicles.push(eVeh);
    }

    const ordered = [
      ...this.shuffle(firstStrikeUnits),
      ...this.shuffle(normalUnits),
      ...this.shuffle(vehicles),
    ];

    return ordered.map((u) => ({ uid: u.uid, side: u.side }));
  }

  public resolveSingleAttack(attackerUid: string, attackerSide: BoardSide): CombatEvent | null {
    if (!this.playerFacing || !this.enemyFacing) return null;
    const myBoard = this.getBoard(attackerSide);
    const enemySide = this.getOppositeSide(attackerSide);
    const oppBoard = this.getBoard(enemySide);

    const attacker = myBoard.find((u) => u?.uid === attackerUid);
    if (!attacker || attacker.hp <= 0) return null;

    const attackerFacing = attackerSide === 'player' ? this.playerFacing : this.enemyFacing;
    const defenderFacing = enemySide === 'player' ? this.playerFacing : this.enemyFacing;
    const defenderFaceCells = FACING_CELLS[defenderFacing];
    const oppVehicle = oppBoard[CENTER_CELL];

    if (attacker.isVehicle) {
      return this.resolveVehicleAttack(attacker, enemySide, oppBoard, defenderFaceCells, oppVehicle);
    }

    const targets = this.selectTargetsAcrossFace(
      attacker,
      oppBoard,
      defenderFaceCells,
      oppVehicle,
      attackerFacing,
      defenderFacing
    );
    const sideLabel = attackerSide === 'player' ? '自軍' : '敵軍';
    const fsPrefix = attacker.firstStrike ? '⚡[先制] ' : '';

    if (targets.length === 0) {
      let missText = `${fsPrefix}${sideLabel}「${attacker.def.name}」の攻撃は有効な目標に届かなかった（地上近接は空中不可）。`;
      if (attacker.attackRange === 'line') {
        const lineCells = getForwardLineCells(
          attacker.side,
          attacker.cellIndex,
          attackerFacing,
          defenderFacing
        );
        const hasAnyUnitInLine = lineCells.some((c) => {
          const u = oppBoard[c];
          return u !== null && u.hp > 0;
        });
        missText = hasAnyUnitInLine
          ? `${fsPrefix}${sideLabel}「${attacker.def.name}」の前方直線3マス攻撃は有効な目標に届かなかった（地上近接は空中不可）。`
          : `${fsPrefix}${sideLabel}「${attacker.def.name}」の前方直線3マスに敵がおらず空振りした。`;
      }
      return {
        attackerUid: attacker.uid,
        attackerSide,
        attackerCell: attacker.cellIndex,
        attackerIsVehicle: false,
        attackerFirstStrike: Boolean(attacker.firstStrike),
        attackType: attacker.attackType,
        hits: [],
        logText: missText,
        logKind: 'info',
      };
    }

    const hits: CombatTargetHit[] = [];
    const hitSummaries: string[] = [];
    const extraLogs: { text: string; kind: BattleLogEntry['kind'] }[] = [];
    let enemyUnitsKilledThisAttack = 0;

    for (const target of targets) {
      const preHp = target.hp;
      const { amount, bonusText } = computeDamage(attacker, target);
      target.hp = Math.max(0, target.hp - amount);
      const killed = target.hp <= 0;

      if (killed && !target.isVehicle) {
        oppBoard[target.cellIndex] = null;
        this.syncBoardAuras(enemySide);
        enemyUnitsKilledThisAttack += 1;
        if (attackerSide === 'player') {
          this.enemiesDefeated += 1;
          this.score += target.def.cost >= 6 ? 160 : 100;
        }
      }
      if (target.isVehicle && attackerSide === 'player') {
        this.score += amount * 30;
      }

      hits.push({
        side: enemySide,
        cell: target.cellIndex,
        amount,
        bonusText,
        killed,
      });

      const tag = bonusText ? `(${bonusText})` : '';
      const killTag = killed ? '【撃破】' : '';
      const targetName = target.isVehicle
        ? enemySide === 'enemy'
          ? `敵${this.enemyVehicleDef.shortName}`
          : `自軍${this.playerVehicleDef.shortName}`
        : target.def.name;
      hitSummaries.push(`${targetName}に${amount}${tag}${killTag}`);

      if (target.isVehicle) {
        const summary = `${fsPrefix}${sideLabel}「${attacker.def.name}」(${ATTACK_TYPE_LABEL[attacker.attackType]}/${ATTACK_RANGE_LABEL[attacker.attackRange]}) → ${targetName}に${amount}${tag}ダメージ${killTag}`;
        if (enemySide === 'enemy') {
          this.lastEnemyVehicleHit = summary;
        } else {
          this.lastPlayerVehicleHit = summary;
        }
      }

      // Pierce overflow: on 'front' attack, if non-vehicle target is killed with excess damage,
      // excess damage pierces into the opposing vehicle!
      if (
        attacker.pierce &&
        attacker.attackRange === 'front' &&
        !target.isVehicle &&
        killed &&
        amount > preHp &&
        oppVehicle &&
        oppVehicle.hp > 0
      ) {
        const overflow = amount - preHp;
        oppVehicle.hp = Math.max(0, oppVehicle.hp - overflow);
        const vehKilled = oppVehicle.hp <= 0;
        if (attackerSide === 'player') {
          this.score += overflow * 30;
        }
        hits.push({
          side: enemySide,
          cell: CENTER_CELL,
          amount: overflow,
          bonusText: '貫通余剰!',
          killed: vehKilled,
        });
        const vName =
          enemySide === 'enemy'
            ? `敵${this.enemyVehicleDef.shortName}`
            : `自軍${this.playerVehicleDef.shortName}`;
        extraLogs.push({
          text: `【➶貫通余剰】「${attacker.def.name}」の余剰ダメージが${vName}へ${overflow}貫通${vehKilled ? '【撃破】' : ''}！`,
          kind: attackerSide === 'player' ? 'player' : 'enemy',
        });
        const summary = `【貫通余剰】${sideLabel}「${attacker.def.name}」→ ${vName}に${overflow}ダメージ${vehKilled ? '【撃破】' : ''}`;
        if (enemySide === 'enemy') this.lastEnemyVehicleHit = summary;
        else this.lastPlayerVehicleHit = summary;
      }
    }

    // Trigger On-Kill effects if any enemy unit was killed
    if (enemyUnitsKilledThisAttack > 0 && attacker.onKillEffect && attacker.hp > 0) {
      const eff = attacker.onKillEffect;
      const totalAmount = eff.amount * enemyUnitsKilledThisAttack;
      const myVeh = myBoard[CENTER_CELL];
      const logKind: BattleLogEntry['kind'] = attackerSide === 'player' ? 'player' : 'enemy';

      if (eff.type === 'gain_mana') {
        if (attackerSide === 'player') {
          this.playerNextTurnBonusMana += totalAmount;
        }
        extraLogs.push({
          text: `【★撃破時】${sideLabel}「${attacker.def.name}」→ 次ターン開始コスト+${totalAmount}！`,
          kind: logKind,
        });
      } else if (eff.type === 'heal_vehicle' && myVeh && myVeh.hp > 0) {
        const actualHeal = Math.min(totalAmount, myVeh.maxHp - myVeh.hp);
        myVeh.hp += actualHeal;
        if (actualHeal > 0) {
          extraLogs.push({
            text: `【★撃破時】${sideLabel}「${attacker.def.name}」→ ${sideLabel}ビークルHPを+${actualHeal}回復！`,
            kind: logKind,
          });
        }
      } else if (eff.type === 'damage_vehicle' && oppVehicle && oppVehicle.hp > 0) {
        oppVehicle.hp = Math.max(0, oppVehicle.hp - totalAmount);
        const vehKilled = oppVehicle.hp <= 0;
        if (attackerSide === 'player') {
          this.score += totalAmount * 30;
        }
        hits.push({
          side: enemySide,
          cell: CENTER_CELL,
          amount: totalAmount,
          bonusText: '撃破追撃!',
          killed: vehKilled,
        });
        const vName =
          enemySide === 'enemy'
            ? `敵${this.enemyVehicleDef.shortName}`
            : `自軍${this.playerVehicleDef.shortName}`;
        extraLogs.push({
          text: `【★撃破時】${sideLabel}「${attacker.def.name}」→ ${vName}へ追加${totalAmount}ダメージ${vehKilled ? '【撃破】' : ''}！`,
          kind: logKind,
        });
        const summary = `【撃破時追撃】${sideLabel}「${attacker.def.name}」→ ${vName}に${totalAmount}ダメージ${vehKilled ? '【撃破】' : ''}`;
        if (enemySide === 'enemy') this.lastEnemyVehicleHit = summary;
        else this.lastPlayerVehicleHit = summary;
      } else if (eff.type === 'buff_self_at') {
        attacker.permanentAtBonus = (attacker.permanentAtBonus ?? 0) + totalAmount;
        this.syncBoardAuras(attackerSide);
        extraLogs.push({
          text: `【★撃破時】${sideLabel}「${attacker.def.name}」→ 自身のATが+${totalAmount}強化（現在AT ${attacker.at}）！`,
          kind: logKind,
        });
      }
    }

    return {
      attackerUid: attacker.uid,
      attackerSide,
      attackerCell: attacker.cellIndex,
      attackerIsVehicle: false,
      attackerFirstStrike: Boolean(attacker.firstStrike),
      attackType: attacker.attackType,
      hits,
      extraLogs: extraLogs.length > 0 ? extraLogs : undefined,
      logText: `${fsPrefix}${sideLabel}「${attacker.def.name}」(${ATTACK_TYPE_LABEL[attacker.attackType]}/${ATTACK_RANGE_LABEL[attacker.attackRange]}) → ${hitSummaries.join('、')}`,
      logKind: attackerSide === 'player' ? 'player' : 'enemy',
    };
  }

  private resolveVehicleAttack(
    vehicle: BoardUnit,
    enemySide: BoardSide,
    oppBoard: (BoardUnit | null)[],
    faceCells: [number, number, number],
    oppVehicle: BoardUnit | null
  ): CombatEvent {
    const faceEnemies = faceCells
      .map((c) => oppBoard[c])
      .filter((u): u is BoardUnit => u !== null && u.hp > 0);

    const targets: BoardUnit[] = [];
    let modeText = vehicle.firstStrike ? '⚡先制突撃砲撃' : '援護砲撃';

    if (faceEnemies.length > 0) {
      const picked = this.shuffle(faceEnemies).slice(0, Math.min(2, faceEnemies.length));
      targets.push(...picked);
    } else if (oppVehicle && oppVehicle.hp > 0) {
      targets.push(oppVehicle);
      modeText = vehicle.firstStrike ? '⚡無防備面へ先制直撃' : '無防備面へ直接砲撃';
    }

    const hits: CombatTargetHit[] = [];
    const hitSummaries: string[] = [];

    const vehLabel =
      vehicle.side === 'player'
        ? `自軍${this.playerVehicleDef.shortName}`
        : `敵軍${this.enemyVehicleDef.shortName}`;

    for (const target of targets) {
      const { amount, bonusText } = computeDamage(vehicle, target);
      target.hp = Math.max(0, target.hp - amount);
      const killed = target.hp <= 0;
      if (killed && !target.isVehicle) {
        oppBoard[target.cellIndex] = null;
        this.syncBoardAuras(enemySide);
        if (vehicle.side === 'player') {
          this.enemiesDefeated += 1;
          this.score += target.def.cost >= 6 ? 160 : 100;
        }
      }
      if (target.isVehicle && vehicle.side === 'player') {
        this.score += amount * 30;
      }

      hits.push({
        side: enemySide,
        cell: target.cellIndex,
        amount,
        bonusText: target.isVehicle ? '直撃!' : bonusText,
        killed,
      });

      const tag = bonusText ? `(${bonusText})` : '';
      const targetName = target.isVehicle
        ? enemySide === 'enemy'
          ? `敵${this.enemyVehicleDef.shortName}`
          : `自軍${this.playerVehicleDef.shortName}`
        : target.def.name;
      hitSummaries.push(`${targetName}に${amount}${tag}${killed ? '【撃破】' : ''}`);

      if (target.isVehicle) {
        const summary = `【${vehLabel}】${modeText} → ${targetName}に${amount}${tag}ダメージ${killed ? '【撃破】' : ''}`;
        if (enemySide === 'enemy') {
          this.lastEnemyVehicleHit = summary;
        } else {
          this.lastPlayerVehicleHit = summary;
        }
      }
    }

    return {
      attackerUid: vehicle.uid,
      attackerSide: vehicle.side,
      attackerCell: CENTER_CELL,
      attackerIsVehicle: true,
      attackerFirstStrike: Boolean(vehicle.firstStrike),
      attackType: 'aoe',
      hits,
      logText: `【${vehLabel}】${modeText} → ${hitSummaries.join('、')}`,
      logKind: vehicle.side === 'player' ? 'player' : 'enemy',
    };
  }

  private selectTargetsAcrossFace(
    attacker: BoardUnit,
    oppBoard: (BoardUnit | null)[],
    defenderFaceCells: [number, number, number],
    oppVehicle: BoardUnit | null,
    attackerFacing: FacingDirection,
    defenderFacing: FacingDirection
  ): BoardUnit[] {
    const isHittable = (u: BoardUnit | null): u is BoardUnit => {
      if (!u || u.hp <= 0) return false;
      return canHitTarget(attacker.attackType, attacker.attribute, u.attribute);
    };

    const faceLivingAll = defenderFaceCells
      .map((c) => oppBoard[c])
      .filter((u): u is BoardUnit => u !== null && u.hp > 0);
    const faceHittable = faceLivingAll.filter((u) => isHittable(u));

    const opposingCell = getOpposingFaceCell(
      attacker.side,
      attacker.cellIndex,
      attackerFacing,
      defenderFacing
    );
    const directOpp = oppBoard[opposingCell];

    if (attacker.attackRange === 'around') {
      const targets: BoardUnit[] = [...faceHittable];
      if (faceLivingAll.length <= 1 && isHittable(oppVehicle)) {
        targets.push(oppVehicle);
      }
      return targets;
    }

    if (attacker.attackRange === 'line') {
      const lineCells = getForwardLineCells(
        attacker.side,
        attacker.cellIndex,
        attackerFacing,
        defenderFacing
      );
      const targets: BoardUnit[] = [];
      for (const cell of lineCells) {
        const u = oppBoard[cell];
        if (isHittable(u)) {
          targets.push(u);
        }
      }
      return targets;
    }

    // 'front' range:
    if (isHittable(directOpp)) {
      return [directOpp];
    }
    if (faceHittable.length > 0) {
      return [faceHittable[0]];
    }
    if (faceLivingAll.length === 0 && isHittable(oppVehicle)) {
      return [oppVehicle];
    }
    if (!directOpp && isHittable(oppVehicle)) {
      return [oppVehicle];
    }
    return [];
  }

  private finalizeStageClear(decisiveAttack: string, isJudgeWin = false): void {
    const pHp = this.getPlayerVehicleHp();
    const pMax = this.getPlayerVehicleMaxHp();
    const clearBonus = isJudgeWin
      ? 350 + (this.stage - 1) * 150
      : 500 + (this.stage - 1) * 200;
    const speedBonus = Math.max(0, (MAX_TURNS - this.turn) * 60);
    const hpBonus = Math.max(0, pHp) * 35;
    const stageTotalBonus = clearBonus + speedBonus + hpBonus;

    this.score += stageTotalBonus;
    this.stagesCleared += 1;
    this.totalRunTurns += this.turn;

    const hpBeforeHeal = Math.max(0, pHp);
    const hpAfterHeal = Math.min(pMax, Math.max(STAGE_CLEAR_HEAL, hpBeforeHeal + STAGE_CLEAR_HEAL));
    const healAmount = hpAfterHeal - hpBeforeHeal;

    const rewardChoices = getStageRewardChoices(this.stage);
    this.stageClearSummary = {
      stage: this.stage,
      turnsUsed: this.turn,
      decisiveAttack,
      clearBonus,
      speedBonus,
      hpBonus,
      stageTotalBonus,
      totalScore: this.score,
      hpBeforeHeal,
      hpAfterHeal,
      hpMax: pMax,
      healAmount,
      rewardChoices,
    };

    // Pause on final board state until the player clicks 「リザルトへ」
    this.phase = 'victory';
    this.screen = 'playing';

    this.addLog(
      `★ STAGE ${this.stage} クリア！（+${stageTotalBonus} pt：勝利+${clearBonus} / 速攻+${speedBonus} / 残HP+${hpBonus}）累計 ${this.score} pt`,
      'system'
    );
    this.addLog(
      `次ステージ進出時に自軍ビークル修復：HP ${hpBeforeHeal} → ${hpAfterHeal}/${pMax}（+${healAmount}回復）`,
      'player'
    );
  }

  public isWaitingForResult(): boolean {
    return this.screen === 'playing' && (this.phase === 'victory' || this.phase === 'defeat');
  }

  public openStageResult(): 'reward' | 'gameover' | null {
    if (this.screen !== 'playing') return null;
    if (this.phase === 'victory') {
      if (this.stageClearSummary) {
        const pVeh = this.playerBoard[CENTER_CELL];
        if (pVeh) {
          pVeh.hp = this.stageClearSummary.hpAfterHeal;
        }
      }
      this.screen = 'reward';
      return 'reward';
    }
    if (this.phase === 'defeat') {
      this.screen = 'gameover';
      return 'gameover';
    }
    return null;
  }

  private finalizeReport(outcome: 'victory' | 'defeat', decisiveAttack: string): void {
    const pHp = this.getPlayerVehicleHp();
    const pMax = this.getPlayerVehicleMaxHp();
    const eHp = this.getEnemyVehicleHp();
    const eMax = this.getEnemyVehicleMaxHp();
    this.totalRunTurns += this.turn;

    this.matchReport = {
      outcome,
      decisiveAttack,
      stageReached: this.stage,
      stagesCleared: this.stagesCleared,
      totalTurns: this.turn,
      totalRunTurns: this.totalRunTurns,
      enemiesDefeated: this.enemiesDefeated,
      playerVehicleName: this.playerVehicleDef.name,
      playerVehicleHp: pHp,
      playerVehicleMaxHp: pMax,
      enemyVehicleName: this.enemyVehicleDef.name,
      enemyVehicleHp: eHp,
      enemyVehicleMaxHp: eMax,
      score: this.score,
      acquiredCards: [...this.acquiredRewardCards],
    };

    const label = outcome === 'victory' ? '勝因レポート' : '敗因レポート';
    this.addLog(
      `【${label}】到達 STAGE ${this.stage} ｜ 累計 ${this.score} pt ｜ 決め手：${decisiveAttack}`,
      'system'
    );
  }

  public checkOutcome(): 'victory' | 'defeat' | null {
    const enemyHp = this.getEnemyVehicleHp();
    const playerHp = this.getPlayerVehicleHp();

    if (enemyHp <= 0 && playerHp <= 0) {
      this.addLog(`相討ちの末、STAGE ${this.stage} の敵軍ビークルを先に撃破！`, 'system');
      this.finalizeStageClear(this.lastEnemyVehicleHit, false);
      return 'victory';
    }
    if (enemyHp <= 0) {
      this.addLog(`STAGE ${this.stage} 完全勝利！敵軍ビークルを撃破した！`, 'system');
      this.finalizeStageClear(this.lastEnemyVehicleHit, false);
      return 'victory';
    }
    if (playerHp <= 0) {
      this.phase = 'defeat';
      this.screen = 'playing';
      this.addLog(`STAGE ${this.stage} にて敗北… 自軍ビークルが撃破されてしまった。`, 'system');
      this.finalizeReport('defeat', this.lastPlayerVehicleHit);
      return 'defeat';
    }
    if (this.turn >= MAX_TURNS && (this.phase === 'battle' || this.phase === 'turn_end')) {
      const judgeText = `規定${MAX_TURNS}ターン終了による残HP判定（自軍 ${playerHp} vs 敵軍 ${enemyHp}）`;
      if (playerHp > enemyHp) {
        this.addLog(
          `規定ターン終了！残HP判定で STAGE ${this.stage} 勝利（自軍 ${playerHp} vs 敵軍 ${enemyHp}）`,
          'system'
        );
        this.finalizeStageClear(judgeText, true);
        return 'victory';
      }
      this.phase = 'defeat';
      this.screen = 'playing';
      this.addLog(`規定ターン終了… 残HP判定で敗北（自軍 ${playerHp} vs 敵軍 ${enemyHp}）`, 'system');
      this.finalizeReport('defeat', judgeText);
      return 'defeat';
    }
    return null;
  }

  public advanceToNextTurn(): void {
    this.turn += 1;
    this.baseMaxMana = Math.min(MAX_MANA_CAP, this.baseMaxMana + 1);
    this.maxMana = this.getSideMaxMana('player');
    const bonusMana = this.playerNextTurnBonusMana;
    this.playerNextTurnBonusMana = 0;
    this.mana = this.maxMana + bonusMana;
    this.phase = 'deploy';
    this.selectedHandIndex = null;
    this.playerFacing = null;
    this.enemyFacing = null;
    for (const u of this.playerBoard) {
      if (u) u.justDeployed = false;
    }
    for (const u of this.enemyBoard) {
      if (u) u.justDeployed = false;
    }
    this.drawCards(2);
    const cmdTag = this.playerVehicleDef.id === 'command' ? ' [魔導司令+1]' : '';
    const heavyTag = this.playerVehicleDef.id === 'heavy' ? ' [重装上限7]' : '';
    const bonusTag = bonusMana > 0 ? ` [撃破ボーナス+${bonusMana}]` : '';
    this.addLog(
      `―― ターン ${this.turn} 開始（コスト ${this.mana}/${this.maxMana}${cmdTag}${heavyTag}${bonusTag}）――`,
      'system'
    );
  }

  public cellLabel(cellIndex: number): string {
    const labels = ['北西', '北', '北東', '西', '中央', '東', '南西', '南', '南東'];
    return labels[cellIndex] ?? `${cellIndex + 1}`;
  }
}
