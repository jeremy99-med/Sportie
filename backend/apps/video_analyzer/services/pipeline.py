import logging
import os
import threading
import uuid

from django.core.files.storage import default_storage
from django.db import connection

from .. import db

log = logging.getLogger(__name__)


def start(upload_id):
    """Runs the analysis in a background thread."""
    threading.Thread(target=_run_in_thread, args=(upload_id,), daemon=True).start()


def _run_in_thread(upload_id):
    try:
        run(upload_id)
    finally:
        connection.close()


def run(upload_id):
    """Analyzes one upload and marks it failed if anything goes wrong."""
    try:
        analyze(db.get_upload(upload_id))
    except Exception as exc:
        log.exception("Video analysis failed for upload %s", upload_id)
        db.mark_failed(upload_id, str(exc) or exc.__class__.__name__)


TRAIL_SECONDS = 2


def analyze(upload):
    """Follows the clicked player, then saves a side-by-side video, a heatmap, and stats."""
    # Imported here because they need OpenCV, which the normal server doesn't have.
    import cv2

    from . import homography, player, render, tracking

    video_path = default_storage.path(upload["file_path"])
    video = cv2.VideoCapture(video_path)
    fps = (video.get(cv2.CAP_PROP_FPS) or 30) / tracking.FRAME_STEP  # tracked frames per second
    video.release()

    # 1. Find everyone in every 3rd frame, with tracking IDs (in pixels).
    tracked = tracking.track_video(video_path)
    if not tracked or not tracked[0]["players"]:
        raise ValueError("No players were found at the start of the video.")

    # 2. Find which player was clicked on the first frame.
    player_id = player.pick_player(tracked[0]["players"], upload["player_point"])

    # 3. Move everyone to court meters, then follow that one player.
    matrix = homography.make_matrix(upload["corners"])
    frames = []
    for frame_info in tracked:
        players = []
        for p in frame_info["players"]:
            players.append({"id": p["id"], "box": p["box"], "pos": homography.to_court(matrix, p["feet"])})
        frames.append(players)
    followed = player.follow_player(frames, player_id)

    # 4. Where everyone else is, and how much space the player had.
    raw_path = []
    others = []
    spaces = []
    for i in range(len(frames)):
        pos = followed[i]["pos"] if followed[i] else None
        raw_path.append(pos)
        others.append(player.others_on_court(frames[i], followed[i]))
        spaces.append(player.space(pos, others[-1]))
    path = player.smooth(raw_path)

    # 5. Save the video, the heatmap, and the stats.
    name = f"results/{upload['owner_id']}/{uuid.uuid4().hex}"
    os.makedirs(os.path.dirname(default_storage.path(name)), exist_ok=True)
    pictures = draw_pictures(video_path, tracking.FRAME_STEP, followed, path, others, spaces, fps)
    render.save_video(pictures, default_storage.path(name + ".mp4"), fps)
    render.save_heatmap(path, default_storage.path(name + ".png"))
    db.save_results(upload["id"], name + ".mp4", name + ".png", {"stats": player.stats(path, fps, spaces)})


def draw_pictures(video_path, frame_step, followed, path, others, spaces, fps):
    """Yields one picture per tracked frame: the real video on the left, the court on the right."""
    import cv2

    from . import render

    trail_length = max(1, round(fps * TRAIL_SECONDS))
    video = cv2.VideoCapture(video_path)
    frame_number = 0
    i = 0
    while i < len(path) and video.grab():
        if frame_number % frame_step == 0:
            ok, frame = video.retrieve()
            if not ok:
                break
            box = followed[i]["box"] if followed[i] else None
            left = render.draw_original(frame, box)
            right = render.draw_frame(path[max(0, i - trail_length) : i + 1], others[i], spaces[i])
            yield render.side_by_side(left, right)
            i += 1
        frame_number += 1
    video.release()
