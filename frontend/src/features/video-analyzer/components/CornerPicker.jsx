import { useState } from "react";
import { analyzeUpload } from "../api.js";

const STEPS = [
  "Click the top-left corner of the court",
  "Click the top-right corner of the court",
  "Click the bottom-right corner of the court",
  "Click the bottom-left corner of the court",
  "Click the player you want to follow",
];

// Lets the user click the 4 court corners and then one player, then starts the analysis.
export default function CornerPicker({ upload, onStarted }) {
  const [points, setPoints] = useState([]); // 4 corners, then the player
  const [videoSize, setVideoSize] = useState(null);
  const [error, setError] = useState(null);
  const [starting, setStarting] = useState(false);

  function handleClick(event) {
    if (points.length === 5 || !videoSize) return;
    const box = event.target.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * videoSize.width;
    const y = ((event.clientY - box.top) / box.height) * videoSize.height;
    setPoints([...points, [Math.round(x), Math.round(y)]]);
  }

  async function handleStart() {
    setStarting(true);
    setError(null);
    try {
      onStarted(await analyzeUpload(upload.id, points.slice(0, 4), points[4]));
    } catch (err) {
      setError(err.body?.error || err.message);
      setStarting(false);
    }
  }

  if (!upload.first_frame_url) {
    return (
      <div className="alert alert-warning">
        The server couldn't make a preview picture because the video tools aren't installed. Start
        the app with <code>just up-video</code>, then upload the video again.
      </div>
    );
  }

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body p-4">
        <h2 className="h5">
          {points.length < 5 ? `${STEPS[points.length]} (${points.length + 1} of 5)` : "All set"}
        </h2>

        <div className="position-relative mb-3" style={{ cursor: "crosshair" }}>
          <img
            src={upload.first_frame_url}
            alt="First frame of your video"
            className="w-100 rounded"
            onLoad={(e) => setVideoSize({ width: e.target.naturalWidth, height: e.target.naturalHeight })}
            onClick={handleClick}
          />
          {videoSize &&
            points.map(([x, y], i) => (
              <span
                key={i}
                className="position-absolute badge rounded-pill"
                style={{
                  left: `${(x / videoSize.width) * 100}%`,
                  top: `${(y / videoSize.height) * 100}%`,
                  transform: "translate(-50%, -50%)",
                  background: i === 4 ? "var(--sp-red)" : "var(--sp-yellow)",
                  color: "var(--sp-bg)",
                  pointerEvents: "none",
                }}
              >
                {i === 4 ? "Player" : i + 1}
              </span>
            ))}
        </div>

        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={() => setPoints([])}
            disabled={points.length === 0}
          >
            Start over
          </button>
          <button
            type="button"
            className="btn btn-primary ms-auto"
            onClick={handleStart}
            disabled={points.length < 5 || starting}
          >
            {starting ? "Starting..." : "Follow this player"}
          </button>
        </div>

        {error && <div className="alert alert-danger mt-3 mb-0" role="alert">{error}</div>}
      </div>
    </div>
  );
}
