import type { PieceEdge, PieceEdges, PuzzleImage, PuzzlePiece, PuzzleState } from "../types";

const BOARD_WIDTH = 980;
const BOARD_HEIGHT = 680;
const PLAYFIELD_WIDTH = 540;
const PLAYFIELD_TOP = 40;
const SNAP_DISTANCE = 56;
const GROUP_SNAP_DISTANCE = 22;
const ROTATIONS = [0, 90, 180, 270] as const;

type OccupiedRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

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

function invertEdge(edge: PieceEdge): PieceEdge {
  if (edge.direction === 0) {
    return edge;
  }

  return {
    direction: (edge.direction * -1) as -1 | 1,
    skew: edge.skew,
  };
}

function normalizeRotation(rotation: number) {
  return ((rotation % 360) + 360) % 360;
}

function buildEdgeMaps(rows: number, cols: number) {
  const horizontal = Array.from({ length: rows - 1 }, () =>
    Array.from({ length: cols }, () => createEdge(Math.random() > 0.5 ? 1 : -1)),
  );
  const vertical = Array.from({ length: rows }, () =>
    Array.from({ length: cols - 1 }, () => createEdge(Math.random() > 0.5 ? 1 : -1)),
  );

  return { horizontal, vertical };
}

function appendTop(segments: string[], x: number, y: number, width: number, edge: PieceEdge) {
  if (edge.direction === 0) {
    segments.push(`L ${x + width} ${y}`);
    return;
  }

  const start = x + width * 0.3 + edge.skew * width * 0.12;
  const end = x + width * 0.7 + edge.skew * width * 0.12;
  const peak = y - edge.direction * width * 0.22;

  segments.push(`L ${start} ${y}`);
  segments.push(
    `C ${x + width * 0.38} ${y} ${x + width * 0.36} ${peak} ${x + width * 0.5} ${peak}`,
  );
  segments.push(
    `C ${x + width * 0.64} ${peak} ${x + width * 0.62} ${y} ${end} ${y}`,
  );
  segments.push(`L ${x + width} ${y}`);
}

function appendRight(segments: string[], x: number, y: number, height: number, edge: PieceEdge) {
  if (edge.direction === 0) {
    segments.push(`L ${x} ${y + height}`);
    return;
  }

  const start = y + height * 0.3 + edge.skew * height * 0.12;
  const end = y + height * 0.7 + edge.skew * height * 0.12;
  const peak = x + edge.direction * height * 0.22;

  segments.push(`L ${x} ${start}`);
  segments.push(
    `C ${x} ${y + height * 0.38} ${peak} ${y + height * 0.36} ${peak} ${y + height * 0.5}`,
  );
  segments.push(
    `C ${peak} ${y + height * 0.64} ${x} ${y + height * 0.62} ${x} ${end}`,
  );
  segments.push(`L ${x} ${y + height}`);
}

function appendBottom(segments: string[], x: number, y: number, width: number, edge: PieceEdge) {
  if (edge.direction === 0) {
    segments.push(`L ${x - width} ${y}`);
    return;
  }

  const start = x - width * 0.3 - edge.skew * width * 0.12;
  const end = x - width * 0.7 - edge.skew * width * 0.12;
  const peak = y + edge.direction * width * 0.22;

  segments.push(`L ${start} ${y}`);
  segments.push(
    `C ${x - width * 0.38} ${y} ${x - width * 0.36} ${peak} ${x - width * 0.5} ${peak}`,
  );
  segments.push(
    `C ${x - width * 0.64} ${peak} ${x - width * 0.62} ${y} ${end} ${y}`,
  );
  segments.push(`L ${x - width} ${y}`);
}

function appendLeft(segments: string[], x: number, y: number, height: number, edge: PieceEdge) {
  if (edge.direction === 0) {
    segments.push(`L ${x} ${y - height}`);
    return;
  }

  const start = y - height * 0.3 - edge.skew * height * 0.12;
  const end = y - height * 0.7 - edge.skew * height * 0.12;
  const peak = x - edge.direction * height * 0.22;

  segments.push(`L ${x} ${start}`);
  segments.push(
    `C ${x} ${y - height * 0.38} ${peak} ${y - height * 0.36} ${peak} ${y - height * 0.5}`,
  );
  segments.push(
    `C ${peak} ${y - height * 0.64} ${x} ${y - height * 0.62} ${x} ${end}`,
  );
  segments.push(`L ${x} ${y - height}`);
}

