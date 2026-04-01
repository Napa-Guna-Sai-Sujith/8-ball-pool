export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spinX: number;
  spinY: number;
  pocketed: boolean;
  radius: number;
}

export interface Pocket {
  x: number;
  y: number;
  radius: number;
}

export interface GameState {
  balls: Ball[];
  cueBall: Ball | null;
  isAiming: boolean;
  isShooting: boolean;
  aimAngle: number;
  power: number;
  spinX: number;
  spinY: number;
  mouseX: number;
  mouseY: number;
  isBallsMoving: boolean;
  score: { player1: number; player2: number };
  currentPlayer: 1 | 2;
  message: string;
  collisionEffects: CollisionEffect[];
  shotCount: number;
  fouls: { player1: number; player2: number };
  player1Type: 'solids' | 'stripes' | null;
  player2Type: 'solids' | 'stripes' | null;
  eightBallPocketed: boolean;
  winner: 1 | 2 | null;
  placingCueBall: boolean;
}

export interface CollisionEffect {
  x: number;
  y: number;
  time: number;
  maxTime: number;
}

export interface ShotResult {
  pocketedBalls: number[];
  cueBallPocketed: boolean;
  foul: boolean;
}

export interface GameSettings {
  friction: number;
  cushionRestitution: number;
  ballRestitution: number;
  spinDecay: number;
  spinCurveFactor: number;
  pocketSize: number;
  ballSize: number;
  feltColor: string;
  woodColor: string;
  showAimLine: boolean;
  showGhostBall: boolean;
  showBallPaths: boolean;
  showCueShadow: boolean;
  subSteps: number;
  soundEnabled: boolean;
  gameMode: '8ball' | '9ball' | 'practice';
  aiEnabled: boolean;
  aiDifficulty: number;
}

export const DEFAULT_SETTINGS: GameSettings = {
  friction: 0.985,
  cushionRestitution: 0.75,
  ballRestitution: 0.95,
  spinDecay: 0.97,
  spinCurveFactor: 0.0003,
  pocketSize: 1.0,
  ballSize: 1.0,
  feltColor: 'green',
  woodColor: 'classic',
  showAimLine: true,
  showGhostBall: true,
  showBallPaths: true,
  showCueShadow: true,
  subSteps: 3,
  soundEnabled: false,
  gameMode: '8ball',
  aiEnabled: false,
  aiDifficulty: 0.5,
};
