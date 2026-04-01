import {
  BALL_RADIUS,
  BALL_MASS,
  MIN_VELOCITY,
  POCKETS,
  POCKET_RADIUS,
  POCKET_CORNER_RADIUS,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  PLAY_BOTTOM,
  PLAY_WIDTH,
  PLAY_HEIGHT,
} from './constants';
import { Ball, ShotResult, CollisionEffect, GameSettings } from './types';

export function createBall(id: number, x: number, y: number): Ball {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    spinX: 0,
    spinY: 0,
    pocketed: false,
    radius: BALL_RADIUS,
  };
}

export function updatePhysics(
  balls: Ball[],
  effects: CollisionEffect[],
  settings: GameSettings
): { newEffects: CollisionEffect[] } {
  const activeBalls = balls.filter((b) => !b.pocketed);
  const newEffects: CollisionEffect[] = [];

  const friction = settings.friction;
  const cushionRestitution = settings.cushionRestitution;
  const ballRestitution = settings.ballRestitution;
  const spinDecay = settings.spinDecay;
  const spinCurveFactor = settings.spinCurveFactor;
  const subSteps = settings.subSteps;

  // Sub-stepping for more accurate physics
  for (let step = 0; step < subSteps; step++) {
    for (const ball of activeBalls) {
      // Apply spin curve (Magnus effect)
      ball.vx += ball.spinY * spinCurveFactor;
      ball.vy -= ball.spinX * spinCurveFactor;

      // Apply friction
      ball.vx *= friction;
      ball.vy *= friction;

      // Decay spin
      ball.spinX *= spinDecay;
      ball.spinY *= spinDecay;

      // Update position
      ball.x += ball.vx / subSteps;
      ball.y += ball.vy / subSteps;
    }

    // Ball-ball collisions
    for (let i = 0; i < activeBalls.length; i++) {
      for (let j = i + 1; j < activeBalls.length; j++) {
        const a = activeBalls[i];
        const b = activeBalls[j];
        resolveBallCollision(a, b, newEffects, ballRestitution);
      }
    }

    // Cushion collisions
    for (const ball of activeBalls) {
      resolveCushionCollision(ball, cushionRestitution);
    }
  }

  // Pocket detection (once per frame)
  for (const ball of activeBalls) {
    checkPocket(ball);
  }

  // Stop balls below threshold
  for (const ball of activeBalls) {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed < MIN_VELOCITY) {
      ball.vx = 0;
      ball.vy = 0;
      ball.spinX = 0;
      ball.spinY = 0;
    }
  }

  // Decay existing effects
  const remainingEffects = effects.filter((e) => e.time < e.maxTime);
  for (const e of remainingEffects) {
    e.time += 1;
  }

  return { newEffects: [...remainingEffects, ...newEffects] };
}

function resolveBallCollision(
  a: Ball,
  b: Ball,
  effects: CollisionEffect[],
  restitution: number
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const minDist = a.radius + b.radius;

  if (dist < minDist && dist > 0) {
    // Normal vector
    const nx = dx / dist;
    const ny = dy / dist;

    // Relative velocity
    const dvx = a.vx - b.vx;
    const dvy = a.vy - b.vy;

    // Relative velocity along normal
    const dvn = dvx * nx + dvy * ny;

    // Don't resolve if moving apart
    if (dvn > 0) {
      // Impulse (with restitution)
      const impulse = (dvn * (1 + restitution)) / (BALL_MASS + BALL_MASS);

      // Apply impulse
      a.vx -= impulse * BALL_MASS * nx;
      a.vy -= impulse * BALL_MASS * ny;
      b.vx += impulse * BALL_MASS * nx;
      b.vy += impulse * BALL_MASS * ny;

      // Transfer some spin
      const spinTransfer = 0.3;
      const avgSpinX = (a.spinX + b.spinX) / 2;
      const avgSpinY = (a.spinY + b.spinY) / 2;
      a.spinX += (avgSpinX - a.spinX) * spinTransfer;
      a.spinY += (avgSpinY - a.spinY) * spinTransfer;
      b.spinX += (avgSpinX - b.spinX) * spinTransfer;
      b.spinY += (avgSpinY - b.spinY) * spinTransfer;

      // Collision effect
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      effects.push({ x: cx, y: cy, time: 0, maxTime: 15 });
    }

    // Separate overlapping balls
    const overlap = minDist - dist;
    const separation = overlap / 2 + 0.5;
    a.x -= nx * separation;
    a.y -= ny * separation;
    b.x += nx * separation;
    b.y += ny * separation;
  }
}

