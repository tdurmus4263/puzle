const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

// =========================
// GLOBALS
// =========================

let smoothX = null;
let smoothY = null;
let mode = "capture";
let frozenImage = null;

let lockedFrame = {
    left: 0,
    top: 0,
    width: 0,
    height: 0
};

let pinchLock = false;
let puzzlePieces = [];
let puzzleMode = false;
let moveCooldown = false;

let puzzleStartTime = 0;
let puzzleEndTime = 0;

let puzzleSolved = false;
let leaderboard = [];


let puzzleFailed = false;

const MAX_TIME = 100;


// =========================
// GESTURES
// =========================

// Zafer İşareti
function isVictory(landmarks) {

    const indexUp = landmarks[8].y < landmarks[6].y;
    const middleUp = landmarks[12].y < landmarks[10].y;

    const ringDown = landmarks[16].y > landmarks[14].y;
    const pinkyDown = landmarks[20].y > landmarks[18].y;

    return indexUp && middleUp && ringDown && pinkyDown;
}

// Like İşareti
function isLike(landmarks) {

    const thumbUp =
        landmarks[4].y < landmarks[3].y &&
        landmarks[4].y < landmarks[8].y;

    const othersDown =
        landmarks[8].y > landmarks[6].y &&
        landmarks[12].y > landmarks[10].y &&
        landmarks[16].y > landmarks[14].y;

    return thumbUp && othersDown;
}

// Pinch Detection
function isPinching(landmarks) {

    const thumb = landmarks[4];
    const index = landmarks[8];

    const dx = thumb.x - index.x;
    const dy = thumb.y - index.y;

    const dist = Math.sqrt(dx * dx + dy * dy);

    return dist < 0.05;
}

function loadLeaderboard() {

    leaderboard =
        JSON.parse(
            localStorage.getItem("airPuzzleLeaderboard")
        ) || [];
}


function saveScore(time) {

    leaderboard.push(time);

    leaderboard.sort((a, b) => a - b);

    leaderboard = leaderboard.slice(0, 5);

    localStorage.setItem(
        "airPuzzleLeaderboard",
        JSON.stringify(leaderboard)
    );
}

// =========================
// PUZZLE SYSTEM
// =========================

function createPuzzlePieces() {

    puzzlePieces = [];

    const rows = 3;
    const cols = 3;

    const pieceWidth = lockedFrame.width / cols;
    const pieceHeight = lockedFrame.height / rows;

    let index = 0;

    for (let y = 0; y < rows; y++) {

        for (let x = 0; x < cols; x++) {

            puzzlePieces.push({

                id: index,

                correctX: x,
                correctY: y,

                gridX: x,
                gridY: y,

                sx: x * pieceWidth,
                sy: y * pieceHeight,

                sw: pieceWidth,
                sh: pieceHeight,

                empty: false,

                vx: 0,
                vy: 0,
                rotation: 0,

                offsetX: 0,
                offsetY: 0
            });

            index++;
        }
    }

    // Son tile boş
    puzzlePieces[puzzlePieces.length - 1].empty = true;

    shufflePuzzle();

    puzzleMode = true;

    puzzleStartTime = Date.now();

    puzzleSolved = false;
}

function shufflePuzzle() {

    for (let i = 0; i < 100; i++) {

        const movable = getMovablePieces();

        const randomPiece =
            movable[Math.floor(Math.random() * movable.length)];

        movePiece(randomPiece);
    }
}

function getEmptyPiece() {

    return puzzlePieces.find(p => p.empty);
}

function getMovablePieces() {

    const empty = getEmptyPiece();

    return puzzlePieces.filter(p => {

        if (p.empty) return false;

        const dx = Math.abs(p.gridX - empty.gridX);
        const dy = Math.abs(p.gridY - empty.gridY);

        return dx + dy === 1;
    });
}

