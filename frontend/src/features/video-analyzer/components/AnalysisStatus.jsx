import { useEffect } from "react";
import { getUpload } from "../api.js";

// Shows a spinner while the video is analyzed, then the player's stats, video, and heatmap.
export default function AnalysisStatus({ upload, onChange, onStartOver }) {
  useEffect(() => {
    if (upload.status !== "processing") return undefined;
    const timer = setInterval(() => getUpload(upload.id).then(onChange).catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, [upload.id, upload.status, onChange]);

  const startOverButton = (
    <button type="button" className="btn btn-outline-secondary mt-3" onClick={onStartOver}>
      Analyze another video
    </button>
  );

  if (upload.status === "processing") {
    return (
      <div className="card border-0 shadow-sm">
        <div className="card-body p-4 d-flex align-items-center gap-3" role="status">
          <div className="spinner-border text-sp-cyan" aria-hidden="true" />
          <span>Following your player. This takes about a minute...</span>
        </div>
      </div>
    );
  }

  if (upload.status === "failed") {
    return (
      <div>
        <div className="alert alert-danger mb-0" role="alert">
          The analysis failed: {upload.error}
        </div>
        {startOverButton}
      </div>
    );
  }

  const stats = upload.summary?.stats ?? {};
  const tiles = [
    ["Distance covered", `${stats.distance_m ?? 0} m`],
    ["Top speed", `${stats.top_speed_kmh ?? 0} km/h`],
    ["Average speed", `${stats.average_speed_kmh ?? 0} km/h`],
    ["Time in left / right half", `${stats.left_half_pct ?? 0}% / ${100 - (stats.left_half_pct ?? 0)}%`],
    ["Average space around them", `${stats.average_space_m ?? 0} m`],
    ["Time with open space (3 m+)", `${stats.open_pct ?? 0}%`],
  ];

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-body p-4">
        <div className="row g-3 mb-4">
          {tiles.map(([label, value]) => (
            <div className="col-6 col-lg-4" key={label}>
              <div className="border rounded p-3 h-100">
                <div className="small text-sp-muted">{label}</div>
                <div className="fs-4 fw-bold">{value}</div>
              </div>
            </div>
          ))}
        </div>

        <h2 className="h5 mb-2">Video and top-down view</h2>
        {upload.topdown_video_url && (
          <video
            src={upload.topdown_video_url}
            className="w-100 rounded"
            autoPlay
            muted
            loop
            playsInline
            controls
          />
        )}
        <p className="small text-sp-muted mt-2 mb-4">
          Red box and red dot: your player. White dots: everyone else. The ring is 3 m around your
          player. It is green when nobody is inside it (open space) and orange when someone is close.
        </p>

        <div className="row">
          <div className="col-12 col-lg-8">
            <h2 className="h5 mb-3">Heatmap</h2>
            {upload.heatmap_url && (
              <img src={upload.heatmap_url} alt="Where the player spent the most time" className="w-100 rounded" />
            )}
          </div>
        </div>

        <p className="small text-sp-muted mt-3 mb-0">
          Estimates from the video. They can be off when the player is hidden or the camera moves.
        </p>
        {startOverButton}
      </div>
    </div>
  );
}
