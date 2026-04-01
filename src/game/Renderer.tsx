import { useEffect, useRef } from 'react';
import {
  TABLE_WIDTH,
  TABLE_HEIGHT,
  CUSHION,
  BALL_RADIUS,
  BALL_COLORS,
  BALL_STRIPES,
  POCKETS,
  POCKET_RADIUS,
  POCKET_CORNER_RADIUS,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  PLAY_BOTTOM,
  MAX_POWER,
  CUE_LENGTH,
  CUE_DISTANCE_FROM_BALL,
  FELT_COLORS,
  WOOD_COLORS,
} from './constants';
import { Ball, GameState, CollisionEffect, GameSettings } from './types';
import { predictFirstCollision, predictBallPath, predictCushionBounce } from './physics';

interface GameRendererProps {
  gameState: GameState;
  settings: GameSettings;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export function GameRenderer({ gameState, settings, canvasRef }: GameRendererProps) {
  const { balls, aimAngle, power, collisionEffects } = gameState;
  const prevBallsRef = useRef<string>('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

    // Draw table
    drawTable(ctx, settings);

    // Draw pockets
    drawPockets(ctx, settings);

    // Draw aim prediction (before balls so it appears underneath)
    if (gameState.isAiming && gameState.cueBall && !gameState.isBallsMoving && !gameState.placingCueBall) {
      drawAimPrediction(ctx, gameState.cueBall, aimAngle, balls, settings);
    }

    // Draw balls
    for (const ball of balls) {
      if (!ball.pocketed) {
        drawBall(ctx, ball);
      }
    }

    // Draw collision effects
    for (const effect of collisionEffects) {
      drawCollisionEffect(ctx, effect);
    }

    // Draw cue stick on top
    if (gameState.isAiming && gameState.cueBall && !gameState.isBallsMoving && !gameState.placingCueBall) {
      drawCueStick(ctx, gameState.cueBall, aimAngle, power, settings);
    }

    // Draw cue ball placement indicator
    if (gameState.placingCueBall && !gameState.isBallsMoving) {
      drawCueBallPlacement(ctx, gameState.mouseX, gameState.mouseY);
    }

    // Store ball state for change detection
    prevBallsRef.current = balls.map(b => `${b.x},${b.y}`).join(';');
  }, [balls, aimAngle, power, collisionEffects, gameState.isAiming, gameState.cueBall, gameState.isBallsMoving, gameState.placingCueBall, gameState.mouseX, gameState.mouseY, canvasRef, settings]);

  return null;
}