function movePiece(piece) {

    const empty = getEmptyPiece();

    const tempX = piece.gridX;
    const tempY = piece.gridY;

    piece.gridX = empty.gridX;
    piece.gridY = empty.gridY;

    empty.gridX = tempX;
    empty.gridY = tempY;

    // Puzzle solved?

    if (
    !puzzleSolved &&
    checkPuzzleSolved()
) {

    puzzleSolved = true;

    puzzleEndTime = Date.now();

    const finalTime =
        (puzzleEndTime - puzzleStartTime) / 1000;

    saveScore(finalTime);
}

}

function explodePuzzle() {

    puzzleFailed = true;

    puzzlePieces.forEach(piece => {

        piece.vx =
            (Math.random() - 0.5) * 30;

        piece.vy =
            (Math.random() - 0.5) * 30;

        piece.rotation =
            (Math.random() - 0.5) * 0.4;
    });

    // 4 saniye sonra reset

    setTimeout(() => {

        mode = "capture";

        puzzleMode = false;

        puzzleFailed = false;

        frozenImage = null;

    }, 4000);
}

function checkPuzzleSolved() {

    for (let piece of puzzlePieces) {

        if (piece.empty) continue;

        if (
            piece.gridX !== piece.correctX ||
            piece.gridY !== piece.correctY
        ) {
            return false;
        }
    }

    return true;
}

function tryMovePiece(fingerX, fingerY) {

    if (moveCooldown) return;

    const pieceWidth = lockedFrame.width / 3;
    const pieceHeight = lockedFrame.height / 3;

    puzzlePieces.forEach(piece => {

        if (piece.empty) return;

        let dx =
            lockedFrame.left +
            piece.gridX * pieceWidth;

        let dy =
            lockedFrame.top +
            piece.gridY * pieceHeight;

        // Explosion physics

        if (puzzleFailed) {

            piece.offsetX += piece.vx;
            piece.offsetY += piece.vy;

            piece.vy += 0.7;

            piece.vx *= 0.98;

            dx += piece.offsetX;
            dy += piece.offsetY;
        }

        // Parmağın tile içinde olup olmadığı
        const inside =
            fingerX > dx &&
            fingerX < dx + pieceWidth &&
            fingerY > dy &&
            fingerY < dy + pieceHeight;

        if (inside) {

            const empty = getEmptyPiece();

            const distX =
                Math.abs(piece.gridX - empty.gridX);

            const distY =
                Math.abs(piece.gridY - empty.gridY);

            // Komşu mu?
            if (distX + distY === 1) {

                movePiece(piece);

                moveCooldown = true;

                setTimeout(() => {
                    moveCooldown = false;
                }, 350);
            }
        }
    });
}



// =========================
// MAIN
// =========================

