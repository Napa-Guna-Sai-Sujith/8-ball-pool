// Table dimensions (in game units, 1 unit = 1 pixel at base scale)
export const TABLE_WIDTH = 900;
export const TABLE_HEIGHT = 450;

// Cushion thickness
export const CUSHION = 25;

// Playable area
export const PLAY_LEFT = CUSHION;
export const PLAY_RIGHT = TABLE_WIDTH - CUSHION;
export const PLAY_TOP = CUSHION;
export const PLAY_BOTTOM = TABLE_HEIGHT - CUSHION;
export const PLAY_WIDTH = PLAY_RIGHT - PLAY_LEFT;
export const PLAY_HEIGHT = PLAY_BOTTOM - PLAY_TOP;

// Ball properties
export const BALL_RADIUS = 11;
export const BALL_MASS = 1;

// Physics defaults
export const DEFAULT_FRICTION = 0.985;
export const MIN_VELOCITY = 0.08;
export const DEFAULT_CUSHION_RESTITUTION = 0.75;
export const DEFAULT_BALL_RESTITUTION = 0.95;
export const DEFAULT_SPIN_DECAY = 0.97;
export const DEFAULT_SPIN_CURVE_FACTOR = 0.0003;

// Pocket properties
export const POCKET_RADIUS = 22;
export const POCKET_CORNER_RADIUS = 24;

// Cue properties
export const MAX_POWER = 25;
export const CUE_LENGTH = 200;
export const CUE_DISTANCE_FROM_BALL = 15;

// Pocket positions (center of each pocket)
export const POCKETS = [
  { x: PLAY_LEFT + 2, y: PLAY_TOP + 2 }, // top-left corner
  { x: PLAY_LEFT + PLAY_WIDTH / 2, y: PLAY_TOP - 4 }, // top side
  { x: PLAY_RIGHT - 2, y: PLAY_TOP + 2 }, // top-right corner
  { x: PLAY_LEFT + 2, y: PLAY_BOTTOM - 2 }, // bottom-left corner
  { x: PLAY_LEFT + PLAY_WIDTH / 2, y: PLAY_BOTTOM + 4 }, // bottom side
  { x: PLAY_RIGHT - 2, y: PLAY_BOTTOM - 2 }, // bottom-right corner
];

// Ball colors (standard pool ball colors)
export const BALL_COLORS: Record<number, string> = {
  0: '#F5F5DC', // cue ball (white/ivory)
  1: '#F5D742', // 1 - yellow
  2: '#2563EB', // 2 - blue
  3: '#DC2626', // 3 - red
  4: '#7C3AED', // 4 - purple
  5: '#F97316', // 5 - orange
  6: '#16A34A', // 6 - green
  7: '#92400E', // 7 - maroon
  8: '#1F2937', // 8 - black
  9: '#F5D742', // 9 - yellow stripe
  10: '#2563EB', // 10 - blue stripe
  11: '#DC2626', // 11 - red stripe
  12: '#7C3AED', // 12 - purple stripe
  13: '#F97316', // 13 - orange stripe
  14: '#16A34A', // 14 - green stripe
  15: '#92400E', // 15 - maroon stripe
};

export const BALL_STRIPES: Record<number, boolean> = {
  0: false,
  1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false, 8: false,
  9: true, 10: true, 11: true, 12: true, 13: true, 14: true, 15: true,
};

export const BALL_NAMES: Record<number, string> = {
  0: 'Cue Ball',
  1: '1 - Yellow', 2: '2 - Blue', 3: '3 - Red', 4: '4 - Purple',
  5: '5 - Orange', 6: '6 - Green', 7: '7 - Maroon', 8: '8 - Black',
  9: '9 - Yellow Stripe', 10: '10 - Blue Stripe', 11: '11 - Red Stripe',
  12: '12 - Purple Stripe', 13: '13 - Orange Stripe', 14: '14 - Green Stripe',
  15: '15 - Maroon Stripe',
};

// Rack positions for 8-ball (triangular rack)
export function getRackPositions(): { x: number; y: number }[] {
  const rackX = PLAY_LEFT + PLAY_WIDTH * 0.73;
  const rackY = PLAY_TOP + PLAY_HEIGHT / 2;
  const spacing = BALL_RADIUS * 2 + 1;
  const positions: { x: number; y: number }[] = [];

  // Standard 8-ball rack pattern (row by row)
  const rows = [1, 2, 3, 4, 5];

  for (let row = 0; row < rows.length; row++) {
    const count = rows[row];
    for (let i = 0; i < count; i++) {
      const x = rackX + row * spacing * Math.cos(Math.PI / 6);
      const y = rackY + (i - (count - 1) / 2) * spacing;
      positions.push({ x, y });
    }
  }

  return positions;
}

// Standard 8-ball rack order
export function getRackBallNumbers(): number[] {
  // Row 0: ball 1 (apex)
  // Row 1: balls 9, 2
  // Row 2: balls 3, 8, 10 (8 in center)
  // Row 3: balls 11, 4, 5, 12
  // Row 4: balls 6, 13, 14, 7, 15
  return [1, 9, 2, 3, 8, 10, 11, 4, 5, 12, 6, 13, 14, 7, 15];
}

// Felt color schemes
export const FELT_COLORS: Record<string, { main: string; dark: string }> = {
  green: { main: '#1B7A3D', dark: '#145C2E' },
  blue: { main: '#1E40AF', dark: '#1E3A8A' },
  red: { main: '#991B1B', dark: '#7F1D1D' },
  gray: { main: '#4B5563', dark: '#374151' },
  purple: { main: '#6B21A8', dark: '#581C87' },
};

// Wood color schemes
export const WOOD_COLORS: Record<string, { outer: string; mid: string; inner: string; highlight: string }> = {
  classic: { outer: '#5C3317', mid: '#8B5E3C', inner: '#3E1F0D', highlight: 'rgba(255,200,150,0.15)' },
  dark: { outer: '#2C1810', mid: '#4A2C1A', inner: '#1A0F08', highlight: 'rgba(255,180,120,0.1)' },
  light: { outer: '#A0724B', mid: '#C49A6C', inner: '#6B4226', highlight: 'rgba(255,220,180,0.2)' },
  cherry: { outer: '#6B2D2D', mid: '#8B3D3D', inner: '#4A1F1F', highlight: 'rgba(255,180,180,0.15)' },
};
