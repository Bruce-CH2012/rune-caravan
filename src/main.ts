import {
  ACHIEVEMENT_DEFS,
  AchievementDef,
  AchievementSaveData,
  evaluateNewAchievements,
  getAvailableTitles,
  getUnlockedCount,
  isTitleUnlocked,
  loadAchievements,
  loadAchievementsSync,
  mergeAchievementData,
  resetAchievements,
  saveAchievements,
} from './achievements';
import { sound } from './audio';
import {
  ATTACK_RANGE_LABEL,
  ATTACK_TYPE_ICON,
  ATTACK_TYPE_LABEL,
  ATTRIBUTE_ICON,
  ATTRIBUTE_LABEL,
  CARD_POOL,
  DEFAULT_VEHICLE_DEF,
  FACING_CELLS,
  FACING_LABEL,
  FACING_SHORT_LABEL,
  getBoardRotationDeg,
  getCardTraitBadges,
  getEffectiveCardAtForVehicle,
  getEffectiveCardCostForVehicle,
  INITIAL_BASE_DECK_SIZE,
  INITIAL_TOTAL_DECK_SIZE,
  renderCardSvgIcon,
  VEHICLE_DEFS,
} from './cards';
import {
  CENTER_CELL,
  GameEngine,
  getFacesForCell,
  MAX_TURNS,
  VEHICLE_MAX_HP,
} from './engine';
import { pickRandomFlavorLine } from './flavor';
import { loadStats, loadStatsSync, resetStats, SavedStats, saveStats } from './platform';
import {
  buildShareScoreText,
  copyTextToClipboard,
  fetchOnlineRankings,
  formatModeLabel,
  generateRunId,
  loadSavedNickname,
  RankingEntry,
  RankingMode,
  sanitizeNickname,
  saveNickname,
  submitOnlineScore,
} from './ranking';
import { getTipDef, KEYWORD_TIP_LIST } from './tips';
import { AttackType, BoardSide, BoardUnit, CardDef, TutorialStep, VehicleDef } from './types';
import { VfxCanvas } from './vfx';

class RuneCaravanApp {
  private engine = new GameEngine();
  private vfx: VfxCanvas;
  private stats: SavedStats = loadStatsSync();
  private achievements: AchievementSaveData = loadAchievementsSync();
  private runStartBestScore = 0;
  private lastSyncedRunKills = 0;
  private lastSyncedRunScore = 0;

  private paused = false;
  private rafId = 0;
  private lastTs = 0;

  // Board rotation & engagement state
  private playerBoardRot = 0;
  private enemyBoardRot = 0;
  private boardsEngaged = false;

  // Stage 1 Quick Start tutorial state
  private tutorialStep: TutorialStep = 'inactive';
  private tutorialSkipped = false;

  // Random world-building flavor overlay state
  private flavorOverlayOpen = false;
  private currentFlavorText = '';

  // Battle log ON/OFF toggle state
  private logEnabled = true;

  // Post-match result view state
  private resultTab: 'report' | 'log' = 'report';
  private resultMinimized = false;

  // Deck & Help modal states
  private deckModalOpen = false;
  private deckModalTab: 'pile' | 'full' = 'pile';
  private helpModalOpen = false;
  private helpModalTab: 'keywords' | 'rules' | 'vehicles' = 'keywords';

  // Achievements & Titles modal & toast state
  private achievementsModalOpen = false;
  private achievementsModalTab: 'list' | 'titles' = 'list';
  private achievementToastQueue: AchievementDef[] = [];
  private activeToastVisible = false;
  private activeToastTimer: number | null = null;

  // Online ranking state
  private rankingModalOpen = false;
  private rankingLoading = false;
  private rankingEntries: RankingEntry[] = [];
  private rankingError: string | null = null;
  private currentRunId = generateRunId();
  private submittedRunIds = new Set<string>();
  private submittingRanking = false;
  private lastSubmittedRunId: string | null = null;
  private rankingSubmitMessage: { kind: 'ok' | 'err' | 'info'; text: string } | null = null;

  // Floating Tips popover state
  private activeTipKey: string | null = null;
  private activeTipAnchor: HTMLElement | null = null;
  private tipPinned = false;

  // Pending forced-dismiss target cell
  private pendingDismissCell: number | null = null;
  private resetScoreModalOpen = false;
  private statsResetRequested = false;

  // Unit detail modal target (board unit or hand card)
  private unitDetailTarget:
    | { kind: 'board'; side: BoardSide; cellIndex: number }
    | { kind: 'hand'; handIndex: number }
    | null = null;

  // Pointer-based drag & drop state (hand-to-board deployment OR board-to-board repositioning)
  private dragState:
    | {
        kind: 'hand';
        pointerId: number;
        pointerType: string;
        handIndex: number;
        cardUid: string;
        cardDef: CardDef;
        affordable: boolean;
        startX: number;
        startY: number;
        startScrollLeft: number;
        currentX: number;
        currentY: number;
        maxDist: number;
        gestureMode: 'pending' | 'scroll' | 'drag';
        isDragging: boolean;
        hoverCell: number | null;
        sourceEl: HTMLElement;
        ghostEl: HTMLElement | null;
      }
    | {
        kind: 'board';
        pointerId: number;
        pointerType: string;
        fromCell: number;
        unitUid: string;
        cardDef: CardDef;
        startX: number;
        startY: number;
        currentX: number;
        currentY: number;
        maxDist: number;
        isDragging: boolean;
        hoverCell: number | null;
        sourceEl: HTMLElement;
        ghostEl: HTMLElement | null;
      }
    | null = null;
  private suppressNextHandClick = false;
  private suppressNextBoardClick = false;

  // Battle playback queue (deterministic timer driven by update(dt))
  private battleQueue: { uid: string; side: BoardSide }[] = [];
  private battleStepTimer = 0;
  private phaseTimer = 0;
  private activeAttacker: { side: BoardSide; cell: number; attackType: AttackType } | null = null;
  private hitCells = new Set<string>();
  private hitClearTimer = 0;
  private vehicleFlashTimer: { player: number; enemy: number } = { player: 0, enemy: 0 };

  // DOM elements
  private elStageText!: HTMLElement;
  private elScoreText!: HTMLElement;
  private elPlayerVehiclePlate!: HTMLElement;
  private elEnemyVehiclePlate!: HTMLElement;
  private elPlayerVehicleLabel!: HTMLElement;
  private elEnemyVehicleLabel!: HTMLElement;
  private elPlayerBoardSub!: HTMLElement;
  private elEnemyBoardSub!: HTMLElement;
  private elPlayerHpBar!: HTMLElement;
  private elPlayerHpText!: HTMLElement;
  private elEnemyHpBar!: HTMLElement;
  private elEnemyHpText!: HTMLElement;
  private elTurnText!: HTMLElement;
  private elPhasePill!: HTMLElement;
  private elBoardsRow!: HTMLElement;
  private elPlayerGrid!: HTMLElement;
  private elEnemyGrid!: HTMLElement;
  private elPlayerCompass!: HTMLElement;
  private elEnemyCompass!: HTMLElement;
  private elVsDivider!: HTMLElement;
  private elFacingBanner!: HTMLElement;
  private elVsFacingBox!: HTMLElement;
  private elVsFacingLabel!: HTMLElement;
  private elVsFacingValue!: HTMLElement;
  private elLogPanel!: HTMLElement;
  private elLogList!: HTMLElement;
  private elBtnHelpOpen!: HTMLButtonElement;
  private elBtnLogToggle!: HTMLButtonElement;
  private elBtnBgmToggle!: HTMLButtonElement;
  private elBtnSeToggle!: HTMLButtonElement;
  private elManaText!: HTMLElement;
  private elManaGems!: HTMLElement;
  private elDeckPileText!: HTMLElement;
  private elBtnDeckOpen!: HTMLButtonElement;
  private elHandCards!: HTMLElement;
  private elHudBottom!: HTMLElement;
  private elBtnBattle!: HTMLButtonElement;
  private elInspectBar!: HTMLElement;

  // Tips popover
  private elTipPopover!: HTMLElement;
  private elTipPopoverTitle!: HTMLElement;
  private elTipPopoverBody!: HTMLElement;
  private elBtnTipClose!: HTMLButtonElement;

  private elTitleOverlay!: HTMLElement;
  private elTitleRecord!: HTMLElement;
  private elDraftOverlay!: HTMLElement;
  private elDraftFrame!: HTMLElement;
  private elDraftTitleText!: HTMLElement;
  private elDraftStep!: HTMLElement;
  private elDraftSub!: HTMLElement;
  private elDraftSelectedVehicle!: HTMLElement;
  private elDraftChoices!: HTMLElement;

  private elRewardOverlay!: HTMLElement;
  private elRewardBadge!: HTMLElement;
  private elRewardTitle!: HTMLElement;
  private elRewardSummaryStrip!: HTMLElement;
  private elRewardHealBanner!: HTMLElement;
  private elRewardChoices!: HTMLElement;
  private elBtnRewardDeck!: HTMLButtonElement;
  private elBtnRewardSkip!: HTMLButtonElement;

  private elResultOverlay!: HTMLElement;
  private elResultBadge!: HTMLElement;
  private elResultTitle!: HTMLElement;
  private elResultDesc!: HTMLElement;
  private elBtnTabReport!: HTMLButtonElement;
  private elBtnTabLog!: HTMLButtonElement;
  private elResultPanelReport!: HTMLElement;
  private elResultPanelLog!: HTMLElement;
  private elResultReportBox!: HTMLElement;
  private elResultLogMeta!: HTMLElement;
  private elResultLogList!: HTMLElement;
  private elResultMiniBar!: HTMLElement;
  private elResultMiniLabel!: HTMLElement;

  private elDismissModal!: HTMLElement;
  private elDismissUnitInfo!: HTMLElement;
  private elDismissDesc!: HTMLElement;
  private elDismissHpPreview!: HTMLElement;
  private elBtnDismissConfirm!: HTMLButtonElement;
  private elBtnDismissCancel!: HTMLButtonElement;

  // Score reset confirmation modal
  private elResetScoreModal!: HTMLElement;
  private elBtnResetScoreConfirm!: HTMLButtonElement;
  private elBtnResetScoreCancel!: HTMLButtonElement;

  // Mobile unit detail modal
  private elUnitDetailModal!: HTMLElement;
  private elUnitDetailKicker!: HTMLElement;
  private elUnitDetailTitle!: HTMLElement;
  private elUnitDetailBody!: HTMLElement;
  private elUnitDetailActions!: HTMLElement;
  private elBtnUnitDetailClose!: HTMLButtonElement;

  // Deck viewer modal
  private elDeckModal!: HTMLElement;
  private elDeckSummaryStrip!: HTMLElement;
  private elBtnDeckTabPile!: HTMLButtonElement;
  private elBtnDeckTabFull!: HTMLButtonElement;
  private elDeckCardList!: HTMLElement;

  // Help modal
  private elHelpModal!: HTMLElement;
  private elBtnHelpTabKeywords!: HTMLButtonElement;
  private elBtnHelpTabRules!: HTMLButtonElement;
  private elBtnHelpTabVehicles!: HTMLButtonElement;
  private elHelpBody!: HTMLElement;

  // Online ranking UI & modal
  private elRankingNicknameInput!: HTMLInputElement;
  private elBtnSubmitRanking!: HTMLButtonElement;
  private elBtnResultRanking!: HTMLButtonElement;
  private elRankingSubmitStatus!: HTMLElement;
  private elRankingModal!: HTMLElement;
  private elBtnRankingRefresh!: HTMLButtonElement;
  private elRankingModalBody!: HTMLElement;

  // Achievements & Titles modal + toast
  private elAchievementsModal!: HTMLElement;
  private elAchievementsSummary!: HTMLElement;
  private elBtnAchTabList!: HTMLButtonElement;
  private elBtnAchTabTitles!: HTMLButtonElement;
  private elAchievementsBody!: HTMLElement;
  private elAchievementToastContainer!: HTMLElement;
  private elResultSelectedTitle!: HTMLElement;
  private elBtnResultAchievements!: HTMLButtonElement;
  private elBtnResultChangeTitle!: HTMLButtonElement;

  // Stage 1 Quick Start tutorial
  private elManaPanel!: HTMLElement;
  private elTutorialLayer!: HTMLElement;
  private elTutorialBubble!: HTMLElement;
  private elTutorialStepBadge!: HTMLElement;
  private elTutorialText!: HTMLElement;
  private elTutorialActions!: HTMLElement;
  private elBtnTutorialNext!: HTMLButtonElement;
  private elBtnTutorialSkip!: HTMLButtonElement;

  // Final board pause bar & world-building flavor overlay
  private elStageEndBar!: HTMLElement;
  private elStageEndBadge!: HTMLElement;
  private elStageEndText!: HTMLElement;
  private elBtnToResult!: HTMLButtonElement;
  private elFlavorOverlay!: HTMLElement;
  private elFlavorText!: HTMLElement;
  private elBtnFlavorProceed!: HTMLButtonElement;

  private playerCellEls: HTMLElement[] = [];
  private enemyCellEls: HTMLElement[] = [];