function resolveCushionCollision(ball: Ball, restitution: number) {
  // Left cushion
  if (ball.x - ball.radius < PLAY_LEFT) {
    ball.x = PLAY_LEFT + ball.radius;
    ball.vx = -ball.vx * restitution;
    ball.vy += ball.spinX * 0.15;
  }

  // Right cushion
  if (ball.x + ball.radius > PLAY_RIGHT) {
    ball.x = PLAY_RIGHT - ball.radius;
    ball.vx = -ball.vx * restitution;
    ball.vy += ball.spinX * 0.15;
  }

  // Top cushion
  if (ball.y - ball.radius < PLAY_TOP) {
    ball.y = PLAY_TOP + ball.radius;
    ball.vy = -ball.vy * restitution;
    ball.vx -= ball.spinY * 0.15;
  }

  // Bottom cushion
  if (ball.y + ball.radius > PLAY_BOTTOM) {
    ball.y = PLAY_BOTTOM - ball.radius;
    ball.vy = -ball.vy * restitution;
    ball.vx -= ball.spinY * 0.15;
  }
}

function checkPocket(ball: Ball): boolean {
  for (let i = 0; i < POCKETS.length; i++) {
    const pocket = POCKETS[i];
    const radius = i % 3 === 1 ? POCKET_RADIUS : POCKET_CORNER_RADIUS;
    const dx = ball.x - pocket.x;
    const dy = ball.y - pocket.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < radius) {
      ball.pocketed = true;
      ball.vx = 0;
      ball.vy = 0;
      return true;
    }
  }
  return false;
}

export function areBallsMoving(balls: Ball[]): boolean {
  return balls.some(
    (b) =>
      !b.pocketed &&
      (Math.abs(b.vx) > MIN_VELOCITY || Math.abs(b.vy) > MIN_VELOCITY)
  );
}

export function shootCueBall(
  cueBall: Ball,
  angle: number,
  power: number,
  spinX: number,
  spinY: number
): void {
  cueBall.vx = Math.cos(angle) * power;
  cueBall.vy = Math.sin(angle) * power;
  cueBall.spinX = spinX * power * 0.15;
  cueBall.spinY = spinY * power * 0.15;
}

export function checkPocketResult(balls: Ball[]): ShotResult {
  const pocketedBalls: number[] = [];
  let cueBallPocketed = false;

  for (const ball of balls) {
    if (ball.pocketed && ball.id !== 0) {
      pocketedBalls.push(ball.id);
    }
    if (ball.id === 0 && ball.pocketed) {
      cueBallPocketed = true;
    }
  }

  return {
    pocketedBalls,
    cueBallPocketed,
    foul: cueBallPocketed,
  };
}

export function resetCueBall(balls: Ball[]): void {
  const cueBall = balls.find((b) => b.id === 0);
  if (cueBall && cueBall.pocketed) {
    cueBall.pocketed = false;
    cueBall.x = PLAY_LEFT + PLAY_WIDTH * 0.25;
    cueBall.y = PLAY_TOP + PLAY_HEIGHT / 2;
    cueBall.vx = 0;
    cueBall.vy = 0;
    cueBall.spinX = 0;
    cueBall.spinY = 0;
  }
}

