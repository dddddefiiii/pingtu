import { ChangeEvent, PointerEvent, useMemo, useRef, useState } from "react";
import { createPuzzleState, getBoardMetrics, shouldSnap, snapPiece } from "./lib/puzzle";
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

  const completion = useMemo(() => {
    if (!puzzle) {
      return 0;
    }

    const locked = puzzle.pieces.filter((piece) => piece.locked).length;
    return Math.round((locked / puzzle.pieces.length) * 100);
  }, [puzzle]);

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
      setStatus("Puzzle generated. Drag pieces into the center board to rebuild the image.");
    } catch {
      setStatus("Image import failed. Try a PNG or JPG file.");
    }
  }

  function updatePiece(pieceId: string, updater: (piece: PuzzlePiece) => PuzzlePiece) {
    setPuzzle((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        pieces: current.pieces.map((piece) =>
          piece.id === pieceId ? updater(piece) : piece,
        ),
      };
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

    updatePiece(activeDrag.pieceId, (piece) => ({
      ...piece,
      x: Math.min(Math.max(nextX, 0), metrics.width - piece.bounds.width),
      y: Math.min(Math.max(nextY, 0), metrics.height - piece.bounds.height),
    }));
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    if (!activeDrag) {
      return;
    }

    const pieceId = activeDrag.pieceId;
    setActiveDrag(null);
    event.currentTarget.releasePointerCapture(event.pointerId);

    updatePiece(pieceId, (piece) => {
      const nextPiece = shouldSnap(piece) ? snapPiece(piece) : piece;
      return nextPiece;
    });

    setTimeout(() => {
      setPuzzle((current) => {
        if (!current) {
          return current;
        }

        const finished = current.pieces.every((piece) => piece.locked);
        if (finished) {
          setStatus("Complete. Every piece is back in place.");
        }
        return current;
      });
    }, 0);
  }

  const pieces = puzzle
    ? [...puzzle.pieces].sort((a, b) => {
        if (a.locked !== b.locked) {
          return a.locked ? -1 : 1;
        }
        if (selectedPieceId === a.id) {
          return 1;
        }
        if (selectedPieceId === b.id) {
          return -1;
        }
        return a.id.localeCompare(b.id);
      })
    : [];

  return (
    <main className="layout">
      <section className="sidebar">
        <p className="eyebrow">Pingtu Prototype</p>
        <h1>Upload an image. Rebuild it from irregular pieces.</h1>
        <p className="intro">
          This prototype already supports local image upload, jigsaw-like irregular
          slicing, random shuffling, and drag-to-snap gameplay.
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
                className={`piece ${piece.locked ? "is-locked" : ""}`}
                style={{
                  width: piece.bounds.width,
                  height: piece.bounds.height,
                  transform: `translate(${piece.x}px, ${piece.y}px)`,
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
        </div>
      </section>
    </main>
  );
}
