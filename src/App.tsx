import { useCallback, useEffect, useRef, useState } from "react";
import { soundEngine } from "./utils/sound";

type GameState = "TITLE_MENU" | "PLAYING" | "PAUSED" | "GAME_OVER";
type DifficultyMode = "easy" | "normal" | "hard";
type PillarVariant = "stone" | "totem" | "tall";
type TrailId = "classic" | "sunfire" | "jade" | "crimson";

interface DifficultyConfig {
  label: string;
  paceLabel: string;
  description: string;
  baseSpeed: number;
  maxSpeed: number;
  speedStep: number;
  minGapFactor: number;
  maxGapFactor: number;
  minGapFloor: number;
  maxGapFloor: number;
  tallChanceMax: number;
  doublePillarChance: number;
  pillarPoints: number;
}

interface RunnerTrail {
  id: TrailId;
  name: string;
  cost: number;
  dustColor: string;
  jumpColor: string;
  glowFilter: string;
}

const RUNNER_TRAILS: RunnerTrail[] = [
  {
    id: "classic",
    name: "Classic",
    cost: 0,
    dustColor: "#d6b98c",
    jumpColor: "#fde68a",
    glowFilter: "drop-shadow(0 6px 10px rgba(0, 0, 0, 0.48))",
  },
  {
    id: "sunfire",
    name: "Sunfire",
    cost: 15,
    dustColor: "#fbbf24",
    jumpColor: "#fef08a",
    glowFilter:
      "drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45)) drop-shadow(0 0 12px rgba(251, 191, 36, 0.72))",
  },
  {
    id: "jade",
    name: "Jade",
    cost: 30,
    dustColor: "#34d399",
    jumpColor: "#a7f3d0",
    glowFilter:
      "drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45)) drop-shadow(0 0 12px rgba(52, 211, 153, 0.72))",
  },
  {
    id: "crimson",
    name: "Crimson",
    cost: 50,
    dustColor: "#f87171",
    jumpColor: "#fecaca",
    glowFilter:
      "drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45)) drop-shadow(0 0 12px rgba(248, 113, 113, 0.75))",
  },
];

const DIFFICULTY_CONFIGS: Record<DifficultyMode, DifficultyConfig> = {
  easy: {
    label: "Easy",
    paceLabel: "Relaxed",
    description: "Relaxed speed, wide obstacle gaps, and gentle acceleration.",
    baseSpeed: 310,
    maxSpeed: 540,
    speedStep: 5,
    minGapFactor: 0.92,
    maxGapFactor: 1.42,
    minGapFloor: 360,
    maxGapFloor: 560,
    tallChanceMax: 0.14,
    doublePillarChance: 0,
    pillarPoints: 1,
  },
  normal: {
    label: "Normal",
    paceLabel: "Balanced",
    description: "Balanced pace with tall stone totems and steady speed climb.",
    baseSpeed: 390,
    maxSpeed: 760,
    speedStep: 8,
    minGapFactor: 0.76,
    maxGapFactor: 1.24,
    minGapFloor: 310,
    maxGapFloor: 500,
    tallChanceMax: 0.34,
    doublePillarChance: 0.1,
    pillarPoints: 1,
  },
  hard: {
    label: "Hard",
    paceLabel: "2x Pts",
    description: "High speed, tighter gaps, paired pillars, and +2 points per pillar.",
    baseSpeed: 485,
    maxSpeed: 960,
    speedStep: 11,
    minGapFactor: 0.68,
    maxGapFactor: 1.08,
    minGapFloor: 280,
    maxGapFloor: 430,
    tallChanceMax: 0.48,
    doublePillarChance: 0.24,
    pillarPoints: 2,
  },
};

const DIFFICULTY_ORDER: DifficultyMode[] = ["easy", "normal", "hard"];

interface Pillar {
  id: number;
  x: number;
  width: number;
  height: number;
  variant: PillarVariant;
  passed: boolean;
}

interface Coin {
  id: number;
  x: number;
  y: number;
  size: number;
  bobPhase: number;
  collected: boolean;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
}

interface SimSnapshot {
  manY: number;
  manTilt: number;
  jumpsRemaining: number;
  pillars: Pillar[];
  coins: Coin[];
  particles: Particle[];
  popups: FloatingPopup[];
  groundOffset: number;
  birdX: number;
  score: number;
  pillarsCleared: number;
  coinsCollected: number;
  speedMultiplier: number;
}

type BestScoresMap = Record<DifficultyMode, number>;

const BEST_SCORES_STORAGE_KEY = "temple_run_best_scores_v1";
const MODE_STORAGE_KEY = "temple_run_mode_v1";
const COINS_STORAGE_KEY = "temple_run_coin_bank_v1";
const UNLOCKED_TRAILS_KEY = "temple_run_unlocked_trails_v1";
const SELECTED_TRAIL_KEY = "temple_run_selected_trail_v1";

const GRAVITY = -2650;
const FAST_FALL_EXTRA_GRAVITY = -3400;
const JUMP_VELOCITY = 920;
const DOUBLE_JUMP_VELOCITY = 820;
const RUNNER_WIDTH = 96;
const RUNNER_HEIGHT = 112;