function createPiecePath(pieceWidth: number, pieceHeight: number, edges: PieceEdges) {
  const tabX = pieceWidth * 0.22;
  const tabY = pieceHeight * 0.22;
  const leftOut = edges.left.direction === 1 ? tabX : 0;
  const rightOut = edges.right.direction === 1 ? tabX : 0;
  const topOut = edges.top.direction === 1 ? tabY : 0;
  const bottomOut = edges.bottom.direction === 1 ? tabY : 0;
  const minX = -leftOut;
  const minY = -topOut;
  const maxX = pieceWidth + rightOut;
  const maxY = pieceHeight + bottomOut;
  const startX = leftOut;
  const startY = topOut;

  const segments = [`M ${startX} ${startY}`];
  appendTop(segments, startX, startY, pieceWidth, edges.top);
  appendRight(segments, startX + pieceWidth, startY, pieceHeight, edges.right);
  appendBottom(segments, startX + pieceWidth, startY + pieceHeight, pieceWidth, edges.bottom);
  appendLeft(segments, startX, startY + pieceHeight, pieceHeight, edges.left);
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

  return {
    rows,
    cols,
    boardWidth: Math.round(image.width * scale),
    boardHeight: Math.round(image.height * scale),
    pieceWidth: Math.round((image.width * scale) / cols),
    pieceHeight: Math.round((image.height * scale) / rows),
  };
}

function isOverlapping(x: number, y: number, width: number, height: number, occupied: OccupiedRect[]) {
  return occupied.some((rect) => {
    return !(
      x + width + 16 < rect.x ||
      rect.x + rect.width + 16 < x ||
      y + height + 16 < rect.y ||
      rect.y + rect.height + 16 < y
    );
  });
}

function createSpawnPosition(boundsWidth: number, boundsHeight: number, occupied: OccupiedRect[]) {
  const laneWidth = (BOARD_WIDTH - PLAYFIELD_WIDTH) / 2;

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const placeLeft = Math.random() > 0.5;
    const minX = placeLeft ? 24 : PLAYFIELD_WIDTH + 24;
    const maxX = placeLeft ? laneWidth - boundsWidth - 24 : BOARD_WIDTH - boundsWidth - 24;
    const x = randomBetween(minX, maxX);
    const y = randomBetween(24, BOARD_HEIGHT - boundsHeight - 24);

    if (!isOverlapping(x, y, boundsWidth, boundsHeight, occupied)) {
      return { x, y };
    }
  }

  return {
    x: randomBetween(24, BOARD_WIDTH - boundsWidth - 24),
    y: randomBetween(24, BOARD_HEIGHT - boundsHeight - 24),
  };
}

export function createPuzzleState(image: PuzzleImage, rows: number, cols: number): PuzzleState {
  const sizing = fitImage(image, rows, cols);
  const { horizontal, vertical } = buildEdgeMaps(rows, cols);
  const pieces: PuzzlePiece[] = [];
  const occupied: OccupiedRect[] = [];
  const playfieldOffsetX = Math.round((BOARD_WIDTH - sizing.boardWidth) / 2);
  const playfieldOffsetY = PLAYFIELD_TOP;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const edges: PieceEdges = {
        top: row === 0 ? createEdge(0) : invertEdge(horizontal[row - 1][col]),
        right: col === cols - 1 ? createEdge(0) : vertical[row][col],
        bottom: row === rows - 1 ? createEdge(0) : horizontal[row][col],
        left: col === 0 ? createEdge(0) : invertEdge(vertical[row][col - 1]),
      };
      const outline = createPiecePath(sizing.pieceWidth, sizing.pieceHeight, edges);
      const correctX = playfieldOffsetX + col * sizing.pieceWidth + outline.bounds.minX;
      const correctY = playfieldOffsetY + row * sizing.pieceHeight + outline.bounds.minY;
      const spawn = createSpawnPosition(outline.bounds.width, outline.bounds.height, occupied);

      pieces.push({
        id: `${row}-${col}`,
        groupId: `${row}-${col}`,
        row,
        col,
        x: spawn.x,
        y: spawn.y,
        correctX,
        correctY,
        rotation: ROTATIONS[Math.floor(Math.random() * ROTATIONS.length)],
        correctRotation: 0,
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

      occupied.push({
        x: spawn.x,
        y: spawn.y,
        width: outline.bounds.width,
        height: outline.bounds.height,
      });
    }
  }

  return {
    ...sizing,
    image,
    pieces,
  };
}

export function getBoardMetrics() {
  return {
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    playfieldWidth: PLAYFIELD_WIDTH,
  };
}

export function rotatePiece(piece: PuzzlePiece): PuzzlePiece {
  return {
    ...piece,
    rotation: normalizeRotation(piece.rotation + 90),
  };
}

