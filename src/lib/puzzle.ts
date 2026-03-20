import type { PieceEdge, PieceEdges, PuzzleImage, PuzzlePiece, PuzzleState } from "../types";

const BOARD_WIDTH = 980;
const BOARD_HEIGHT = 680;
const PLAYFIELD_WIDTH = 540;
const SNAP_DISTANCE = 24;

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function createEdge(direction: -1 | 0 | 1): PieceEdge {
  if (direction === 0) {
    return { direction, skew: 0 };
  }

  return {
    direction,
    skew: randomBetween(-0.08, 0.08),
  };
}

function buildEdgeMaps(rows: number, cols: number) {
  const horizontal = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols }, () => createEdge(0)),
  );
  const vertical = Array.from({ length: rows }, () =>
    Array.from({ length: cols + 1 }, () => createEdge(0)),
  );

  for (let row = 1; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      horizontal[row][col] = createEdge(Math.random() > 0.5 ? 1 : -1);
    }
  }

  for (let row = 0; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      vertical[row][col] = createEdge(Math.random() > 0.5 ? 1 : -1);
    }
  }

  return { horizontal, vertical };
}

function appendHorizontal(
  segments: string[],
  length: number,
  edge: PieceEdge,
  invert = false,
) {
  if (edge.direction === 0) {
    segments.push(`h ${length}`);
    return;
  }

  const sign = invert ? -edge.direction : edge.direction;
  const neck = length * 0.22;
  const tab = length * 0.18;
  const plateau = length * 0.2;
  const skew = edge.skew * length;
  const lift = length * 0.22 * sign;

  segments.push(`h ${neck + skew}`);
  segments.push(
    `c ${tab * 0.1} 0 ${tab * 0.12} ${lift} ${tab * 0.5} ${lift}`,
  );
  segments.push(
    `c ${tab * 0.32} 0 ${tab * 0.32} ${-lift} ${tab} ${-lift}`,
  );
  segments.push(
    `c ${tab * 0.68} 0 ${tab * 0.68} ${lift} ${tab} ${lift}`,
  );
  segments.push(
    `c ${tab * 0.38} 0 ${tab * 0.4} ${-lift} ${tab * 0.9} ${-lift}`,
  );
  segments.push(`h ${plateau - skew}`);
}

function appendVertical(
  segments: string[],
  length: number,
  edge: PieceEdge,
  invert = false,
) {
  if (edge.direction === 0) {
    segments.push(`v ${length}`);
    return;
  }

  const sign = invert ? edge.direction : -edge.direction;
  const neck = length * 0.22;
  const tab = length * 0.18;
  const plateau = length * 0.2;
  const skew = edge.skew * length;
  const lift = length * 0.22 * sign;

  segments.push(`v ${neck + skew}`);
  segments.push(
    `c 0 ${tab * 0.1} ${lift} ${tab * 0.12} ${lift} ${tab * 0.5}`,
  );
  segments.push(
    `c 0 ${tab * 0.32} ${-lift} ${tab * 0.32} ${-lift} ${tab}`,
  );
  segments.push(
    `c 0 ${tab * 0.68} ${lift} ${tab * 0.68} ${lift} ${tab}`,
  );
  segments.push(
    `c 0 ${tab * 0.38} ${-lift} ${tab * 0.4} ${-lift} ${tab * 0.9}`,
  );
  segments.push(`v ${plateau - skew}`);
}

function createPiecePath(pieceWidth: number, pieceHeight: number, edges: PieceEdges) {
  const tabX = pieceWidth * 0.22;
  const tabY = pieceHeight * 0.22;
  const minX = edges.left.direction === 0 ? 0 : -tabX;
  const minY = edges.top.direction === 0 ? 0 : -tabY;
  const maxX = pieceWidth + (edges.right.direction === 0 ? 0 : tabX);
  const maxY = pieceHeight + (edges.bottom.direction === 0 ? 0 : tabY);

  const segments = [`M ${0 - minX} ${0 - minY}`];
  appendHorizontal(segments, pieceWidth, edges.top);
  appendVertical(segments, pieceHeight, edges.right);
  appendHorizontal(segments, -pieceWidth, edges.bottom, true);
  appendVertical(segments, -pieceHeight, edges.left, true);
  segments.push("Z");

  return {
    path: segments.join(" "),
    bounds: {
      minX,
      minY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}

function fitImage(image: PuzzleImage, rows: number, cols: number) {
  const maxWidth = PLAYFIELD_WIDTH;
  const maxHeight = BOARD_HEIGHT - 120;
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
  const boardWidth = Math.round(image.width * scale);
  const boardHeight = Math.round(image.height * scale);

  return {
    rows,
    cols,
    boardWidth,
    boardHeight,
    pieceWidth: boardWidth / cols,
    pieceHeight: boardHeight / rows,
  };
}

function createSpawnPosition(boundsWidth: number, boundsHeight: number) {
  const leftLane = Math.random() > 0.5;
  const laneWidth = (BOARD_WIDTH - PLAYFIELD_WIDTH) / 2;
  const x = leftLane
    ? randomBetween(24, laneWidth - boundsWidth - 24)
    : randomBetween(
        PLAYFIELD_WIDTH + 24,
        BOARD_WIDTH - boundsWidth - 24,
      );
  const y = randomBetween(24, BOARD_HEIGHT - boundsHeight - 24);

  return { x, y };
}

export function createPuzzleState(
  image: PuzzleImage,
  rows: number,
  cols: number,
): PuzzleState {
  const sizing = fitImage(image, rows, cols);
  const { horizontal, vertical } = buildEdgeMaps(rows, cols);

  const pieces: PuzzlePiece[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const edges: PieceEdges = {
        top: horizontal[row][col],
        right: vertical[row][col + 1],
        bottom: {
          direction: horizontal[row + 1][col].direction === 0 ? 0 : (horizontal[row + 1][col].direction * -1) as -1 | 1,
          skew: horizontal[row + 1][col].skew,
        },
        left: {
          direction: vertical[row][col].direction === 0 ? 0 : (vertical[row][col].direction * -1) as -1 | 1,
          skew: vertical[row][col].skew,
        },
      };
      const outline = createPiecePath(sizing.pieceWidth, sizing.pieceHeight, edges);
      const correctX = col * sizing.pieceWidth + outline.bounds.minX;
      const correctY = row * sizing.pieceHeight + outline.bounds.minY;
      const spawn = createSpawnPosition(outline.bounds.width, outline.bounds.height);

      pieces.push({
        id: `${row}-${col}`,
        row,
        col,
        x: spawn.x,
        y: spawn.y,
        correctX,
        correctY,
        width: sizing.pieceWidth,
        height: sizing.pieceHeight,
        path: outline.path,
        clipId: `piece-clip-${row}-${col}`,
        bounds: outline.bounds,
        imageOffset: {
          x: -col * sizing.pieceWidth - outline.bounds.minX,
          y: -row * sizing.pieceHeight - outline.bounds.minY,
        },
        edges,
        locked: false,
      });
    }
  }

  return {
    ...sizing,
    image,
    pieces,
  };
}

export function snapPiece(piece: PuzzlePiece): PuzzlePiece {
  return {
    ...piece,
    x: piece.correctX,
    y: piece.correctY,
    locked: true,
  };
}

export function shouldSnap(piece: PuzzlePiece) {
  const distance = Math.hypot(piece.x - piece.correctX, piece.y - piece.correctY);
  return distance <= SNAP_DISTANCE;
}

export function getBoardMetrics() {
  return {
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    playfieldWidth: PLAYFIELD_WIDTH,
  };
}