function readBestScores(): BestScoresMap {
  const defaults: BestScoresMap = { easy: 0, normal: 0, hard: 0 };
  try {
    const raw = window.localStorage.getItem(BEST_SCORES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<BestScoresMap>;
    return {
      easy:
        typeof parsed.easy === "number" && Number.isFinite(parsed.easy) && parsed.easy > 0
          ? parsed.easy
          : 0,
      normal:
        typeof parsed.normal === "number" &&
        Number.isFinite(parsed.normal) &&
        parsed.normal > 0
          ? parsed.normal
          : 0,
      hard:
        typeof parsed.hard === "number" && Number.isFinite(parsed.hard) && parsed.hard > 0
          ? parsed.hard
          : 0,
    };
  } catch {
    return defaults;
  }
}

function saveBestScores(scores: BestScoresMap) {
  try {
    window.localStorage.setItem(BEST_SCORES_STORAGE_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function readSavedMode(): DifficultyMode {
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (raw === "easy" || raw === "normal" || raw === "hard") {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return "normal";
}

function saveMode(mode: DifficultyMode) {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
}

function readCoinBank(): number {
  try {
    const raw = window.localStorage.getItem(COINS_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveCoinBank(coins: number) {
  try {
    window.localStorage.setItem(COINS_STORAGE_KEY, String(coins));
  } catch {
    // Ignore storage access errors
  }
}

function readUnlockedTrails(): TrailId[] {
  try {
    const raw = window.localStorage.getItem(UNLOCKED_TRAILS_KEY);
    if (!raw) return ["classic"];
    const parsed = JSON.parse(raw) as unknown[];
    const valid = parsed.filter(
      (item): item is TrailId =>
        item === "classic" || item === "sunfire" || item === "jade" || item === "crimson"
    );
    return valid.includes("classic") ? valid : ["classic", ...valid];
  } catch {
    return ["classic"];
  }
}

function saveUnlockedTrails(trails: TrailId[]) {
  try {
    window.localStorage.setItem(UNLOCKED_TRAILS_KEY, JSON.stringify(trails));
  } catch {
    // Ignore storage access errors
  }
}

function readSelectedTrail(): TrailId {
  try {
    const raw = window.localStorage.getItem(SELECTED_TRAIL_KEY);
    if (raw === "classic" || raw === "sunfire" || raw === "jade" || raw === "crimson") {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return "classic";
}

function saveSelectedTrail(trail: TrailId) {
  try {
    window.localStorage.setItem(SELECTED_TRAIL_KEY, trail);
  } catch {
    // Ignore storage access errors
  }
}

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null);

  const [gameState, setGameState] = useState<GameState>("TITLE_MENU");
  const gameStateRef = useRef<GameState>("TITLE_MENU");

  const [difficulty, setDifficulty] = useState<DifficultyMode>(() => readSavedMode());
  const difficultyRef = useRef<DifficultyMode>(difficulty);

  const [coinBank, setCoinBank] = useState<number>(() => readCoinBank());
  const coinBankRef = useRef<number>(coinBank);

  const [unlockedTrails, setUnlockedTrails] = useState<TrailId[]>(() =>
    readUnlockedTrails()
  );
  const [selectedTrail, setSelectedTrail] = useState<TrailId>(() => {
    const saved = readSelectedTrail();
    const unlocked = readUnlockedTrails();
    return unlocked.includes(saved) ? saved : "classic";
  });
  const selectedTrailRef = useRef<TrailId>(selectedTrail);

  const [showGuide, setShowGuide] = useState<boolean>(false);
  const showGuideRef = useRef<boolean>(false);

  const [trailNotice, setTrailNotice] = useState<string | null>(null);

  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280
  );
  const stageWidthRef = useRef<number>(stageWidth);

  const [bestScores, setBestScores] = useState<BestScoresMap>(() => readBestScores());
  const bestScoresRef = useRef<BestScoresMap>(bestScores);
  const [isNewBest, setIsNewBest] = useState<boolean>(false);

  const [muted, setMuted] = useState<boolean>(false);
  const [milestoneLabel, setMilestoneLabel] = useState<string | null>(null);
  const [manImgFailed, setManImgFailed] = useState<boolean>(false);
  const [birdsImgFailed, setBirdsImgFailed] = useState<boolean>(false);

  const nextIdRef = useRef<number>(1);
  const fastFallRef = useRef<boolean>(false);
  const jumpBufferRef = useRef<number>(0);
  const gameOverAtRef = useRef<number>(0);
  const milestoneTimerRef = useRef<number | null>(null);
  const trailNoticeTimerRef = useRef<number | null>(null);

  const simRef = useRef<{
    manY: number;
    manVy: number;
    jumpsRemaining: number;
    pillars: Pillar[];
    coins: Coin[];
    particles: Particle[];
    popups: FloatingPopup[];
    groundOffset: number;
    birdX: number;
    nextSpawnDist: number;
    score: number;
    pillarsCleared: number;
    coinsCollected: number;
    speed: number;
    dustTimer: number;
  }>({
    manY: 0,
    manVy: 0,
    jumpsRemaining: 2,
    pillars: [],
    coins: [],
    particles: [],
    popups: [],
    groundOffset: 0,
    birdX: -160,
    nextSpawnDist: 360,
    score: 0,
    pillarsCleared: 0,
    coinsCollected: 0,
    speed: DIFFICULTY_CONFIGS[difficulty].baseSpeed,
    dustTimer: 0,
  });

  const [snapshot, setSnapshot] = useState<SimSnapshot>({
    manY: 0,
    manTilt: 0,
    jumpsRemaining: 2,
    pillars: [],
    coins: [],
    particles: [],
    popups: [],
    groundOffset: 0,
    birdX: -160,
    score: 0,
    pillarsCleared: 0,
    coinsCollected: 0,
    speedMultiplier: 1,
  });

  const runnerX = stageWidth < 640 ? 28 : 76;
  const runnerXRef = useRef<number>(runnerX);
  runnerXRef.current = runnerX;

  const activeTrailObj =
    RUNNER_TRAILS.find((t) => t.id === selectedTrail) ?? RUNNER_TRAILS[0];

  const setStateSynced = useCallback((next: GameState) => {
    gameStateRef.current = next;
    setGameState(next);
  }, []);

  const setGuideSynced = useCallback((open: boolean) => {
    showGuideRef.current = open;
    setShowGuide(open);
  }, []);

  const selectDifficulty = useCallback((mode: DifficultyMode) => {
    difficultyRef.current = mode;
    setDifficulty(mode);
    saveMode(mode);
  }, []);

  const showTrailFeedback = useCallback((text: string) => {
    setTrailNotice(text);
    if (trailNoticeTimerRef.current !== null) {
      window.clearTimeout(trailNoticeTimerRef.current);
    }
    trailNoticeTimerRef.current = window.setTimeout(() => {
      setTrailNotice(null);
      trailNoticeTimerRef.current = null;
    }, 2000);
  }, []);

  const handleTrailSelect = useCallback(
    (trail: RunnerTrail) => {
      if (unlockedTrails.includes(trail.id)) {
        selectedTrailRef.current = trail.id;
        setSelectedTrail(trail.id);
        saveSelectedTrail(trail.id);
        soundEngine.playPass();
        return;
      }

      if (coinBankRef.current >= trail.cost) {
        const nextBank = coinBankRef.current - trail.cost;
        coinBankRef.current = nextBank;
        setCoinBank(nextBank);
        saveCoinBank(nextBank);

        const nextUnlocked: TrailId[] = [...unlockedTrails, trail.id];
        setUnlockedTrails(nextUnlocked);
        saveUnlockedTrails(nextUnlocked);

        selectedTrailRef.current = trail.id;
        setSelectedTrail(trail.id);
        saveSelectedTrail(trail.id);

        soundEngine.playMilestone();
        showTrailFeedback(`${trail.name} trail unlocked`);
      } else {
        const needed = trail.cost - coinBankRef.current;
        showTrailFeedback(`Need ${needed} more coins for ${trail.name}`);
      }
    },
    [showTrailFeedback, unlockedTrails]
  );

  const spawnBurst = useCallback(
    (x: number, y: number, count: number, color: string, speedScale = 1) => {
      const sim = simRef.current;
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = (60 + Math.random() * 140) * speedScale;
        sim.particles.push({
          id: nextIdRef.current++,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + 70,
          size: 4 + Math.random() * 5,
          life: 0.36 + Math.random() * 0.2,
          maxLife: 0.56,
          color,
        });
      }
    },
    []
  );

  const showMilestone = useCallback((text: string) => {
    setMilestoneLabel(text);
    if (milestoneTimerRef.current !== null) {
      window.clearTimeout(milestoneTimerRef.current);
    }
    milestoneTimerRef.current = window.setTimeout(() => {
      setMilestoneLabel(null);
      milestoneTimerRef.current = null;
    }, 1500);
  }, []);

  const resetSimulation = useCallback(() => {
    const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
    const startX = Math.max(stageWidthRef.current, 640);
    simRef.current = {
      manY: 0,
      manVy: 0,
      jumpsRemaining: 2,
      pillars: [],
      coins: [],
      particles: [],
      popups: [],
      groundOffset: 0,
      birdX: -160,
      nextSpawnDist: Math.min(340, startX * 0.35),
      score: 0,
      pillarsCleared: 0,
      coinsCollected: 0,
      speed: cfg.baseSpeed,
      dustTimer: 0,
    };
    fastFallRef.current = false;
    jumpBufferRef.current = 0;
    setIsNewBest(false);
    setMilestoneLabel(null);
    setSnapshot({
      manY: 0,
      manTilt: 0,
      jumpsRemaining: 2,
      pillars: [],
      coins: [],
      particles: [],
      popups: [],
      groundOffset: 0,
      birdX: -160,
      score: 0,
      pillarsCleared: 0,
      coinsCollected: 0,
      speedMultiplier: 1,
    });
  }, []);

  const startRun = useCallback(() => {
    setGuideSynced(false);
    resetSimulation();
    setStateSynced("PLAYING");
    soundEngine.playPass();
  }, [resetSimulation, setGuideSynced, setStateSynced]);

  const executeJump = useCallback(() => {
    const sim = simRef.current;
    const trail =
      RUNNER_TRAILS.find((t) => t.id === selectedTrailRef.current) ?? RUNNER_TRAILS[0];

    if (sim.manY <= 2) {
      sim.manVy = JUMP_VELOCITY;
      sim.manY = 2;
      sim.jumpsRemaining = 1;
      jumpBufferRef.current = 0;
      spawnBurst(runnerXRef.current + RUNNER_WIDTH * 0.45, 6, 6, trail.dustColor, 0.85);
      soundEngine.playJump(false);
      return true;
    }

    if (sim.jumpsRemaining > 0) {
      sim.manVy = DOUBLE_JUMP_VELOCITY;
      sim.jumpsRemaining = 0;
      jumpBufferRef.current = 0;
      spawnBurst(
        runnerXRef.current + RUNNER_WIDTH * 0.5,
        sim.manY + 14,
        8,
        trail.jumpColor,
        1
      );
      soundEngine.playJump(true);
      return true;
    }

    return false;
  }, [spawnBurst]);

  const handleJumpAction = useCallback(() => {
    if (gameStateRef.current !== "PLAYING") return;
    if (!executeJump()) {
      jumpBufferRef.current = 0.13;
    }
  }, [executeJump]);

  const togglePause = useCallback(() => {
    fastFallRef.current = false;
    if (gameStateRef.current === "PLAYING") {
      setStateSynced("PAUSED");
    } else if (gameStateRef.current === "PAUSED") {
      setStateSynced("PLAYING");
    }
  }, [setStateSynced]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  // Track container width cleanly
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth || window.innerWidth;
      stageWidthRef.current = w;
      setStageWidth(w);
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener("resize", updateSize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  // Auto-pause on tab hide and clear held inputs on window blur
  useEffect(() => {
    const onVisibilityChange = () => {
      fastFallRef.current = false;
      if (document.hidden && gameStateRef.current === "PLAYING") {
        setStateSynced("PAUSED");
      }
    };
    const onWindowBlur = () => {
      fastFallRef.current = false;
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [setStateSynced]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.code;

      if (showGuideRef.current) {
        if (key === "Escape" || key === "Enter" || key === "Space") {
          e.preventDefault();
          setGuideSynced(false);
        }
        return;
      }

      if (key === "Space" || key === "ArrowUp" || key === "KeyW") {
        e.preventDefault();
        if (e.repeat) return;

        if (gameStateRef.current === "TITLE_MENU") {
          startRun();
        } else if (gameStateRef.current === "GAME_OVER") {
          if (performance.now() - gameOverAtRef.current > 280) {
            startRun();
          }
        } else if (gameStateRef.current === "PLAYING") {
          handleJumpAction();
        }
        return;
      }

      if (key === "Enter") {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === "BUTTON") {
          return;
        }
        if (gameStateRef.current === "TITLE_MENU") {
          e.preventDefault();
          startRun();
        } else if (
          gameStateRef.current === "GAME_OVER" &&
          performance.now() - gameOverAtRef.current > 280
        ) {
          e.preventDefault();
          startRun();
        }
        return;
      }

      if (key === "ArrowDown" || key === "KeyS") {
        if (gameStateRef.current === "PLAYING") {
          e.preventDefault();
          fastFallRef.current = true;
        }
        return;
      }

      if (key === "KeyP" || key === "Escape") {
        if (gameStateRef.current === "PLAYING" || gameStateRef.current === "PAUSED") {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (key === "KeyM") {
        toggleMute();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowDown" || e.code === "KeyS") {
        fastFallRef.current = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleJumpAction, setGuideSynced, startRun, toggleMute, togglePause]);

  // Main 60fps requestAnimationFrame loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const spawnObstaclePattern = () => {
      const sim = simRef.current;
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
      const spawnX = stageWidthRef.current + 60;
      const difficultyProgress = Math.min(1, sim.pillarsCleared / 35);

      const roll = Math.random();
      let variant: PillarVariant = "stone";
      let height = 74 + Math.round(Math.random() * 20);
      let width = 46;

      const tallThreshold = 1 - cfg.tallChanceMax * (0.5 + 0.5 * difficultyProgress);
      if (roll > tallThreshold) {
        variant = "tall";
        height = 114 + Math.round(Math.random() * 22);
        width = 50;
      } else if (roll > 0.38) {
        variant = "totem";
        height = 94 + Math.round(Math.random() * 18);
        width = 48;
      }

      sim.pillars.push({
        id: nextIdRef.current++,
        x: spawnX,
        width,
        height,
        variant,
        passed: false,
      });

      let clusterEndX = spawnX + width;
      let clusterPeakHeight = height;

      const canSpawnPair =
        cfg.doublePillarChance > 0 &&
        sim.pillarsCleared >= 6 &&
        Math.random() < cfg.doublePillarChance * (0.65 + 0.35 * difficultyProgress);

      if (canSpawnPair) {
        const pairHeight = Math.min(118, height + Math.round(Math.random() * 14 - 7));
        const pairX = spawnX + width + 4;
        sim.pillars.push({
          id: nextIdRef.current++,
          x: pairX,
          width: 44,
          height: pairHeight,
          variant: variant === "tall" ? "totem" : variant,
          passed: false,
        });
        clusterEndX = pairX + 44;
        clusterPeakHeight = Math.max(height, pairHeight);
      }

      // Compute guaranteed fair spacing based on current speed and mode
      const minGap = Math.max(cfg.minGapFloor, sim.speed * cfg.minGapFactor);
      const maxGap = Math.max(
        cfg.maxGapFloor,
        sim.speed * cfg.maxGapFactor - difficultyProgress * 55
      );
      const nextGap = minGap + Math.random() * Math.max(70, maxGap - minGap);
      sim.nextSpawnDist = nextGap + (clusterEndX - (spawnX + width));

      // Spawn a collectible coin either safely above the pillar or centered in the open gap
      if (Math.random() < 0.78) {
        const coinAbovePillar = Math.random() < 0.58;
        const coinX = coinAbovePillar
          ? (spawnX + clusterEndX) / 2 - 16
          : clusterEndX + nextGap * 0.45 - 16;
        const coinY = coinAbovePillar
          ? clusterPeakHeight + 52
          : 82 + Math.round(Math.random() * 64);

        sim.coins.push({
          id: nextIdRef.current++,
          x: coinX,
          y: coinY,
          size: 32,
          bobPhase: Math.random() * Math.PI * 2,
          collected: false,
        });
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const state = gameStateRef.current;
      const sim = simRef.current;
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
      const trail =
        RUNNER_TRAILS.find((t) => t.id === selectedTrailRef.current) ?? RUNNER_TRAILS[0];

      // Ambient birds drift gently on Title Menu and during Playing
      if (state === "TITLE_MENU" || state === "PLAYING") {
        sim.birdX += 110 * dt;
        if (sim.birdX > stageWidthRef.current + 160) {
          sim.birdX = -160;
        }
      }

      if (state === "TITLE_MENU") {
        const lobbySpeed = cfg.baseSpeed * 0.55;
        sim.groundOffset = (sim.groundOffset - lobbySpeed * dt) % 96;

        // Live runner sprint trail particles in the lobby
        sim.dustTimer -= dt;
        if (sim.dustTimer <= 0) {
          sim.dustTimer = 0.14;
          sim.particles.push({
            id: nextIdRef.current++,
            x: runnerXRef.current + 26,
            y: 6,
            vx: -lobbySpeed * 0.55,
            vy: 24 + Math.random() * 26,
            size: 4 + Math.random() * 3,
            life: 0.28,
            maxLife: 0.28,
            color: trail.dustColor,
          });
        }

        const activeParticles: Particle[] = [];
        for (const p of sim.particles) {
          p.life -= dt;
          if (p.life <= 0) continue;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy -= 260 * dt;
          activeParticles.push(p);
        }
        sim.particles = activeParticles;

        setSnapshot((prev) => ({
          ...prev,
          manY: 0,
          manTilt: 0,
          particles: sim.particles.map((p) => ({ ...p })),
          groundOffset: sim.groundOffset,
          birdX: sim.birdX,
        }));
      } else if (state === "PLAYING") {
        sim.speed = Math.min(
          cfg.maxSpeed,
          cfg.baseSpeed + sim.pillarsCleared * cfg.speedStep
        );
        const dx = sim.speed * dt;
        sim.groundOffset = (sim.groundOffset - dx) % 96;

        // Vertical runner physics
        const prevY = sim.manY;
        const accel =
          GRAVITY + (fastFallRef.current && sim.manY > 0 ? FAST_FALL_EXTRA_GRAVITY : 0);
        sim.manVy += accel * dt;
        sim.manY += sim.manVy * dt;

        if (sim.manY <= 0) {
          if (prevY > 2) {
            spawnBurst(
              runnerXRef.current + RUNNER_WIDTH * 0.45,
              4,
              5,
              trail.dustColor,
              0.6
            );
          }
          sim.manY = 0;
          sim.manVy = 0;
          sim.jumpsRemaining = 2;

          if (jumpBufferRef.current > 0) {
            executeJump();
          }
        } else if (jumpBufferRef.current > 0) {
          jumpBufferRef.current = Math.max(0, jumpBufferRef.current - dt);
        }

        // Running trail dust puffs
        if (sim.manY === 0) {
          sim.dustTimer -= dt;
          if (sim.dustTimer <= 0) {
            sim.dustTimer = 0.13;
            sim.particles.push({
              id: nextIdRef.current++,
              x: runnerXRef.current + 26,
              y: 4,
              vx: -sim.speed * 0.35,
              vy: 25 + Math.random() * 25,
              size: 4 + Math.random() * 3.5,
              life: 0.25,
              maxLife: 0.25,
              color: trail.dustColor,
            });
          }
        }

        // Spawn pillars by distance
        sim.nextSpawnDist -= dx;
        if (sim.nextSpawnDist <= 0) {
          spawnObstaclePattern();
        }

        // Runner forgiving hitbox
        const rx = runnerXRef.current;
        const hitLeft = rx + 26;
        const hitRight = rx + RUNNER_WIDTH - 26;
        const hitBottom = sim.manY + 6;
        const hitTop = sim.manY + RUNNER_HEIGHT - 14;

        let collided = false;

        // Update pillars & check collision/scoring
        const activePillars: Pillar[] = [];
        for (const pillar of sim.pillars) {
          pillar.x -= dx;
          if (pillar.x + pillar.width < -90) {
            continue;
          }

          const pLeft = pillar.x + 6;
          const pRight = pillar.x + pillar.width - 6;
          const pTop = pillar.height - 6;

          if (hitRight > pLeft && hitLeft < pRight && hitBottom < pTop && hitTop > 0) {
            collided = true;
          }

          if (!pillar.passed && pillar.x + pillar.width < hitLeft) {
            pillar.passed = true;
            sim.pillarsCleared += 1;
            sim.score += cfg.pillarPoints;

            sim.popups.push({
              id: nextIdRef.current++,
              x: rx + RUNNER_WIDTH * 0.5,
              y: sim.manY + RUNNER_HEIGHT + 8,
              text: `+${cfg.pillarPoints}`,
              life: 0.55,
              maxLife: 0.55,
            });

            if (sim.pillarsCleared > 0 && sim.pillarsCleared % 10 === 0) {
              soundEngine.playMilestone();
              showMilestone(`${sim.pillarsCleared} Pillars Cleared`);
            } else {
              soundEngine.playPass();
            }
          }

          activePillars.push(pillar);
        }
        sim.pillars = activePillars;

        // Update coins & check pickup
        const activeCoins: Coin[] = [];
        for (const coin of sim.coins) {
          coin.x -= dx;
          coin.bobPhase += dt * 5;
          if (coin.x + coin.size < -60) {
            continue;
          }

          const bobY = coin.y + Math.sin(coin.bobPhase) * 6;
          const cLeft = coin.x;
          const cRight = coin.x + coin.size;
          const cBottom = bobY;
          const cTop = bobY + coin.size;

          if (
            !coin.collected &&
            hitRight > cLeft &&
            hitLeft < cRight &&
            hitTop > cBottom &&
            hitBottom < cTop
          ) {
            coin.collected = true;
            sim.coinsCollected += 1;
            sim.score += 5;

            const updatedBank = coinBankRef.current + 1;
            coinBankRef.current = updatedBank;
            setCoinBank(updatedBank);
            saveCoinBank(updatedBank);

            soundEngine.playCoin();
            spawnBurst(coin.x + coin.size / 2, bobY + coin.size / 2, 10, "#fde047", 1.05);
            sim.popups.push({
              id: nextIdRef.current++,
              x: coin.x,
              y: bobY + 24,
              text: "+5",
              life: 0.7,
              maxLife: 0.7,
            });
            continue;
          }

          activeCoins.push(coin);
        }
        sim.coins = activeCoins;

        // Update particles
        const activeParticles: Particle[] = [];
        for (const p of sim.particles) {
          p.life -= dt;
          if (p.life <= 0) continue;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy -= 480 * dt;
          activeParticles.push(p);
        }
        sim.particles = activeParticles;

        // Update floating score popups
        const activePopups: FloatingPopup[] = [];
        for (const pop of sim.popups) {
          pop.life -= dt;
          if (pop.life <= 0) continue;
          pop.y += 46 * dt;
          activePopups.push(pop);
        }
        sim.popups = activePopups;

        if (collided) {
          soundEngine.playGameOver();
          spawnBurst(rx + RUNNER_WIDTH * 0.55, sim.manY + 42, 14, "#ef4444", 1.2);
          gameOverAtRef.current = performance.now();
          fastFallRef.current = false;

          const activeMode = difficultyRef.current;
          if (sim.score > bestScoresRef.current[activeMode]) {
            const updated: BestScoresMap = {
              ...bestScoresRef.current,
              [activeMode]: sim.score,
            };
            bestScoresRef.current = updated;
            setBestScores(updated);
            saveBestScores(updated);
            setIsNewBest(true);
          }

          setStateSynced("GAME_OVER");
        }

        const tilt =
          sim.manY > 0 ? Math.max(-14, Math.min(12, -sim.manVy * 0.015)) : 0;

        setSnapshot({
          manY: sim.manY,
          manTilt: tilt,
          jumpsRemaining: sim.jumpsRemaining,
          pillars: sim.pillars.map((p) => ({ ...p })),
          coins: sim.coins.map((c) => ({ ...c })),
          particles: sim.particles.map((p) => ({ ...p })),
          popups: sim.popups.map((pop) => ({ ...pop })),
          groundOffset: sim.groundOffset,
          birdX: sim.birdX,
          score: sim.score,
          pillarsCleared: sim.pillarsCleared,
          coinsCollected: sim.coinsCollected,
          speedMultiplier: Number((sim.speed / cfg.baseSpeed).toFixed(1)),
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (milestoneTimerRef.current !== null) {
        window.clearTimeout(milestoneTimerRef.current);
      }
      if (trailNoticeTimerRef.current !== null) {
        window.clearTimeout(trailNoticeTimerRef.current);
      }
    };
  }, [executeJump, setStateSynced, showMilestone, spawnBurst]);

  const activeConfig = DIFFICULTY_CONFIGS[difficulty];
  const activeBestScore = bestScores[difficulty];
  const shadowScale = Math.max(0.45, 1 - snapshot.manY / 260);
  const shadowOpacity = Math.max(0.15, 0.45 - snapshot.manY / 380);

  return (
    <main
      ref={stageRef}
      className="game-shell"
      onPointerDown={() => {
        if (gameState === "PLAYING") {
          handleJumpAction();
        }
      }}
    >
      <div className="stage-backdrop" aria-hidden="true" />
      <div className="stage-scrim" aria-hidden="true" />

      {/* In-Game Responsive HUD (never clips on mobile) */}
      {gameState !== "TITLE_MENU" && (
        <header className="hud-bar" onPointerDown={(e) => e.stopPropagation()}>
          <div className="hud-brand">Temple Run</div>

          <div className="hud-metrics" aria-live="polite">
            <span className="hud-metric hud-metric-mode">
              <span className="hud-label">Mode</span>
              <span className="hud-value">{activeConfig.label}</span>
            </span>
            <span className="hud-sep hud-sep-mode" aria-hidden="true">
              ·
            </span>
            <span className="hud-metric">
              <span className="hud-label">Score</span>
              <span className="hud-value hud-value-accent tabular-nums">
                {snapshot.score}
              </span>
            </span>
            <span className="hud-sep" aria-hidden="true">
              ·
            </span>
            <span className="hud-metric">
              <span className="hud-label">Best</span>
              <span className="hud-value tabular-nums">{activeBestScore}</span>
            </span>
            <span className="hud-sep" aria-hidden="true">
              ·
            </span>
            <span className="hud-metric">
              <span className="hud-label">Coins</span>
              <span className="hud-value tabular-nums">
                {snapshot.coinsCollected}
              </span>
            </span>
            <span className="hud-sep hud-sep-speed" aria-hidden="true">
              ·
            </span>
            <span className="hud-metric hud-metric-speed">
              <span className="hud-label">Speed</span>
              <span className="hud-value tabular-nums">
                {snapshot.speedMultiplier.toFixed(1)}x
              </span>
            </span>
          </div>

          <div className="hud-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                toggleMute();
              }}
              aria-label={muted ? "Unmute sound" : "Mute sound"}
            >
              {muted ? "Muted" : "Sound"}
            </button>

            {(gameState === "PLAYING" || gameState === "PAUSED") && (
              <button
                type="button"
                className="icon-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                aria-label={gameState === "PAUSED" ? "Resume game" : "Pause game"}
              >
                {gameState === "PAUSED" ? "Resume" : "Pause"}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Milestone Toast */}
      {milestoneLabel && (
        <div className="milestone-toast" role="status">
          {milestoneLabel}
        </div>
      )}

      {/* Flying Birds */}
      {!birdsImgFailed && (
        <img
          src="/birds.gif"
          alt="Birds flying in the sky"
          referrerPolicy="no-referrer"
          className="birds-layer"
          style={{
            transform: `translate3d(${snapshot.birdX}px, 0, 0)`,
          }}
          onError={() => setBirdsImgFailed(true)}
        />
      )}

      {/* Coins */}
      {snapshot.coins.map((coin) => {
        const bobY = coin.y + Math.sin(coin.bobPhase) * 6;
        return (
          <div
            key={coin.id}
            className="coin"
            aria-hidden="true"
            style={{
              width: `${coin.size}px`,
              height: `${coin.size}px`,
              transform: `translate3d(${coin.x}px, ${-bobY}px, 0)`,
            }}
          >
            <div className="coin-inner" />
          </div>
        );
      })}

      {/* Temple Pillars */}
      {snapshot.pillars.map((pillar) => (
        <div
          key={pillar.id}
          aria-hidden="true"
          className={`pillar ${
            pillar.variant === "totem"
              ? "pillar-totem"
              : pillar.variant === "tall"
                ? "pillar-tall"
                : ""
          }`}
          style={{
            width: `${pillar.width}px`,
            height: `${pillar.height}px`,
            transform: `translate3d(${pillar.x}px, 0, 0)`,
          }}
        />
      ))}

      {/* Runner Ground Shadow */}
      <div
        className="runner-shadow"
        aria-hidden="true"
        style={{
          width: `${RUNNER_WIDTH * 0.62}px`,
          opacity: shadowOpacity,
          transform: `translate3d(${runnerX + RUNNER_WIDTH * 0.19}px, 0, 0) scaleX(${shadowScale})`,
        }}
      />

      {/* Runner Character */}
      <div
        className="runner"
        style={{
          width: `${RUNNER_WIDTH}px`,
          height: `${RUNNER_HEIGHT}px`,
          transform: `translate3d(${runnerX}px, ${-snapshot.manY}px, 0) rotate(${snapshot.manTilt}deg)`,
        }}
      >
        {manImgFailed ? (
          <div className="runner-fallback" aria-label="Temple runner" />
        ) : (
          <img
            src="/man.gif"
            alt="Temple runner"
            referrerPolicy="no-referrer"
            className="runner-img"
            style={{ filter: activeTrailObj.glowFilter }}
            onError={() => setManImgFailed(true)}
          />
        )}
      </div>

      {/* Particles */}
      {snapshot.particles.map((particle) => (
        <div
          key={particle.id}
          className="particle"
          aria-hidden="true"
          style={{
            width: `${particle.size}px`,
            height: `${particle.size}px`,
            backgroundColor: particle.color,
            opacity: Math.max(0, particle.life / particle.maxLife),
            transform: `translate3d(${particle.x}px, ${-particle.y}px, 0)`,
          }}
        />
      ))}

      {/* Floating Score Popups */}
      {snapshot.popups.map((popup) => (
        <div
          key={popup.id}
          className="floating-text"
          aria-hidden="true"
          style={{
            opacity: Math.max(0, popup.life / popup.maxLife),
            transform: `translate3d(${popup.x}px, ${-popup.y}px, 0)`,
          }}
        >
          {popup.text}
        </div>
      ))}

      {/* Scrolling Stone Floor */}
      <div className="ground-track" aria-hidden="true">
        <div
          className="ground-stones"
          style={{
            backgroundPosition: `${snapshot.groundOffset}px 0`,
          }}
        />
      </div>

      {/* On-screen Action Buttons during Active Play */}
      {gameState === "PLAYING" && (
        <div className="touch-controls" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="touch-btn"
            onPointerDown={() => {
              fastFallRef.current = true;
            }}
            onPointerUp={() => {
              fastFallRef.current = false;
            }}
            onPointerLeave={() => {
              fastFallRef.current = false;
            }}
            onPointerCancel={() => {
              fastFallRef.current = false;
            }}
          >
            Drop
          </button>
          <button
            type="button"
            className="touch-btn touch-btn-jump"
            onPointerDown={(e) => {
              e.stopPropagation();
              handleJumpAction();
            }}
          >
            {snapshot.manY > 2 && snapshot.jumpsRemaining > 0
              ? "Double Jump"
              : "Jump"}
          </button>
        </div>
      )}

      {/* Arcade Runner Start Lobby (Subway / Temple Run layout over live stage) */}
      {gameState === "TITLE_MENU" && (
        <div
          className="lobby-layer"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Top Bar: Coin Bank + Best Score + Guide + Sound */}
          <div className="lobby-topbar">
            <div className="lobby-bank">
              <span className="lobby-bank-item">
                <span className="lobby-bank-coin" aria-hidden="true" />
                <span>Coins</span>
                <span className="lobby-bank-val tabular-nums">{coinBank}</span>
              </span>
              <span className="hud-sep" aria-hidden="true">
                ·
              </span>
              <span className="lobby-bank-item">
                <span>Best</span>
                <span className="lobby-bank-val tabular-nums">
                  {activeBestScore}
                </span>
              </span>
            </div>

            <div className="lobby-top-actions">
              <button
                type="button"
                className="icon-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setGuideSynced(true);
                }}
              >
                Controls
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleMute();
                }}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
              >
                {muted ? "Muted" : "Sound"}
              </button>
            </div>
          </div>

          {/* Center-Top Temple Title Crest */}
          <div className="lobby-hero-banner">
            <svg
              className="lobby-crest"
              viewBox="0 0 120 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M16 56H104"
                stroke="#947452"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <rect
                x="28"
                y="24"
                width="12"
                height="31"
                rx="1.5"
                fill="#5C4430"
                stroke="#987454"
                strokeWidth="1.2"
              />
              <rect
                x="80"
                y="24"
                width="12"
                height="31"
                rx="1.5"
                fill="#5C4430"
                stroke="#987454"
                strokeWidth="1.2"
              />
              <path
                d="M22 24L60 7L98 24H22Z"
                fill="#463324"
                stroke="#C59B6D"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <circle
                cx="60"
                cy="39"
                r="10"
                fill="#F59E0B"
                stroke="#FDE68A"
                strokeWidth="1.8"
              />
            </svg>
            <h1 className="lobby-title">Temple Run</h1>
            <p className="lobby-subtitle">Endless Relic Runner</p>
          </div>

          {/* Bottom Arcade Dock: Mode + Trail Aura + PLAY */}
          <section className="lobby-dock" aria-label="Game Setup">
            <div className="lobby-dock-top">
              <div className="lobby-section">
                <div className="lobby-section-label">
                  <span>Difficulty Mode</span>
                  <span className="tabular-nums">
                    Best {activeConfig.label}: {activeBestScore}
                  </span>
                </div>
                <div
                  className="lobby-mode-row"
                  role="group"
                  aria-label="Select difficulty"
                >
                  {DIFFICULTY_ORDER.map((mode) => {
                    const cfg = DIFFICULTY_CONFIGS[mode];
                    const selected = difficulty === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        className={`lobby-mode-btn ${
                          selected ? "lobby-mode-btn-active" : ""
                        }`}
                        aria-pressed={selected}
                        onClick={() => selectDifficulty(mode)}
                      >
                        <span className="lobby-mode-name">{cfg.label}</span>
                        <span className="lobby-mode-sub">{cfg.paceLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lobby-section">
                <div className="lobby-section-label">
                  <span>Runner Trail</span>
                  <span>{trailNotice ?? activeTrailObj.name}</span>
                </div>
                <div className="trail-row" role="group" aria-label="Runner trails">
                  {RUNNER_TRAILS.map((trail) => {
                    const unlocked = unlockedTrails.includes(trail.id);
                    const active = selectedTrail === trail.id;
                    return (
                      <button
                        key={trail.id}
                        type="button"
                        className={`trail-chip-btn ${
                          active ? "trail-chip-active" : ""
                        }`}
                        aria-pressed={active}
                        onClick={() => handleTrailSelect(trail)}
                      >
                        <span className="trail-chip-left">
                          <span
                            className="trail-swatch"
                            style={{ backgroundColor: trail.dustColor }}
                            aria-hidden="true"
                          />
                          <span>{trail.name}</span>
                        </span>
                        <span className="trail-cost">
                          {active ? "Active" : unlocked ? "Ready" : `${trail.cost}c`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lobby-play-row">
              <p className="lobby-play-note">{activeConfig.description}</p>
              <button
                type="button"
                className="lobby-play-btn"
                onClick={startRun}
              >
                Play Now
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Controls & Scoring Overlay from Lobby */}
      {gameState === "TITLE_MENU" && showGuide && (
        <div
          className="modal-backdrop"
          onPointerDown={(e) => {
            e.stopPropagation();
            setGuideSynced(false);
          }}
        >
          <section
            className="modal-card"
            aria-label="Controls and Scoring"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <span className="modal-kicker">How to Play</span>
              <h2 className="modal-title">Runner Controls</h2>
              <p className="modal-desc">
                Clear stone pillars, collect golden coins to unlock runner
                trails, and use double jumps for tall totems.
              </p>
            </div>

            <div className="controls-list">
              <div className="control-row">
                <span>Jump & Double Jump</span>
                <span className="kbd-key">Space / Up / Tap</span>
              </div>
              <div className="control-row">
                <span>Fast Drop in Mid-Air</span>
                <span className="kbd-key">Down / S</span>
              </div>
              <div className="control-row">
                <span>Pause or Resume</span>
                <span className="kbd-key">P / Esc</span>
              </div>
              <div className="control-row">
                <span>Mute / Unmute Sound</span>
                <span className="kbd-key">M</span>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={() => setGuideSynced(false)}
              >
                Got It
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Pause Modal */}
      {gameState === "PAUSED" && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <section className="modal-card" aria-label="Game Paused">
            <div className="modal-header">
              <span className="modal-kicker">{activeConfig.label} Mode · Paused</span>
              <h2 className="modal-title">Catch Your Breath</h2>
              <p className="modal-desc">
                Score: {snapshot.score} · Pillars cleared: {snapshot.pillarsCleared}
              </p>
            </div>

            <div className="modal-actions">
              <button type="button" className="primary-btn" onClick={togglePause}>
                Resume Run
              </button>
              <button type="button" className="secondary-btn" onClick={startRun}>
                Restart
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Game Over Modal */}
      {gameState === "GAME_OVER" && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <section className="modal-card" aria-label="Game Over">
            <div className="modal-header">
              <span className="modal-kicker">
                {activeConfig.label} Mode ·{" "}
                {isNewBest ? "New Best Score" : "Run Ended"}
              </span>
              <h2 className="modal-title">Game Over</h2>
            </div>

            <div className="summary-grid">
              <div className="summary-item">
                <span className="summary-label">Final Score</span>
                <span className="summary-value tabular-nums">{snapshot.score}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Best ({activeConfig.label})</span>
                <span className="summary-value tabular-nums">{activeBestScore}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Pillars Cleared</span>
                <span className="summary-value tabular-nums">
                  {snapshot.pillarsCleared}
                </span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Coins Collected</span>
                <span className="summary-value tabular-nums">
                  {snapshot.coinsCollected}
                </span>
              </div>
            </div>

            <div className="mode-section">
              <div className="mode-header">
                <span>Switch Mode</span>
                <span className="tabular-nums">Best: {activeBestScore}</span>
              </div>
              <div className="mode-group" role="group" aria-label="Switch difficulty">
                {DIFFICULTY_ORDER.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`mode-btn ${
                      difficulty === mode ? "mode-btn-active" : ""
                    }`}
                    aria-pressed={difficulty === mode}
                    onClick={() => selectDifficulty(mode)}
                  >
                    {DIFFICULTY_CONFIGS[mode].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="primary-btn" onClick={startRun}>
                Play Again
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  resetSimulation();
                  setStateSynced("TITLE_MENU");
                }}
              >
                Lobby
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