function onResults(results) {

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    // =========================
    // LOCKED MODE
    // =========================

    // =========================
    // LOCKED FRAME OVERLAY
    // =========================

    const renderLockedFrame =
        mode === "locked" && frozenImage;




    // =========================
    // CAMERA
    // =========================

    ctx.save();

    ctx.scale(-1, 1);
    ctx.translate(-canvas.width, 0);

    ctx.drawImage(
        results.image,
        0,
        0,
        canvas.width,
        canvas.height
    );

    ctx.restore();

    // =========================
    // VIGNETTE
    // =========================

    // =========================
    // DRAW FROZEN AREA
    // =========================

    if (renderLockedFrame) {

        ctx.drawImage(
            frozenImage,
            lockedFrame.left,
            lockedFrame.top,
            lockedFrame.width,
            lockedFrame.height
        );

        // HUD FRAME
        ctx.strokeStyle = "rgba(255,255,255,0.95)";
        ctx.lineWidth = 3;

        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 25;

        ctx.strokeRect(
            lockedFrame.left,
            lockedFrame.top,
            lockedFrame.width,
            lockedFrame.height
        );
    }

    const grad = ctx.createRadialGradient(
        canvas.width / 2,
        canvas.height / 2,
        0,
        canvas.width / 2,
        canvas.height / 2,
        canvas.width
    );

    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(0,0,0,0.45)");

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // =========================
// SLIDING PUZZLE RENDER
// =========================

if (mode === "locked" && puzzleMode) {

    const pieceWidth = lockedFrame.width / 3;
    const pieceHeight = lockedFrame.height / 3;

    puzzlePieces.forEach(piece => {

        const dx =
            lockedFrame.left +
            piece.gridX * pieceWidth;

        const dy =
            lockedFrame.top +
            piece.gridY * pieceHeight;

        // Empty tile
        if (piece.empty) {

            ctx.fillStyle = "#111";

            ctx.fillRect(
                dx,
                dy,
                pieceWidth,
                pieceHeight
            );

        } else {

            ctx.drawImage(
                frozenImage,

                piece.sx,
                piece.sy,
                piece.sw,
                piece.sh,

                dx,
                dy,
                pieceWidth,
                pieceHeight
            );
        }

        // Grid çizgileri
        ctx.strokeStyle = "rgba(255,255,255,0.2)";
        ctx.lineWidth = 2;

        ctx.strokeRect(
            dx,
            dy,
            pieceWidth,
            pieceHeight
        );
    });
}

// =========================
// TIMER HUD
// =========================

ctx.shadowBlur = 0;

ctx.fillStyle = "#ffffff";

ctx.font = "bold 32px Arial";

// =========================
// FAIL CHECK
// =========================

if (
    puzzleMode &&
    !puzzleSolved &&
    !puzzleFailed
) {

    const elapsed =
        (Date.now() - puzzleStartTime) / 1000;

    if (elapsed >= MAX_TIME) {

        explodePuzzle();
    }
}

let elapsed;

// =========================
// LEADERBOARD
// =========================

ctx.shadowBlur = 0;

ctx.fillStyle = "#ffffff";

ctx.font = "bold 24px Arial";

ctx.fillText(
    "LEADERBOARD",
    canvas.width - 280,
    60
);

leaderboard.forEach((score, i) => {

    ctx.fillText(
        `${i + 1}. ${score.toFixed(1)}s`,
        canvas.width - 280,
        100 + i * 35
    );
});


if (puzzleSolved) {

    elapsed =
        ((puzzleEndTime - puzzleStartTime) / 1000)
        .toFixed(1);

} else {

    elapsed =
        ((Date.now() - puzzleStartTime) / 1000)
        .toFixed(1);
}

ctx.fillText(
    `⏱ ${elapsed}s`,
    40,
    60
);


// =========================
// FAILED TEXT
// =========================

if (puzzleFailed) {

    ctx.fillStyle = "#ff3333";

    ctx.font = "bold 70px Arial";

    ctx.shadowColor = "#ff0000";
    ctx.shadowBlur = 25;

    ctx.fillText(
        "TIME OVER",
        canvas.width / 2 - 220,
        120
    );
}


// SOLVED TEXT

if (puzzleSolved) {

    ctx.fillStyle = "#00ff99";

    ctx.font = "bold 52px Arial";

    ctx.shadowColor = "#00ff99";
    ctx.shadowBlur = 20;

    ctx.fillText(
        "PUZZLE SOLVED!",
        canvas.width / 2 - 220,
        100
    );
}

    // =========================
    // HAND TRACKING
    // =========================

    if (
        results.multiHandLandmarks &&
        results.multiHandLandmarks.length > 0
    ) {

        results.multiHandLandmarks.forEach((landmarks, index) => {

            const mirrored = landmarks.map(lm => ({
                ...lm,
                x: 1 - lm.x
            }));

            // =========================
            // DRAW HANDS
            // =========================

            drawConnectors(
                ctx,
                mirrored,
                HAND_CONNECTIONS,
                {
                    color: "rgba(255,255,255,0.25)",
                    lineWidth: 1
                }
            );

            drawLandmarks(
                ctx,
                mirrored,
                {
                    color: "#ffffff",
                    lineWidth: 1,
                    radius: 2
                }
            );

            // =========================
            // NEON FINGERTIP
            // =========================

            if (index === 0) {

                const finger = mirrored[8];

                const rx = finger.x * canvas.width;
                const ry = finger.y * canvas.height;

                if (smoothX === null) {

                    smoothX = rx;
                    smoothY = ry;

                } else {

                    smoothX += (rx - smoothX) * 0.35;
                    smoothY += (ry - smoothY) * 0.35;
                }

                ctx.shadowColor = "#00ffff";
                ctx.shadowBlur = 30;

                ctx.fillStyle = "#ffffff";

                ctx.beginPath();
                ctx.arc(
                    smoothX,
                    smoothY,
                    8,
                    0,
                    Math.PI * 2
                );

                ctx.fill();

                // =========================
                // PUZZLE INTERACTION
                // =========================

                if (mode === "locked" && puzzleMode) {

                    tryMovePiece(
                        smoothX,
                        smoothY
                    );
                }
            }
        });

        // =========================
        // AIR FRAME
        // =========================

        if (
            results.multiHandLandmarks.length === 2 &&
            mode !== "locked"
        ) {
                    const hand1 = results.multiHandLandmarks[0];
            const hand2 = results.multiHandLandmarks[1];

            // İşaret parmakları

            const p1 = {
                x: (1 - hand1[8].x) * canvas.width,
                y: hand1[8].y * canvas.height
            };

            const p2 = {
                x: (1 - hand2[8].x) * canvas.width,
                y: hand2[8].y * canvas.height
            };

            // Rectangle

            const left = Math.min(p1.x, p2.x);
            const right = Math.max(p1.x, p2.x);

            const top = Math.min(p1.y, p2.y);
            const bottom = Math.max(p1.y, p2.y);

            const width = right - left;
            const height = bottom - top;

            // Minimum size

            if (width > 100 && height > 100) {

                // =========================
                // FRAME DRAW
                // =========================

                ctx.strokeStyle = "rgba(255,255,255,0.95)";
                ctx.lineWidth = 3;

                ctx.shadowColor = "#ffffff";
                ctx.shadowBlur = 25;

                ctx.strokeRect(
                    left,
                    top,
                    width,
                    height
                );

                // Corners

                ctx.fillStyle = "#ffffff";

                [
                    [left, top],
                    [right, top],
                    [left, bottom],
                    [right, bottom]
                ].forEach(corner => {

                    ctx.beginPath();

                    ctx.arc(
                        corner[0],
                        corner[1],
                        5,
                        0,
                        Math.PI * 2
                    );

                    ctx.fill();
                });

                // =========================
                // DOUBLE PINCH
                // =========================

                const pinch1 = isPinching(hand1);
                const pinch2 = isPinching(hand2);

                if (
                    pinch1 &&
                    pinch2 &&
                    !pinchLock
                ) {

                    pinchLock = true;

                    mode = "locked";

                    lockedFrame = {
                        left,
                        top,
                        width,
                        height
                    };

                    // Freeze image

                    frozenImage =
                        document.createElement("canvas");

                    frozenImage.width = width;
                    frozenImage.height = height;

                    const frozenCtx =
                        frozenImage.getContext("2d");

                    frozenCtx.drawImage(
                        canvas,
                        left,
                        top,
                        width,
                        height,
                        0,
                        0,
                        width,
                        height
                    );

                    createPuzzlePieces();

                    // FLASH
                    ctx.fillStyle =
                        "rgba(255,255,255,0.8)";

                    // FLASH

                    ctx.fillStyle =
                        "rgba(255,255,255,0.8)";

                    ctx.fillRect(
                        0,
                        0,
                        canvas.width,
                        canvas.height
                    );
                }

                // Reset pinch lock

                if (!pinch1 || !pinch2) {
                    pinchLock = false;
                }
            }
        }

    } else {

        smoothX = null;
        smoothY = null;
    }
}

// =========================
// MEDIAPIPE
// =========================

const hands = new Hands({
    locateFile: (file) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({

    maxNumHands: 2,

    modelComplexity: 1,

    minDetectionConfidence: 0.7,

    minTrackingConfidence: 0.7
});

hands.onResults(onResults);

// =========================
// CAMERA
// =========================

const camera = new Camera(video, {

    onFrame: async () => {

        await hands.send({
            image: video
        });
    },

    width: 1280,
    height: 720
});

camera.start();

loadLeaderboard();