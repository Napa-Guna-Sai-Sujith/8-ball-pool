import { useState, useEffect, useRef, useCallback } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { TABLE_WIDTH, TABLE_HEIGHT, MAX_POWER, PLAY_LEFT, PLAY_TOP, PLAY_WIDTH, PLAY_HEIGHT, PLAY_BOTTOM, BALL_RADIUS, FELT_COLORS, WOOD_COLORS } from './game/constants';
import { createBall, updatePhysics, areBallsMoving, shootCueBall, checkPocketResult, resetCueBall } from './game/physics';
import { getRackPositions, getRackBallNumbers } from './game/constants';
import { GameRenderer } from './game/Renderer';
import { Ball, GameState, GameSettings, DEFAULT_SETTINGS } from './game/types';

function createInitialBalls(): Ball[] {
  const balls: Ball[] = [];
  balls.push(createBall(0, PLAY_LEFT + PLAY_WIDTH * 0.25, PLAY_TOP + PLAY_HEIGHT / 2));
  const positions = getRackPositions();
  const numbers = getRackBallNumbers();
  for (let i = 0; i < positions.length; i++) {
    balls.push(createBall(numbers[i], positions[i].x, positions[i].y));
  }
  return balls;
}

function createInitialState(): GameState {
  return {
    balls: createInitialBalls(),
    cueBall: null,
    isAiming: false,
    isShooting: false,
    aimAngle: 0,
    power: 10,
    spinX: 0,
    spinY: 0,
    mouseX: 0,
    mouseY: 0,
    isBallsMoving: false,
    score: { player1: 0, player2: 0 },
    currentPlayer: 1,
    message: 'Click on the table to place the cue ball',
    collisionEffects: [],
    shotCount: 0,
    fouls: { player1: 0, player2: 0 },
    player1Type: null,
    player2Type: null,
    eightBallPocketed: false,
    winner: null,
    placingCueBall: true,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(1);
  const [gameState, setGameState] = useState<GameState>(createInitialState);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const gameStateRef = useRef(gameState);
  const animFrameRef = useRef<number>(0);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    const updateScale = () => {
      const maxWidth = window.innerWidth - 32;
      const maxHeight = window.innerHeight - 200;
      const scaleX = maxWidth / TABLE_WIDTH;
      const scaleY = maxHeight / TABLE_HEIGHT;
      setScale(Math.min(scaleX, scaleY, 1.2));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Game loop
  useEffect(() => {
    let running = true;
    const gameLoop = () => {
      if (!running) return;
      setGameState((prev) => {
        if (prev.isBallsMoving) {
          const newBalls = prev.balls.map((b) => ({ ...b }));
          const { newEffects } = updatePhysics(newBalls, prev.collisionEffects, settings);
          const stillMoving = areBallsMoving(newBalls);

          if (!stillMoving) {
            const result = checkPocketResult(newBalls);
            let message = prev.message;
            const newScore = { ...prev.score };
            const newFouls = { ...prev.fouls };
            let newPlayer: 1 | 2 = prev.currentPlayer;
            let newPlayer1Type = prev.player1Type;
            let newPlayer2Type = prev.player2Type;
            let eightBallPocketed = prev.eightBallPocketed;
            let winner = prev.winner;
            let placingCueBall = false;

            // Handle cue ball pocketed (scratch)
            if (result.cueBallPocketed) {
              resetCueBall(newBalls);
              newFouls[prev.currentPlayer === 1 ? 'player1' : 'player2']++;
              message = `Scratch! Player ${prev.currentPlayer} fouled. Click to reposition cue ball.`;
              placingCueBall = true;
              newPlayer = prev.currentPlayer === 1 ? 2 : 1;
            }

            // Handle pocketed balls
            if (result.pocketedBalls.length > 0) {
              const pocketedSolids = result.pocketedBalls.filter(id => id >= 1 && id <= 7);
              const pocketedStripes = result.pocketedBalls.filter(id => id >= 9 && id <= 15);
              const pocketedEight = result.pocketedBalls.includes(8);

              // Assign types on first legal pocket
              if (!newPlayer1Type && (pocketedSolids.length > 0 || pocketedStripes.length > 0)) {
                if (pocketedSolids.length > 0 && pocketedStripes.length === 0) {
                  newPlayer1Type = 'solids';
                  newPlayer2Type = 'stripes';
                  message = `Player ${prev.currentPlayer} is SOLIDS`;
                } else if (pocketedStripes.length > 0 && pocketedSolids.length === 0) {
                  newPlayer1Type = 'stripes';
                  newPlayer2Type = 'solids';
                  message = `Player ${prev.currentPlayer} is STRIPES`;
                } else {
                  message = `Player ${prev.currentPlayer} pocketed balls - types will be assigned on next shot`;
                }
              }

              // Check 8-ball
              if (pocketedEight) {
                eightBallPocketed = true;
                const playerType = prev.currentPlayer === 1 ? newPlayer1Type : newPlayer2Type;
                const allOwnPocketed = playerType
                  ? newBalls.filter(b => {
                      if (b.id === 0 || b.id === 8) return false;
                      if (playerType === 'solids') return b.id >= 1 && b.id <= 7;
                      return b.id >= 9 && b.id <= 15;
                    }).every(b => b.pocketed)
                  : false;

                if (allOwnPocketed && !result.cueBallPocketed) {
                  winner = prev.currentPlayer;
                  message = `🏆 Player ${prev.currentPlayer} wins! 8-ball pocketed!`;
                } else {
                  winner = prev.currentPlayer === 1 ? 2 : 1;
                  message = `🏆 Player ${winner} wins! Player ${prev.currentPlayer} pocketed 8-ball illegally!`;
                }
              } else {
                const names = result.pocketedBalls.map(id => {
                  if (id <= 7) return `${id} (Solid)`;
                  if (id === 8) return '8-Ball';
                  return `${id} (Stripe)`;
                }).join(', ');
                message = `Pocketed: ${names}`;
              }

              // Update scores
              if (prev.currentPlayer === 1) {
                newScore.player1 += result.pocketedBalls.length;
              } else {
                newScore.player2 += result.pocketedBalls.length;
              }

              // Keep turn if pocketed own ball
              if (!result.cueBallPocketed && !pocketedEight) {
                const playerType = prev.currentPlayer === 1 ? newPlayer1Type : newPlayer2Type;
                if (playerType) {
                  const pocketedOwn = result.pocketedBalls.some(id => {
                    if (playerType === 'solids') return id >= 1 && id <= 7;
                    return id >= 9 && id <= 15;
                  });
                  if (pocketedOwn) {
                    newPlayer = prev.currentPlayer; // Keep turn
                  } else {
                    newPlayer = prev.currentPlayer === 1 ? 2 : 1;
                  }
                }
              }
            } else if (!result.cueBallPocketed) {
              // No balls pocketed - switch turns
              if (!winner) {
                newPlayer = prev.currentPlayer === 1 ? 2 : 1;
                message = `Player ${newPlayer}'s turn`;
              }
            }

            const cueBall = newBalls.find((b) => b.id === 0);
            const cueBallPocketed = cueBall?.pocketed;

            return {
              ...prev,
              balls: newBalls,
              isBallsMoving: false,
              isAiming: !cueBallPocketed && !winner,
              cueBall: cueBallPocketed ? null : (cueBall || null),
              collisionEffects: newEffects,
              score: newScore,
              fouls: newFouls,
              currentPlayer: newPlayer,
              player1Type: newPlayer1Type,
              player2Type: newPlayer2Type,
              eightBallPocketed,
              winner,
              message: message || `Player ${newPlayer}'s turn`,
              placingCueBall,
              shotCount: prev.shotCount + 1,
            };
          }

          return { ...prev, balls: newBalls, collisionEffects: newEffects };
        }
        return prev;
      });
      animFrameRef.current = requestAnimationFrame(gameLoop);
    };
    animFrameRef.current = requestAnimationFrame(gameLoop);
    return () => {
      running = false;
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [settings]);

  const getCanvasCoords = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / scale,
        y: (e.clientY - rect.top) / scale,
      };
    },
    [scale]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const { x, y } = getCanvasCoords(e);
      setGameState((prev) => {
        if (prev.placingCueBall && !prev.isBallsMoving) {
          return { ...prev, mouseX: x, mouseY: y };
        }
        if (!prev.isAiming || prev.isBallsMoving || !prev.cueBall) return prev;
        const dx = x - prev.cueBall.x;
        const dy = y - prev.cueBall.y;
        const angle = Math.atan2(dy, dx);
        return { ...prev, aimAngle: angle, mouseX: x, mouseY: y };
      });
    },
    [getCanvasCoords]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const { x, y } = getCanvasCoords(e);
      const state = gameStateRef.current;

      // Place cue ball
      if (state.placingCueBall && !state.isBallsMoving) {
        if (
          x >= PLAY_LEFT + BALL_RADIUS &&
          x <= PLAY_LEFT + PLAY_WIDTH * 0.25 &&
          y >= PLAY_TOP + BALL_RADIUS &&
          y <= PLAY_BOTTOM - BALL_RADIUS
        ) {
          // Check no overlap with other balls
          const newBalls = state.balls.map((b) => {
            if (b.id === 0) {
              return { ...b, pocketed: false, x, y, vx: 0, vy: 0, spinX: 0, spinY: 0 };
            }
            return b;
          });

          const hasOverlap = newBalls.some((b) => {
            if (b.id === 0) return false;
            if (b.pocketed) return false;
            const dx = b.x - x;
            const dy = b.y - y;
            return Math.sqrt(dx * dx + dy * dy) < BALL_RADIUS * 2 + 2;
          });

          if (!hasOverlap) {
            setGameState((prev) => ({
              ...prev,
              balls: newBalls,
              cueBall: newBalls.find((b) => b.id === 0) || null,
              isAiming: true,
              placingCueBall: false,
              message: `Player ${prev.currentPlayer}'s turn - Aim and click to shoot!`,
            }));
          }
        }
        return;
      }

      if (!state.isAiming || state.isBallsMoving || !state.cueBall) return;

      // Shoot with current power slider value
      const dx = x - state.cueBall.x;
      const dy = y - state.cueBall.y;
      const angle = Math.atan2(dy, dx);
      const power = Math.max(state.power, 2);

      const newBalls = state.balls.map((b) => ({ ...b }));
      const cueBall = newBalls.find((b) => b.id === 0);
      if (cueBall) {
        shootCueBall(cueBall, angle, power, state.spinX, state.spinY);
      }

      setGameState((prev) => ({
        ...prev,
        balls: newBalls,
        isAiming: false,
        isShooting: false,
        isBallsMoving: true,
        message: 'Balls rolling...',
        shotCount: prev.shotCount + 1,
      }));
    },
    [getCanvasCoords]
  );

  const handleMouseUp = useCallback(() => {
    // No-op: shooting happens on mousedown
  }, []);

  const handlePowerChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setGameState((prev) => ({ ...prev, power: parseFloat(e.target.value) }));
  }, []);

  const handleSpinXChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setGameState((prev) => ({ ...prev, spinX: parseFloat(e.target.value) }));
  }, []);

  const handleSpinYChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setGameState((prev) => ({ ...prev, spinY: parseFloat(e.target.value) }));
  }, []);

  const handleReset = useCallback(() => {
    setGameState(createInitialState());
  }, []);

  const pocketedBalls = gameState.balls.filter((b) => b.pocketed && b.id !== 0);
  const solidsPocketed = pocketedBalls.filter((b) => b.id >= 1 && b.id <= 7);
  const stripesPocketed = pocketedBalls.filter((b) => b.id >= 9 && b.id <= 15);
  const eightPocketed = pocketedBalls.find((b) => b.id === 8);
  const activeBalls = gameState.balls.filter((b) => !b.pocketed && b.id !== 0);

  const updateSetting = useCallback(<K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900 flex flex-col items-center select-none overflow-hidden">
      {/* Header */}
      <div className="w-full max-w-6xl px-4 py-2 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-amber-400 tracking-wider" style={{ textShadow: '0 0 10px rgba(245,158,11,0.5)' }}>
          🎱 BILLIARDS
        </h1>
        <div className="flex gap-4 items-center">
          <div className="flex items-center gap-2">
            <span className={`w-3 h-3 rounded-full ${gameState.currentPlayer === 1 ? 'bg-green-400 animate-pulse' : 'bg-gray-600'}`} />
            <span className="text-gray-300 text-sm font-medium">P1: {gameState.score.player1}</span>
            {gameState.player1Type && (
              <span className={`text-xs px-2 py-0.5 rounded-full ${gameState.player1Type === 'solids' ? 'bg-blue-900 text-blue-300' : 'bg-purple-900 text-purple-300'}`}>
                {gameState.player1Type}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-3 h-3 rounded-full ${gameState.currentPlayer === 2 ? 'bg-green-400 animate-pulse' : 'bg-gray-600'}`} />
            <span className="text-gray-300 text-sm font-medium">P2: {gameState.score.player2}</span>
            {gameState.player2Type && (
              <span className={`text-xs px-2 py-0.5 rounded-full ${gameState.player2Type === 'solids' ? 'bg-blue-900 text-blue-300' : 'bg-purple-900 text-purple-300'}`}>
                {gameState.player2Type}
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowScoreboard(!showScoreboard)} className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded text-sm transition-colors">📊</button>
          <button onClick={() => setShowHelp(!showHelp)} className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded text-sm transition-colors">❓</button>
          <button onClick={() => setShowSettings(!showSettings)} className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded text-sm transition-colors">⚙️</button>
          <button onClick={() => setShowReset(true)} className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded text-sm transition-colors">🔄</button>
        </div>
      </div>

      {/* Message bar */}
      <div className="w-full max-w-6xl px-4 py-1">
        <div className="bg-gray-800/80 border border-gray-700 rounded-lg px-4 py-2 text-center">
          <span className="text-amber-300 font-medium">{gameState.message}</span>
        </div>
      </div>

      {/* Game area */}
      <div className="relative flex items-center justify-center" style={{ width: TABLE_WIDTH * scale, height: TABLE_HEIGHT * scale }}>
        <canvas
          ref={canvasRef}
          width={TABLE_WIDTH}
          height={TABLE_HEIGHT}
          className="cursor-crosshair rounded-lg shadow-2xl"
          style={{ width: TABLE_WIDTH * scale, height: TABLE_HEIGHT * scale }}
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
        />
        <GameRenderer gameState={gameState} settings={settings} canvasRef={canvasRef} />
      </div>

      {/* Controls */}
      <div className="w-full max-w-6xl px-4 py-3 mt-2">
        <div className="bg-gray-800/80 border border-gray-700 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-6 justify-center">
            {/* Power */}
            <div className="flex flex-col items-center gap-1">
              <label className="text-gray-400 text-xs font-medium uppercase tracking-wider">Power</label>
              <div className="flex items-center gap-2">
                <span className="text-gray-500 text-xs">Low</span>
                <input
                  type="range"
                  min="1"
                  max={MAX_POWER}
                  step="0.5"
                  value={gameState.power}
                  onChange={handlePowerChange}
                  className="w-32 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
                <span className="text-gray-500 text-xs">High</span>
              </div>
              <div className="text-amber-400 text-sm font-mono">{gameState.power.toFixed(1)}</div>
              {/* Power bar visual */}
              <div className="w-32 h-2 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-green-500 via-yellow-500 to-red-500 transition-all"
                  style={{ width: `${(gameState.power / MAX_POWER) * 100}%` }}
                />
              </div>
            </div>

            {/* Spin controls */}
            <div className="flex flex-col items-center gap-1">
              <label className="text-gray-400 text-xs font-medium uppercase tracking-wider">Spin (English)</label>
              <div className="relative w-24 h-24 bg-gray-700 rounded-full border-2 border-gray-600">
                {/* Crosshair */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-full h-px bg-gray-600" />
                </div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="h-full w-px bg-gray-600" />
                </div>
                {/* Spin indicator */}
                <div
                  className="absolute w-4 h-4 bg-blue-500 rounded-full border-2 border-blue-300 transition-all"
                  style={{
                    left: `${50 + gameState.spinX * 40}%`,
                    top: `${50 - gameState.spinY * 40}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                />
                {/* Labels */}
                <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[8px] text-gray-400">Top</span>
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[8px] text-gray-400">Back</span>
                <span className="absolute left-0.5 top-1/2 -translate-y-1/2 text-[8px] text-gray-400">L</span>
                <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[8px] text-gray-400">R</span>
              </div>
              <div className="flex gap-4 mt-1">
                <div className="flex flex-col items-center">
                  <span className="text-gray-500 text-[10px]">Side</span>
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.1"
                    value={gameState.spinX}
                    onChange={handleSpinXChange}
                    className="w-20 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-gray-500 text-[10px]">Top/Back</span>
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.1"
                    value={gameState.spinY}
                    onChange={handleSpinYChange}
                    className="w-20 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Pocketed balls */}
            <div className="flex flex-col items-center gap-1">
              <label className="text-gray-400 text-xs font-medium uppercase tracking-wider">Pocketed</label>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <span className="text-gray-500 text-[10px] w-12">Solids:</span>
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5, 6, 7].map(id => {
                      const pocketed = solidsPocketed.find(b => b.id === id);
                      return (
                        <div
                          key={id}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center text-[7px] font-bold ${
                            pocketed
                              ? 'border-gray-500 opacity-100'
                              : 'border-gray-700 opacity-30'
                          }`}
                          style={{ backgroundColor: pocketed ? BALL_COLORS[id] : '#374151', color: id === 8 ? '#fff' : '#000' }}
                        >
                          {id}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-gray-500 text-[10px] w-12">Stripes:</span>
                  <div className="flex gap-0.5">
                    {[9, 10, 11, 12, 13, 14, 15].map(id => {
                      const pocketed = stripesPocketed.find(b => b.id === id);
                      return (
                        <div
                          key={id}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center text-[7px] font-bold ${
                            pocketed
                              ? 'border-gray-500 opacity-100'
                              : 'border-gray-700 opacity-30'
                          }`}
                          style={{
                            backgroundColor: pocketed ? '#fff' : '#374151',
                            color: '#000',
                            backgroundImage: pocketed ? `linear-gradient(to bottom, #fff 25%, ${BALL_COLORS[id]} 25%, ${BALL_COLORS[id]} 75%, #fff 75%)` : 'none',
                          }}
                        >
                          {id}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-gray-500 text-[10px] w-12">8-Ball:</span>
                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center text-[7px] font-bold ${
                      eightPocketed ? 'border-gray-500' : 'border-gray-700 opacity-30'
                    }`}
                    style={{ backgroundColor: eightPocketed ? '#1F2937' : '#374151', color: '#fff' }}
                  >
                    8
                  </div>
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="flex flex-col items-center gap-1">
              <label className="text-gray-400 text-xs font-medium uppercase tracking-wider">Stats</label>
              <div className="text-gray-300 text-xs space-y-0.5">
                <div>Shots: <span className="text-amber-400">{gameState.shotCount}</span></div>
                <div>P1 Fouls: <span className="text-red-400">{gameState.fouls.player1}</span></div>
                <div>P2 Fouls: <span className="text-red-400">{gameState.fouls.player2}</span></div>
                <div>Balls Left: <span className="text-green-400">{activeBalls.length}</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowSettings(false)}>
          <div className="bg-gray-800 border border-gray-600 rounded-xl p-6 max-w-lg mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-amber-400 mb-4">⚙️ Game Settings</h2>

            {/* Physics Settings */}
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Physics</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Friction</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="0.95"
                      max="0.999"
                      step="0.001"
                      value={settings.friction}
                      onChange={(e) => updateSetting('friction', parseFloat(e.target.value))}
                      className="w-24 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                    />
                    <span className="text-gray-300 text-xs font-mono w-12">{settings.friction.toFixed(3)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Cushion Bounce</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="0.5"
                      max="0.95"
                      step="0.01"
                      value={settings.cushionRestitution}
                      onChange={(e) => updateSetting('cushionRestitution', parseFloat(e.target.value))}
                      className="w-24 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                    />
                    <span className="text-gray-300 text-xs font-mono w-12">{settings.cushionRestitution.toFixed(2)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Ball Bounce</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="0.8"
                      max="1.0"
                      step="0.01"
                      value={settings.ballRestitution}
                      onChange={(e) => updateSetting('ballRestitution', parseFloat(e.target.value))}
                      className="w-24 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                    />
                    <span className="text-gray-300 text-xs font-mono w-12">{settings.ballRestitution.toFixed(2)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Spin Effect</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="0.0001"
                      max="0.001"
                      step="0.0001"
                      value={settings.spinCurveFactor}
                      onChange={(e) => updateSetting('spinCurveFactor', parseFloat(e.target.value))}
                      className="w-24 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                    />
                    <span className="text-gray-300 text-xs font-mono w-12">{settings.spinCurveFactor.toFixed(4)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Physics Steps</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="1"
                      max="8"
                      step="1"
                      value={settings.subSteps}
                      onChange={(e) => updateSetting('subSteps', parseInt(e.target.value))}
                      className="w-24 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                    />
                    <span className="text-gray-300 text-xs font-mono w-12">{settings.subSteps}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Table Appearance */}
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Table Appearance</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Felt Color</label>
                  <div className="flex gap-1">
                    {Object.keys(FELT_COLORS).map(color => (
                      <button
                        key={color}
                        onClick={() => updateSetting('feltColor', color)}
                        className={`w-6 h-6 rounded-full border-2 transition-all ${
                          settings.feltColor === color ? 'border-amber-400 scale-110' : 'border-gray-600'
                        }`}
                        style={{ backgroundColor: FELT_COLORS[color].main }}
                        title={color}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Wood Color</label>
                  <div className="flex gap-1">
                    {Object.keys(WOOD_COLORS).map(color => (
                      <button
                        key={color}
                        onClick={() => updateSetting('woodColor', color)}
                        className={`w-6 h-6 rounded-full border-2 transition-all ${
                          settings.woodColor === color ? 'border-amber-400 scale-110' : 'border-gray-600'
                        }`}
                        style={{ backgroundColor: WOOD_COLORS[color].outer }}
                        title={color}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-gray-400 text-sm">Pocket Size</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="0.7"
                      max="1.5"
                      step="0.1"
                      value={settings.pocketSize}
                      onChange={(e) => updateSetting('pocketSize', parseFloat(e.target.value))}
                      className="w-24 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
                    />
                    <span className="text-gray-300 text-xs font-mono w-12">{settings.pocketSize.toFixed(1)}x</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Visual Options */}
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-gray-300 mb-2">Visual Options</h3>
              <div className="space-y-2">
                {[
                  { key: 'showAimLine' as const, label: 'Show Aim Line' },
                  { key: 'showGhostBall' as const, label: 'Show Ghost Ball' },
                  { key: 'showBallPaths' as const, label: 'Show Ball Paths' },
                  { key: 'showCueShadow' as const, label: 'Show Cue Shadow' },
                ].map(({ key, label }) => (
                  <div key={key} className="flex items-center justify-between">
                    <label className="text-gray-400 text-sm">{label}</label>
                    <button
                      onClick={() => updateSetting(key, !settings[key])}
                      className={`w-10 h-5 rounded-full transition-colors relative ${
                        settings[key] ? 'bg-amber-500' : 'bg-gray-600'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${
                          settings[key] ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Reset to defaults */}
            <button
              onClick={() => setSettings(DEFAULT_SETTINGS)}
              className="w-full py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg font-medium transition-colors text-sm"
            >
              Reset to Defaults
            </button>

            <button
              onClick={() => setShowSettings(false)}
              className="w-full py-2 mt-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Scoreboard */}
      {showScoreboard && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowScoreboard(false)}>
          <div className="bg-gray-800 border border-gray-600 rounded-xl p-6 max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-amber-400 mb-4">📊 Scoreboard</h2>
            <div className="space-y-3">
              <div className="flex justify-between items-center p-3 bg-gray-700 rounded-lg">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${gameState.currentPlayer === 1 ? 'bg-green-400' : 'bg-gray-600'}`} />
                  <span className="text-gray-300 font-medium">Player 1</span>
                </div>
                <div className="flex items-center gap-3">
                  {gameState.player1Type && (
                    <span className={`text-xs px-2 py-0.5 rounded-full ${gameState.player1Type === 'solids' ? 'bg-blue-900 text-blue-300' : 'bg-purple-900 text-purple-300'}`}>
                      {gameState.player1Type}
                    </span>
                  )}
                  <span className="text-amber-400 font-bold text-lg">{gameState.score.player1}</span>
                </div>
              </div>
              <div className="flex justify-between items-center p-3 bg-gray-700 rounded-lg">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${gameState.currentPlayer === 2 ? 'bg-green-400' : 'bg-gray-600'}`} />
                  <span className="text-gray-300 font-medium">Player 2</span>
                </div>
                <div className="flex items-center gap-3">
                  {gameState.player2Type && (
                    <span className={`text-xs px-2 py-0.5 rounded-full ${gameState.player2Type === 'solids' ? 'bg-blue-900 text-blue-300' : 'bg-purple-900 text-purple-300'}`}>
                      {gameState.player2Type}
                    </span>
                  )}
                  <span className="text-amber-400 font-bold text-lg">{gameState.score.player2}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="bg-gray-700 p-2 rounded-lg">
                  <div className="text-gray-400 text-xs">Total Shots</div>
                  <div className="text-gray-300 font-mono">{gameState.shotCount}</div>
                </div>
                <div className="bg-gray-700 p-2 rounded-lg">
                  <div className="text-gray-400 text-xs">Balls Left</div>
                  <div className="text-gray-300 font-mono">{activeBalls.length}</div>
                </div>
                <div className="bg-gray-700 p-2 rounded-lg">
                  <div className="text-gray-400 text-xs">P1 Fouls</div>
                  <div className="text-red-400 font-mono">{gameState.fouls.player1}</div>
                </div>
                <div className="bg-gray-700 p-2 rounded-lg">
                  <div className="text-gray-400 text-xs">P2 Fouls</div>
                  <div className="text-red-400 font-mono">{gameState.fouls.player2}</div>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowScoreboard(false)}
              className="w-full py-2 mt-4 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Help modal */}
      {showHelp && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowHelp(false)}>
          <div className="bg-gray-800 border border-gray-600 rounded-xl p-6 max-w-md mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-amber-400 mb-4">📖 How to Play</h2>
            <ul className="text-gray-300 space-y-2 text-sm">
              <li>🎯 <strong>Aim:</strong> Move your mouse to aim the cue stick</li>
              <li>💪 <strong>Shoot:</strong> Click on the table to shoot in the aimed direction</li>
              <li>🎚️ <strong>Power:</strong> Use the power slider to control shot strength</li>
              <li>🌀 <strong>Spin:</strong> Use the spin pad to add English (side spin) and top/back spin</li>
              <li>🕳️ <strong>Pockets:</strong> Sink balls into the 6 pockets</li>
              <li>🔴 <strong>Solids:</strong> Balls 1-7 (solid colors)</li>
              <li>🟡 <strong>Stripes:</strong> Balls 9-15 (striped)</li>
              <li>⚫ <strong>8-Ball:</strong> Pocket all your balls first, then sink the 8-ball to win!</li>
              <li>⚡ <strong>Physics:</strong> Realistic ball collisions, cushion bounces, and friction</li>
              <li>🔄 <strong>Scratch:</strong> If the cue ball is pocketed, click to reposition it</li>
              <li>⚙️ <strong>Settings:</strong> Adjust physics, table appearance, and visual options</li>
            </ul>
            <button onClick={() => setShowHelp(false)} className="mt-4 w-full py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium transition-colors">Got it!</button>
          </div>
        </div>
      )}

      {/* Reset confirmation */}
      {showReset && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowReset(false)}>
          <div className="bg-gray-800 border border-gray-600 rounded-xl p-6 max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-amber-400 mb-3">🔄 Reset Game?</h2>
            <p className="text-gray-300 text-sm mb-4">This will reset all balls, scores, and settings.</p>
            <div className="flex gap-3">
              <button onClick={() => setShowReset(false)} className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg font-medium transition-colors">Cancel</button>
              <button onClick={handleReset} className="flex-1 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-medium transition-colors">Reset</button>
            </div>
          </div>
        </div>
      )}

      {/* Game over overlay */}
      {gameState.winner && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-amber-500 rounded-xl p-8 text-center max-w-sm mx-4">
            <div className="text-6xl mb-4">🏆</div>
            <h2 className="text-2xl font-bold text-amber-400 mb-2">Game Over!</h2>
            <p className="text-gray-300 mb-6">{gameState.message}</p>
            <div className="flex gap-3">
              <button onClick={handleReset} className="flex-1 px-6 py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium transition-colors">Play Again</button>
            </div>
          </div>
        </div>
      )}
      <Analytics />
    </div>
  );
}

// Ball colors for import
const BALL_COLORS: Record<number, string> = {
  0: '#F5F5DC', 1: '#F5D742', 2: '#2563EB', 3: '#DC2626', 4: '#7C3AED',
  5: '#F97316', 6: '#16A34A', 7: '#92400E', 8: '#1F2937', 9: '#F5D742',
  10: '#2563EB', 11: '#DC2626', 12: '#7C3AED', 13: '#F97316', 14: '#16A34A', 15: '#92400E',
};
