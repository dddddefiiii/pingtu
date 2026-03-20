export type Point = {
  x: number;
  y: number;
};

export type PieceEdge = {
  direction: -1 | 0 | 1;
  skew: number;
};

export type PieceEdges = {
  top: PieceEdge;
  right: PieceEdge;
  bottom: PieceEdge;
  left: PieceEdge;
};

export type PuzzleImage = {
  src: string;
  width: number;
  height: number;
};

export type PuzzlePiece = {
  id: string;
  row: number;
  col: number;
  groupId: string;
  x: number;
  y: number;
  correctX: number;
  correctY: number;
  rotation: number;
  correctRotation: number;
  width: number;
  height: number;
  path: string;
  clipId: string;
  bounds: {
    minX: number;
    minY: number;
    width: number;
    height: number;
  };
  imageOffset: Point;
  edges: PieceEdges;
  locked: boolean;
};

export type PuzzleState = {
  rows: number;
  cols: number;
  boardWidth: number;
  boardHeight: number;
  pieceWidth: number;
  pieceHeight: number;
  image: PuzzleImage;
  pieces: PuzzlePiece[];
};