function drawTable(ctx: CanvasRenderingContext2D, settings: GameSettings) {
  const wood = WOOD_COLORS[settings.woodColor] || WOOD_COLORS.classic;
  const felt = FELT_COLORS[settings.feltColor] || FELT_COLORS.green;

  // Table outer border (wood)
  const gradient = ctx.createLinearGradient(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
  gradient.addColorStop(0, wood.outer);
  gradient.addColorStop(0.3, wood.mid);
  gradient.addColorStop(0.5, lightenHex(wood.mid, 20));
  gradient.addColorStop(0.7, wood.mid);
  gradient.addColorStop(1, wood.outer);
  ctx.fillStyle = gradient;

  // Rounded outer border
  roundRect(ctx, 0, 0, TABLE_WIDTH, TABLE_HEIGHT, 12);
  ctx.fill();

  // Wood grain effect
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  for (let i = 0; i < TABLE_HEIGHT; i += 6) {
    ctx.beginPath();
    ctx.moveTo(0, i + Math.sin(i * 0.05) * 3);
    ctx.bezierCurveTo(
      TABLE_WIDTH * 0.33, i + Math.sin(i * 0.05 + 1) * 3,
      TABLE_WIDTH * 0.66, i + Math.sin(i * 0.05 + 2) * 3,
      TABLE_WIDTH, i + Math.sin(i * 0.05 + 3) * 3
    );
    ctx.stroke();
  }
  ctx.restore();

  // Inner border (darker wood rail)
  ctx.fillStyle = wood.inner;
  roundRect(ctx, CUSHION - 6, CUSHION - 6, TABLE_WIDTH - 2 * CUSHION + 12, TABLE_HEIGHT - 2 * CUSHION + 12, 6);
  ctx.fill();

  // Rail top highlight
  ctx.strokeStyle = wood.highlight;
  ctx.lineWidth = 1;
  roundRect(ctx, CUSHION - 5, CUSHION - 5, TABLE_WIDTH - 2 * CUSHION + 10, TABLE_HEIGHT - 2 * CUSHION + 10, 5);
  ctx.stroke();

  // Felt (green playing surface)
  const feltGrad = ctx.createRadialGradient(
    TABLE_WIDTH / 2, TABLE_HEIGHT / 2, 50,
    TABLE_WIDTH / 2, TABLE_HEIGHT / 2, TABLE_WIDTH / 2
  );
  feltGrad.addColorStop(0, felt.main);
  feltGrad.addColorStop(1, felt.dark);
  ctx.fillStyle = feltGrad;
  ctx.fillRect(PLAY_LEFT, PLAY_TOP, PLAY_RIGHT - PLAY_LEFT, PLAY_BOTTOM - PLAY_TOP);

  // Felt texture
  ctx.save();
  ctx.globalAlpha = 0.03;
  for (let i = 0; i < 200; i++) {
    const fx = PLAY_LEFT + Math.random() * (PLAY_RIGHT - PLAY_LEFT);
    const fy = PLAY_TOP + Math.random() * (PLAY_BOTTOM - PLAY_TOP);
    ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
    ctx.fillRect(fx, fy, 1, 1);
  }
  ctx.restore();

  // Head string line
  const headX = PLAY_LEFT + (PLAY_RIGHT - PLAY_LEFT) * 0.25;
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(headX, PLAY_TOP + 5);
  ctx.lineTo(headX, PLAY_BOTTOM - 5);
  ctx.stroke();
  ctx.setLineDash([]);

  // Foot spot
  const footX = PLAY_LEFT + (PLAY_RIGHT - PLAY_LEFT) * 0.73;
  const centerY = PLAY_TOP + (PLAY_BOTTOM - PLAY_TOP) / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(footX, centerY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Head spot
  ctx.beginPath();
  ctx.arc(headX, centerY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Center spot
  ctx.beginPath();
  ctx.arc(TABLE_WIDTH / 2, centerY, 2, 0, Math.PI * 2);
  ctx.fill();

  // Cushion markers (diamonds)
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  const diamondSize = 4;
  // Top and bottom cushions - 3 diamonds between pockets
  for (let i = 1; i <= 3; i++) {
    const x = PLAY_LEFT + ((PLAY_RIGHT - PLAY_LEFT) / 4) * i;
    drawDiamond(ctx, x, PLAY_TOP - 13, diamondSize);
    drawDiamond(ctx, x, PLAY_BOTTOM + 13, diamondSize);
  }
  // Left and right cushions - 1 diamond
  drawDiamond(ctx, PLAY_LEFT - 13, centerY, diamondSize);
  drawDiamond(ctx, PLAY_RIGHT + 13, centerY, diamondSize);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.6, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.6, y);
  ctx.closePath();
  ctx.fill();
}

function drawPockets(ctx: CanvasRenderingContext2D, settings: GameSettings) {
  const pocketMult = settings.pocketSize;
  for (let i = 0; i < POCKETS.length; i++) {
    const pocket = POCKETS[i];
    const baseRadius = i % 3 === 1 ? POCKET_RADIUS : POCKET_CORNER_RADIUS;
    const radius = baseRadius * pocketMult;

    // Pocket outer shadow
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, radius + 4, 0, Math.PI * 2);
    ctx.fill();

    // Pocket hole with gradient
    const pocketGrad = ctx.createRadialGradient(pocket.x, pocket.y, 0, pocket.x, pocket.y, radius);
    pocketGrad.addColorStop(0, '#000000');
    pocketGrad.addColorStop(0.7, '#0a0a0a');
    pocketGrad.addColorStop(1, '#1a1a1a');
    ctx.fillStyle = pocketGrad;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Pocket rim
    ctx.strokeStyle = '#2a1508';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner rim highlight
    ctx.strokeStyle = 'rgba(255,200,150,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, radius - 1, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx: CanvasRenderingContext2D, ball: Ball) {
  const { x, y, radius, id } = ball;
  const color = BALL_COLORS[id] || '#FFFFFF';
  const isStripe = BALL_STRIPES[id];

  // Ball shadow (offset)
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 3, radius + 1, radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ball base with clipping
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  if (id === 0) {
    // Cue ball - solid white/ivory
    const ballGrad = ctx.createRadialGradient(x - 3, y - 3, 1, x + 2, y + 2, radius);
    ballGrad.addColorStop(0, '#FFFFFF');
    ballGrad.addColorStop(0.5, '#F5F5EB');
    ballGrad.addColorStop(1, '#D8D8CC');
    ctx.fillStyle = ballGrad;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  } else if (isStripe) {
    // Stripe ball - white base with colored band
    const ballGrad = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, radius);
    ballGrad.addColorStop(0, '#FFFFFF');
    ballGrad.addColorStop(1, '#EEEEEE');
    ctx.fillStyle = ballGrad;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    // Colored stripe band
    ctx.fillStyle = color;
    const stripeTop = y - radius * 0.5;
    const stripeHeight = radius * 1.0;
    ctx.fillRect(x - radius, stripeTop, radius * 2, stripeHeight);
  } else {
    // Solid ball
    const ballGrad = ctx.createRadialGradient(x - 3, y - 3, 1, x + 2, y + 2, radius);
    ballGrad.addColorStop(0, lightenColor(color, 50));
    ballGrad.addColorStop(0.5, color);
    ballGrad.addColorStop(1, darkenColor(color, 50));
    ctx.fillStyle = ballGrad;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  ctx.restore();

  // Ball outline
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Number circle and text
  if (id !== 0) {
    // White number circle
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Number text
    ctx.fillStyle = '#000000';
    ctx.font = `bold ${radius * 0.65}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id.toString(), x, y + 0.5);
  }

  // Specular highlight (glossy reflection)
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.25, y - radius * 0.3, radius * 0.3, radius * 0.18, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Secondary smaller highlight
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.1, y - radius * 0.45, radius * 0.12, radius * 0.08, -0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawAimPrediction(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  angle: number,
  allBalls: Ball[],
  settings: GameSettings
) {
  if (!settings.showAimLine) return;

  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  // Find first collision
  const collision = predictFirstCollision(cueBall, angle, allBalls);

  if (collision) {
    // Dotted line from cue ball to ghost ball position
    const startX = cueBall.x + dirX * (BALL_RADIUS + 2);
    const startY = cueBall.y + dirY * (BALL_RADIUS + 2);

    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(collision.ghostX, collision.ghostY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost ball (where cue ball will be at impact)
    if (settings.showGhostBall) {
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(collision.ghostX, collision.ghostY, BALL_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Predicted path of hit ball
    if (settings.showBallPaths) {
      const hitBallPath = predictBallPath(collision.ball, { x: collision.ghostX, y: collision.ghostY });
      if (hitBallPath) {
        ctx.strokeStyle = 'rgba(255,200,100,0.3)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(collision.ball.x, collision.ball.y);
        ctx.lineTo(hitBallPath.x, hitBallPath.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Arrow head for hit ball
        const pathDx = hitBallPath.x - collision.ball.x;
        const pathDy = hitBallPath.y - collision.ball.y;
        const pathLen = Math.sqrt(pathDx * pathDx + pathDy * pathDy);
        if (pathLen > 0) {
          const arrowSize = 6;
          const ndx = pathDx / pathLen;
          const ndy = pathDy / pathLen;
          const tipX = collision.ball.x + ndx * 50;
          const tipY = collision.ball.y + ndy * 50;
          ctx.fillStyle = 'rgba(255,200,100,0.4)';
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - ndx * arrowSize - ndy * arrowSize * 0.5, tipY - ndy * arrowSize + ndx * arrowSize * 0.5);
          ctx.lineTo(tipX - ndx * arrowSize + ndy * arrowSize * 0.5, tipY - ndy * arrowSize - ndx * arrowSize * 0.5);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Cue ball deflection path (after collision)
      const tangentAngle = angle + Math.PI / 2;
      const deflectLen = 60;
      ctx.strokeStyle = 'rgba(100,200,255,0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(collision.ghostX, collision.ghostY);
      ctx.lineTo(
        collision.ghostX + Math.cos(tangentAngle) * deflectLen,
        collision.ghostY + Math.sin(tangentAngle) * deflectLen
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else {
    // No collision predicted - show long aim line to cushion
    const startX = cueBall.x + dirX * (BALL_RADIUS + 2);
    const startY = cueBall.y + dirY * (BALL_RADIUS + 2);

    // Find where it hits the cushion
    const bounce = predictCushionBounce(cueBall, angle);
    const lineLength = bounce ? Math.sqrt((bounce.x - startX) ** 2 + (bounce.y - startY) ** 2) : 500;

    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + dirX * lineLength, startY + dirY * lineLength);
    ctx.stroke();
    ctx.setLineDash([]);

    // Show bounce point
    if (bounce && settings.showBallPaths) {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.arc(bounce.x, bounce.y, 3, 0, Math.PI * 2);
      ctx.fill();

      // Show bounce direction
      const bounceDirX = Math.cos(bounce.bounceAngle);
      const bounceDirY = Math.sin(bounce.bounceAngle);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(bounce.x, bounce.y);
      ctx.lineTo(bounce.x + bounceDirX * 80, bounce.y + bounceDirY * 80);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawCueStick(
  ctx: CanvasRenderingContext2D,
  cueBall: Ball,
  angle: number,
  power: number,
  settings: GameSettings
) {
  const pullBack = (power / MAX_POWER) * 80;
  const distFromBall = CUE_DISTANCE_FROM_BALL + pullBack;

  // Cue stick position (behind the cue ball)
  const cueStartX = cueBall.x - Math.cos(angle) * distFromBall;
  const cueStartY = cueBall.y - Math.sin(angle) * distFromBall;
  const cueEndX = cueStartX - Math.cos(angle) * CUE_LENGTH;
  const cueEndY = cueStartY - Math.sin(angle) * CUE_LENGTH;

  // Cue shadow
  if (settings.showCueShadow) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cueStartX + 2, cueStartY + 2);
    ctx.lineTo(cueEndX + 2, cueEndY + 2);
    ctx.stroke();
    ctx.restore();
  }

  // Cue stick body with gradient
  const cueGrad = ctx.createLinearGradient(cueStartX, cueStartY, cueEndX, cueEndY);
  cueGrad.addColorStop(0, '#F5DEB3');
  cueGrad.addColorStop(0.03, '#E8D5A3');
  cueGrad.addColorStop(0.08, '#DEB887');
  cueGrad.addColorStop(0.2, '#C49A6C');
  cueGrad.addColorStop(0.4, '#8B6914');
  cueGrad.addColorStop(0.7, '#654321');
  cueGrad.addColorStop(1, '#3E2723');

  ctx.strokeStyle = cueGrad;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cueStartX, cueStartY);
  ctx.lineTo(cueEndX, cueEndY);
  ctx.stroke();

  // Decorative ring near tip
  const ringX = cueStartX - Math.cos(angle) * 15;
  const ringY = cueStartY - Math.sin(angle) * 15;
  ctx.strokeStyle = '#C41E3A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ringX - Math.sin(angle) * 4, ringY + Math.cos(angle) * 4);
  ctx.lineTo(ringX + Math.sin(angle) * 4, ringY - Math.cos(angle) * 4);
  ctx.stroke();

  // Ferrule (white tip area)
  ctx.fillStyle = '#F0EDE5';
  ctx.beginPath();
  ctx.arc(cueStartX, cueStartY, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Blue chalk on tip
  ctx.fillStyle = '#4169E1';
  ctx.beginPath();
  ctx.arc(
    cueStartX + Math.cos(angle) * 1.5,
    cueStartY + Math.sin(angle) * 1.5,
    2.5, 0, Math.PI * 2
  );
  ctx.fill();
}

function drawCueBallPlacement(ctx: CanvasRenderingContext2D, mouseX: number, mouseY: number) {
  // Pulsing indicator for cue ball placement
  const pulse = Math.sin(Date.now() * 0.005) * 0.3 + 0.7;
  ctx.strokeStyle = `rgba(255, 255, 255, ${pulse * 0.5})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(mouseX, mouseY, BALL_RADIUS + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ghost cue ball
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.beginPath();
  ctx.arc(mouseX, mouseY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
}

function drawCollisionEffect(ctx: CanvasRenderingContext2D, effect: CollisionEffect) {
  const progress = effect.time / effect.maxTime;
  const alpha = 1 - progress;
  const radius = 5 + progress * 25;

  // Outer ring
  ctx.strokeStyle = `rgba(255, 255, 200, ${alpha * 0.5})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Inner flash
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.25})`;
  ctx.beginPath();
  ctx.arc(effect.x, effect.y, radius * 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Sparkle particles
  for (let i = 0; i < 4; i++) {
    const sparkAngle = (i / 4) * Math.PI * 2 + progress * 2;
    const sparkDist = progress * 15;
    const sx = effect.x + Math.cos(sparkAngle) * sparkDist;
    const sy = effect.y + Math.sin(sparkAngle) * sparkDist;
    ctx.fillStyle = `rgba(255, 255, 220, ${alpha * 0.6})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5 * (1 - progress), 0, Math.PI * 2);
    ctx.fill();
  }
}

function lightenColor(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (num >> 16) + amount);
  const g = Math.min(255, ((num >> 8) & 0x00ff) + amount);
  const b = Math.min(255, (num & 0x0000ff) + amount);
  return `rgb(${r},${g},${b})`;
}

function darkenColor(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (num >> 16) - amount);
  const g = Math.max(0, ((num >> 8) & 0x00ff) - amount);
  const b = Math.max(0, (num & 0x0000ff) - amount);
  return `rgb(${r},${g},${b})`;
}

function lightenHex(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (num >> 16) + amount);
  const g = Math.min(255, ((num >> 8) & 0x00ff) + amount);
  const b = Math.min(255, (num & 0x0000ff) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}