  constructor() {
    const canvas = document.getElementById('vfx-canvas') as HTMLCanvasElement;
    this.vfx = new VfxCanvas(canvas);
    this.logEnabled = window.innerWidth >= 1160;
    this.bindDom();
    this.buildGridsDom();
    this.bindEvents();
    this.registerWindowHandle();
    this.hydrateStats();

    this.applyLogVisibility();
    this.applyAudioButtons();
    this.applyBoardRotation();
    this.renderAll();
    this.syncBoardCenters();

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private isVerticalClashLayout(): boolean {
    return window.matchMedia('(max-width: 768px) and (orientation: portrait), (max-width: 540px)').matches;
  }

  private isMobileTouchInspectMode(): boolean {
    return window.matchMedia('(max-width: 720px), (hover: none) and (pointer: coarse)').matches;
  }

  private bindDom(): void {
    this.elStageText = document.getElementById('stage-text')!;
    this.elScoreText = document.getElementById('score-text')!;
    this.elPlayerVehiclePlate = document.getElementById('player-vehicle-plate')!;
    this.elEnemyVehiclePlate = document.getElementById('enemy-vehicle-plate')!;
    this.elPlayerVehicleLabel = document.getElementById('player-vehicle-label')!;
    this.elEnemyVehicleLabel = document.getElementById('enemy-vehicle-label')!;
    this.elPlayerBoardSub = document.getElementById('player-board-sub')!;
    this.elEnemyBoardSub = document.getElementById('enemy-board-sub')!;
    this.elPlayerHpBar = document.getElementById('player-hp-bar')!;
    this.elPlayerHpText = document.getElementById('player-hp-text')!;
    this.elEnemyHpBar = document.getElementById('enemy-hp-bar')!;
    this.elEnemyHpText = document.getElementById('enemy-hp-text')!;
    this.elTurnText = document.getElementById('turn-text')!;
    this.elPhasePill = document.getElementById('phase-pill')!;
    this.elBoardsRow = document.getElementById('boards-row')!;
    this.elPlayerGrid = document.getElementById('player-grid')!;
    this.elEnemyGrid = document.getElementById('enemy-grid')!;
    this.elPlayerCompass = document.getElementById('player-compass-wrap')!;
    this.elEnemyCompass = document.getElementById('enemy-compass-wrap')!;
    this.elVsDivider = document.getElementById('vs-divider')!;
    this.elFacingBanner = document.getElementById('facing-banner')!;
    this.elVsFacingBox = document.getElementById('vs-facing-box')!;
    this.elVsFacingLabel = this.elVsFacingBox.querySelector('.vs-facing-label') as HTMLElement;
    this.elVsFacingValue = document.getElementById('vs-facing-value')!;
    this.elLogPanel = document.getElementById('battle-log-panel')!;
    this.elLogList = document.getElementById('log-list')!;
    this.elBtnHelpOpen = document.getElementById('btn-help-open') as HTMLButtonElement;
    this.elBtnLogToggle = document.getElementById('btn-log-toggle') as HTMLButtonElement;
    this.elBtnBgmToggle = document.getElementById('btn-bgm-toggle') as HTMLButtonElement;
    this.elBtnSeToggle = document.getElementById('btn-se-toggle') as HTMLButtonElement;
    this.elManaPanel = document.querySelector('.mana-panel') as HTMLElement;
    this.elManaText = document.getElementById('mana-text')!;
    this.elManaGems = document.getElementById('mana-gems')!;
    this.elDeckPileText = document.getElementById('deck-pile-text')!;
    this.elBtnDeckOpen = document.getElementById('btn-deck-open') as HTMLButtonElement;
    this.elHandCards = document.getElementById('hand-cards')!;
    this.elHudBottom = document.getElementById('hud-bottom')!;
    this.elBtnBattle = document.getElementById('btn-battle') as HTMLButtonElement;
    this.elInspectBar = document.getElementById('inspect-bar')!;

    this.elTipPopover = document.getElementById('tip-popover')!;
    this.elTipPopoverTitle = document.getElementById('tip-popover-title')!;
    this.elTipPopoverBody = document.getElementById('tip-popover-body')!;
    this.elBtnTipClose = document.getElementById('btn-tip-close') as HTMLButtonElement;

    this.elTitleOverlay = document.getElementById('title-overlay')!;
    this.elTitleRecord = document.getElementById('title-record')!;
    this.elDraftOverlay = document.getElementById('draft-overlay')!;
    this.elDraftFrame = document.getElementById('draft-frame')!;
    this.elDraftTitleText = document.getElementById('draft-title-text')!;
    this.elDraftStep = document.getElementById('draft-step')!;
    this.elDraftSub = document.getElementById('draft-sub')!;
    this.elDraftSelectedVehicle = document.getElementById('draft-selected-vehicle')!;
    this.elDraftChoices = document.getElementById('draft-choices')!;

    this.elRewardOverlay = document.getElementById('reward-overlay')!;
    this.elRewardBadge = document.getElementById('reward-badge')!;
    this.elRewardTitle = document.getElementById('reward-title')!;
    this.elRewardSummaryStrip = document.getElementById('reward-summary-strip')!;
    this.elRewardHealBanner = document.getElementById('reward-heal-banner')!;
    this.elRewardChoices = document.getElementById('reward-choices')!;
    this.elBtnRewardDeck = document.getElementById('btn-reward-deck') as HTMLButtonElement;
    this.elBtnRewardSkip = document.getElementById('btn-reward-skip') as HTMLButtonElement;

    this.elResultOverlay = document.getElementById('result-overlay')!;
    this.elResultBadge = document.getElementById('result-badge')!;
    this.elResultTitle = document.getElementById('result-title')!;
    this.elResultDesc = document.getElementById('result-desc')!;
    this.elBtnTabReport = document.getElementById('btn-tab-report') as HTMLButtonElement;
    this.elBtnTabLog = document.getElementById('btn-tab-log') as HTMLButtonElement;
    this.elResultPanelReport = document.getElementById('result-panel-report')!;
    this.elResultPanelLog = document.getElementById('result-panel-log')!;
    this.elResultReportBox = document.getElementById('result-report-box')!;
    this.elResultLogMeta = document.getElementById('result-log-meta')!;
    this.elResultLogList = document.getElementById('result-log-list')!;
    this.elResultMiniBar = document.getElementById('result-mini-bar')!;
    this.elResultMiniLabel = document.getElementById('result-mini-label')!;

    this.elDismissModal = document.getElementById('dismiss-modal')!;
    this.elDismissUnitInfo = document.getElementById('dismiss-unit-info')!;
    this.elDismissDesc = document.getElementById('dismiss-modal-desc')!;
    this.elDismissHpPreview = document.getElementById('dismiss-hp-preview')!;
    this.elBtnDismissConfirm = document.getElementById('btn-dismiss-confirm') as HTMLButtonElement;
    this.elBtnDismissCancel = document.getElementById('btn-dismiss-cancel') as HTMLButtonElement;

    this.elResetScoreModal = document.getElementById('reset-score-modal')!;
    this.elBtnResetScoreConfirm = document.getElementById('btn-reset-score-confirm') as HTMLButtonElement;
    this.elBtnResetScoreCancel = document.getElementById('btn-reset-score-cancel') as HTMLButtonElement;

    this.elUnitDetailModal = document.getElementById('unit-detail-modal')!;
    this.elUnitDetailKicker = document.getElementById('unit-detail-kicker')!;
    this.elUnitDetailTitle = document.getElementById('unit-detail-title')!;
    this.elUnitDetailBody = document.getElementById('unit-detail-body')!;
    this.elUnitDetailActions = document.getElementById('unit-detail-actions')!;
    this.elBtnUnitDetailClose = document.getElementById('btn-unit-detail-close') as HTMLButtonElement;

    this.elDeckModal = document.getElementById('deck-modal')!;
    this.elDeckSummaryStrip = document.getElementById('deck-summary-strip')!;
    this.elBtnDeckTabPile = document.getElementById('btn-deck-tab-pile') as HTMLButtonElement;
    this.elBtnDeckTabFull = document.getElementById('btn-deck-tab-full') as HTMLButtonElement;
    this.elDeckCardList = document.getElementById('deck-card-list')!;

    this.elHelpModal = document.getElementById('help-modal')!;
    this.elBtnHelpTabKeywords = document.getElementById('btn-help-tab-keywords') as HTMLButtonElement;
    this.elBtnHelpTabRules = document.getElementById('btn-help-tab-rules') as HTMLButtonElement;
    this.elBtnHelpTabVehicles = document.getElementById('btn-help-tab-vehicles') as HTMLButtonElement;
    this.elHelpBody = document.getElementById('help-body')!;

    this.elRankingNicknameInput = document.getElementById('ranking-nickname-input') as HTMLInputElement;
    this.elBtnSubmitRanking = document.getElementById('btn-submit-ranking') as HTMLButtonElement;
    this.elBtnResultRanking = document.getElementById('btn-result-ranking') as HTMLButtonElement;
    this.elRankingSubmitStatus = document.getElementById('ranking-submit-status')!;
    this.elRankingModal = document.getElementById('ranking-modal')!;
    this.elBtnRankingRefresh = document.getElementById('btn-ranking-refresh') as HTMLButtonElement;
    this.elRankingModalBody = document.getElementById('ranking-modal-body')!;

    this.elAchievementsModal = document.getElementById('achievements-modal')!;
    this.elAchievementsSummary = document.getElementById('achievements-summary')!;
    this.elBtnAchTabList = document.getElementById('btn-ach-tab-list') as HTMLButtonElement;
    this.elBtnAchTabTitles = document.getElementById('btn-ach-tab-titles') as HTMLButtonElement;
    this.elAchievementsBody = document.getElementById('achievements-body')!;
    this.elAchievementToastContainer = document.getElementById('achievement-toast-container')!;
    this.elResultSelectedTitle = document.getElementById('result-selected-title')!;
    this.elBtnResultAchievements = document.getElementById('btn-result-achievements') as HTMLButtonElement;
    this.elBtnResultChangeTitle = document.getElementById('btn-result-change-title') as HTMLButtonElement;
    this.elRankingNicknameInput.value = loadSavedNickname();

    this.elTutorialLayer = document.getElementById('tutorial-layer')!;
    this.elTutorialBubble = document.getElementById('tutorial-bubble')!;
    this.elTutorialStepBadge = document.getElementById('tutorial-step-badge')!;
    this.elTutorialText = document.getElementById('tutorial-text')!;
    this.elTutorialActions = document.getElementById('tutorial-actions')!;
    this.elBtnTutorialNext = document.getElementById('btn-tutorial-next') as HTMLButtonElement;
    this.elBtnTutorialSkip = document.getElementById('btn-tutorial-skip') as HTMLButtonElement;

    this.elStageEndBar = document.getElementById('stage-end-bar')!;
    this.elStageEndBadge = document.getElementById('stage-end-badge')!;
    this.elStageEndText = document.getElementById('stage-end-text')!;
    this.elBtnToResult = document.getElementById('btn-to-result') as HTMLButtonElement;

    this.elFlavorOverlay = document.getElementById('flavor-overlay')!;
    this.elFlavorText = document.getElementById('flavor-text')!;
    this.elBtnFlavorProceed = document.getElementById('btn-flavor-proceed') as HTMLButtonElement;
  }

  private buildGridsDom(): void {
    this.elPlayerGrid.innerHTML = '';
    this.elEnemyGrid.innerHTML = '';
    this.playerCellEls = [];
    this.enemyCellEls = [];

    for (let i = 0; i < 9; i++) {
      const pCell = document.createElement('div');
      pCell.className = 'grid-cell';
      pCell.dataset.cell = String(i);
      pCell.setAttribute('role', 'gridcell');
      pCell.addEventListener('pointerdown', (e) => this.onPlayerCellPointerDown(e, i, pCell));
      pCell.addEventListener('click', () => this.onPlayerCellClick(i));
      pCell.addEventListener('mouseenter', () => this.onCellHover('player', i));
      pCell.addEventListener('mouseleave', () => this.onCellHover(null, null));
      this.elPlayerGrid.appendChild(pCell);
      this.playerCellEls.push(pCell);

      const eCell = document.createElement('div');
      eCell.className = 'grid-cell';
      eCell.dataset.cell = String(i);
      eCell.setAttribute('role', 'gridcell');
      eCell.addEventListener('click', () => this.onEnemyCellClick(i));
      eCell.addEventListener('mouseenter', () => this.onCellHover('enemy', i));
      eCell.addEventListener('mouseleave', () => this.onCellHover(null, null));
      this.elEnemyGrid.appendChild(eCell);
      this.enemyCellEls.push(eCell);
    }
  }

  private bindEvents(): void {
    const unlockOnce = () => {
      sound.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    window.addEventListener('resize', () => {
      this.vfx.resize();
      if (this.boardsEngaged && this.engine.playerFacing && this.engine.enemyFacing) {
        const vertical = this.isVerticalClashLayout();
        const pRot = getBoardRotationDeg('player', this.engine.playerFacing, vertical);
        const eRot = getBoardRotationDeg('enemy', this.engine.enemyFacing, vertical);
        this.setBoardRotation(pRot, eRot, true);
      }
      this.syncBoardCenters();
      this.hideTipPopover();
      this.updateTutorialUI();
      this.positionInspectBar();
    });

    window.addEventListener('pointermove', (e) => this.onGlobalPointerMove(e));
    window.addEventListener('touchmove', (e) => this.onGlobalTouchMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.onGlobalPointerUp(e));
    window.addEventListener('pointercancel', (e) => this.onGlobalPointerCancel(e));
    window.addEventListener('blur', () => this.cancelActiveDrag());

    this.elBtnTutorialSkip.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.skipTutorial();
    });

    this.elBtnTutorialNext.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.advanceTutorialByButton();
    });

    this.elBtnToResult.addEventListener('click', () => {
      sound.unlock();
      this.proceedToResult();
    });

    this.elBtnFlavorProceed.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.dismissFlavorOverlay();
    });

    // Global delegated Keyword Tips (unified click/tap on board, hand, and inside detail modals)
    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (this.elTipPopover.contains(target)) return;

      const tipEl = target.closest<HTMLElement>('[data-tip]');
      if (tipEl && tipEl.dataset.tip) {
        // Stop propagation so clicking/tapping a keyword tag inside a card, board token, or modal opens the tip cleanly
        e.stopPropagation();
        e.preventDefault();
        sound.unlock();
        sound.playSelect();
        if (this.tipPinned && this.activeTipKey === tipEl.dataset.tip && this.activeTipAnchor === tipEl) {
          this.hideTipPopover();
        } else {
          this.showTipPopover(tipEl.dataset.tip, tipEl, true);
        }
        return;
      }

      if (this.activeTipKey !== null) {
        this.hideTipPopover();
      }
    }, true);

    this.elBtnTipClose.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      sound.playSelect();
      this.hideTipPopover();
    });

    // Title & flow buttons
    document.getElementById('btn-start-quick')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.startQuickBattle();
    });

    document.getElementById('btn-start-draft')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.startDraftMode();
    });

    document.getElementById('btn-title-help')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openHelpModal('keywords');
    });

    document.getElementById('btn-title-achievements')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openAchievementsModal('list');
    });

    document.getElementById('btn-title-ranking')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openRankingModal();
    });

    document.getElementById('btn-score-reset')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openResetScoreModal();
    });

    this.elBtnResetScoreConfirm.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.closeResetScoreModal();
      void this.resetAllStats();
    });

    this.elBtnResetScoreCancel.addEventListener('click', () => {
      sound.playSelect();
      this.closeResetScoreModal();
    });

    this.elResetScoreModal.addEventListener('click', (e) => {
      if (e.target === this.elResetScoreModal) {
        this.closeResetScoreModal();
      }
    });

    document.getElementById('btn-replay')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.startQuickBattle();
    });

    document.getElementById('btn-mini-replay')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.startQuickBattle();
    });

    document.getElementById('btn-to-draft')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.startDraftMode();
    });

    this.elBtnRewardDeck.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openDeckModal('full');
    });

    this.elBtnRewardSkip.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.pickRewardCard(null);
    });

    this.elBtnTabReport.addEventListener('click', () => {
      sound.playSelect();
      this.resultTab = 'report';
      this.applyResultViewState();
    });

    this.elBtnTabLog.addEventListener('click', () => {
      sound.playSelect();
      this.resultTab = 'log';
      this.applyResultViewState();
    });

    document.getElementById('btn-result-minimize')!.addEventListener('click', () => {
      sound.playSelect();
      this.resultMinimized = true;
      if (!this.logEnabled) {
        this.setLogEnabled(true);
      }
      this.applyResultViewState();
    });

    document.getElementById('btn-result-restore')!.addEventListener('click', () => {
      sound.playSelect();
      this.resultMinimized = false;
      this.applyResultViewState();
    });

    // Dismiss modal
    this.elBtnDismissConfirm.addEventListener('click', () => {
      sound.unlock();
      if (this.pendingDismissCell !== null) {
        const cell = this.pendingDismissCell;
        this.closeDismissModal();
        this.dismissUnit(cell);
      }
    });

    this.elBtnDismissCancel.addEventListener('click', () => {
      sound.playSelect();
      this.closeDismissModal();
    });

    this.elDismissModal.addEventListener('click', (e) => {
      if (e.target === this.elDismissModal) {
        this.closeDismissModal();
      }
    });

    // Mobile unit detail modal
    this.elBtnUnitDetailClose.addEventListener('click', () => {
      sound.playSelect();
      this.closeUnitDetailModal();
    });

    this.elUnitDetailModal.addEventListener('click', (e) => {
      if (e.target === this.elUnitDetailModal) {
        this.closeUnitDetailModal();
      }
    });

    // Deck modal
    this.elBtnDeckOpen.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openDeckModal('pile');
    });

    document.getElementById('btn-deck-close')!.addEventListener('click', () => {
      sound.playSelect();
      this.closeDeckModal();
    });

    this.elDeckModal.addEventListener('click', (e) => {
      if (e.target === this.elDeckModal) {
        this.closeDeckModal();
      }
    });

    this.elBtnDeckTabPile.addEventListener('click', () => {
      sound.playSelect();
      this.deckModalTab = 'pile';
      this.renderDeckModal();
    });

    this.elBtnDeckTabFull.addEventListener('click', () => {
      sound.playSelect();
      this.deckModalTab = 'full';
      this.renderDeckModal();
    });

    // Help modal
    this.elBtnHelpOpen.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openHelpModal('keywords');
    });

    document.getElementById('btn-help-close')!.addEventListener('click', () => {
      sound.playSelect();
      this.closeHelpModal();
    });

    this.elHelpModal.addEventListener('click', (e) => {
      if (e.target === this.elHelpModal) {
        this.closeHelpModal();
      }
    });

    this.elBtnHelpTabKeywords.addEventListener('click', () => {
      sound.playSelect();
      this.helpModalTab = 'keywords';
      this.renderHelpModal();
    });

    this.elBtnHelpTabRules.addEventListener('click', () => {
      sound.playSelect();
      this.helpModalTab = 'rules';
      this.renderHelpModal();
    });

    this.elBtnHelpTabVehicles.addEventListener('click', () => {
      sound.playSelect();
      this.helpModalTab = 'vehicles';
      this.renderHelpModal();
    });

    // Online ranking modal & result submission
    this.elBtnResultRanking.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openRankingModal();
    });

    this.elBtnSubmitRanking.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      void this.submitCurrentRunRanking();
    });

    this.elRankingNicknameInput.addEventListener('input', () => {
      saveNickname(this.elRankingNicknameInput.value);
    });

    this.elRankingNicknameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !this.elBtnSubmitRanking.disabled) {
        e.preventDefault();
        sound.unlock();
        sound.playSelect();
        void this.submitCurrentRunRanking();
      }
    });

    document.getElementById('btn-ranking-close')!.addEventListener('click', () => {
      sound.playSelect();
      this.closeRankingModal();
    });

    this.elBtnRankingRefresh.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      void this.refreshRankingModal();
    });

    this.elRankingModal.addEventListener('click', (e) => {
      if (e.target === this.elRankingModal) {
        this.closeRankingModal();
      }
    });

    // Achievements & Titles modal
    this.elBtnResultAchievements.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openAchievementsModal('list');
    });

    this.elBtnResultChangeTitle.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.openAchievementsModal('titles');
    });

    document.getElementById('btn-achievements-close')!.addEventListener('click', () => {
      sound.playSelect();
      this.closeAchievementsModal();
    });

    this.elAchievementsModal.addEventListener('click', (e) => {
      if (e.target === this.elAchievementsModal) {
        this.closeAchievementsModal();
      }
    });

    this.elBtnAchTabList.addEventListener('click', () => {
      sound.playSelect();
      this.achievementsModalTab = 'list';
      this.renderAchievementsModal();
    });

    this.elBtnAchTabTitles.addEventListener('click', () => {
      sound.playSelect();
      this.achievementsModalTab = 'titles';
      this.renderAchievementsModal();
    });

    // Battle & utility buttons
    this.elBtnBattle.addEventListener('click', () => {
      sound.unlock();
      this.startBattlePhase();
    });

    this.elBtnLogToggle.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.toggleLog();
    });

    document.getElementById('btn-log-close')!.addEventListener('click', () => {
      sound.unlock();
      sound.playSelect();
      this.setLogEnabled(false);
    });

    this.elBtnBgmToggle.addEventListener('click', () => {
      sound.unlock();
      this.toggleBgm();
      sound.playSelect();
    });

    this.elBtnSeToggle.addEventListener('click', () => {
      sound.unlock();
      const enabled = this.toggleSe();
      if (enabled) sound.playSelect();
    });

    window.addEventListener('keydown', (e) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        if (e.key === 'Escape') {
          activeEl.blur();
        }
        return;
      }

      if (this.flavorOverlayOpen) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          sound.unlock();
          sound.playSelect();
          this.dismissFlavorOverlay();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (this.dragState?.isDragging) {
          this.cancelActiveDrag();
          return;
        }
        if (this.activeTipKey !== null) {
          this.hideTipPopover();
          return;
        }
        if (this.achievementsModalOpen) {
          this.closeAchievementsModal();
          return;
        }
        if (this.rankingModalOpen) {
          this.closeRankingModal();
          return;
        }
        if (this.resetScoreModalOpen) {
          this.closeResetScoreModal();
          return;
        }
        if (this.helpModalOpen) {
          this.closeHelpModal();
          return;
        }
        if (this.deckModalOpen) {
          this.closeDeckModal();
          return;
        }
        if (this.unitDetailTarget !== null) {
          this.closeUnitDetailModal();
          return;
        }
        if (this.pendingDismissCell !== null) {
          this.closeDismissModal();
          return;
        }
      }
      if (
        this.achievementsModalOpen ||
        this.rankingModalOpen ||
        this.resetScoreModalOpen ||
        this.pendingDismissCell !== null ||
        this.unitDetailTarget !== null ||
        this.deckModalOpen ||
        this.helpModalOpen
      ) {
        return;
      }

      if (this.engine.isWaitingForResult() && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        sound.unlock();
        this.proceedToResult();
        return;
      }

      if (e.key === '?' || e.key === '/') {
        this.openHelpModal('keywords');
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        sound.unlock();
        this.toggleBgm();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        sound.unlock();
        this.toggleSe();
        return;
      }
      if (this.engine.screen !== 'playing') return;
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        if (idx < this.engine.hand.length) {
          this.onHandCardTap(idx);
        }
      } else if ((e.key === ' ' || e.key === 'Enter') && this.engine.phase === 'deploy') {
        e.preventDefault();
        this.startBattlePhase();
      } else if (e.key === 'l' || e.key === 'L') {
        this.toggleLog();
      } else if (e.key === 'd' || e.key === 'D') {
        this.openDeckModal('pile');
      }
    });
  }

  private hasActiveModal(): boolean {
    return (
      this.unitDetailTarget !== null ||
      this.deckModalOpen ||
      this.helpModalOpen ||
      this.rankingModalOpen ||
      this.achievementsModalOpen ||
      this.pendingDismissCell !== null ||
      this.resetScoreModalOpen ||
      this.flavorOverlayOpen
    );
  }

  // ==================== TIPS POPOVER ====================
  private showTipPopover(tipKey: string, anchorEl: HTMLElement, pinned: boolean): void {
    const def = getTipDef(tipKey);
    if (!def) return;
    this.activeTipKey = tipKey;
    this.activeTipAnchor = anchorEl;
    this.tipPinned = pinned;

    this.elTipPopoverTitle.textContent = `${def.icon} ${def.label}`;
    this.elTipPopoverBody.textContent = def.detailDesc;
    this.elTipPopover.classList.remove('hidden');

    const anchor = anchorEl.getBoundingClientRect();
    const popRect = this.elTipPopover.getBoundingClientRect();
    const pad = 10;

    let left = anchor.left + anchor.width / 2 - popRect.width / 2;
    left = Math.max(pad, Math.min(window.innerWidth - popRect.width - pad, left));

    let top = anchor.top - popRect.height - 10;
    if (top < pad) {
      top = anchor.bottom + 10;
    }
    if (top + popRect.height > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - popRect.height - pad);
    }

    this.elTipPopover.style.left = `${Math.round(left)}px`;
    this.elTipPopover.style.top = `${Math.round(top)}px`;
  }

  private hideTipPopover(): void {
    this.activeTipKey = null;
    this.activeTipAnchor = null;
    this.tipPinned = false;
    if (this.elTipPopover) {
      this.elTipPopover.classList.add('hidden');
    }
  }

  // ==================== DECK VIEWER MODAL ====================
  public openDeckModal(defaultTab: 'pile' | 'full' = 'pile'): void {
    this.hideTipPopover();
    this.deckModalOpen = true;
    this.deckModalTab = defaultTab;
    this.elDeckModal.classList.remove('hidden');
    this.renderDeckModal();
    this.updateTutorialUI();
  }

  private closeDeckModal(): void {
    this.deckModalOpen = false;
    this.hideTipPopover();
    if (this.elDeckModal) {
      this.elDeckModal.classList.add('hidden');
    }
    this.updateTutorialUI();
  }

  private renderDeckModal(): void {
    const remainingCount = this.engine.getDeckRemainingCount();
    const totalCount = this.engine.getDeckTotalCount();
    const isPile = this.deckModalTab === 'pile';

    this.elBtnDeckTabPile.textContent = `残り山札（${remainingCount}枚）`;
    this.elBtnDeckTabFull.textContent = `デッキ全体（${totalCount}枚）`;
    this.elBtnDeckTabPile.classList.toggle('active', isPile);
    this.elBtnDeckTabPile.setAttribute('aria-selected', String(isPile));
    this.elBtnDeckTabFull.classList.toggle('active', !isPile);
    this.elBtnDeckTabFull.setAttribute('aria-selected', String(!isPile));

    const sourceList = isPile ? this.engine.deck : this.engine.runDeck;
    const airCount = sourceList.filter((c) => c.attribute === 'air').length;
    const groundCount = sourceList.length - airCount;
    const highCount = sourceList.filter((c) => c.cost >= 6).length;

    this.elDeckSummaryStrip.innerHTML = `
      <span class="deck-stat-chip">山札 <strong>${remainingCount}</strong> / 総数 <strong>${totalCount}</strong>枚</span>
      <span class="deck-stat-chip">▲地上 <strong>${groundCount}</strong> / ✧空中 <strong>${airCount}</strong></span>
      <span class="deck-stat-chip">★高ｺｽﾄ(6〜8) <strong>${highCount}</strong>枚</span>
    `;

    // Group cards by id and sort by effective cost ascending
    const grouped = new Map<string, { def: CardDef; count: number }>();
    for (const c of sourceList) {
      const existing = grouped.get(c.id);
      if (existing) existing.count += 1;
      else grouped.set(c.id, { def: c, count: 1 });
    }

    const sorted = Array.from(grouped.values()).sort((a, b) => {
      const ca = this.engine.getEffectiveCardCost(a.def, 'player');
      const cb = this.engine.getEffectiveCardCost(b.def, 'player');
      if (ca !== cb) return ca - cb;
      return a.def.name.localeCompare(b.def.name, 'ja');
    });

    if (sorted.length === 0) {
      this.elDeckCardList.innerHTML =
        '<div class="deck-empty-msg">現在の残り山札は0枚です（次回ドロー時にデッキ全体が自動リシャッフルされます）</div>';
      return;
    }

    const veh = this.engine.playerVehicleDef;
    this.elDeckCardList.innerHTML = sorted
      .map(({ def: c, count }) => {
        const effCost = getEffectiveCardCostForVehicle(c, veh);
        const effAt = getEffectiveCardAtForVehicle(c, veh);
        const costClass = effCost < c.cost ? ' cost-reduced' : '';
        const atClass = effAt > c.at ? ' buffed' : effAt < c.at ? ' debuffed' : '';
        const traits = getCardTraitBadges(c);
        const traitHtml = traits
          .map(
            (t) =>
              `<span class="card-trait-pill tip-badge ${t.cssClass ?? ''}" data-tip="${t.tipKey}">${t.text}</span>`
          )
          .join('');
        return `
          <div class="deck-card-row type-${c.attackType}${c.cost >= 6 ? ' cost-legend' : ''}">
            <div class="deck-row-left">
              <span class="card-cost-gem${c.cost >= 6 ? ' cost-gem-legend' : ''}${costClass}">${effCost}</span>
              <div class="deck-row-icon type-${c.attackType}">${renderCardSvgIcon(c.icon)}</div>
              <div class="deck-row-info">
                <div class="deck-row-name-line">
                  <strong class="deck-row-name">${c.name}</strong>
                  <span class="deck-row-count">×${count}</span>
                </div>
                <div class="deck-row-badges">
                  <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]}${ATTRIBUTE_LABEL[c.attribute]}</span>
                  <span class="card-type-pill pill-type-${c.attackType} tip-badge" data-tip="${c.attackType}">${ATTACK_TYPE_ICON[c.attackType]}${ATTACK_TYPE_LABEL[c.attackType]}</span>
                  <span class="card-range-pill tip-badge" data-tip="${c.attackRange}">${ATTACK_RANGE_LABEL[c.attackRange]}</span>
                  ${traitHtml}
                </div>
              </div>
            </div>
            <div class="deck-row-stats">
              <span class="card-stat-box stat-at${atClass}">AT ${effAt}</span>
              <span class="card-stat-box stat-hp">HP ${c.hp}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // ==================== HELP MODAL (?) ====================
  public openHelpModal(defaultTab: 'keywords' | 'rules' | 'vehicles' = 'keywords'): void {
    this.hideTipPopover();
    this.helpModalOpen = true;
    this.helpModalTab = defaultTab;
    this.elHelpModal.classList.remove('hidden');
    this.renderHelpModal();
    this.updateTutorialUI();
  }

  private closeHelpModal(): void {
    this.helpModalOpen = false;
    this.hideTipPopover();
    if (this.elHelpModal) {
      this.elHelpModal.classList.add('hidden');
    }
    this.updateTutorialUI();
  }

  private renderHelpModal(): void {
    this.elBtnHelpTabKeywords.classList.toggle('active', this.helpModalTab === 'keywords');
    this.elBtnHelpTabKeywords.setAttribute('aria-selected', String(this.helpModalTab === 'keywords'));
    this.elBtnHelpTabRules.classList.toggle('active', this.helpModalTab === 'rules');
    this.elBtnHelpTabRules.setAttribute('aria-selected', String(this.helpModalTab === 'rules'));
    this.elBtnHelpTabVehicles.classList.toggle('active', this.helpModalTab === 'vehicles');
    this.elBtnHelpTabVehicles.setAttribute('aria-selected', String(this.helpModalTab === 'vehicles'));

    if (this.helpModalTab === 'keywords') {
      const kwHtml = KEYWORD_TIP_LIST.map(
        (k) => `
          <div class="help-kw-card">
            <div class="help-kw-head">
              <span class="help-kw-badge cat-${k.category}">${k.icon} ${k.label}</span>
              <span class="help-kw-short">${k.shortDesc}</span>
            </div>
            <p class="help-kw-desc">${k.detailDesc}</p>
          </div>
        `
      ).join('');
      this.elHelpBody.innerHTML = `
        <p class="help-intro">ゲーム中のキーワードや属性バッジをタップ（PCではホバー）すると、いつでも効果Tipsを確認できます。</p>
        <div class="help-kw-grid">${kwHtml}</div>
      `;
    } else if (this.helpModalTab === 'rules') {
      this.elHelpBody.innerHTML = `
        <div class="help-rules-list">
          <div class="help-rule-block">
            <h3>1. 3×3盤面の回転とランダム交戦面</h3>
            <p>「バトル開始」を押すと、自軍・敵軍それぞれで「北・東・南・西」から交戦面がランダムに1面選ばれ、両盤面が回転して正面対峙します。選ばれた3マスのユニット同士が激突します。</p>
          </div>
          <div class="help-rule-block">
            <h3>2. 角マスは「2面兼任」の要所</h3>
            <p>四隅（北西・北東・南西・南東）に配置したユニットは、隣接する2つの交戦面どちらが選ばれても戦闘に参加できます。主力や重装タンクは角マス配置が強力です。</p>
          </div>
          <div class="help-rule-block">
            <h3>3. 交戦時の行動順（⚡先制 → 通常 → ビークル）</h3>
            <p>①【先制】を持つユニット（および紅蓮の突撃戦車）が最速で攻撃 → ②通常ユニット → ③最後に通常の中央ビークルの順に行動します。攻撃順は敵味方ランダムです。先制で敵を倒せば反撃を受けません。</p>
          </div>
          <div class="help-rule-block">
            <h3>4. 手札戻し＆強制消去</h3>
            <p>同じターンに配置したユニットはタップで無料回収（コスト全額返還）可能。前ターン以前からいるユニットは、自軍ビークルHPを消費（通常HP1／魔導司令艦はHP2）して強制消去し空きマスを作れます。</p>
          </div>
          <div class="help-rule-block">
            <h3>5. デッキ構成と勝ち抜き連戦</h3>
            <p>クイックスタートは「基本12枚＋汎用ビークル（AT 2 / HP 25）」で開始。ドラフトモードは「基本12枚＋ドラフト3枚＝15枚」＆特殊ビークル5種から選択できます。敵ビークル撃破でステージクリアとなり、報酬カード1枚をデッキに追加して次ステージへ進みます。</p>
          </div>
        </div>
      `;
    } else {
      const vehHtml = VEHICLE_DEFS.map(
        (v) => `
          <div class="help-veh-card" style="border-color:${v.accent}88;">
            <div class="help-veh-head">
              <div class="help-veh-icon" style="color:${v.accent};">${renderCardSvgIcon(v.icon)}</div>
              <div>
                <div class="help-veh-name">${v.name}</div>
                <div class="help-veh-stats">初期HP <strong>${v.hp}</strong> ／ AT <strong>${v.at}</strong>${v.firstStrike ? '（⚡先制）' : ''}${v.armor ? `（🛡重装-${v.armor}）` : ''}</div>
              </div>
            </div>
            <div class="help-veh-merit">▲ 強み：${v.merit}</div>
            <div class="help-veh-demerit">▼ 制約：${v.demerit}</div>
          </div>
        `
      ).join('');
      this.elHelpBody.innerHTML = `
        <p class="help-intro">特殊ビークル5種は<strong>ドラフトモード専用</strong>です（クイックスタートでは敵味方ともに能力なしの「汎用ビークル AT2/HP25」を使用します）。</p>
        <div class="help-veh-grid">${vehHtml}</div>
      `;
    }
  }

  // ==================== ONLINE RANKING MODAL & SUBMISSION ====================
  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private getCurrentRunRankingSummary(): {
    hasCurrentRun: boolean;
    score: number;
    stage: number;
    vehicle: string;
    mode: RankingMode;
  } {
    const report = this.engine.matchReport;
    const hasCurrentRun = this.engine.screen === 'gameover' || report !== null;
    const score = report?.score ?? this.engine.score;
    const stage = report?.stageReached ?? this.engine.stage;
    const vehicle = report?.playerVehicleName ?? this.engine.playerVehicleDef.name;
    const mode: RankingMode = this.engine.isQuickStartRun ? 'quick' : 'draft';
    return { hasCurrentRun, score, stage, vehicle, mode };
  }

  public openRankingModal(): void {
    this.hideTipPopover();
    this.rankingModalOpen = true;
    this.elRankingModal.classList.remove('hidden');
    this.updateTutorialUI();
    void this.refreshRankingModal();
  }

  private closeRankingModal(): void {
    this.rankingModalOpen = false;
    this.hideTipPopover();
    if (this.elRankingModal) {
      this.elRankingModal.classList.add('hidden');
    }
    this.updateTutorialUI();
  }

  private async refreshRankingModal(): Promise<void> {
    this.rankingLoading = true;
    this.rankingError = null;
    this.elBtnRankingRefresh.disabled = true;
    this.renderRankingModal();

    const result = await fetchOnlineRankings();
    this.rankingLoading = false;
    this.elBtnRankingRefresh.disabled = false;

    if (result.ok) {
      this.rankingEntries = result.entries;
      this.rankingError = null;
    } else {
      this.rankingError = result.errorMessage ?? 'オンラインランキングを取得できませんでした。';
    }
    this.renderRankingModal();
  }

  private buildLocalFallbackHtml(errorText: string, copyBtnId: string, feedbackId: string): string {
    const run = this.getCurrentRunRankingSummary();
    const highScoreVal = Math.max(this.stats.bestScore, run.hasCurrentRun ? run.score : 0);
    const bestStageVal = Math.max(1, this.stats.bestStage, run.hasCurrentRun ? run.stage : 1);
    const titleStr = this.achievements.selectedTitle;
    const currentRunLine = run.hasCurrentRun
      ? `<span>今回の記録：<strong>${run.score.toLocaleString()} pt</strong>（STAGE ${run.stage}／${this.escapeHtml(run.vehicle)}／${formatModeLabel(run.mode)}）</span>`
      : '';

    return `
      <div class="ranking-fallback-box">
        <div class="ranking-error-banner">⚠ ${this.escapeHtml(errorText)}</div>
        <div class="ranking-local-best">
          <div class="ranking-local-best-title">✦ ローカル自己ベスト記録（オフライン表示）</div>
          <div class="ranking-local-best-stats">
            <span>装備称号：<span class="ranking-title-badge">【${this.escapeHtml(titleStr)}】</span></span>
            <span>自己ベスト：<strong>${highScoreVal.toLocaleString()} pt</strong></span>
            <span>最高到達：<strong>STAGE ${bestStageVal}</strong></span>
            <span>通算クリア：<strong>${this.stats.wins}</strong></span>
            ${currentRunLine}
          </div>
        </div>
        <div class="ranking-copy-row">
          <button type="button" id="${copyBtnId}" class="ranking-copy-btn">📋 スコアテキストコピー</button>
          <span id="${feedbackId}" class="ranking-copy-feedback" aria-live="polite"></span>
        </div>
      </div>
    `;
  }

  private async copyCurrentScoreText(feedbackEl: HTMLElement | null): Promise<void> {
    const run = this.getCurrentRunRankingSummary();
    const nickname = this.elRankingNicknameInput?.value ?? loadSavedNickname();
    const text = buildShareScoreText({
      hasCurrentRun: run.hasCurrentRun,
      nickname,
      title: this.achievements.selectedTitle,
      score: run.score,
      stage: run.stage,
      vehicle: run.vehicle,
      mode: run.mode,
      bestScore: Math.max(this.stats.bestScore, run.hasCurrentRun ? run.score : 0),
      bestStage: Math.max(this.stats.bestStage, run.hasCurrentRun ? run.stage : 1),
      wins: this.stats.wins,
    });
    const ok = await copyTextToClipboard(text);
    if (feedbackEl) {
      feedbackEl.textContent = ok
        ? 'スコアテキストをコピーしました！'
        : 'コピーに失敗しました（ブラウザ権限をご確認ください）';
    }
  }

  private renderRankingModal(): void {
    if (this.rankingLoading) {
      this.elRankingModalBody.innerHTML =
        '<div class="ranking-loading">✦ オンラインランキングを読み込み中…</div>';
      return;
    }

    if (this.rankingError) {
      this.elRankingModalBody.innerHTML = this.buildLocalFallbackHtml(
        this.rankingError,
        'btn-ranking-modal-copy',
        'ranking-modal-copy-feedback'
      );
      const copyBtn = document.getElementById('btn-ranking-modal-copy');
      const feedbackEl = document.getElementById('ranking-modal-copy-feedback');
      copyBtn?.addEventListener('click', () => {
        sound.playSelect();
        void this.copyCurrentScoreText(feedbackEl);
      });
      return;
    }

    console.log(`[Ranking] Rendering ${this.rankingEntries.length} entries`);

    if (this.rankingEntries.length === 0) {
      this.elRankingModalBody.innerHTML =
        '<div class="ranking-empty">まだ登録されたスコアがありません。最初の記録を刻みましょう！</div>';
      return;
    }

    const rowsHtml = this.rankingEntries
      .map((entry, idx) => {
        const rankNum = Number(entry.rank) || idx + 1;
        const rankClass =
          rankNum === 1 ? ' rank-1' : rankNum === 2 ? ' rank-2' : rankNum === 3 ? ' rank-3' : '';
        const isMine =
          Boolean(this.lastSubmittedRunId && entry.runId && entry.runId === this.lastSubmittedRunId);
        const safeNickname = String(entry.nickname || 'AAA');
        const safeScore = Number(entry.score) || 0;
        const safeStage = Number(entry.stage) || 1;
        const safeVehicle = String(entry.vehicle || '汎用ビークル');
        const safeMode = String(entry.mode || 'quick');
        const modeNorm = safeMode.toLowerCase() === 'draft' ? 'draft' : 'quick';
        const rawTitle = typeof entry.title === 'string' ? entry.title.trim() : '';
        const displayTitle = rawTitle || (isMine ? this.achievements.selectedTitle : '');
        const titleHtml = displayTitle
          ? `<span class="ranking-title-badge" title="${this.escapeHtml(displayTitle)}">【${this.escapeHtml(displayTitle)}】</span>`
          : '';
        const fullTooltip = displayTitle ? `【${displayTitle}】 ${safeNickname}` : safeNickname;
        return `
          <tr class="${isMine ? 'ranking-row-mine' : ''}">
            <td class="ranking-rank-cell"><span class="rank-badge${rankClass}">${rankNum}</span></td>
            <td class="ranking-name-cell" title="${this.escapeHtml(fullTooltip)}">
              <div class="ranking-player-wrap">
                ${titleHtml}
                <span class="ranking-nickname-text">${this.escapeHtml(safeNickname)}</span>
              </div>
            </td>
            <td class="ranking-score-cell">${safeScore.toLocaleString()} pt</td>
            <td class="ranking-stage-cell">STAGE ${safeStage}</td>
            <td class="ranking-vehicle-cell">${this.escapeHtml(safeVehicle)}</td>
            <td><span class="ranking-mode-pill mode-${modeNorm}">${this.escapeHtml(formatModeLabel(safeMode))}</span></td>
          </tr>
        `;
      })
      .join('');

    this.elRankingModalBody.innerHTML = `
      <div class="ranking-table-wrap">
        <table class="ranking-table" aria-label="オンラインランキング一覧">
          <thead>
            <tr>
              <th>順位</th>
              <th>称号・ニックネーム</th>
              <th>SCORE</th>
              <th>STAGE</th>
              <th>ビークル</th>
              <th>モード</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  private renderResultRankingBox(): void {
    const alreadySubmitted = this.submittedRunIds.has(this.currentRunId);

    if (this.elResultSelectedTitle) {
      this.elResultSelectedTitle.textContent = `【${this.achievements.selectedTitle}】`;
    }

    if (document.activeElement !== this.elRankingNicknameInput && !this.elRankingNicknameInput.value) {
      this.elRankingNicknameInput.value = loadSavedNickname();
    }

    this.elRankingNicknameInput.disabled = this.submittingRanking || alreadySubmitted;
    this.elBtnSubmitRanking.disabled = this.submittingRanking || alreadySubmitted;
    this.elBtnSubmitRanking.classList.toggle('submitted', alreadySubmitted);

    if (this.submittingRanking) {
      this.elBtnSubmitRanking.textContent = '送信中…';
    } else if (alreadySubmitted) {
      this.elBtnSubmitRanking.textContent = '登録済み ✓';
    } else {
      this.elBtnSubmitRanking.textContent = 'ランキングに登録';
    }

    if (!this.rankingSubmitMessage) {
      this.elRankingSubmitStatus.innerHTML = '';
      return;
    }

    if (this.rankingSubmitMessage.kind === 'ok') {
      this.elRankingSubmitStatus.innerHTML = `<span class="ranking-status-ok">✦ ${this.escapeHtml(this.rankingSubmitMessage.text)}</span>`;
    } else if (this.rankingSubmitMessage.kind === 'info') {
      this.elRankingSubmitStatus.innerHTML = `<span>${this.escapeHtml(this.rankingSubmitMessage.text)}</span>`;
    } else {
      const highScoreVal = Math.max(this.stats.bestScore, this.engine.score);
      const bestStageVal = Math.max(1, this.stats.bestStage, this.engine.matchReport?.stageReached ?? this.engine.stage);
      this.elRankingSubmitStatus.innerHTML = `
        <span class="ranking-status-err">⚠ ${this.escapeHtml(this.rankingSubmitMessage.text)}</span>
        <div class="ranking-inline-fallback">
          <span>ローカル自己ベスト：<strong>${highScoreVal.toLocaleString()} pt</strong>（最高 STAGE ${bestStageVal}）</span>
          <button type="button" id="btn-result-copy-score" class="ranking-copy-btn">📋 スコアテキストコピー</button>
          <span id="result-copy-feedback" class="ranking-copy-feedback" aria-live="polite"></span>
        </div>
      `;
      const copyBtn = document.getElementById('btn-result-copy-score');
      const feedbackEl = document.getElementById('result-copy-feedback');
      copyBtn?.addEventListener('click', () => {
        sound.playSelect();
        void this.copyCurrentScoreText(feedbackEl);
      });
    }
  }

  private async submitCurrentRunRanking(): Promise<void> {
    if (this.submittingRanking || this.submittedRunIds.has(this.currentRunId)) {
      return;
    }

    const rawInput = this.elRankingNicknameInput.value;
    const nickname = sanitizeNickname(rawInput);
    saveNickname(rawInput.trim() ? nickname : '');
    if (!rawInput.trim()) {
      this.elRankingNicknameInput.value = nickname;
    }

    const run = this.getCurrentRunRankingSummary();
    const runId = this.currentRunId;
    const selectedTitle = this.achievements.selectedTitle;

    this.submittingRanking = true;
    this.rankingSubmitMessage = { kind: 'info', text: 'オンラインランキングへ送信中…' };
    this.renderResultRankingBox();

    const res = await submitOnlineScore({
      nickname,
      title: selectedTitle,
      score: run.score,
      stage: run.stage,
      vehicle: run.vehicle,
      mode: run.mode,
      runId,
    });

    this.submittingRanking = false;

    if (res.ok) {
      this.submittedRunIds.add(runId);
      this.lastSubmittedRunId = runId;
      this.rankingSubmitMessage = {
        kind: 'ok',
        text: `【${selectedTitle}】「${nickname}」でランキングに登録しました！一覧を更新します。`,
      };
      this.renderResultRankingBox();
      this.openRankingModal();
    } else {
      this.rankingSubmitMessage = {
        kind: 'err',
        text: res.errorMessage ?? '送信できませんでした。下のコピー機能をご利用ください。',
      };
      this.renderResultRankingBox();
    }
  }

  // ==================== ACHIEVEMENTS & TITLES (VER 1.2) ====================
  public openAchievementsModal(tab: 'list' | 'titles' = 'list'): void {
    this.hideTipPopover();
    this.achievementsModalTab = tab;
    this.achievementsModalOpen = true;
    this.elAchievementsModal.classList.remove('hidden');
    this.renderAchievementsModal();
    this.updateTutorialUI();
    this.syncWindowState();
  }

  private closeAchievementsModal(): void {
    this.achievementsModalOpen = false;
    this.hideTipPopover();
    if (this.elAchievementsModal) {
      this.elAchievementsModal.classList.add('hidden');
    }
    this.updateTutorialUI();
    this.syncWindowState();
  }

  public selectTitle(title: string): boolean {
    if (!isTitleUnlocked(this.achievements, title)) return false;
    this.achievements.selectedTitle = title;
    saveAchievements(this.achievements).catch(() => {});
    this.renderTitleRecord();
    this.renderResultRankingBox();
    if (this.achievementsModalOpen) {
      this.renderAchievementsModal();
    }
    if (this.rankingModalOpen) {
      this.renderRankingModal();
    }
    this.syncWindowState();
    return true;
  }

  private renderAchievementsModal(): void {
    const unlockedCount = getUnlockedCount(this.achievements);
    const totalCount = ACHIEVEMENT_DEFS.length;

    this.elBtnAchTabList.classList.toggle('active', this.achievementsModalTab === 'list');
    this.elBtnAchTabList.setAttribute('aria-selected', String(this.achievementsModalTab === 'list'));
    this.elBtnAchTabTitles.classList.toggle('active', this.achievementsModalTab === 'titles');
    this.elBtnAchTabTitles.setAttribute('aria-selected', String(this.achievementsModalTab === 'titles'));

    this.elAchievementsSummary.innerHTML = `
      <div class="ach-summary-title-row">
        <span class="ach-equipped-label">現在の装備称号（ランキング送信時に使用）</span>
        <span class="ach-equipped-pill">🏅 【${this.escapeHtml(this.achievements.selectedTitle)}】</span>
      </div>
      <div class="ach-summary-stats">
        <span>実績解除：<strong>${unlockedCount} / ${totalCount}</strong></span>
        <span>累計スコア：<strong>${this.achievements.cumulativeScore.toLocaleString()} pt</strong></span>
        <span>累計撃破：<strong>${this.achievements.totalKills.toLocaleString()} 体</strong></span>
        <span>累計クリア：<strong>${this.achievements.totalClears.toLocaleString()} 回</strong></span>
      </div>
    `;

    if (this.achievementsModalTab === 'list') {
      const cardsHtml = ACHIEVEMENT_DEFS.map((def) => {
        const unlocked = Boolean(this.achievements.unlocked[def.id]);
        const prog = def.getProgress(this.achievements);
        const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));
        const unit = prog.unit ?? '';
        const isEquipped = this.achievements.selectedTitle === def.title;
        const equipBtnHtml = unlocked
          ? `<button type="button" class="ach-equip-btn${isEquipped ? ' equipped' : ''}" data-select-title="${this.escapeHtml(def.title)}" ${isEquipped ? 'disabled' : ''}>${isEquipped ? '装備中 ✓' : 'この称号を装備'}</button>`
          : '';
        return `
          <div class="ach-card${unlocked ? ' unlocked' : ''}">
            <div class="ach-card-head">
              <span class="ach-icon" aria-hidden="true">${def.icon}</span>
              <div class="ach-head-meta">
                <div class="ach-name">${this.escapeHtml(def.name)}</div>
              </div>
              <span class="ach-status-pill ${unlocked ? 'done' : 'locked'}">${unlocked ? '達成済み' : '未達成'}</span>
            </div>
            <div class="ach-desc">${this.escapeHtml(def.desc)}</div>
            <div class="ach-progress-row">
              <div class="ach-progress-track">
                <div class="ach-progress-fill" style="width:${unlocked ? 100 : pct}%"></div>
              </div>
              <span class="ach-progress-text">${prog.current.toLocaleString()} / ${prog.target.toLocaleString()}${unit}</span>
            </div>
            <div class="ach-reward-row">
              <span>獲得称号：<strong>【${this.escapeHtml(def.title)}】</strong></span>
              ${equipBtnHtml}
            </div>
          </div>
        `;
      }).join('');
      this.elAchievementsBody.innerHTML = `<div class="ach-list">${cardsHtml}</div>`;
    } else {
      const titles = getAvailableTitles(this.achievements);
      const cardsHtml = titles
        .map((opt) => {
          const isEquipped = this.achievements.selectedTitle === opt.title;
          const badgeHtml = isEquipped
            ? '<span class="title-opt-badge equipped">装備中</span>'
            : opt.unlocked
            ? '<span class="title-opt-badge">装備可</span>'
            : '<span class="title-opt-badge locked">🔒 未解放</span>';
          return `
            <button
              type="button"
              class="title-option-card${isEquipped ? ' active' : ''}"
              data-select-title="${this.escapeHtml(opt.title)}"
              ${opt.unlocked ? '' : 'disabled'}
            >
              <div class="title-opt-top">
                <span class="title-opt-name">${opt.icon} 【${this.escapeHtml(opt.title)}】</span>
                ${badgeHtml}
              </div>
              <span class="title-opt-hint">${this.escapeHtml(opt.sourceName)}：${this.escapeHtml(opt.hint)}</span>
            </button>
          `;
        })
        .join('');
      this.elAchievementsBody.innerHTML = `<div class="titles-grid">${cardsHtml}</div>`;
    }

    this.elAchievementsBody.querySelectorAll<HTMLElement>('[data-select-title]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = btn.dataset.selectTitle;
        if (!chosen) return;
        sound.unlock();
        sound.playSelect();
        this.selectTitle(chosen);
      });
    });
  }

  private enqueueAchievementToasts(newlyUnlocked: AchievementDef[]): void {
    if (newlyUnlocked.length === 0) return;
    this.achievementToastQueue.push(...newlyUnlocked);
    if (!this.activeToastVisible) {
      this.showNextAchievementToast();
    }
  }

  private showNextAchievementToast(): void {
    if (!this.elAchievementToastContainer) return;
    const next = this.achievementToastQueue.shift();
    if (!next) {
      this.activeToastVisible = false;
      return;
    }
    this.activeToastVisible = true;

    const toastEl = document.createElement('div');
    toastEl.className = 'achievement-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = `
      <span class="achievement-toast-icon" aria-hidden="true">${next.icon}</span>
      <div class="achievement-toast-body">
        <span class="achievement-toast-kicker">✦ 実績解除！</span>
        <span class="achievement-toast-title">${this.escapeHtml(next.name)}</span>
        <span class="achievement-toast-sub">称号【${this.escapeHtml(next.title)}】を獲得しました</span>
      </div>
    `;
    this.elAchievementToastContainer.innerHTML = '';
    this.elAchievementToastContainer.appendChild(toastEl);

    requestAnimationFrame(() => {
      toastEl.classList.add('visible');
    });

    if (this.activeToastTimer !== null) {
      window.clearTimeout(this.activeToastTimer);
    }
    this.activeToastTimer = window.setTimeout(() => {
      toastEl.classList.remove('visible');
      this.activeToastTimer = window.setTimeout(() => {
        toastEl.remove();
        this.activeToastTimer = null;
        this.showNextAchievementToast();
      }, 300);
    }, 3200);
  }

  private syncRunProgressToAchievements(persistNow = true): void {
    const killDelta = Math.max(0, this.engine.enemiesDefeated - this.lastSyncedRunKills);
    const scoreDelta = Math.max(0, this.engine.score - this.lastSyncedRunScore);
    if (killDelta === 0 && scoreDelta === 0) return;

    this.lastSyncedRunKills = this.engine.enemiesDefeated;
    this.lastSyncedRunScore = this.engine.score;
    this.achievements.totalKills += killDelta;
    this.achievements.cumulativeScore += scoreDelta;

    const newlyUnlocked = evaluateNewAchievements(this.achievements);
    if (newlyUnlocked.length > 0) {
      this.enqueueAchievementToasts(newlyUnlocked);
      if (this.achievementsModalOpen) {
        this.renderAchievementsModal();
      }
      this.syncWindowState();
    }
    if (persistNow || newlyUnlocked.length > 0) {
      saveAchievements(this.achievements).catch(() => {});
    }
  }

  private recordStageOutcomeForAchievements(outcome: 'victory' | 'defeat'): void {
    this.syncRunProgressToAchievements(false);

    if (outcome === 'victory') {
      this.achievements.totalClears += 1;

      const summary = this.engine.stageClearSummary;
      const hpBeforeHeal = summary ? summary.hpBeforeHeal : this.engine.getPlayerVehicleHp();
      const hpMax = summary ? summary.hpMax : this.engine.getPlayerVehicleMaxHp();
      if (hpMax > 0 && hpBeforeHeal >= hpMax) {
        this.achievements.flags.fullHpClear = true;
      }

      if (!this.engine.stageUsedHighCost) {
        this.achievements.flags.lowCostClear = true;
      }

      const vid = this.engine.playerVehicleDef.id;
      if (this.achievements.currentVehicleStreakId === vid) {
        this.achievements.currentVehicleStreakCount += 1;
      } else {
        this.achievements.currentVehicleStreakId = vid;
        this.achievements.currentVehicleStreakCount = 1;
      }
      const prevBest = this.achievements.bestVehicleStreaks[vid] ?? 0;
      if (this.achievements.currentVehicleStreakCount > prevBest) {
        this.achievements.bestVehicleStreaks[vid] = this.achievements.currentVehicleStreakCount;
      }
    } else {
      this.achievements.currentVehicleStreakId = null;
      this.achievements.currentVehicleStreakCount = 0;
    }

    const newlyUnlocked = evaluateNewAchievements(this.achievements);
    if (newlyUnlocked.length > 0) {
      this.enqueueAchievementToasts(newlyUnlocked);
    }
    saveAchievements(this.achievements).catch(() => {});
    if (this.achievementsModalOpen) {
      this.renderAchievementsModal();
    }
  }

  public toggleBgm(): boolean {
    const enabled = sound.toggleBgm();
    this.applyAudioButtons();
    this.syncWindowState();
    return enabled;
  }

  public toggleSe(): boolean {
    const enabled = sound.toggleSe();
    this.applyAudioButtons();
    this.syncWindowState();
    return enabled;
  }

  private applyAudioButtons(): void {
    const bgmOn = sound.isBgmEnabled();
    this.elBtnBgmToggle.textContent = bgmOn ? 'BGM ON' : 'BGM OFF';
    this.elBtnBgmToggle.classList.toggle('active', bgmOn);
    this.elBtnBgmToggle.setAttribute('aria-pressed', String(bgmOn));

    const seOn = sound.isSeEnabled();
    this.elBtnSeToggle.textContent = seOn ? 'SE ON' : 'SE OFF';
    this.elBtnSeToggle.classList.toggle('active', seOn);
    this.elBtnSeToggle.setAttribute('aria-pressed', String(seOn));
  }

  public setLogEnabled(enabled: boolean): void {
    this.logEnabled = enabled;
    this.applyLogVisibility();
    this.syncWindowState();
    requestAnimationFrame(() => this.syncBoardCenters());
  }

  public toggleLog(): boolean {
    this.setLogEnabled(!this.logEnabled);
    return this.logEnabled;
  }

  private applyLogVisibility(): void {
    this.elLogPanel.classList.toggle('log-hidden', !this.logEnabled);
    this.elLogPanel.classList.toggle('open', this.logEnabled);
    this.elBtnLogToggle.textContent = this.logEnabled ? 'ログ ON' : 'ログ OFF';
    this.elBtnLogToggle.classList.toggle('active', this.logEnabled);
    this.elBtnLogToggle.setAttribute('aria-pressed', String(this.logEnabled));
  }

  private applyResultViewState(): void {
    this.elResultOverlay.classList.toggle('minimized', this.resultMinimized);
    this.elResultMiniBar.classList.toggle('hidden', !this.resultMinimized);

    const isReport = this.resultTab === 'report';
    this.elBtnTabReport.classList.toggle('active', isReport);
    this.elBtnTabReport.setAttribute('aria-selected', String(isReport));
    this.elBtnTabLog.classList.toggle('active', !isReport);
    this.elBtnTabLog.setAttribute('aria-selected', String(!isReport));

    this.elResultPanelReport.classList.toggle('hidden', !isReport);
    this.elResultPanelLog.classList.toggle('hidden', isReport);
  }

  private setBoardRotation(playerDeg: number, enemyDeg: number, engaged: boolean): void {
    this.playerBoardRot = playerDeg;
    this.enemyBoardRot = enemyDeg;
    this.boardsEngaged = engaged;
    this.applyBoardRotation();
  }

  private applyBoardRotation(): void {
    this.elPlayerCompass.style.setProperty('--board-rot', `${this.playerBoardRot}deg`);
    this.elEnemyCompass.style.setProperty('--board-rot', `${this.enemyBoardRot}deg`);
    this.elBoardsRow.classList.toggle('boards-engaged', this.boardsEngaged);
  }

  private async hydrateStats(): Promise<void> {
    const [loaded, loadedAch] = await Promise.all([loadStats(), loadAchievements()]);
    if (this.statsResetRequested) {
      return;
    }
    this.stats = {
      wins: Math.max(this.stats.wins, loaded.wins),
      losses: Math.max(this.stats.losses, loaded.losses),
      bestTurnWin:
        this.stats.bestTurnWin > 0 && loaded.bestTurnWin > 0
          ? Math.min(this.stats.bestTurnWin, loaded.bestTurnWin)
          : Math.max(this.stats.bestTurnWin, loaded.bestTurnWin),
      bestScore: Math.max(this.stats.bestScore, loaded.bestScore),
      bestStage: Math.max(this.stats.bestStage, loaded.bestStage),
      tutorialCompleted: this.stats.tutorialCompleted || loaded.tutorialCompleted,
    };
    this.achievements = mergeAchievementData(this.achievements, loadedAch);
    if (this.stats.tutorialCompleted && this.tutorialStep !== 'inactive') {
      this.tutorialSkipped = true;
      this.tutorialStep = 'inactive';
      this.updateTutorialUI();
    }
    this.renderTitleRecord();
    this.renderResultRankingBox();
    if (this.achievementsModalOpen) {
      this.renderAchievementsModal();
    }
    this.syncWindowState();
  }

  private openResetScoreModal(): void {
    this.resetScoreModalOpen = true;
    this.elResetScoreModal.classList.remove('hidden');
  }

  private closeResetScoreModal(): void {
    this.resetScoreModalOpen = false;
    this.elResetScoreModal.classList.add('hidden');
  }

  public async resetAllStats(): Promise<void> {
    this.statsResetRequested = true;
    this.stats = await resetStats();
    this.achievements = await resetAchievements();
    this.runStartBestScore = 0;
    this.lastSyncedRunKills = 0;
    this.lastSyncedRunScore = 0;
    this.tutorialSkipped = false;
    this.tutorialStep = 'inactive';
    this.renderTitleRecord();
    this.renderResultRankingBox();
    if (this.achievementsModalOpen) {
      this.renderAchievementsModal();
    }
    this.syncWindowState();
  }

  private renderTitleRecord(): void {
    const titlePrefix = `称号：【${this.achievements.selectedTitle}】`;
    const unlockedCount = getUnlockedCount(this.achievements);
    if (this.stats.bestScore > 0 || this.stats.bestStage > 0 || this.stats.wins > 0 || this.stats.losses > 0) {
      const stageStr = this.stats.bestStage > 0 ? `最高到達 STAGE ${this.stats.bestStage}` : '最高到達 STAGE 1';
      const scoreStr = `自己ベスト ${this.stats.bestScore.toLocaleString()} pt`;
      this.elTitleRecord.textContent = `✦ ${titlePrefix} ｜ ${scoreStr} ｜ ${stageStr}（通算クリア ${this.stats.wins}／実績 ${unlockedCount}/${ACHIEVEMENT_DEFS.length}）`;
    } else {
      this.elTitleRecord.textContent = `✦ ${titlePrefix} ｜ 実績 ${unlockedCount}/${ACHIEVEMENT_DEFS.length} ｜ クイック（${INITIAL_BASE_DECK_SIZE}枚）／ドラフト（${INITIAL_BASE_DECK_SIZE}枚＋3枚・特殊ビークル5種）`;
    }
  }

  // ==================== RANDOM WORLD-BUILDING FLAVOR OVERLAY ====================
  private openFlavorOverlay(): void {
    this.currentFlavorText = pickRandomFlavorLine(this.currentFlavorText);
    this.flavorOverlayOpen = true;
    this.elFlavorText.textContent = this.currentFlavorText;
    this.elFlavorOverlay.classList.remove('hidden');
    this.updateTutorialUI();
    this.syncWindowState();
  }

  public dismissFlavorOverlay(): void {
    if (!this.flavorOverlayOpen) return;
    this.flavorOverlayOpen = false;
    this.elFlavorOverlay.classList.add('hidden');
    this.updateTutorialUI();
    this.syncBoardCenters();
    this.syncWindowState();
  }

  // ==================== STAGE 1 SPEECH-BUBBLE TUTORIAL ====================
  private markTutorialCompleted(): void {
    this.tutorialSkipped = true;
    this.tutorialStep = 'inactive';
    if (!this.stats.tutorialCompleted) {
      this.stats.tutorialCompleted = true;
      saveStats(this.stats).catch(() => {});
    }
  }

  public skipTutorial(): void {
    this.markTutorialCompleted();
    this.updateTutorialUI();
    this.syncWindowState();
  }

  private advanceTutorialByButton(): void {
    if (this.tutorialStep === 't1_vehicle') {
      this.tutorialStep = 't1_hand';
    } else if (this.tutorialStep === 't1_hand') {
      this.tutorialStep = 't1_deploy';
    } else if (this.tutorialStep === 't3_clash_1') {
      this.tutorialStep = 't3_clash_2';
    } else if (this.tutorialStep === 't3_clash_2') {
      this.tutorialStep = 't4_turn_end';
    } else if (this.tutorialStep === 't4_turn_end') {
      this.markTutorialCompleted();
    }
    this.updateTutorialUI();
    this.syncWindowState();
  }

  private clearTutorialHighlights(): void {
    document.querySelectorAll('.tutorial-highlight').forEach((el) => {
      el.classList.remove('tutorial-highlight');
    });
  }

  private updateTutorialUI(): void {
    this.clearTutorialHighlights();
    if (!this.elTutorialLayer || !this.elTutorialBubble) return;

    const active =
      this.tutorialStep !== 'inactive' &&
      !this.tutorialSkipped &&
      !this.flavorOverlayOpen &&
      !this.engine.isWaitingForResult() &&
      this.engine.screen === 'playing' &&
      this.engine.stage === 1 &&
      !this.deckModalOpen &&
      !this.helpModalOpen &&
      !this.rankingModalOpen &&
      !this.achievementsModalOpen &&
      this.unitDetailTarget === null &&
      this.pendingDismissCell === null;

    if (!active) {
      this.elTutorialLayer.classList.add('hidden');
      return;
    }

    const vertical = this.isVerticalClashLayout();
    let badge = 'STEP 1 / 4';
    let text = '';
    let buttonLabel: string | null = null;
    let anchorEl: HTMLElement | null = null;
    let placement: 'above' | 'below' | 'right' | 'bottom-bar' = 'above';
    const highlightEls: HTMLElement[] = [];

    switch (this.tutorialStep) {
      case 't1_vehicle':
        badge = 'STEP 1 / 4';
        text = 'ここがあなたのビークルです。中央のビークルを守り抜きましょう';
        buttonLabel = '次へ ▶';
        anchorEl = this.playerCellEls[CENTER_CELL] ?? this.elPlayerGrid;
        if (this.playerCellEls[CENTER_CELL]) highlightEls.push(this.playerCellEls[CENTER_CELL]);
        placement = vertical ? 'above' : 'right';
        break;
      case 't1_hand':
        badge = 'STEP 1 / 4';
        text = 'こちらが手札です。タップで詳細確認、ドラッグで盤面に配置できます';
        buttonLabel = '次へ ▶';
        anchorEl = this.elHandCards;
        highlightEls.push(this.elHandCards);
        placement = 'above';
        break;
      case 't1_deploy':
        badge = 'STEP 1 / 4';
        text = '手札のカードをビークル周囲の空きマスへドラッグ＆ドロップして配置しましょう';
        buttonLabel = null;
        anchorEl = this.elPlayerGrid;
        for (let i = 0; i < 9; i++) {
          if (i !== CENTER_CELL && this.engine.playerBoard[i] === null && this.playerCellEls[i]) {
            highlightEls.push(this.playerCellEls[i]);
          }
        }
        placement = vertical ? 'above' : 'right';
        break;
      case 't2_battle_btn':
        badge = 'STEP 2 / 4';
        text = '準備ができたら『バトル開始』ボタンを押しましょう！';
        buttonLabel = null;
        anchorEl = this.elBtnBattle;
        highlightEls.push(this.elBtnBattle);
        placement = 'above';
        break;
      case 't3_clash_1':
        badge = 'STEP 3 / 4';
        text = 'お互いの陣地がランダムに回転し、向き合った面同士で殴り合います！';
        buttonLabel = '次へ ▶';
        anchorEl = this.elVsDivider;
        highlightEls.push(this.elVsDivider);
        placement = vertical ? 'bottom-bar' : 'above';
        break;
      case 't3_clash_2':
        badge = 'STEP 3 / 4';
        text = '攻撃順は敵味方ランダム(ビークルは最後)です';
        buttonLabel = '次へ ▶';
        anchorEl = this.elVsDivider;
        highlightEls.push(this.elVsDivider);
        placement = vertical ? 'bottom-bar' : 'above';
        break;
      case 't4_turn_end':
        badge = 'STEP 4 / 4';
        text = 'ターン終了後、最大コストが1増えます。強力なユニットを出していきましょう！';
        buttonLabel = 'OK！続ける';
        anchorEl = this.elManaPanel;
        if (this.elManaPanel) highlightEls.push(this.elManaPanel);
        placement = 'above';
        break;
      default:
        this.elTutorialLayer.classList.add('hidden');
        return;
    }

    highlightEls.forEach((el) => el.classList.add('tutorial-highlight'));
    this.elTutorialStepBadge.textContent = badge;
    this.elTutorialText.textContent = text;

    if (buttonLabel) {
      this.elBtnTutorialNext.textContent = buttonLabel;
      this.elTutorialActions.classList.remove('hidden');
    } else {
      this.elTutorialActions.classList.add('hidden');
    }

    this.elTutorialLayer.classList.remove('hidden');
    this.positionTutorialBubble(anchorEl, placement);
  }

  private positionTutorialBubble(
    anchorEl: HTMLElement | null,
    placement: 'above' | 'below' | 'right' | 'bottom-bar'
  ): void {
    const bubble = this.elTutorialBubble;
    bubble.classList.remove('arrow-top', 'arrow-bottom', 'arrow-left', 'arrow-right', 'arrow-none');

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 10;
    const gap = 14;
    const bRect = bubble.getBoundingClientRect();
    const bw = bRect.width || 280;
    const bh = bRect.height || 100;

    if (placement === 'bottom-bar' || !anchorEl) {
      const left = Math.max(pad, Math.min(vw - bw - pad, (vw - bw) / 2));
      const top = Math.max(pad, vh - bh - 16);
      bubble.style.left = `${Math.round(left)}px`;
      bubble.style.top = `${Math.round(top)}px`;
      bubble.classList.add('arrow-top');
      bubble.style.setProperty('--arrow-offset', '50%');
      return;
    }

    const a = anchorEl.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;

    let left = ax - bw / 2;
    let top = a.top - bh - gap;
    let arrowClass: 'arrow-top' | 'arrow-bottom' | 'arrow-left' | 'arrow-right' = 'arrow-bottom';

    if (placement === 'right' && a.right + gap + bw <= vw - pad) {
      left = a.right + gap;
      top = ay - bh / 2;
      arrowClass = 'arrow-left';
    } else if (placement === 'below' && a.bottom + gap + bh <= vh - pad) {
      left = ax - bw / 2;
      top = a.bottom + gap;
      arrowClass = 'arrow-top';
    } else {
      // Default: place above anchor; fall back to below if clipped at top
      left = ax - bw / 2;
      top = a.top - bh - gap;
      arrowClass = 'arrow-bottom';
      if (top < 54) {
        top = a.bottom + gap;
        arrowClass = 'arrow-top';
      }
    }

    left = Math.max(pad, Math.min(vw - bw - pad, left));
    top = Math.max(54, Math.min(vh - bh - pad, top));

    bubble.style.left = `${Math.round(left)}px`;
    bubble.style.top = `${Math.round(top)}px`;
    bubble.classList.add(arrowClass);

    if (arrowClass === 'arrow-top' || arrowClass === 'arrow-bottom') {
      const relX = Math.max(22, Math.min(bw - 22, ax - left));
      bubble.style.setProperty('--arrow-offset', `${Math.round(relX)}px`);
    } else {
      const relY = Math.max(20, Math.min(bh - 20, ay - top));
      bubble.style.setProperty('--arrow-offset', `${Math.round(relY)}px`);
    }
  }

  private syncBoardCenters(): void {
    const circles: { x: number; y: number; radius: number; tint: string }[] = [];
    const pRect = this.elPlayerGrid.getBoundingClientRect();
    if (pRect.width > 0 && pRect.height > 0) {
      circles.push({
        x: pRect.left + pRect.width / 2,
        y: pRect.top + pRect.height / 2,
        radius: Math.min(pRect.width, pRect.height) * 0.5,
        tint: 'rgba(72, 217, 255, 0.16)',
      });
    }
    const eRect = this.elEnemyGrid.getBoundingClientRect();
    if (eRect.width > 0 && eRect.height > 0) {
      circles.push({
        x: eRect.left + eRect.width / 2,
        y: eRect.top + eRect.height / 2,
        radius: Math.min(eRect.width, eRect.height) * 0.5,
        tint: 'rgba(255, 87, 109, 0.16)',
      });
    }
    this.vfx.setBoardCenters(circles);
  }

  private getCellCenter(side: BoardSide, cellIndex: number): { x: number; y: number } {
    const arr = side === 'player' ? this.playerCellEls : this.enemyCellEls;
    const el = arr[cellIndex];
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  public startDraftMode(): void {
    this.cancelActiveDrag();
    this.battleQueue = [];
    this.battleStepTimer = 0;
    this.phaseTimer = 0;
    this.activeAttacker = null;
    this.hitCells.clear();
    this.resultMinimized = false;
    this.resultTab = 'report';
    this.tutorialStep = 'inactive';
    this.flavorOverlayOpen = false;
    this.runStartBestScore = this.stats.bestScore;
    this.lastSyncedRunKills = 0;
    this.lastSyncedRunScore = 0;
    this.currentRunId = generateRunId();
    this.submittingRanking = false;
    this.rankingSubmitMessage = null;
    this.closeDismissModal();
    this.closeUnitDetailModal();
    this.closeDeckModal();
    this.closeHelpModal();
    this.closeRankingModal();
    this.closeAchievementsModal();
    this.hideTipPopover();
    this.setBoardRotation(0, 0, false);
    this.engine.startDraft();
    this.renderAll();
  }

  public startQuickBattle(): void {
    this.cancelActiveDrag();
    this.battleQueue = [];
    this.battleStepTimer = 0;
    this.phaseTimer = 0;
    this.activeAttacker = null;
    this.hitCells.clear();
    this.resultMinimized = false;
    this.resultTab = 'report';
    this.runStartBestScore = this.stats.bestScore;
    this.lastSyncedRunKills = 0;
    this.lastSyncedRunScore = 0;
    this.currentRunId = generateRunId();
    this.submittingRanking = false;
    this.rankingSubmitMessage = null;
    const shouldShowTutorial = !this.stats.tutorialCompleted;
    this.tutorialSkipped = !shouldShowTutorial;
    this.tutorialStep = shouldShowTutorial ? 't1_vehicle' : 'inactive';
    this.closeDismissModal();
    this.closeUnitDetailModal();
    this.closeDeckModal();
    this.closeHelpModal();
    this.closeRankingModal();
    this.closeAchievementsModal();
    this.hideTipPopover();
    this.setBoardRotation(0, 0, false);
    this.engine.startMatch([], {
      playerVehicle: DEFAULT_VEHICLE_DEF,
      enemyVehicle: DEFAULT_VEHICLE_DEF,
      isQuickStart: true,
    });
    this.openFlavorOverlay();
    this.renderAll();
    this.syncBoardCenters();
    requestAnimationFrame(() => this.updateTutorialUI());
  }

  // ==================== HAND & BOARD DRAG & DROP ====================
  private suppressHandClickBriefly(ms = 90): void {
    this.suppressNextHandClick = true;
    window.setTimeout(() => {
      this.suppressNextHandClick = false;
    }, ms);
  }

  private suppressBoardClickBriefly(ms = 120): void {
    this.suppressNextBoardClick = true;
    window.setTimeout(() => {
      this.suppressNextBoardClick = false;
    }, ms);
  }

  private onHandCardPointerDown(e: PointerEvent, index: number, sourceEl: HTMLElement): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.engine.screen !== 'playing') return;
    const card = this.engine.hand[index];
    if (!card) return;

    sound.unlock();
    this.cancelActiveDrag();

    const effCost = this.engine.getEffectiveCardCost(card.def, 'player');
    const affordable = this.engine.phase === 'deploy' && effCost <= this.engine.mana;

    this.dragState = {
      kind: 'hand',
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      handIndex: index,
      cardUid: card.uid,
      cardDef: card.def,
      affordable,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: this.elHandCards.scrollLeft,
      currentX: e.clientX,
      currentY: e.clientY,
      maxDist: 0,
      gestureMode: 'pending',
      isDragging: false,
      hoverCell: null,
      sourceEl,
      ghostEl: null,
    };
  }

  private onPlayerCellPointerDown(e: PointerEvent, cellIndex: number, sourceEl: HTMLElement): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.engine.screen !== 'playing' || this.engine.phase !== 'deploy') return;
    // Only allow drag repositioning for player units placed in the current turn
    if (!this.engine.canRecallPlayerUnit(cellIndex)) return;
    // Do not hijack taps on keyword tip badges
    if ((e.target as HTMLElement | null)?.closest('[data-tip]')) return;

    const unit = this.engine.playerBoard[cellIndex];
    if (!unit || unit.isVehicle || !unit.justDeployed) return;

    sound.unlock();
    this.cancelActiveDrag();

    this.dragState = {
      kind: 'board',
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      fromCell: cellIndex,
      unitUid: unit.uid,
      cardDef: unit.def,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      maxDist: 0,
      isDragging: false,
      hoverCell: null,
      sourceEl,
      ghostEl: null,
    };
  }

  private findDeployablePlayerCellAt(clientX: number, clientY: number, handIndex: number): number | null {
    for (let i = 0; i < this.playerCellEls.length; i++) {
      if (!this.engine.canDeployTo(handIndex, i)) continue;
      const r = this.playerCellEls[i].getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return i;
      }
    }
    return null;
  }

  private findMovablePlayerCellAt(clientX: number, clientY: number, fromCell: number): number | null {
    for (let i = 0; i < this.playerCellEls.length; i++) {
      if (!this.engine.canMovePlayerUnit(fromCell, i)) continue;
      const r = this.playerCellEls[i].getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return i;
      }
    }
    return null;
  }

  private positionDragGhost(ghostEl: HTMLElement, x: number, y: number, pointerType: string): void {
    const offsetY = pointerType === 'touch' ? '-78%' : '-55%';
    ghostEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, ${offsetY}) scale(0.92) rotate(-2deg)`;
  }

  private updateDragCellHighlights(): void {
    const drag = this.dragState;
    const isHandDrag = Boolean(drag && drag.kind === 'hand' && drag.isDragging);
    const isBoardDrag = Boolean(drag && drag.kind === 'board' && drag.isDragging);
    const hoverCell = drag && drag.isDragging ? drag.hoverCell : null;

    const canTargetCell = (cellIdx: number): boolean => {
      if (!drag || !drag.isDragging) return false;
      if (drag.kind === 'hand') return this.engine.canDeployTo(drag.handIndex, cellIdx);
      return this.engine.canMovePlayerUnit(drag.fromCell, cellIdx);
    };

    const hoveredFaces =
      (isHandDrag || isBoardDrag) && hoverCell !== null && canTargetCell(hoverCell)
        ? new Set(getFacesForCell(hoverCell))
        : new Set();

    for (let i = 0; i < this.playerCellEls.length; i++) {
      const el = this.playerCellEls[i];
      const deployable = canTargetCell(i);
      const isDropTarget = deployable && hoverCell === i;
      let isPreviewFace = false;
      if (hoveredFaces.size > 0 && i !== CENTER_CELL) {
        if (getFacesForCell(i).some((f) => hoveredFaces.has(f))) {
          isPreviewFace = true;
        }
      }
      el.classList.toggle('cell-deployable', deployable);
      el.classList.toggle('cell-drop-target', isDropTarget);
      el.classList.toggle('cell-face-preview', isPreviewFace);
      const rune = el.querySelector('.cell-empty-rune');
      if (rune) {
        rune.textContent = deployable ? '＋' : '·';
      }
    }
  }

  private cleanupDragVisuals(): void {
    const drag = this.dragState;
    if (!drag) return;
    if (drag.ghostEl) {
      drag.ghostEl.remove();
      drag.ghostEl = null;
    }
    drag.sourceEl.classList.remove('dragging-source');
    this.elHandCards.classList.remove('is-dragging-card');
    document.body.classList.remove('is-dragging-card');
    this.dragState = null;
    this.engine.hoveredPlayerCell = null;
  }

  private cancelActiveDrag(): void {
    const wasDragging = Boolean(this.dragState?.isDragging);
    this.cleanupDragVisuals();
    if (wasDragging) {
      this.hideInspect();
      this.renderHud();
      this.renderGrids();
      this.syncWindowState();
    }
  }

  private beginCardDrag(
    drag: Extract<NonNullable<RuneCaravanApp['dragState']>, { kind: 'hand' }>,
    clientX: number,
    clientY: number
  ): boolean {
    if (this.engine.screen !== 'playing' || this.engine.phase !== 'deploy') {
      this.cleanupDragVisuals();
      return false;
    }

    if (!drag.affordable) {
      const effCost = this.engine.getEffectiveCardCost(drag.cardDef, 'player');
      this.showInspect(`コスト不足！「${drag.cardDef.name}」にはコスト ${effCost} が必要です。`);
      this.suppressHandClickBriefly(90);
      this.cleanupDragVisuals();
      return false;
    }

    // Cancel any slight horizontal scroll nudge and lock hand container while dragging
    if (drag.pointerType !== 'mouse') {
      this.elHandCards.scrollLeft = drag.startScrollLeft;
      this.elHandCards.classList.add('is-dragging-card');
    }

    drag.gestureMode = 'drag';
    drag.isDragging = true;
    this.hideTipPopover();
    this.hideInspect();

    const rect = drag.sourceEl.getBoundingClientRect();
    const ghost = drag.sourceEl.cloneNode(true) as HTMLElement;
    ghost.classList.remove('dragging-source', 'selected');
    ghost.classList.add('hand-card-drag-ghost');
    ghost.style.width = `${Math.round(rect.width)}px`;
    ghost.style.height = `${Math.round(rect.height)}px`;
    this.positionDragGhost(ghost, clientX, clientY, drag.pointerType);
    document.body.appendChild(ghost);
    drag.ghostEl = ghost;

    drag.sourceEl.classList.add('dragging-source');
    document.body.classList.add('is-dragging-card');

    this.renderHud();
    this.updateDragCellHighlights();
    this.syncWindowState();
    return true;
  }

  private beginBoardDrag(
    drag: Extract<NonNullable<RuneCaravanApp['dragState']>, { kind: 'board' }>,
    clientX: number,
    clientY: number
  ): boolean {
    if (
      this.engine.screen !== 'playing' ||
      this.engine.phase !== 'deploy' ||
      !this.engine.canRecallPlayerUnit(drag.fromCell)
    ) {
      this.cleanupDragVisuals();
      return false;
    }

    drag.isDragging = true;
    this.hideTipPopover();
    this.hideInspect();

    const tokenEl = drag.sourceEl.querySelector<HTMLElement>('.unit-token') ?? drag.sourceEl;
    const rect = tokenEl.getBoundingClientRect();
    const ghost = tokenEl.cloneNode(true) as HTMLElement;
    ghost.classList.add('board-unit-drag-ghost');
    ghost.style.width = `${Math.round(rect.width)}px`;
    ghost.style.height = `${Math.round(rect.height)}px`;
    this.positionDragGhost(ghost, clientX, clientY, drag.pointerType);
    document.body.appendChild(ghost);
    drag.ghostEl = ghost;

    drag.sourceEl.classList.add('dragging-source');
    document.body.classList.add('is-dragging-card');

    this.renderHud();
    this.updateDragCellHighlights();
    this.syncWindowState();
    return true;
  }

  private updateDragGhostAndHover(
    drag: NonNullable<RuneCaravanApp['dragState']>,
    clientX: number,
    clientY: number
  ): void {
    drag.currentX = clientX;
    drag.currentY = clientY;
    if (!drag.isDragging || !drag.ghostEl) return;

    this.positionDragGhost(drag.ghostEl, clientX, clientY, drag.pointerType);
    const nextCell =
      drag.kind === 'hand'
        ? this.findDeployablePlayerCellAt(clientX, clientY, drag.handIndex)
        : this.findMovablePlayerCellAt(clientX, clientY, drag.fromCell);

    if (nextCell !== drag.hoverCell) {
      drag.hoverCell = nextCell;
      this.engine.hoveredPlayerCell = nextCell;
      this.updateDragCellHighlights();
      if (nextCell !== null) {
        const faces = getFacesForCell(nextCell)
          .map((f) => FACING_LABEL[f])
          .join('・');
        const actionVerb = drag.kind === 'hand' ? '配置' : '再配置';
        this.showInspect(
          `[${this.engine.cellLabel(nextCell)}]（対応面：${faces}）に「${drag.cardDef.name}」をドロップで${actionVerb}`
        );
      } else {
        this.hideInspect();
      }
    }
  }

  private onGlobalTouchMove(e: TouchEvent): void {
    const drag = this.dragState;
    if (!drag || drag.pointerType === 'mouse' || e.touches.length === 0) return;

    const touch = e.touches[0];
    if (drag.isDragging) {
      if (e.cancelable) e.preventDefault();
      this.updateDragGhostAndHover(drag, touch.clientX, touch.clientY);
      return;
    }

    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const dist = Math.hypot(dx, dy);
    drag.maxDist = Math.max(drag.maxDist, dist);

    if (drag.kind === 'board') {
      // Newly placed board unit: any-direction drag >= 12px enters reposition mode
      if (dist >= 12) {
        if (e.cancelable) e.preventDefault();
        if (this.beginBoardDrag(drag, touch.clientX, touch.clientY)) {
          this.updateDragGhostAndHover(drag, touch.clientX, touch.clientY);
        }
      }
      return;
    }

    const scrollDelta = Math.abs(this.elHandCards.scrollLeft - drag.startScrollLeft);
    // Upward drag >= 22px and steeper than horizontal -> cancel horizontal scroll & enter card drag mode
    if (dy <= -22 && absY > absX && scrollDelta <= 20) {
      if (e.cancelable) e.preventDefault();
      if (this.beginCardDrag(drag, touch.clientX, touch.clientY)) {
        this.updateDragGhostAndHover(drag, touch.clientX, touch.clientY);
      }
      return;
    }

    // Horizontal movement dominates -> keep native horizontal scrolling active
    if (absX >= 10 && absX >= absY) {
      drag.gestureMode = 'scroll';
    }
  }

  private onGlobalPointerMove(e: PointerEvent): void {
    const drag = this.dragState;
    if (!drag || e.pointerId !== drag.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const dist = Math.hypot(dx, dy);
    drag.maxDist = Math.max(drag.maxDist, dist);
    drag.currentX = e.clientX;
    drag.currentY = e.clientY;

    if (!drag.isDragging) {
      if (drag.kind === 'board') {
        const threshold = drag.pointerType === 'mouse' ? 10 : 12;
        if (dist < threshold) return;
        if (!this.beginBoardDrag(drag, e.clientX, e.clientY)) return;
      } else if (drag.pointerType === 'mouse') {
        // Desktop mouse: preserve immediate drag-and-drop once pointer moves 10px in any direction
        if (dist < 10) return;
        if (!this.beginCardDrag(drag, e.clientX, e.clientY)) return;
      } else {
        // Mobile / touch: horizontal swipe scrolls hand; upward >= 22px & |dy| > |dx| enters drag-to-deploy
        const scrollDelta = Math.abs(this.elHandCards.scrollLeft - drag.startScrollLeft);
        if (dy <= -22 && absY > absX && scrollDelta <= 20) {
          if (!this.beginCardDrag(drag, e.clientX, e.clientY)) return;
        } else {
          if (absX >= 10 && absX >= absY) {
            drag.gestureMode = 'scroll';
          }
          return;
        }
      }
    }

    if (drag.isDragging) {
      this.updateDragGhostAndHover(drag, e.clientX, e.clientY);
    }
  }

  private onGlobalPointerUp(e: PointerEvent): void {
    const drag = this.dragState;
    if (!drag || e.pointerId !== drag.pointerId) return;

    const wasDragging = drag.isDragging;
    const isTouchGesture = drag.pointerType !== 'mouse';

    if (drag.kind === 'board') {
      const fromCell = drag.fromCell;
      const dropCell = wasDragging
        ? this.findMovablePlayerCellAt(e.clientX, e.clientY, fromCell) ?? drag.hoverCell
        : null;

      this.cleanupDragVisuals();

      if (wasDragging) {
        this.suppressBoardClickBriefly(120);
        if (dropCell !== null && this.engine.canMovePlayerUnit(fromCell, dropCell)) {
          this.repositionUnit(fromCell, dropCell);
        } else {
          this.hideInspect();
          this.renderAll();
        }
      }
      return;
    }

    const handIndex = drag.handIndex;
    const movedOrScrolled =
      drag.gestureMode === 'scroll' ||
      drag.maxDist >= 10 ||
      Math.abs(this.elHandCards.scrollLeft - drag.startScrollLeft) >= 6;
    const dropCell = wasDragging
      ? this.findDeployablePlayerCellAt(e.clientX, e.clientY, handIndex) ?? drag.hoverCell
      : null;

    this.cleanupDragVisuals();

    if (wasDragging) {
      this.suppressHandClickBriefly(90);

      if (dropCell !== null && this.engine.canDeployTo(handIndex, dropCell)) {
        this.deployCard(handIndex, dropCell);
      } else {
        this.hideInspect();
        this.renderAll();
      }
    } else if (isTouchGesture && movedOrScrolled) {
      // Finished a horizontal swipe without dragging a card: do not trigger tap detail modal
      this.suppressHandClickBriefly(120);
    }
  }

  private onGlobalPointerCancel(e: PointerEvent): void {
    const drag = this.dragState;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.isDragging) {
      // Native pan-x horizontal scroll took over cleanly
      const wasHand = drag.kind === 'hand';
      this.cleanupDragVisuals();
      if (wasHand) {
        this.suppressHandClickBriefly(120);
      }
      return;
    }
    this.cancelActiveDrag();
  }

  private onHandCardTap(index: number): void {
    if (this.suppressNextHandClick) return;
    if (this.engine.screen !== 'playing') return;
    const card = this.engine.hand[index];
    if (!card) return;
    this.openHandCardDetailModal(index);
  }

  private openHandCardDetailModal(handIndex: number): void {
    const hc = this.engine.hand[handIndex];
    if (!hc) return;
    const c = hc.def;

    this.hideTipPopover();
    this.hideInspect();
    this.unitDetailTarget = { kind: 'hand', handIndex };

    const effCost = this.engine.getEffectiveCardCost(c, 'player');
    const effAt = this.engine.getEffectiveCardAt(c, 'player');
    const costText = effCost !== c.cost ? `${c.cost}→${effCost}` : `${c.cost}`;
    const atBuffed = effAt > c.at;
    const atDebuffed = effAt < c.at;
    const atNote = effAt !== c.at ? ` (基本${c.at})` : '';
    const affordable = this.engine.phase === 'deploy' && effCost <= this.engine.mana;

    this.elUnitDetailKicker.textContent = '手札カード詳細';
    this.elUnitDetailTitle.textContent = c.name;

    const traits = getCardTraitBadges(c);
    const traitBadgesHtml = traits
      .map(
        (t) =>
          `<span class="card-trait-pill tip-badge ${t.cssClass ?? ''}" data-tip="${t.tipKey}">${t.text}</span>`
      )
      .join('');
    const badgesHtml = `
      <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]}${ATTRIBUTE_LABEL[c.attribute]}</span>
      <span class="card-type-pill pill-type-${c.attackType} tip-badge" data-tip="${c.attackType}">${ATTACK_TYPE_ICON[c.attackType]}${ATTACK_TYPE_LABEL[c.attackType]}</span>
      <span class="card-range-pill tip-badge" data-tip="${c.attackRange}">${ATTACK_RANGE_LABEL[c.attackRange]}</span>
      ${traitBadgesHtml}
    `;

    const seenKeys = new Set<string>();
    const detailItems: string[] = [];
    for (const t of traits) {
      if (seenKeys.has(t.tipKey)) continue;
      seenKeys.add(t.tipKey);
      const tip = getTipDef(t.tipKey);
      if (tip) {
        detailItems.push(
          `<div class="unit-detail-trait-item"><strong>${tip.icon} ${tip.label}：</strong>${tip.detailDesc}</div>`
        );
      }
    }
    const traitsDetailHtml =
      detailItems.length > 0 ? `<div class="unit-detail-traits-list">${detailItems.join('')}</div>` : '';

    this.elUnitDetailBody.innerHTML = `
      <div class="unit-detail-hero side-player">
        <div class="unit-detail-icon type-${c.attackType}">
          ${renderCardSvgIcon(c.icon)}
        </div>
        <div class="unit-detail-identity">
          <div class="unit-detail-name-row">
            <span class="unit-detail-fullname">${c.name}</span>
            <span class="unit-detail-shortname">簡易名：${c.shortName}</span>
          </div>
          <div class="unit-detail-stats-row">
            <span class="unit-detail-stat stat-cost">コスト ${costText}</span>
            <span class="unit-detail-stat stat-at${atBuffed ? ' buffed' : atDebuffed ? ' debuffed' : ''}">AT ${effAt}${atNote}</span>
            <span class="unit-detail-stat stat-hp">HP ${c.hp}</span>
          </div>
        </div>
      </div>
      <div class="unit-detail-badges">${badgesHtml}</div>
      <div class="unit-detail-desc-box">${c.desc}</div>
      ${traitsDetailHtml}
    `;

    this.elUnitDetailActions.innerHTML = '';
    const hint = document.createElement('div');
    if (this.engine.phase === 'deploy') {
      hint.className = `unit-detail-drag-hint${affordable ? '' : ' unaffordable'}`;
      hint.textContent = affordable
        ? '✦ 自軍3×3の空きマスへドラッグ＆ドロップして出撃できます'
        : `コスト不足（現在 ${this.engine.mana} ／ 必要 ${effCost}）`;
    } else {
      hint.className = 'unit-detail-drag-hint';
      hint.textContent = '配置フェーズ中に自軍の空きマスへドラッグ＆ドロップで出撃できます';
    }
    this.elUnitDetailActions.appendChild(hint);

    sound.playSelect();
    this.elUnitDetailModal.classList.remove('hidden');
    this.updateTutorialUI();
    this.syncWindowState();
  }

  private onCellHover(side: BoardSide | null, cellIndex: number | null): void {
    if (this.dragState?.isDragging) return;
    if (this.hasActiveModal()) {
      this.engine.hoveredPlayerCell = null;
      this.hideInspect();
      return;
    }
    if (this.isMobileTouchInspectMode()) {
      this.engine.hoveredPlayerCell = null;
      return;
    }
    this.engine.hoveredPlayerCell = side === 'player' ? cellIndex : null;
    if (side !== null && cellIndex !== null) {
      const unit = this.engine.getBoard(side)[cellIndex];
      if (unit) {
        this.showInspect(this.formatUnitInspect(unit));
      } else {
        this.hideInspect();
      }
    } else {
      this.hideInspect();
    }
  }

  private onPlayerCellClick(cellIndex: number): void {
    if (this.suppressNextBoardClick) return;
    if (this.engine.screen !== 'playing' && this.engine.screen !== 'gameover') return;

    if (this.engine.screen === 'playing' && this.engine.phase === 'deploy') {
      // Mobile / touch: tap a placed unit or vehicle to inspect details first (retreat/recall from modal)
      if (this.isMobileTouchInspectMode()) {
        const unit = this.engine.playerBoard[cellIndex];
        if (unit) {
          this.openUnitDetailModal('player', cellIndex);
        }
        return;
      }

      if (this.engine.canRecallPlayerUnit(cellIndex)) {
        this.recallUnit(cellIndex);
        return;
      }

      const existing = this.engine.playerBoard[cellIndex];
      if (existing && !existing.isVehicle && !existing.justDeployed) {
        this.openDismissModal(cellIndex);
        return;
      }
    }

    const unit = this.engine.playerBoard[cellIndex];
    if (unit) {
      if (unit.isVehicle || this.isMobileTouchInspectMode()) {
        this.openUnitDetailModal('player', cellIndex);
      } else {
        this.showInspect(this.formatUnitInspect(unit));
      }
    }
  }

  private onEnemyCellClick(cellIndex: number): void {
    if (this.engine.screen !== 'playing' && this.engine.screen !== 'gameover') return;
    const unit = this.engine.enemyBoard[cellIndex];
    if (unit) {
      this.openUnitDetailModal('enemy', cellIndex);
    }
  }

  private openUnitDetailModal(side: BoardSide, cellIndex: number): void {
    const unit = this.engine.getBoard(side)[cellIndex];
    if (!unit) return;

    this.hideTipPopover();
    this.hideInspect();
    this.unitDetailTarget = { kind: 'board', side, cellIndex };

    const sideLabel = side === 'player' ? '自軍' : '敵軍';
    const roleLabel = unit.isVehicle ? 'ビークル' : 'ユニット';
    this.elUnitDetailKicker.textContent = `${sideLabel}${roleLabel} ｜ [${this.engine.cellLabel(cellIndex)}]`;

    const fullName = unit.isVehicle && unit.vehicleDef ? unit.vehicleDef.name : unit.def.name;
    const shortName = unit.isVehicle && unit.vehicleDef ? unit.vehicleDef.shortName : unit.def.shortName;
    this.elUnitDetailTitle.textContent = fullName;

    const damaged = unit.hp < unit.maxHp;
    const atBuffed = unit.baseAt !== undefined && unit.at > unit.baseAt;
    const atDebuffed = unit.baseAt !== undefined && unit.at < unit.baseAt;
    const atNote =
      atBuffed && unit.baseAt !== undefined
        ? ` (基本${unit.baseAt})`
        : atDebuffed && unit.baseAt !== undefined
        ? ` (基本${unit.baseAt})`
        : '';

    const iconStyle =
      unit.isVehicle && unit.vehicleDef ? `style="color:${unit.vehicleDef.accent}"` : '';
    const iconTypeClass = unit.isVehicle ? '' : ` type-${unit.attackType}`;

    let costStatHtml = '';
    if (!unit.isVehicle) {
      const effCost = this.engine.getEffectiveCardCost(unit.def, side);
      const costText = effCost !== unit.def.cost ? `${unit.def.cost}→${effCost}` : `${unit.def.cost}`;
      costStatHtml = `<span class="unit-detail-stat stat-cost">コスト ${costText}</span>`;
    }

    let badgesHtml = '';
    let descHtml = '';
    let traitsDetailHtml = '';

    if (unit.isVehicle && unit.vehicleDef) {
      const vDef = unit.vehicleDef;
      const extraBadges: string[] = [];
      if (vDef.firstStrike) {
        extraBadges.push('<span class="card-trait-pill pill-first-strike tip-badge" data-tip="first_strike">⚡先制</span>');
      }
      if (vDef.armor) {
        extraBadges.push(`<span class="card-trait-pill pill-armor tip-badge" data-tip="heavy_armor">🛡重装-${vDef.armor}</span>`);
      }
      badgesHtml = `
        <span class="card-attr-pill pill-attr-ground tip-badge" data-tip="ground">${ATTRIBUTE_ICON.ground}${ATTRIBUTE_LABEL.ground}</span>
        <span class="card-type-pill pill-type-aoe tip-badge" data-tip="aoe">${ATTACK_TYPE_ICON.aoe}${ATTACK_TYPE_LABEL.aoe}</span>
        <span class="card-range-pill tip-badge" data-tip="around">${ATTACK_RANGE_LABEL.around}</span>
        ${extraBadges.join('')}
      `;
      descHtml = `
        <div class="unit-detail-desc-box">
          <div>${vDef.desc}</div>
          <div class="unit-detail-tradeoff">
            <div class="veh-merit">▲ 強み：${vDef.merit}</div>
            <div class="veh-demerit">▼ 制約：${vDef.demerit}</div>
          </div>
        </div>
      `;
    } else {
      const traits = getCardTraitBadges(unit.def);
      const traitBadgesHtml = traits
        .map(
          (t) =>
            `<span class="card-trait-pill tip-badge ${t.cssClass ?? ''}" data-tip="${t.tipKey}">${t.text}</span>`
        )
        .join('');
      badgesHtml = `
        <span class="card-attr-pill pill-attr-${unit.attribute} tip-badge" data-tip="${unit.attribute}">${ATTRIBUTE_ICON[unit.attribute]}${ATTRIBUTE_LABEL[unit.attribute]}</span>
        <span class="card-type-pill pill-type-${unit.attackType} tip-badge" data-tip="${unit.attackType}">${ATTACK_TYPE_ICON[unit.attackType]}${ATTACK_TYPE_LABEL[unit.attackType]}</span>
        <span class="card-range-pill tip-badge" data-tip="${unit.attackRange}">${ATTACK_RANGE_LABEL[unit.attackRange]}</span>
        ${traitBadgesHtml}
      `;
      descHtml = `<div class="unit-detail-desc-box">${unit.def.desc}</div>`;

      // Show concise keyword effect explanations for each trait
      const seenKeys = new Set<string>();
      const detailItems: string[] = [];
      for (const t of traits) {
        if (seenKeys.has(t.tipKey)) continue;
        seenKeys.add(t.tipKey);
        const tip = getTipDef(t.tipKey);
        if (tip) {
          detailItems.push(
            `<div class="unit-detail-trait-item"><strong>${tip.icon} ${tip.label}：</strong>${tip.detailDesc}</div>`
          );
        }
      }
      if (detailItems.length > 0) {
        traitsDetailHtml = `<div class="unit-detail-traits-list">${detailItems.join('')}</div>`;
      }
    }

    this.elUnitDetailBody.innerHTML = `
      <div class="unit-detail-hero side-${side}">
        <div class="unit-detail-icon${iconTypeClass}" ${iconStyle}>
          ${renderCardSvgIcon(unit.def.icon)}
        </div>
        <div class="unit-detail-identity">
          <div class="unit-detail-name-row">
            <span class="unit-detail-fullname">${fullName}</span>
            <span class="unit-detail-shortname">簡易名：${shortName}</span>
          </div>
          <div class="unit-detail-stats-row">
            ${costStatHtml}
            <span class="unit-detail-stat stat-at${atBuffed ? ' buffed' : atDebuffed ? ' debuffed' : ''}">AT ${unit.at}${atNote}</span>
            <span class="unit-detail-stat stat-hp${damaged ? ' damaged' : ''}">HP ${unit.hp} / ${unit.maxHp}</span>
          </div>
        </div>
      </div>
      <div class="unit-detail-badges">${badgesHtml}</div>
      ${descHtml}
      ${traitsDetailHtml}
    `;

    // Action buttons
    this.elUnitDetailActions.innerHTML = '';
    const canManagePlayerUnit =
      side === 'player' &&
      !unit.isVehicle &&
      this.engine.screen === 'playing' &&
      this.engine.phase === 'deploy';

    if (canManagePlayerUnit) {
      if (unit.justDeployed) {
        const refund = unit.paidCost ?? this.engine.getEffectiveCardCost(unit.def, 'player');
        const btnRecall = document.createElement('button');
        btnRecall.type = 'button';
        btnRecall.className = 'primary-cta';
        btnRecall.textContent = `手札に戻す（コスト +${refund} 返還）`;
        btnRecall.addEventListener('click', () => {
          sound.unlock();
          this.closeUnitDetailModal();
          this.recallUnit(cellIndex);
        });
        this.elUnitDetailActions.appendChild(btnRecall);
      } else {
        const check = this.engine.canDismissPlayerUnit(cellIndex);
        if (!check.ok) {
          const note = document.createElement('div');
          note.className = 'unit-detail-note';
          note.textContent =
            check.reason ?? `自軍ビークルHP不足（HP${check.hpCost + 1}以上が必要）のため撤退できません。`;
          this.elUnitDetailActions.appendChild(note);
        }
        const btnRetreat = document.createElement('button');
        btnRetreat.type = 'button';
        btnRetreat.className = 'danger-cta';
        btnRetreat.textContent = `撤退する（HP -${check.hpCost}）`;
        btnRetreat.disabled = !check.ok;
        btnRetreat.addEventListener('click', () => {
          sound.unlock();
          this.closeUnitDetailModal();
          this.openDismissModal(cellIndex);
        });
        this.elUnitDetailActions.appendChild(btnRetreat);
      }
    }

    sound.playSelect();
    this.elUnitDetailModal.classList.remove('hidden');
    this.updateTutorialUI();
    this.syncWindowState();
  }

  private closeUnitDetailModal(): void {
    this.unitDetailTarget = null;
    this.hideTipPopover();
    if (this.elUnitDetailModal) {
      this.elUnitDetailModal.classList.add('hidden');
    }
    this.updateTutorialUI();
    this.syncWindowState();
  }

  public deployCard(handIndex: number, cellIndex: number): boolean {
    const unit = this.engine.deployPlayerCard(handIndex, cellIndex);
    if (!unit) return false;

    sound.playDeploy();
    const pos = this.getCellCenter('player', cellIndex);
    this.vfx.spawnDeployEffect(pos.x, pos.y, 'player');
    this.hideInspect();

    if (!this.tutorialSkipped && this.engine.stage === 1) {
      if (
        this.engine.turn === 1 &&
        (this.tutorialStep === 't1_vehicle' ||
          this.tutorialStep === 't1_hand' ||
          this.tutorialStep === 't1_deploy')
      ) {
        this.tutorialStep = 't2_battle_btn';
      }
    }

    this.renderAll();
    return true;
  }

  public repositionUnit(fromCell: number, toCell: number): boolean {
    const unit = this.engine.movePlayerUnit(fromCell, toCell);
    if (!unit) return false;

    sound.playDeploy();
    const pos = this.getCellCenter('player', toCell);
    this.vfx.spawnDeployEffect(pos.x, pos.y, 'player');
    this.hideInspect();
    this.renderAll();
    return true;
  }

  public recallUnit(cellIndex: number): boolean {
    const unit = this.engine.recallPlayerUnit(cellIndex);
    if (!unit) return false;

    sound.playUndo();
    const refund = unit.paidCost ?? this.engine.getEffectiveCardCost(unit.def, 'player');
    const pos = this.getCellCenter('player', cellIndex);
    this.vfx.spawnDamageText(pos.x, pos.y, `+${refund}`, '#4dffb8', '手札へ戻す');
    this.showInspect(`「${unit.def.name}」を手札に戻しました（コスト +${refund} 返還）。`);
    this.renderAll();
    return true;
  }

  private openDismissModal(cellIndex: number): void {
    const unit = this.engine.playerBoard[cellIndex];
    if (!unit || unit.isVehicle || unit.justDeployed) return;

    this.pendingDismissCell = cellIndex;
    const check = this.engine.canDismissPlayerUnit(cellIndex);
    const pHp = this.engine.getPlayerVehicleHp();
    const pMax = this.engine.getPlayerVehicleMaxHp();
    const hpCost = check.hpCost;

    this.elDismissUnitInfo.textContent = `[${this.engine.cellLabel(cellIndex)}] ${unit.def.name}（AT ${unit.at} / HP ${unit.hp}/${unit.maxHp}）`;
    this.elBtnDismissConfirm.textContent = `強制消去する（HP -${hpCost}）`;

    if (check.ok) {
      this.elDismissDesc.textContent =
        `自軍ビークルのHPを ${hpCost} 消費して、このユニットを強制消去しますか？消去したマスは空きマスになり、このターン中に新しいユニットを配置できます。`;
      this.elDismissHpPreview.textContent = `自軍ビークル HP：${pHp} → ${pHp - hpCost} / ${pMax}`;
      this.elDismissHpPreview.classList.remove('blocked');
      this.elBtnDismissConfirm.classList.remove('hidden');
      this.elBtnDismissCancel.textContent = 'キャンセル';
    } else {
      this.elDismissDesc.textContent =
        check.reason ?? `自軍ビークルのHPが不足しているため、強制消去は実行できません。`;
      this.elDismissHpPreview.textContent = `自軍ビークル HP：${pHp} / ${pMax}（HP${hpCost + 1}以上が必要）`;
      this.elDismissHpPreview.classList.add('blocked');
      this.elBtnDismissConfirm.classList.add('hidden');
      this.elBtnDismissCancel.textContent = '閉じる';
    }

    sound.playSelect();
    this.elDismissModal.classList.remove('hidden');
  }

  private closeDismissModal(): void {
    this.pendingDismissCell = null;
    if (this.elDismissModal) {
      this.elDismissModal.classList.add('hidden');
    }
  }

  public dismissUnit(cellIndex: number): boolean {
    const hpCost = this.engine.getDismissHpCost();
    const unit = this.engine.dismissPlayerUnit(cellIndex);
    if (!unit) return false;

    sound.playDismiss();
    const cellPos = this.getCellCenter('player', cellIndex);
    this.vfx.spawnDamageText(cellPos.x, cellPos.y, '消去', '#ff8c9b', '空きマス確保');

    const vehPos = this.getCellCenter('player', CENTER_CELL);
    this.vfx.spawnDamageText(vehPos.x, vehPos.y, `-${hpCost}`, '#ffd166', '強制消去代償');
    this.vehicleFlashTimer.player = 0.36;
    this.updateVehicleFlash();

    this.showInspect(
      `自軍ビークルHPを${hpCost}消費し、[${this.engine.cellLabel(cellIndex)}] の「${unit.def.name}」を強制消去しました。`
    );
    this.renderAll();
    return true;
  }

  public startBattlePhase(): void {
    if (this.engine.screen !== 'playing' || this.engine.phase !== 'deploy') return;
    this.cancelActiveDrag();
    this.closeDismissModal();
    this.closeUnitDetailModal();
    this.closeDeckModal();
    this.hideTipPopover();
    this.engine.selectedHandIndex = null;
    this.hideInspect();

    if (!this.tutorialSkipped && this.engine.stage === 1) {
      if (
        this.engine.turn === 1 &&
        (this.tutorialStep === 't1_vehicle' ||
          this.tutorialStep === 't1_hand' ||
          this.tutorialStep === 't1_deploy' ||
          this.tutorialStep === 't2_battle_btn')
      ) {
        this.tutorialStep = 't3_clash_1';
      }
    }

    this.engine.snapshotTurnStartVehicleHp();
    this.engine.phase = 'cpu_deploy';
    this.phaseTimer = 0.35;
    this.engine.addLog(`―― ターン ${this.engine.turn} 交戦開始！ ――`, 'system');
    sound.playSelect();
    this.renderAll();
  }

  private executeCpuDeploy(): void {
    const deployed = this.engine.performCpuDeploy();
    for (const u of deployed) {
      const pos = this.getCellCenter('enemy', u.cellIndex);
      this.vfx.spawnDeployEffect(pos.x, pos.y, 'enemy');
    }
    if (deployed.length > 0) {
      sound.playDeploy();
    }

    const { playerFacing, enemyFacing } = this.engine.pickRandomFacings();
    const vertical = this.isVerticalClashLayout();
    const pRot = getBoardRotationDeg('player', playerFacing, vertical);
    const eRot = getBoardRotationDeg('enemy', enemyFacing, vertical);
    this.setBoardRotation(pRot, eRot, true);
    sound.playRotate(false);

    const vsRect = this.elVsDivider.getBoundingClientRect();
    if (vsRect.width > 0) {
      this.vfx.spawnFacingClash(
        vsRect.left + vsRect.width / 2,
        vsRect.top + vsRect.height / 2,
        vertical ? Math.max(160, vsRect.width * 1.1) : Math.max(160, Math.min(vsRect.width, vsRect.height) * 1.4),
        vertical
      );
    }

    this.engine.phase = 'facing_reveal';
    this.phaseTimer = 0.92;
    this.renderAll();
  }

  private beginCombatExchange(): void {
    this.syncBoardCenters();
    this.engine.phase = 'battle';
    this.battleQueue = this.engine.getTurnCombatQueue();
    this.battleStepTimer = 0.22;
    this.renderAll();
  }

  private stepBattleQueue(): void {
    while (this.battleQueue.length > 0) {
      const next = this.battleQueue.shift()!;
      const ev = this.engine.resolveSingleAttack(next.uid, next.side);
      if (!ev) continue;

      this.activeAttacker = {
        side: ev.attackerSide,
        cell: ev.attackerCell,
        attackType: ev.attackType,
      };
      this.engine.addLog(ev.logText, ev.logKind);
      if (ev.extraLogs) {
        for (const ex of ev.extraLogs) {
          this.engine.addLog(ex.text, ex.kind);
        }
      }

      if (ev.hits.length > 0) {
        if (ev.attackType === 'melee') sound.playMelee();
        else if (ev.attackType === 'ranged') sound.playRanged();
        else sound.playAoe();

        const from = this.getCellCenter(ev.attackerSide, ev.attackerCell);
        ev.hits.forEach((hit) => {
          const to = this.getCellCenter(hit.side, hit.cell);
          this.vfx.spawnAttackEffect(
            from.x,
            from.y,
            to.x,
            to.y,
            ev.attackType,
            ev.attackerSide,
            ev.attackerIsVehicle,
            () => {
              sound.playHit(hit.killed || hit.cell === CENTER_CELL);
              if (hit.killed) {
                sound.playDismiss();
              }
              const color =
                hit.cell === CENTER_CELL
                  ? '#ffd166'
                  : ev.attackerSide === 'player'
                  ? '#6ce8ff'
                  : '#ff7084';
              const sub = hit.killed ? '撃破!' : hit.bonusText;
              this.vfx.spawnDamageText(to.x, to.y, `-${hit.amount}`, color, sub);
              this.hitCells.add(`${hit.side}:${hit.cell}`);
              this.hitClearTimer = 0.34;
              if (hit.cell === CENTER_CELL) {
                this.vehicleFlashTimer[hit.side] = 0.38;
                this.updateVehicleFlash();
              }
              this.renderGrids();
            }
          );
        });
      }

      const outcome = this.engine.checkOutcome();
      this.syncRunProgressToAchievements(!outcome);
      this.renderAll();

      if (outcome) {
        this.battleQueue = [];
        this.activeAttacker = null;
        this.onMatchEnded(outcome);
        return;
      }

      this.battleStepTimer = 0.56;
      return;
    }

    // Queue finished -> trigger Sanctuary Altar end-of-turn adjacent healing (+2)
    this.activeAttacker = null;
    const heals = this.engine.applyTurnEndVehicleAbilities();
    if (heals.length > 0) {
      sound.playHeal();
      heals.forEach((h) => {
        const pos = this.getCellCenter(h.side, h.cell);
        this.vfx.spawnDamageText(pos.x, pos.y, `+${h.amount}`, '#5ce6a0', '聖域回復');
      });
    }

    this.engine.logTurnSummary();
    const outcome = this.engine.checkOutcome();
    if (outcome) {
      this.renderAll();
      this.onMatchEnded(outcome);
      return;
    }

    this.engine.phase = 'turn_end';
    this.phaseTimer = 0.78;
    this.setBoardRotation(0, 0, false);
    sound.playRotate(true);
    this.renderAll();
  }

  private finishTurnReturn(): void {
    this.engine.advanceToNextTurn();
    this.renderAll();
    this.syncBoardCenters();
  }

  private updateVehicleFlash(): void {
    this.elPlayerVehiclePlate.classList.toggle('plate-hit', this.vehicleFlashTimer.player > 0);
    this.elEnemyVehiclePlate.classList.toggle('plate-hit', this.vehicleFlashTimer.enemy > 0);
  }

  public pickRewardCard(index: number | null): boolean {
    const ok = this.engine.pickRewardCard(index);
    if (!ok) return false;
    this.battleQueue = [];
    this.battleStepTimer = 0;
    this.phaseTimer = 0;
    this.activeAttacker = null;
    this.hitCells.clear();
    this.tutorialStep = 'inactive';
    this.closeDeckModal();
    this.hideTipPopover();
    this.setBoardRotation(0, 0, false);
    sound.playDeploy();
    this.renderAll();
    this.syncBoardCenters();
    return true;
  }

  private onMatchEnded(outcome: 'victory' | 'defeat'): void {
    this.resultTab = 'report';
    this.resultMinimized = false;
    if (outcome === 'victory' && this.engine.stage === 1) {
      this.markTutorialCompleted();
    } else {
      this.tutorialStep = 'inactive';
    }

    if (this.engine.score > this.stats.bestScore) {
      this.stats.bestScore = this.engine.score;
    }
    if (this.engine.stage > this.stats.bestStage) {
      this.stats.bestStage = this.engine.stage;
    }

    if (outcome === 'victory') {
      sound.playVictory();
      this.stats.wins += 1;
      if (this.stats.bestTurnWin === 0 || this.engine.turn < this.stats.bestTurnWin) {
        this.stats.bestTurnWin = this.engine.turn;
      }
    } else {
      sound.playDefeat();
      this.stats.losses += 1;
      if (this.engine.matchReport) {
        this.engine.matchReport.isNewBestScore =
          this.engine.score > 0 && this.engine.score > this.runStartBestScore;
      }
    }
    this.recordStageOutcomeForAchievements(outcome);
    saveStats(this.stats).catch(() => {});
    this.renderAll();
  }

  public proceedToResult(): void {
    const nextScreen = this.engine.openStageResult();
    if (!nextScreen) return;
    sound.playSelect();
    if (nextScreen === 'reward') {
      this.setBoardRotation(0, 0, false);
    }
    this.renderAll();
  }

  private formatCardInspect(c: CardDef): string {
    const traits = getCardTraitBadges(c).map((t) => t.text);
    const traitStr = traits.length > 0 ? ` / ${traits.join('・')}` : '';
    const effCost = this.engine.getEffectiveCardCost(c, 'player');
    const effAt = this.engine.getEffectiveCardAt(c, 'player');
    const costNote = effCost !== c.cost ? `→${effCost}` : '';
    const atNote = effAt !== c.at ? `→${effAt}` : '';
    return `【${c.name}】コスト${c.cost}${costNote} / AT ${c.at}${atNote} / HP ${c.hp} / ${ATTACK_TYPE_LABEL[c.attackType]}・${ATTACK_RANGE_LABEL[c.attackRange]}・${ATTRIBUTE_LABEL[c.attribute]}${traitStr} — ${c.desc}`;
  }

  private formatUnitInspect(u: BoardUnit): string {
    const side = u.side === 'player' ? '自軍' : '敵軍';
    if (u.isVehicle && u.vehicleDef) {
      return `[${side}] ${u.vehicleDef.name}【${u.vehicleDef.badge}】(AT ${u.at} / HP ${u.hp}/${u.maxHp}) — ${u.vehicleDef.desc}`;
    }
    const traits = getCardTraitBadges(u.def).map((t) => t.text);
    const traitStr = traits.length > 0 ? ` / ${traits.join('・')}` : '';
    let actionHint = '';
    if (this.engine.screen === 'playing' && this.engine.phase === 'deploy' && u.side === 'player') {
      const dismissCost = this.engine.getDismissHpCost();
      if (u.justDeployed) {
        actionHint = ' 【ドラッグで空きマスへ再配置／タップで手札へ戻す】';
      } else if (this.engine.getPlayerVehicleHp() >= dismissCost + 1) {
        actionHint = ` 【タップで強制消去（自軍HP -${dismissCost}）】`;
      } else {
        actionHint = ` 【自軍HP不足のため強制消去不可】`;
      }
    }
    return `[${side}] ${u.def.name} (AT ${u.at} / HP ${u.hp}/${u.maxHp} / ${ATTACK_TYPE_LABEL[u.attackType]}・${ATTACK_RANGE_LABEL[u.attackRange]}・${ATTRIBUTE_LABEL[u.attribute]}${traitStr}) — ${u.def.desc}${actionHint}`;
  }

  private showInspect(msg: string): void {
    this.elInspectBar.textContent = msg;
    this.elInspectBar.classList.remove('hidden');
    this.positionInspectBar();
  }

  private positionInspectBar(): void {
    if (!this.elInspectBar || this.elInspectBar.classList.contains('hidden')) return;
    if (!this.elHudBottom || !this.elBoardsRow) return;

    const handRect = this.elHudBottom.getBoundingClientRect();
    const boardsRect = this.elBoardsRow.getBoundingClientRect();
    const barRect = this.elInspectBar.getBoundingClientRect();
    const barH = barRect.height || 30;

    if (handRect.height > 0 && boardsRect.height > 0) {
      const gap = handRect.top - boardsRect.bottom;
      let top: number;
      if (gap >= barH + 4) {
        // Center cleanly in the vertical space between the 3x3 boards and the hand row
        top = boardsRect.bottom + (gap - barH) / 2;
      } else {
        // Tight viewport: sit right above the hand cards row without covering them
        top = handRect.top - barH - 6;
      }
      top = Math.max(54, Math.min(handRect.top - barH - 4, top));
      this.elInspectBar.style.top = `${Math.round(top)}px`;
      this.elInspectBar.style.bottom = 'auto';
    }
  }

  private hideInspect(): void {
    this.elInspectBar.classList.add('hidden');
  }

  private update(dt: number): void {
    if (this.paused) return;
    this.vfx.update(dt);

    if (this.hitClearTimer > 0) {
      this.hitClearTimer -= dt;
      if (this.hitClearTimer <= 0) {
        this.hitCells.clear();
        this.renderGrids();
      }
    }

    if (this.vehicleFlashTimer.player > 0 || this.vehicleFlashTimer.enemy > 0) {
      this.vehicleFlashTimer.player = Math.max(0, this.vehicleFlashTimer.player - dt);
      this.vehicleFlashTimer.enemy = Math.max(0, this.vehicleFlashTimer.enemy - dt);
      this.updateVehicleFlash();
    }

    if (this.engine.screen === 'playing') {
      if (this.engine.phase === 'cpu_deploy') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.executeCpuDeploy();
        }
      } else if (this.engine.phase === 'facing_reveal') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.beginCombatExchange();
        }
      } else if (this.engine.phase === 'battle') {
        this.battleStepTimer -= dt;
        if (this.battleStepTimer <= 0) {
          this.stepBattleQueue();
        }
      } else if (this.engine.phase === 'turn_end') {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.finishTurnReturn();
        }
      }
    }
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.update(dt);
    this.vfx.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private renderAll(): void {
    this.renderHud();
    this.renderGrids();
    this.renderHand();
    this.renderLog();
    this.renderOverlays();
    if (this.deckModalOpen) {
      this.renderDeckModal();
    }
    this.updateTutorialUI();
    this.syncWindowState();
  }

  private renderHud(): void {
    this.elStageText.textContent = String(this.engine.stage);
    this.elScoreText.textContent = this.engine.score.toLocaleString();

    const pHp = this.engine.getPlayerVehicleHp();
    const pMax = this.engine.getPlayerVehicleMaxHp();
    const pPct = Math.max(0, Math.min(100, (pHp / pMax) * 100));
    this.elPlayerVehicleLabel.textContent = `自:${this.engine.playerVehicleDef.shortName}`;
    this.elPlayerHpBar.style.width = `${pPct}%`;
    this.elPlayerHpText.textContent = `${pHp}/${pMax}`;
    this.elPlayerBoardSub.textContent = `${this.engine.playerVehicleDef.name}（${this.engine.playerVehicleDef.badge}）`;

    const eHp = this.engine.getEnemyVehicleHp();
    const eMax = this.engine.getEnemyVehicleMaxHp();
    const ePct = Math.max(0, Math.min(100, (eHp / eMax) * 100));
    this.elEnemyVehicleLabel.textContent = `敵:${this.engine.enemyVehicleDef.shortName}`;
    this.elEnemyHpBar.style.width = `${ePct}%`;
    this.elEnemyHpText.textContent = `${eHp}/${eMax}`;
    const stageThreat =
      this.engine.stage <= 1
        ? ''
        : this.engine.stage === 2
        ? ' [★ｺｽﾄ6]'
        : this.engine.stage === 3
        ? ' [★ｺｽﾄ7]'
        : ' [★ｺｽﾄ8]';
    this.elEnemyBoardSub.textContent = `S${this.engine.stage}｜${this.engine.enemyVehicleDef.name}${stageThreat}`;

    this.elTurnText.textContent = `${this.engine.turn}/${MAX_TURNS}`;

    const isBattle =
      this.engine.phase === 'battle' ||
      this.engine.phase === 'cpu_deploy' ||
      this.engine.phase === 'facing_reveal' ||
      this.engine.phase === 'turn_end';

    const pFacing = this.engine.playerFacing;
    const eFacing = this.engine.enemyFacing;
    const hasFacings = Boolean(pFacing && eFacing);

    if (this.engine.phase === 'turn_end') {
      this.elPhasePill.textContent = '盤面復帰中';
    } else if (hasFacings && isBattle) {
      this.elPhasePill.textContent = `自:${FACING_SHORT_LABEL[pFacing!]} vs 敵:${FACING_SHORT_LABEL[eFacing!]}`;
    } else {
      this.elPhasePill.textContent =
        this.engine.phase === 'deploy'
          ? '配置フェーズ'
          : this.engine.phase === 'cpu_deploy'
          ? '敵軍展開中'
          : this.engine.phase === 'victory'
          ? 'ステージ制覇'
          : '遠征終了';
    }
    this.elPhasePill.classList.toggle('battle-mode', isBattle);

    if (hasFacings && this.engine.phase !== 'turn_end') {
      this.elVsFacingBox.classList.add('active');
      this.elVsFacingLabel.textContent = '自 vs 敵';
      this.elVsFacingValue.textContent = `${FACING_SHORT_LABEL[pFacing!]} vs ${FACING_SHORT_LABEL[eFacing!]}`;
    } else {
      this.elVsFacingBox.classList.remove('active');
      this.elVsFacingLabel.textContent = '交戦面';
      this.elVsFacingValue.textContent = this.engine.phase === 'turn_end' ? '復帰中' : 'ランダム';
    }

    this.elFacingBanner.classList.toggle(
      'facing-active',
      hasFacings && this.engine.phase !== 'turn_end'
    );
    if (this.engine.phase === 'deploy') {
      if (this.dragState?.isDragging) {
        if (this.dragState.kind === 'board') {
          this.elFacingBanner.textContent = `「${this.dragState.cardDef.name}」を別の空き自軍マスへドロップして再配置（範囲外で元のマスへ戻す）`;
        } else {
          this.elFacingBanner.textContent = `「${this.dragState.cardDef.name}」を空いている自軍マスへドロップして配置（盤面外でキャンセル）`;
        }
      } else {
        this.elFacingBanner.textContent =
          `STAGE ${this.engine.stage}：手札を空きマスへドラッグ＆ドロップで配置（タップで詳細）／「バトル開始」で回転交戦！`;
      }
    } else if (this.engine.phase === 'cpu_deploy') {
      this.elFacingBanner.textContent = '敵軍が3×3陣地にユニットを展開しています…';
    } else if (this.engine.phase === 'facing_reveal' && hasFacings) {
      this.elFacingBanner.textContent = `★ 交戦面決定！自軍【${FACING_LABEL[pFacing!]}】 vs 敵軍【${FACING_LABEL[eFacing!]}】— 正面対峙！ ★`;
    } else if (this.engine.phase === 'battle' && hasFacings) {
      this.elFacingBanner.textContent = `交戦中！自軍【${FACING_LABEL[pFacing!]}】 vs 敵軍【${FACING_LABEL[eFacing!]}】— ⚡先制から順に激突！`;
    } else if (this.engine.phase === 'turn_end') {
      this.elFacingBanner.textContent = 'ターン交戦終了 — 両軍盤面が元の向きへ戻ります…';
    } else if (this.engine.phase === 'victory') {
      this.elFacingBanner.textContent = `✦ STAGE ${this.engine.stage} 決着！敵軍ビークル撃破 — 最終盤面を確認し「リザルトへ」を押してください ✦`;
    } else if (this.engine.phase === 'defeat') {
      this.elFacingBanner.textContent = `✖ STAGE ${this.engine.stage} 決着… 自軍ビークル撃破 — 最終盤面を確認し「リザルトへ」を押してください`;
    }

    this.elManaText.textContent = `${this.engine.mana} / ${this.engine.maxMana}`;
    this.elManaGems.innerHTML = '';
    const gemTotal = Math.max(this.engine.maxMana, this.engine.mana);
    for (let i = 0; i < gemTotal; i++) {
      const gem = document.createElement('span');
      gem.className = `mana-gem${i < this.engine.mana ? ' filled' : ''}`;
      this.elManaGems.appendChild(gem);
    }

    const rem = this.engine.getDeckRemainingCount();
    const tot = this.engine.getDeckTotalCount();
    this.elDeckPileText.textContent = `山札 ${rem} / ${tot}`;

    this.elBtnBattle.disabled = this.engine.screen !== 'playing' || this.engine.phase !== 'deploy';
  }

  private renderGrids(): void {
    const showFacings = this.engine.phase !== 'turn_end';
    const playerActiveFaceCells =
      showFacings && this.engine.playerFacing
        ? new Set<number>(FACING_CELLS[this.engine.playerFacing])
        : new Set<number>();
    const enemyActiveFaceCells =
      showFacings && this.engine.enemyFacing
        ? new Set<number>(FACING_CELLS[this.engine.enemyFacing])
        : new Set<number>();

    this.elPlayerCompass.querySelectorAll<HTMLElement>('.compass-tag').forEach((tag) => {
      tag.classList.toggle(
        'active-facing',
        showFacings && tag.dataset.dir === this.engine.playerFacing
      );
    });
    this.elEnemyCompass.querySelectorAll<HTMLElement>('.compass-tag').forEach((tag) => {
      tag.classList.toggle(
        'active-facing',
        showFacings && tag.dataset.dir === this.engine.enemyFacing
      );
    });

    const drag = this.dragState;
    const hoveredCell = this.engine.hoveredPlayerCell;
    const canHoverTarget =
      this.engine.phase === 'deploy' &&
      drag?.isDragging &&
      hoveredCell !== null &&
      (drag.kind === 'hand'
        ? this.engine.canDeployTo(drag.handIndex, hoveredCell)
        : this.engine.canMovePlayerUnit(drag.fromCell, hoveredCell));

    const hoveredFaces = canHoverTarget && hoveredCell !== null
      ? new Set(getFacesForCell(hoveredCell))
      : new Set();

    this.renderSingleGrid('player', this.playerCellEls, playerActiveFaceCells, hoveredFaces);
    this.renderSingleGrid('enemy', this.enemyCellEls, enemyActiveFaceCells, new Set());
  }

  private renderSingleGrid(
    side: BoardSide,
    cellEls: HTMLElement[],
    activeFaceCells: Set<number>,
    hoveredFaces: Set<unknown>
  ): void {
    const board = this.engine.getBoard(side);
    const isDeployPhase = this.engine.screen === 'playing' && this.engine.phase === 'deploy';
    const drag = this.dragState;
    const activeDragHandIdx = drag?.isDragging && drag.kind === 'hand' ? drag.handIndex : null;
    const activeDragFromCell = drag?.isDragging && drag.kind === 'board' ? drag.fromCell : null;
    const activeDragHoverCell = drag?.isDragging ? drag.hoverCell : null;

    for (let i = 0; i < 9; i++) {
      const el = cellEls[i];
      const unit = board[i];
      const deployable =
        side === 'player' &&
        ((activeDragHandIdx !== null && this.engine.canDeployTo(activeDragHandIdx, i)) ||
          (activeDragFromCell !== null && this.engine.canMovePlayerUnit(activeDragFromCell, i)));
      const isDropTarget = deployable && activeDragHoverCell === i;
      const isDraggingSource = side === 'player' && activeDragFromCell === i;

      const isActiveFace = activeFaceCells.has(i);
      const isAttacking =
        this.activeAttacker !== null &&
        this.activeAttacker.side === side &&
        this.activeAttacker.cell === i;
      const isHit = this.hitCells.has(`${side}:${i}`);
      const isVehicle = i === CENTER_CELL;
      const isRecallable = Boolean(
        side === 'player' && isDeployPhase && unit && !unit.isVehicle && unit.justDeployed
      );
      const isDismissible = Boolean(
        side === 'player' && isDeployPhase && unit && !unit.isVehicle && !unit.justDeployed
      );
      const isLegend = Boolean(unit && !unit.isVehicle && unit.def.cost >= 6);

      let isPreviewFace = false;
      if (side === 'player' && hoveredFaces.size > 0 && i !== CENTER_CELL) {
        const faces = getFacesForCell(i);
        if (faces.some((f) => hoveredFaces.has(f))) {
          isPreviewFace = true;
        }
      }

      el.className = 'grid-cell';
      if (isVehicle) el.classList.add('cell-vehicle', `vehicle-${side}`);
      if (unit && (isVehicle || side === 'enemy')) el.classList.add('cell-inspectable');
      if (isLegend) el.classList.add('cell-legend');
      if (deployable) el.classList.add('cell-deployable');
      if (isDropTarget) el.classList.add('cell-drop-target');
      if (isDraggingSource) el.classList.add('dragging-source');
      if (isRecallable) el.classList.add('cell-recallable');
      if (isDismissible) el.classList.add('cell-dismissible');
      if (isPreviewFace) el.classList.add('cell-face-preview');
      if (isActiveFace) el.classList.add('cell-active-face');
      if (isAttacking) el.classList.add('cell-attacking');
      if (isHit) el.classList.add('cell-hit');

      const vertical = this.isVerticalClashLayout();
      const lungeDir = vertical
        ? side === 'player'
          ? 'up'
          : 'down'
        : side === 'player'
        ? 'right'
        : 'left';
      const recoilDir = vertical
        ? side === 'player'
          ? 'down'
          : 'up'
        : side === 'player'
        ? 'left'
        : 'right';

      const lungeClass = isAttacking
        ? ` token-lunge-${this.activeAttacker!.attackType} token-lunge-${lungeDir}`
        : '';
      const recoilClass = isHit
        ? ` token-hit-recoil token-recoil-${recoilDir}`
        : '';

      if (!unit) {
        el.innerHTML = `
          <div class="cell-upright">
            <span class="cell-coord">${this.engine.cellLabel(i)}</span>
            <span class="cell-empty-rune">${deployable ? '＋' : '·'}</span>
          </div>
        `;
      } else if (unit.isVehicle) {
        const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
        const vDef = unit.vehicleDef;
        const badgeText = vDef ? vDef.shortBadge : '✦標準';
        const shortName = vDef ? vDef.shortName : unit.side === 'player' ? '自軍コア' : '敵軍コア';
        const emblemColor = vDef ? `style="color:${vDef.accent}"` : '';
        const vehTip = vDef?.armor ? 'heavy_armor' : vDef?.firstStrike ? 'first_strike' : '';
        const vehTipAttr = vehTip ? `data-tip="${vehTip}"` : '';
        el.innerHTML = `
          <div class="cell-upright">
            <div class="unit-token vehicle-token side-${unit.side}${lungeClass}${recoilClass}">
              <div class="token-top-row">
                <span class="token-pill pill-vehicle">${shortName}</span>
                <span class="token-pill pill-type-aoe${vehTip ? ' tip-badge' : ''}" ${vehTipAttr}>${badgeText}</span>
              </div>
              <div class="token-emblem emblem-vehicle side-${unit.side}" ${emblemColor}>
                ${renderCardSvgIcon(unit.def.icon)}
              </div>
              <div class="token-name token-vehicle-mobile-name">${shortName}</div>
              <div class="vehicle-hp-bar-wrap">
                <div class="vehicle-hp-fill side-${unit.side}" style="width:${hpPct}%"></div>
              </div>
              <div class="token-stats-row">
                <span class="stat-pill stat-at">AT ${unit.at}</span>
                <span class="stat-pill stat-hp${unit.hp < unit.maxHp ? ' damaged' : ''}">HP ${unit.hp}</span>
              </div>
            </div>
          </div>
        `;
      } else {
        const damaged = unit.hp < unit.maxHp;
        const atBuffed = unit.baseAt !== undefined && unit.at > unit.baseAt;
        const atDebuffed = unit.baseAt !== undefined && unit.at < unit.baseAt;
        const armorBadge = unit.armor
          ? `<span class="token-armor-pip tip-badge" data-tip="heavy_armor">🛡${unit.armor > 1 ? unit.armor : ''}</span>`
          : '';
        const firstStrikePip = unit.firstStrike
          ? '<span class="token-first-strike-pip tip-badge" data-tip="first_strike">⚡先制</span>'
          : '';
        const piercePip = unit.pierce && !unit.firstStrike
          ? '<span class="token-pierce-pip tip-badge" data-tip="pierce">➶貫通</span>'
          : '';
        const recallPip = isRecallable
          ? '<span class="token-recall-badge" title="タップで手札へ戻す">↩戻す</span>'
          : '';
        const dismissPip = isDismissible
          ? `<span class="token-dismiss-pip" title="タップで強制消去（HP -${this.engine.getDismissHpCost()}）">✕</span>`
          : '';
        const legendClass = isLegend ? ' token-legend' : '';
        el.innerHTML = `
          <div class="cell-upright">
            <div class="unit-token side-${unit.side} type-${unit.attackType} attr-${unit.attribute}${legendClass}${lungeClass}${recoilClass}">
              <div class="token-top-row">
                <span class="token-pill pill-attr-${unit.attribute}">${ATTRIBUTE_ICON[unit.attribute]}${ATTRIBUTE_LABEL[unit.attribute]}</span>
                <span class="token-pill pill-type-${unit.attackType}">${ATTACK_TYPE_ICON[unit.attackType]}${ATTACK_RANGE_LABEL[unit.attackRange]}</span>
              </div>
              <div class="token-emblem type-${unit.attackType}">
                ${renderCardSvgIcon(unit.def.icon)}
                ${firstStrikePip}
                ${piercePip}
                ${recallPip}
                ${dismissPip}
                ${armorBadge}
              </div>
              <div class="token-name"><span class="token-name-full">${unit.def.name}</span><span class="token-name-short">${unit.def.shortName}</span></div>
              <div class="token-stats-row">
                <span class="stat-pill stat-at${atBuffed ? ' buffed' : atDebuffed ? ' debuffed' : ''}">AT ${unit.at}</span>
                <span class="stat-pill stat-hp${damaged ? ' damaged' : ''}">HP ${unit.hp}</span>
              </div>
            </div>
          </div>
        `;
      }
    }
  }

  private renderCardBadgesHtml(c: CardDef, maxExtra = 2): string {
    const traits = getCardTraitBadges(c).slice(0, maxExtra);
    const extraHtml = traits
      .map(
        (t) =>
          `<span class="card-trait-pill tip-badge ${t.cssClass ?? ''}" data-tip="${t.tipKey}">${t.text}</span>`
      )
      .join('');
    return `
      <span class="card-type-pill pill-type-${c.attackType} tip-badge" data-tip="${c.attackType}">${ATTACK_TYPE_ICON[c.attackType]}${ATTACK_TYPE_LABEL[c.attackType]}</span>
      <span class="card-range-pill tip-badge" data-tip="${c.attackRange}">${ATTACK_RANGE_LABEL[c.attackRange]}</span>
      ${extraHtml}
    `;
  }

  private renderHand(): void {
    this.elHandCards.innerHTML = '';
    const veh = this.engine.playerVehicleDef;

    this.engine.hand.forEach((hc, idx) => {
      const c = hc.def;
      const effCost = getEffectiveCardCostForVehicle(c, veh);
      const effAt = getEffectiveCardAtForVehicle(c, veh);
      const affordable = this.engine.phase === 'deploy' && this.engine.mana >= effCost;
      const isDraggingThis = Boolean(
        this.dragState?.isDragging && this.dragState.kind === 'hand' && this.dragState.handIndex === idx
      );
      const costReduced = effCost < c.cost;
      const atBuffed = effAt > c.at;
      const atDebuffed = effAt < c.at;
      const isLegend = c.cost >= 6;

      const ribbonHtml = hc.fromReward
        ? '<span class="card-draft-ribbon reward-ribbon">★報酬</span>'
        : hc.fromDraft
        ? '<span class="card-draft-ribbon">ドラフト</span>'
        : isLegend
        ? '<span class="card-draft-ribbon legend-ribbon">★伝説</span>'
        : '';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.handIndex = String(idx);
      btn.className = `hand-card type-${c.attackType} attr-${c.attribute}${
        isDraggingThis ? ' dragging-source' : ''
      }${affordable ? '' : ' unaffordable'}${hc.fromDraft || hc.fromReward ? ' from-draft' : ''}${
        isLegend ? ' cost-legend' : ''
      }`;
      btn.innerHTML = `
        ${ribbonHtml}
        <div class="card-top-bar">
          <span class="card-cost-gem${isLegend ? ' cost-gem-legend' : ''}${costReduced ? ' cost-reduced' : ''}" title="コスト">${effCost}</span>
          <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]} ${ATTRIBUTE_LABEL[c.attribute]}</span>
        </div>
        <div class="card-emblem-row type-${c.attackType}">
          ${renderCardSvgIcon(c.icon)}
        </div>
        <div class="card-title">${c.name}</div>
        <div class="card-tags-row">
          ${this.renderCardBadgesHtml(c, 2)}
        </div>
        <div class="card-stats-footer">
          <span class="card-stat-box stat-at${atBuffed ? ' buffed' : atDebuffed ? ' debuffed' : ''}">AT ${effAt}</span>
          <span class="card-stat-box stat-hp">HP ${c.hp}</span>
        </div>
      `;
      btn.addEventListener('pointerdown', (e) => this.onHandCardPointerDown(e, idx, btn));
      btn.addEventListener('click', () => this.onHandCardTap(idx));
      btn.addEventListener('mouseenter', () => {
        if (!this.dragState?.isDragging && !this.isMobileTouchInspectMode() && !this.hasActiveModal()) {
          this.showInspect(this.formatCardInspect(c));
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (!this.dragState?.isDragging && !this.isMobileTouchInspectMode()) {
          this.hideInspect();
        }
      });

      this.elHandCards.appendChild(btn);
    });
  }

  private renderLog(): void {
    this.elLogList.innerHTML = '';
    for (const entry of this.engine.logs) {
      const li = document.createElement('li');
      li.className = `log-item kind-${entry.kind}`;
      li.textContent = `[S${entry.stage}-T${entry.turn}] ${entry.text}`;
      this.elLogList.appendChild(li);
    }
  }

  private renderOverlays(): void {
    const appEl = document.getElementById('app');
    if (appEl) {
      appEl.classList.toggle('overlay-active', this.engine.screen === 'title' || this.engine.screen === 'draft');
    }
    this.elTitleOverlay.classList.toggle('hidden', this.engine.screen !== 'title');
    this.elDraftOverlay.classList.toggle('hidden', this.engine.screen !== 'draft');
    this.elRewardOverlay.classList.toggle('hidden', this.engine.screen !== 'reward');
    this.elResultOverlay.classList.toggle('hidden', this.engine.screen !== 'gameover');
    this.elFlavorOverlay.classList.toggle('hidden', !this.flavorOverlayOpen);

    const waitingResult = this.engine.isWaitingForResult();
    this.elStageEndBar.classList.toggle('hidden', !waitingResult);
    if (waitingResult) {
      const isWin = this.engine.phase === 'victory';
      this.elStageEndBar.classList.toggle('defeat', !isWin);
      this.elStageEndBadge.textContent = isWin
        ? `✦ STAGE ${this.engine.stage} CLEAR ✦`
        : `✖ STAGE ${this.engine.stage} DEFEAT`;
      this.elStageEndText.textContent = isWin
        ? '敵軍ビークルを撃破！最終盤面を確認したら「リザルトへ」を押してください'
        : '自軍ビークルが撃破されました… 最終盤面を確認したら「リザルトへ」を押してください';
    }

    if (this.engine.screen === 'title') {
      this.renderTitleRecord();
    }

    if (this.engine.screen === 'draft') {
      this.renderDraftOverlay();
    }

    if (this.engine.screen === 'reward') {
      this.renderRewardOverlay();
    }

    if (this.engine.screen === 'gameover') {
      this.renderResultOverlay();
    }
  }

  private renderChoiceCardHtml(c: CardDef, veh: VehicleDef, isReward: boolean): string {
    const effCost = getEffectiveCardCostForVehicle(c, veh);
    const effAt = getEffectiveCardAtForVehicle(c, veh);
    const costReduced = effCost < c.cost;
    const atBuffed = effAt > c.at;
    const atDebuffed = effAt < c.at;
    const isLegend = c.cost >= 6;
    const ribbonText = isReward ? `★コスト${c.cost} 伝説級` : `★コスト${c.cost} 切り札`;

    return `
      ${isLegend ? `<span class="draft-legend-ribbon">${ribbonText}</span>` : ''}
      <div class="card-top-bar" style="width:100%">
        <span class="card-cost-gem${isLegend ? ' cost-gem-legend' : ''}${costReduced ? ' cost-reduced' : ''}">${effCost}</span>
        <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]} ${ATTRIBUTE_LABEL[c.attribute]}</span>
      </div>
      <div class="draft-emblem type-${c.attackType}">
        ${renderCardSvgIcon(c.icon)}
      </div>
      <div class="draft-card-name">${c.name}</div>
      <div class="card-tags-row">
        ${this.renderCardBadgesHtml(c, 3)}
      </div>
      <div class="card-stats-footer" style="gap:8px;">
        <span class="card-stat-box stat-at${atBuffed ? ' buffed' : atDebuffed ? ' debuffed' : ''}">AT ${effAt}${atBuffed ? '↑' : atDebuffed ? '↓' : ''}</span>
        <span class="card-stat-box stat-hp">HP ${c.hp}</span>
      </div>
      <p class="draft-card-desc">${c.desc}</p>
      ${isReward ? '<span class="reward-pick-cta">このカードを獲得して次戦へ</span>' : ''}
    `;
  }

  private renderDraftOverlay(): void {
    const isVehicleStage = this.engine.draftStage === 'vehicle';
    this.elDraftFrame.classList.toggle('vehicle-mode', isVehicleStage);
    this.elDraftChoices.classList.toggle('vehicle-choices', isVehicleStage);
    this.elDraftChoices.innerHTML = '';

    if (isVehicleStage) {
      this.elDraftTitleText.textContent = '初期ビークル選択';
      this.elDraftStep.textContent = 'STEP 1 / 4';
      this.elDraftSub.textContent =
        `強みと明確な制約を持つ5種ビークルから1つ選択（初期デッキは基本${INITIAL_BASE_DECK_SIZE}枚＋ドラフト3枚＝計${INITIAL_TOTAL_DECK_SIZE}枚）`;
      this.elDraftSelectedVehicle.classList.add('hidden');

      VEHICLE_DEFS.forEach((v) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'draft-card vehicle-card';
        card.style.borderColor = v.accent;
        card.innerHTML = `
          <div class="draft-emblem" style="color:${v.accent};border-color:${v.accent}66;">
            ${renderCardSvgIcon(v.icon)}
          </div>
          <div class="draft-card-name">${v.name}</div>
          <div class="card-stats-footer" style="gap:6px;">
            <span class="card-stat-box stat-at">AT ${v.at}${v.firstStrike ? '⚡' : ''}</span>
            <span class="card-stat-box stat-hp">HP ${v.hp}${v.armor ? '🛡' : ''}</span>
          </div>
          <div class="veh-tradeoff-box">
            <div class="veh-merit">▲ ${v.merit}</div>
            <div class="veh-demerit">▼ ${v.demerit}</div>
          </div>
        `;
        card.addEventListener('click', () => {
          sound.unlock();
          sound.playSelect();
          this.engine.pickDraftVehicle(v.id);
          this.renderAll();
        });
        this.elDraftChoices.appendChild(card);
      });
      return;
    }

    this.elDraftTitleText.textContent = '確定初期手札ドラフト';
    this.elDraftStep.textContent = `${this.engine.draftRound} / ${this.engine.draftMaxRounds}`;
    this.elDraftSub.textContent =
      `選んだ3枚は基本${INITIAL_BASE_DECK_SIZE}枚に加わり計${INITIAL_TOTAL_DECK_SIZE}枚のデッキになります（第1ターン初期手札に確定！）`;
    const sv = this.engine.selectedDraftVehicle;
    this.elDraftSelectedVehicle.textContent = `選択ビークル：${sv.name}（HP ${sv.hp} / AT ${sv.at}｜${sv.badge}）`;
    this.elDraftSelectedVehicle.classList.remove('hidden');

    this.engine.draftChoices.forEach((c, idx) => {
      const isLegend = c.cost >= 6;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `draft-card type-${c.attackType}${isLegend ? ' cost-legend' : ''}`;
      card.innerHTML = this.renderChoiceCardHtml(c, sv, false);
      card.addEventListener('click', () => {
        sound.unlock();
        sound.playSelect();
        const completed = this.engine.pickDraftCard(idx);
        if (completed) {
          this.runStartBestScore = this.stats.bestScore;
          this.openFlavorOverlay();
        }
        this.renderAll();
        this.syncBoardCenters();
      });
      this.elDraftChoices.appendChild(card);
    });
  }

  private renderRewardOverlay(): void {
    const summary = this.engine.stageClearSummary;
    if (!summary) return;

    this.elRewardBadge.textContent = `✦ STAGE ${summary.stage} CLEAR ✦`;
    this.elRewardTitle.textContent = `STAGE ${summary.stage} 制覇！ → 次は STAGE ${summary.stage + 1}`;
    this.elBtnRewardDeck.textContent = `📚 現在のデッキ確認（全${this.engine.getDeckTotalCount()}枚）`;

    const displayHighScore = Math.max(this.stats.bestScore, summary.totalScore);
    this.elRewardSummaryStrip.innerHTML = `
      <div class="reward-score-chip">
        <span>ステージ勝利</span>
        <strong>+${summary.clearBonus.toLocaleString()}</strong>
      </div>
      <div class="reward-score-chip">
        <span>速攻ボーナス (${summary.turnsUsed}T)</span>
        <strong>+${summary.speedBonus.toLocaleString()}</strong>
      </div>
      <div class="reward-score-chip">
        <span>残HPボーナス</span>
        <strong>+${summary.hpBonus.toLocaleString()}</strong>
      </div>
      <div class="reward-score-chip total-chip">
        <span>累積スコア / 最高 ${displayHighScore.toLocaleString()}</span>
        <strong>${summary.totalScore.toLocaleString()} pt</strong>
      </div>
    `;

    this.elRewardHealBanner.innerHTML =
      summary.healAmount > 0
        ? `🛡 自軍ビークル修復：HP <strong>${summary.hpBeforeHeal} → ${summary.hpAfterHeal} / ${summary.hpMax}</strong>（+${summary.healAmount} 回復）`
        : `🛡 自軍ビークル修復：HP <strong>${summary.hpAfterHeal} / ${summary.hpMax}</strong>（満タン維持！）`;

    this.elRewardChoices.innerHTML = '';
    const veh = this.engine.playerVehicleDef;

    summary.rewardChoices.forEach((c, idx) => {
      const isLegend = c.cost >= 6;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `draft-card reward-card type-${c.attackType}${isLegend ? ' cost-legend' : ''}`;
      card.innerHTML = this.renderChoiceCardHtml(c, veh, true);
      card.addEventListener('click', () => {
        sound.unlock();
        sound.playSelect();
        this.pickRewardCard(idx);
      });
      this.elRewardChoices.appendChild(card);
    });
  }

  private renderResultOverlay(): void {
    const pHp = this.engine.getPlayerVehicleHp();
    const pMax = this.engine.getPlayerVehicleMaxHp();
    const eHp = this.engine.getEnemyVehicleHp();
    const eMax = this.engine.getEnemyVehicleMaxHp();
    const report = this.engine.matchReport;
    const stageReached = report?.stageReached ?? this.engine.stage;
    const stagesCleared = report?.stagesCleared ?? this.engine.stagesCleared;
    const isNewRecord = Boolean(report?.isNewBestScore);

    this.elResultBadge.textContent = 'GAME OVER';
    this.elResultTitle.textContent = `遠征終了 — STAGE ${stageReached} 到達`;
    this.elResultTitle.classList.add('defeat');
    this.elResultMiniLabel.textContent = `STAGE ${stageReached} / ${this.engine.score.toLocaleString()} pt`;
    this.elResultMiniLabel.classList.add('defeat');

    this.elResultDesc.textContent =
      pHp <= 0
        ? `STAGE ${stageReached} にて自軍ビークルが撃破されました（クリア数：${stagesCleared} ステージ）。`
        : `STAGE ${stageReached} の規定${MAX_TURNS}ターンが終了しました（自軍 ${pHp} vs 敵軍 ${eHp}）。`;

    const scoreText = `${this.engine.score.toLocaleString()} pt${isNewRecord ? ' ★NEW RECORD!' : ''}`;
    const highScoreVal = Math.max(this.stats.bestScore, this.engine.score);
    const bestStageVal = Math.max(this.stats.bestStage, stageReached);
    const decisiveText = report?.decisiveAttack ?? '交戦による決着';
    const acquiredStr =
      report && report.acquiredCards.length > 0
        ? report.acquiredCards.join('・')
        : 'なし';

    this.elResultReportBox.innerHTML = `
      <div class="result-score-strip" aria-label="スコアアタック記録">
        <div class="result-score-card">
          <span class="result-score-kicker">到達 STAGE</span>
          <strong class="result-score-main">STAGE ${stageReached}</strong>
          <span class="result-score-sub">クリア ${stagesCleared} ｜ 最高 S${bestStageVal}</span>
        </div>
        <div class="result-score-card score-primary">
          <span class="result-score-kicker">累積スコア</span>
          <strong class="result-score-main">${this.engine.score.toLocaleString()} pt</strong>
          ${
            isNewRecord
              ? '<span class="result-new-record-pill">★ NEW RECORD!</span>'
              : `<span class="result-score-sub">撃破 ${report?.enemiesDefeated ?? this.engine.enemiesDefeated} 体</span>`
          }
        </div>
        <div class="result-score-card score-high">
          <span class="result-score-kicker">ハイスコア</span>
          <strong class="result-score-main">${highScoreVal.toLocaleString()} pt</strong>
          <span class="result-score-sub">自己ベスト記録</span>
        </div>
      </div>
      <div class="report-decisive-row">
        <div class="report-decisive-label">敗因レポート — 決め手となった攻撃</div>
        <div class="report-decisive-text">${decisiveText}</div>
      </div>
      <div class="report-grid">
        <div class="report-cell">
          <span class="report-cell-label">到達ステージ / 累積スコア</span>
          <span class="report-cell-value">STAGE ${stageReached}（クリア ${stagesCleared}）｜ ${scoreText}</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">累計ターン数 / 撃破数</span>
          <span class="report-cell-value">計 ${report?.totalRunTurns ?? this.engine.turn} ターン ｜ 撃破 ${report?.enemiesDefeated ?? this.engine.enemiesDefeated} 体</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">自軍：${this.engine.playerVehicleDef.name}</span>
          <span class="report-cell-value player-val">残HP ${pHp} / ${pMax}（${this.engine.playerVehicleDef.badge}）</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">最終敵軍：${this.engine.enemyVehicleDef.name}</span>
          <span class="report-cell-value enemy-val">残HP ${eHp} / ${eMax}（STAGE ${stageReached}）</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">獲得した報酬カード</span>
          <span class="report-cell-value">${acquiredStr}</span>
        </div>
      </div>
    `;

    const chronological = [...this.engine.logs].reverse();
    this.elResultLogMeta.textContent = `STAGE 1〜STAGE ${stageReached} の全戦闘ログ（全${chronological.length}件）— 上下にスクロールして確認できます`;
    this.elResultLogList.innerHTML = '';
    for (const entry of chronological) {
      const li = document.createElement('li');
      li.className = `log-item kind-${entry.kind}`;
      li.textContent = `[S${entry.stage}-T${entry.turn}] ${entry.text}`;
      this.elResultLogList.appendChild(li);
    }

    this.renderResultRankingBox();
    this.applyResultViewState();
  }

  private syncWindowState(): void {
    if (!window.game) return;
    const playerUnits = this.engine.playerBoard.filter((u) => u && !u.isVehicle).length;
    const enemyUnits = this.engine.enemyBoard.filter((u) => u && !u.isVehicle).length;
    const pHp = this.engine.getPlayerVehicleHp();
    const pMax = this.engine.getPlayerVehicleMaxHp();
    const eHp = this.engine.getEnemyVehicleHp();
    const eMax = this.engine.getEnemyVehicleMaxHp();
    const pendingStageEnd: 'victory' | 'defeat' | null = this.engine.isWaitingForResult()
      ? this.engine.phase === 'victory'
        ? 'victory'
        : 'defeat'
      : null;

    window.game.state.screen = this.engine.screen;
    window.game.state.phase = this.engine.phase;
    window.game.state.draftStage = this.engine.draftStage;
    window.game.state.stage = this.engine.stage;
    window.game.state.stagesCleared = this.engine.stagesCleared;
    window.game.state.turn = this.engine.turn;
    window.game.state.maxTurns = MAX_TURNS;
    window.game.state.score = this.engine.score;
    window.game.state.bestScore = this.stats.bestScore;
    window.game.state.bestStage = this.stats.bestStage;
    window.game.state.enemiesDefeated = this.engine.enemiesDefeated;
    window.game.state.rewardChoicesCount = this.engine.stageClearSummary?.rewardChoices.length ?? 0;
    window.game.state.lives = pHp;
    window.game.state.playerHp = pHp;
    window.game.state.playerVehicleHp = pHp;
    window.game.state.playerVehicleMaxHp = pMax;
    window.game.state.playerVehicleId = this.engine.playerVehicleDef.id;
    window.game.state.enemyVehicleHp = eHp;
    window.game.state.enemyVehicleMaxHp = eMax;
    window.game.state.enemyVehicleId = this.engine.enemyVehicleDef.id;
    window.game.state.coreHp = eHp;
    window.game.state.coreMaxHp = eMax;
    window.game.state.currentFacing = this.engine.currentFacing;
    window.game.state.playerFacing = this.engine.playerFacing;
    window.game.state.enemyFacing = this.engine.enemyFacing;
    window.game.state.playerBoardRot = this.playerBoardRot;
    window.game.state.enemyBoardRot = this.enemyBoardRot;
    window.game.state.isVerticalClash = this.isVerticalClashLayout();
    window.game.state.isQuickStart = this.engine.isQuickStartRun;
    window.game.state.tutorialStep = this.tutorialStep;
    window.game.state.tutorialCompleted = this.stats.tutorialCompleted;
    window.game.state.flavorOverlayOpen = this.flavorOverlayOpen;
    window.game.state.currentFlavorText = this.currentFlavorText;
    window.game.state.pendingStageEnd = pendingStageEnd;
    window.game.state.unitDetailModalOpen = this.unitDetailTarget !== null;
    window.game.state.isDraggingCard = Boolean(this.dragState?.isDragging);
    window.game.state.logEnabled = this.logEnabled;
    window.game.state.bgmEnabled = sound.isBgmEnabled();
    window.game.state.seEnabled = sound.isSeEnabled();
    window.game.state.cardPoolSize = CARD_POOL.length;
    window.game.state.deckRemaining = this.engine.getDeckRemainingCount();
    window.game.state.deckTotal = this.engine.getDeckTotalCount();
    window.game.state.mana = this.engine.mana;
    window.game.state.maxMana = this.engine.maxMana;
    window.game.state.handCount = this.engine.hand.length;
    window.game.state.playerUnits = playerUnits;
    window.game.state.enemyUnits = enemyUnits;
    window.game.state.selectedTitle = this.achievements.selectedTitle;
    window.game.state.unlockedAchievementsCount = getUnlockedCount(this.achievements);
    window.game.state.totalAchievementsCount = ACHIEVEMENT_DEFS.length;
    window.game.state.achievementsModalOpen = this.achievementsModalOpen;
    window.game.state.player = { x: 0, y: 0, hp: pHp };
  }

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: this.engine.screen,
        phase: this.engine.phase,
        draftStage: this.engine.draftStage,
        stage: this.engine.stage,
        stagesCleared: this.engine.stagesCleared,
        turn: this.engine.turn,
        maxTurns: MAX_TURNS,
        score: this.engine.score,
        bestScore: this.stats.bestScore,
        bestStage: this.stats.bestStage,
        enemiesDefeated: this.engine.enemiesDefeated,
        rewardChoicesCount: 0,
        lives: VEHICLE_MAX_HP,
        playerHp: VEHICLE_MAX_HP,
        playerVehicleHp: VEHICLE_MAX_HP,
        playerVehicleMaxHp: VEHICLE_MAX_HP,
        playerVehicleId: this.engine.playerVehicleDef.id,
        enemyVehicleHp: VEHICLE_MAX_HP,
        enemyVehicleMaxHp: VEHICLE_MAX_HP,
        enemyVehicleId: this.engine.enemyVehicleDef.id,
        coreHp: VEHICLE_MAX_HP,
        coreMaxHp: VEHICLE_MAX_HP,
        currentFacing: null,
        playerFacing: null,
        enemyFacing: null,
        playerBoardRot: 0,
        enemyBoardRot: 0,
        isVerticalClash: this.isVerticalClashLayout(),
        isQuickStart: this.engine.isQuickStartRun,
        tutorialStep: this.tutorialStep,
        tutorialCompleted: this.stats.tutorialCompleted,
        flavorOverlayOpen: this.flavorOverlayOpen,
        currentFlavorText: this.currentFlavorText,
        pendingStageEnd: null,
        logEnabled: this.logEnabled,
        bgmEnabled: sound.isBgmEnabled(),
        seEnabled: sound.isSeEnabled(),
        cardPoolSize: CARD_POOL.length,
        deckRemaining: this.engine.getDeckRemainingCount(),
        deckTotal: this.engine.getDeckTotalCount(),
        mana: this.engine.mana,
        maxMana: this.engine.maxMana,
        handCount: this.engine.hand.length,
        playerUnits: 0,
        enemyUnits: 0,
        selectedTitle: this.achievements.selectedTitle,
        unlockedAchievementsCount: getUnlockedCount(this.achievements),
        totalAchievementsCount: ACHIEVEMENT_DEFS.length,
        achievementsModalOpen: this.achievementsModalOpen,
        player: { x: 0, y: 0, hp: VEHICLE_MAX_HP },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.ceil(seconds / 0.05));
        const dt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          this.update(dt);
        }
        this.vfx.render();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      startQuickBattle: () => this.startQuickBattle(),
      startDraftMode: () => this.startDraftMode(),
      deployCard: (handIndex: number, cellIndex: number) => this.deployCard(handIndex, cellIndex),
      repositionUnit: (fromCell: number, toCell: number) => this.repositionUnit(fromCell, toCell),
      recallUnit: (cellIndex: number) => this.recallUnit(cellIndex),
      dismissUnit: (cellIndex: number) => this.dismissUnit(cellIndex),
      startBattlePhase: () => this.startBattlePhase(),
      pickRewardCard: (index: number) => this.pickRewardCard(index),
      toggleLog: () => this.toggleLog(),
      toggleBgm: () => this.toggleBgm(),
      toggleSe: () => this.toggleSe(),
      skipTutorial: () => this.skipTutorial(),
      proceedToResult: () => this.proceedToResult(),
      dismissFlavorOverlay: () => this.dismissFlavorOverlay(),
      openDeckModal: () => this.openDeckModal('pile'),
      openHelpModal: () => this.openHelpModal('keywords'),
      openRankingModal: () => this.openRankingModal(),
      openAchievementsModal: () => this.openAchievementsModal('list'),
      selectTitle: (title: string) => this.selectTitle(title),
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RuneCaravanApp();
});