// Predict the first ball the cue ball will hit along the given angle
export function predictFirstCollision(
  cueBall: Ball,
  angle: number,
  allBalls: Ball[]
): { ball: Ball; x: number; y: number; ghostX: number; ghostY: number } | null {
  const otherBalls = allBalls.filter((b) => !b.pocketed && b.id !== cueBall.id);
  let closestDist = Infinity;
  let result: { ball: Ball; x: number; y: number; ghostX: number; ghostY: number } | null = null;

  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  for (const ball of otherBalls) {
    // Vector from cue ball to other ball
    const dx = ball.x - cueBall.x;
    const dy = ball.y - cueBall.y;

    // Project onto direction
    const proj = dx * dirX + dy * dirY;
    if (proj < 0) continue; // Ball is behind

    // Perpendicular distance
    const perpDist = Math.abs(dx * dirY - dy * dirX);
    if (perpDist > BALL_RADIUS * 2) continue; // Too far off

    // Distance to collision point
    const collisionDist = proj - Math.sqrt(Math.max(0, (BALL_RADIUS * 2) ** 2 - perpDist ** 2));
    if (collisionDist < 0) continue;

    if (collisionDist < closestDist) {
      closestDist = collisionDist;
      const hitX = cueBall.x + dirX * collisionDist;
      const hitY = cueBall.y + dirY * collisionDist;
      result = {
        ball,
        x: ball.x,
        y: ball.y,
        ghostX: hitX,
        ghostY: hitY,
      };
    }
  }

  return result;
}

// Predict where a ball will go after being hit
export function predictBallPath(
  hitBall: Ball,
  cueBallAtHit: { x: number; y: number }
): { x: number; y: number } | null {
  const dx = hitBall.x - cueBallAtHit.x;
  const dy = hitBall.y - cueBallAtHit.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist === 0) return null;

  // Normal from cue ball to hit ball
  const nx = dx / dist;
  const ny = dy / dist;

  // Hit ball moves along the normal
  return {
    x: hitBall.x + nx * 100,
    y: hitBall.y + ny * 100,
  };
}

// Predict cushion bounce path
export function predictCushionBounce(
  cueBall: Ball,
  angle: number
): { x: number; y: number; bounceAngle: number } | null {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);

  let closestDist = Infinity;
  let bounceX = 0;
  let bounceY = 0;
  let bounceAngle = angle;

  // Check all 4 cushions
  // Left cushion
  if (dirX < 0) {
    const dist = (cueBall.x - PLAY_LEFT - cueBall.radius) / -dirX;
    if (dist > 0 && dist < closestDist) {
      closestDist = dist;
      bounceX = PLAY_LEFT + cueBall.radius;
      bounceY = cueBall.y + dirY * dist;
      bounceAngle = Math.PI - angle;
    }
  }

  // Right cushion
  if (dirX > 0) {
    const dist = (PLAY_RIGHT - cueBall.radius - cueBall.x) / dirX;
    if (dist > 0 && dist < closestDist) {
      closestDist = dist;
      bounceX = PLAY_RIGHT - cueBall.radius;
      bounceY = cueBall.y + dirY * dist;
      bounceAngle = Math.PI - angle;
    }
  }

  // Top cushion
  if (dirY < 0) {
    const dist = (cueBall.y - PLAY_TOP - cueBall.radius) / -dirY;
    if (dist > 0 && dist < closestDist) {
      closestDist = dist;
      bounceX = cueBall.x + dirX * dist;
      bounceY = PLAY_TOP + cueBall.radius;
      bounceAngle = -angle;
    }
  }

  // Bottom cushion
  if (dirY > 0) {
    const dist = (PLAY_BOTTOM - cueBall.radius - cueBall.y) / dirY;
    if (dist > 0 && dist < closestDist) {
      closestDist = dist;
      bounceX = cueBall.x + dirX * dist;
      bounceY = PLAY_BOTTOM - cueBall.radius;
      bounceAngle = -angle;
    }
  }

  if (closestDist < Infinity) {
    return { x: bounceX, y: bounceY, bounceAngle };
  }
  return null;
}
