const POSE_CONNECTIONS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10],
  [11, 12],
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  [17, 19],
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  [18, 20],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [24, 26],
  [25, 27],
  [26, 28],
  [27, 29],
  [28, 30],
  [29, 31],
  [30, 32],
  [27, 31],
  [28, 32],
];

const FACE_CONNECTIONS = [
  [10, 338],
  [338, 297],
  [297, 332],
  [332, 284],
  [284, 251],
  [251, 389],
  [389, 356],
  [356, 454],
  [454, 323],
  [323, 361],
  [361, 288],
  [288, 397],
  [397, 365],
  [365, 379],
  [379, 378],
  [378, 400],
  [400, 377],
  [377, 152],
  [152, 148],
  [148, 176],
  [176, 149],
  [149, 150],
  [150, 136],
  [136, 172],
  [172, 58],
  [58, 132],
  [132, 93],
  [93, 234],
  [234, 127],
  [127, 162],
  [162, 21],
  [21, 54],
  [54, 103],
  [103, 67],
  [67, 109],
  [109, 10],
  [33, 133],
  [133, 159],
  [159, 145],
  [145, 33],
  [362, 263],
  [263, 387],
  [387, 373],
  [373, 362],
  [61, 146],
  [146, 91],
  [91, 181],
  [181, 84],
  [84, 17],
  [17, 314],
  [314, 405],
  [405, 321],
  [321, 375],
  [375, 291],
  [291, 61],
  [78, 95],
  [95, 88],
  [88, 178],
  [178, 87],
  [87, 14],
  [14, 317],
  [317, 402],
  [402, 318],
  [318, 324],
  [324, 308],
  [308, 78],
];

const getDrawingFrame = (canvas, video, fit) => {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height || !video.videoWidth || !video.videoHeight) return null;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  const scale =
    fit === "cover"
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight);
  const contentWidth = sourceWidth * scale;
  const contentHeight = sourceHeight * scale;
  return {
    dpr,
    width,
    height,
    contentWidth,
    contentHeight,
    offsetX: (width - contentWidth) / 2,
    offsetY: (height - contentHeight) / 2,
  };
};

const point = (landmark, frame, mirrored) => {
  const x = frame.offsetX + landmark.x * frame.contentWidth;
  const y = frame.offsetY + landmark.y * frame.contentHeight;
  return { x: mirrored ? frame.width - x : x, y };
};

const isVisible = (landmark) => {
  if (!landmark) return false;
  if (!Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) return false;
  if (landmark.visibility !== undefined && landmark.visibility < 0.45) return false;
  if (landmark.x < 0.005 || landmark.x > 0.995) return false;
  if (landmark.y < 0.005 || landmark.y > 0.995) return false;
  return true;
};

const drawConnections = (context, landmarks, connections, frame, mirrored, color, width) => {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  connections.forEach(([start, end]) => {
    const first = landmarks[start];
    const second = landmarks[end];
    if (!isVisible(first) || !isVisible(second)) return;
    const a = point(first, frame, mirrored);
    const b = point(second, frame, mirrored);
    if (Math.abs(a.x - b.x) > frame.width * 0.7 && Math.abs(a.y - b.y) < 3) return;
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
  });
  context.stroke();
};

const drawPoints = (context, landmarks, frame, mirrored, color, radius, step = 1) => {
  context.fillStyle = color;
  for (let index = 0; index < landmarks.length; index += step) {
    const landmark = landmarks[index];
    if (!isVisible(landmark)) continue;
    const { x, y } = point(landmark, frame, mirrored);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
};

export const drawTrackingOverlay = (
  canvas,
  video,
  { faceLandmarks = null, poseLandmarks = null, fit = "contain", mirrored = false } = {}
) => {
  if (!canvas || !video) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  const frame = getDrawingFrame(canvas, video, fit);
  if (!frame) return;

  context.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
  context.clearRect(0, 0, frame.width, frame.height);

  if (faceLandmarks?.length) {
    drawConnections(context, faceLandmarks, FACE_CONNECTIONS, frame, mirrored, "rgba(34, 211, 238, 0.55)", 0.8);
    drawPoints(context, faceLandmarks, frame, mirrored, "rgba(94, 234, 212, 0.85)", 0.9, 3);
  }

  if (poseLandmarks?.length) {
    const visiblePosePoints = poseLandmarks.filter(isVisible).length;
    if (visiblePosePoints >= 8) {
      drawConnections(context, poseLandmarks, POSE_CONNECTIONS, frame, mirrored, "rgba(45, 212, 191, 0.95)", 2);
      drawPoints(context, poseLandmarks, frame, mirrored, "rgba(248, 250, 252, 0.95)", 2.4, 1);
      drawPoints(context, poseLandmarks, frame, mirrored, "rgba(20, 184, 166, 0.95)", 1.4, 1);
    }
  }
};

export const clearTrackingOverlay = (canvas) => {
  if (!canvas) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
};