export function getPieceGroup(pieces: PuzzlePiece[], pieceId: string) {
  const piece = pieces.find((entry) => entry.id === pieceId);
  if (!piece) {
    return [];
  }

  return pieces.filter((entry) => entry.groupId === piece.groupId);
}

export function movePieceGroup(
  pieces: PuzzlePiece[],
  pieceId: string,
  nextX: number,
  nextY: number,
) {
  const anchor = pieces.find((piece) => piece.id === pieceId);
  if (!anchor) {
    return pieces;
  }

  const dx = nextX - anchor.x;
  const dy = nextY - anchor.y;
  const groupId = anchor.groupId;

  return pieces.map((piece) =>
    piece.groupId === groupId
      ? {
          ...piece,
          x: Math.min(Math.max(piece.x + dx, 0), BOARD_WIDTH - piece.bounds.width),
          y: Math.min(Math.max(piece.y + dy, 0), BOARD_HEIGHT - piece.bounds.height),
        }
      : piece,
  );
}

function areRotationsAligned(first: PuzzlePiece, second: PuzzlePiece) {
  return normalizeRotation(first.rotation) === normalizeRotation(second.rotation);
}

function areNeighbors(first: PuzzlePiece, second: PuzzlePiece) {
  return Math.abs(first.row - second.row) + Math.abs(first.col - second.col) === 1;
}

function shouldMergePair(first: PuzzlePiece, second: PuzzlePiece) {
  if (!areNeighbors(first, second) || !areRotationsAligned(first, second)) {
    return false;
  }

  const expectedDx = second.correctX - first.correctX;
  const expectedDy = second.correctY - first.correctY;
  const actualDx = second.x - first.x;
  const actualDy = second.y - first.y;

  return (
    Math.abs(actualDx - expectedDx) <= GROUP_SNAP_DISTANCE &&
    Math.abs(actualDy - expectedDy) <= GROUP_SNAP_DISTANCE
  );
}

export function mergeTouchingGroups(pieces: PuzzlePiece[], movingPieceId: string) {
  const movingPiece = pieces.find((piece) => piece.id === movingPieceId);
  if (!movingPiece) {
    return pieces;
  }

  const movingGroupId = movingPiece.groupId;
  const movingGroup = pieces.filter((piece) => piece.groupId === movingGroupId);
  let nextPieces = [...pieces];
  let merged = false;

  for (const source of movingGroup) {
    for (const target of nextPieces) {
      if (target.groupId === source.groupId) {
        continue;
      }

      if (!shouldMergePair(source, target)) {
        continue;
      }

      const targetGroup = nextPieces.filter((piece) => piece.groupId === target.groupId);
      const anchorTarget = targetGroup[0];
      const desiredAnchorX = anchorTarget.x - (anchorTarget.correctX - movingPiece.correctX);
      const desiredAnchorY = anchorTarget.y - (anchorTarget.correctY - movingPiece.correctY);
      const anchorDx = desiredAnchorX - movingPiece.x;
      const anchorDy = desiredAnchorY - movingPiece.y;
      const nextGroupId = target.groupId;

      nextPieces = nextPieces.map((piece) => {
        if (piece.groupId !== movingGroupId) {
          return piece;
        }

        return {
          ...piece,
          groupId: nextGroupId,
          x: piece.x + anchorDx,
          y: piece.y + anchorDy,
        };
      });

      merged = true;
      break;
    }

    if (merged) {
      break;
    }
  }

  return merged ? nextPieces : pieces;
}

export function snapGroupToBoard(pieces: PuzzlePiece[], movingPieceId: string) {
  const movingPiece = pieces.find((piece) => piece.id === movingPieceId);
  if (!movingPiece) {
    return pieces;
  }

  const group = pieces.filter((piece) => piece.groupId === movingPiece.groupId);
  const canSnap = group.some((piece) => {
    const distance = Math.hypot(piece.x - piece.correctX, piece.y - piece.correctY);
    return distance <= SNAP_DISTANCE && normalizeRotation(piece.rotation) === piece.correctRotation;
  });

  if (!canSnap) {
    return pieces;
  }

  return pieces.map((piece) => {
    if (piece.groupId !== movingPiece.groupId) {
      return piece;
    }

    return {
      ...piece,
      x: piece.correctX,
      y: piece.correctY,
      rotation: piece.correctRotation,
      locked: true,
    };
  });
}

export function isPuzzleComplete(pieces: PuzzlePiece[]) {
  return pieces.every((piece) => piece.locked);
}
