import { ChangeEvent, PointerEvent, useMemo, useRef, useState } from "react";
import {
  createPuzzleState,
  getBoardMetrics,
  getPieceGroup,
  isPuzzleComplete,
  mergeTouchingGroups,
  movePieceGroup,
  rotatePiece,
  snapGroupToBoard,
} from "./lib/puzzle";
import type { PuzzleImage, PuzzlePiece, PuzzleState } from "./types";

type ActiveDrag = {
  pieceId: string;
  offsetX: number;
  offsetY: number;
};

const metrics = getBoardMetrics();

function readImage(file: File) {
  return new Promise<PuzzleImage>((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.onload = () => {
      const src = reader.result;
      if (typeof src !== "string") {
        reject(new Error("Invalid image payload."));
        return;
      }

      const image = new Image();
      image.onload = () => {
        resolve({
          src,
          width: image.width,
          height: image.height,
        });
      };
      image.onerror = () => reject(new Error("Failed to decode image."));
      image.src = src;
    };

    reader.readAsDataURL(file);
  });
}

export default function App() {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(4);
  const [puzzle, setPuzzle] = useState<PuzzleState | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [status, setStatus] = useState("Upload an image to generate an irregular puzzle.");
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  const completion = useMemo(() => {
    if (!puzzle) {
      return 0;
    }

    const locked = puzzle.pieces.filter((piece) => piece.locked).length;
    return Math.round((locked / puzzle.pieces.length) * 100);
  }, [puzzle]);

  const selectedPiece = useMemo(() => {
    if (!puzzle || !selectedPieceId) {
      return null;
    }

    return puzzle.pieces.find((piece) => piece.id === selectedPieceId) ?? null;
  }, [puzzle, selectedPieceId]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setStatus("Reading image and generating puzzle pieces...");

    try {
      const image = await readImage(file);
      const nextPuzzle = createPuzzleState(image, rows, cols);
      setPuzzle(nextPuzzle);
      setSelectedPieceId(null);
      setShowCompleteModal(false);
      setStatus("Puzzle generated. Drag pieces into the board, then rotate them until they align.");
    } catch {
      setStatus("Image import failed. Try a PNG or JPG file.");
    }
  }

  function updatePuzzle(updater: (current: PuzzleState) => PuzzleState) {
    setPuzzle((current) => {
      if (!current) {
        return current;
      }

      return updater(current);
    });
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>, piece: PuzzlePiece) {
    if (piece.locked || !boardRef.current) {
      return;
    }

    const rect = boardRef.current.getBoundingClientRect();
    setSelectedPieceId(piece.id);
    setActiveDrag({
      pieceId: piece.id,
      offsetX: event.clientX - rect.left - piece.x,
      offsetY: event.clientY - rect.top - piece.y,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!activeDrag || !boardRef.current) {
      return;
    }

    const rect = boardRef.current.getBoundingClientRect();
    const nextX = event.clientX - rect.left - activeDrag.offsetX;
    const nextY = event.clientY - rect.top - activeDrag.offsetY;

    updatePuzzle((current) => ({
      ...current,
      pieces: movePieceGroup(current.pieces, activeDrag.pieceId, nextX, nextY),
    }));
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    if (!activeDrag) {
      return;
    }

    const pieceId = activeDrag.pieceId;
    setActiveDrag(null);
    event.currentTarget.releasePointerCapture(event.pointerId);

    updatePuzzle((current) => {
      const merged = mergeTouchingGroups(current.pieces, pieceId);
      const snapped = snapGroupToBoard(merged, pieceId);

      if (isPuzzleComplete(snapped)) {
        setStatus("Complete. Every piece is matched and locked into the final image.");
        setShowCompleteModal(true);
      } else if (snapped !== merged) {
        setStatus("Group snapped into the board.");
      } else if (merged !== current.pieces) {
        const groupSize = getPieceGroup(merged, pieceId).length;
        setStatus(`Pieces merged into a group of ${groupSize}.`);
      }

      return {
        ...current,
        pieces: snapped,
      };
    });
  }

  function handleRotateSelected() {
    if (!selectedPieceId) {
      setStatus("Select a piece first, then rotate it.");
      return;
    }

    let rotated = false;

    updatePuzzle((current) => {
      const group = getPieceGroup(current.pieces, selectedPieceId);
      if (group.length !== 1 || group[0]?.locked) {
        setStatus("Only a single loose piece can be rotated.");
        return current;
      }

      return {
        ...current,
        pieces: current.pieces.map((piece) => {
          if (piece.id !== selectedPieceId) {
            return piece;
          }

          rotated = true;
          return rotatePiece(piece);
        }),
      };
    });

    if (rotated) {
      setStatus("Piece rotated. Snap requires both the correct position and the correct angle.");
    }
  }

  const pieces = puzzle
    ? [...puzzle.pieces].sort((a, b) => {
        if (a.groupId === b.groupId) {
          return a.id.localeCompare(b.id);
        }
        if (selectedPieceId && a.groupId === selectedPiece?.groupId) {
          return 1;
        }
        if (selectedPieceId && b.groupId === selectedPiece?.groupId) {
          return -1;
        }
        if (a.locked !== b.locked) {
          return a.locked ? -1 : 1;
        }
        return a.groupId.localeCompare(b.groupId);
      })
    : [];

  const canRotateSelected = selectedPiece
    ? getPieceGroup(puzzle?.pieces ?? [], selectedPiece.id).length === 1 && !selectedPiece.locked
    : false;

  function handleRestartGame() {
    if (!puzzle) {
      setShowCompleteModal(false);
      return;
    }

    const nextPuzzle = createPuzzleState(puzzle.image, rows, cols);
    setPuzzle(nextPuzzle);
    setSelectedPieceId(null);
    setActiveDrag(null);
    setShowCompleteModal(false);
    setStatus("New puzzle generated. Drag pieces into the board, then rotate them until they align.");
  }

  return (
    <main className="layout">
      <section className="sidebar">
        <p className="eyebrow">Pingtu Prototype</p>
        <h1>Upload an image. Rebuild it from irregular pieces.</h1>
        <p className="intro">
          This prototype already supports local image upload, jigsaw-like irregular
          slicing, random shuffling, 90-degree rotation, and drag-to-snap gameplay.
        </p>

        <label className="field">
          <span>Image</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUpload} />
        </label>

        <div className="grid">
          <label className="field">
            <span>Rows</span>
            <input
              type="range"
              min="2"
              max="6"
              value={rows}
              onChange={(event) => setRows(Number(event.target.value))}
            />
            <strong>{rows}</strong>
          </label>

          <label className="field">
            <span>Cols</span>
            <input
              type="range"
              min="2"
              max="6"
              value={cols}
              onChange={(event) => setCols(Number(event.target.value))}
            />
            <strong>{cols}</strong>
          </label>
        </div>

        <div className="controls">
          <p className="hint">Tip: neighbor pieces now merge into movable groups when their relative position matches.</p>
          <p className="hint">Rotation is available only before a piece joins a group.</p>
        </div>

        <div className="status-card">
          <span>Status</span>
          <p>{status}</p>
          <strong>{completion}% solved</strong>
        </div>
      </section>

      <section className="board-panel">
        <div
          ref={boardRef}
          className="board"
          style={{ width: metrics.width, height: metrics.height }}
        >
          <div
            className="playfield"
            style={{
              width: puzzle?.boardWidth ?? metrics.playfieldWidth - 40,
              height: puzzle?.boardHeight ?? metrics.height - 80,
            }}
          >
            {puzzle ? (
              <img
                className="ghost-image"
                src={puzzle.image.src}
                alt="reference"
                width={puzzle.boardWidth}
                height={puzzle.boardHeight}
              />
            ) : (
              <div className="placeholder">
                Upload an image to generate the puzzle board.
              </div>
            )}
          </div>

          {puzzle &&
            pieces.map((piece) => (
              <button
                key={piece.id}
                type="button"
                className={`piece ${piece.locked ? "is-locked" : ""} ${selectedPiece?.groupId === piece.groupId ? "is-selected" : ""}`}
                style={{
                  width: piece.bounds.width,
                  height: piece.bounds.height,
                  transform: `translate(${piece.x}px, ${piece.y}px) rotate(${piece.rotation}deg)`,
                }}
                onPointerDown={(event) => handlePointerDown(event, piece)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
              >
                <svg
                  width={piece.bounds.width}
                  height={piece.bounds.height}
                  viewBox={`0 0 ${piece.bounds.width} ${piece.bounds.height}`}
                >
                  <defs>
                    <clipPath id={piece.clipId}>
                      <path d={piece.path} />
                    </clipPath>
                  </defs>

                  <image
                    href={puzzle.image.src}
                    width={puzzle.boardWidth}
                    height={puzzle.boardHeight}
                    x={piece.imageOffset.x}
                    y={piece.imageOffset.y}
                    clipPath={`url(#${piece.clipId})`}
                    preserveAspectRatio="none"
                  />
                  <path d={piece.path} className="piece-outline" />
                </svg>
              </button>
            ))}

          {selectedPiece && canRotateSelected ? (
            <button
              type="button"
              className="piece-rotate-button"
              style={{
                left: Math.min(selectedPiece.x + selectedPiece.bounds.width + 10, metrics.width - 118),
                top: Math.max(selectedPiece.y - 12, 12),
              }}
              onClick={handleRotateSelected}
            >
              Rotate 90°
            </button>
          ) : null}
        </div>
      </section>

      {showCompleteModal ? (
        <div className="modal-backdrop">
          <div className="modal-card">
            <p className="eyebrow">Puzzle Complete</p>
            <h2>You finished the puzzle.</h2>
            <p className="modal-copy">
              Click confirm to reshuffle the current image and start a new round.
            </p>
            <button type="button" className="modal-button" onClick={handleRestartGame}>
              Confirm
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
