import os
import subprocess

import cv2
import imageio_ffmpeg
import numpy as np

SCALE = 30  # pixels per meter
WIDTH = 40 * SCALE
HEIGHT = 20 * SCALE

# OpenCV colors (blue, green, red)
GREEN = (60, 120, 60)
WHITE = (255, 255, 255)
YELLOW = (0, 255, 255)
RED = (0, 0, 255)
OPEN_GREEN = (0, 255, 0)
ORANGE = (0, 165, 255)
OPEN_SPACE = 3  # meters, the ring drawn around the player


def to_pixels(pos):
    """Converts court meters (x, y) to pixels on the drawing."""
    return (int(pos[0] * SCALE), int(pos[1] * SCALE))


def draw_court():
    """Draws an empty futsal court."""
    court = np.full((HEIGHT, WIDTH, 3), GREEN, dtype=np.uint8)
    cv2.rectangle(court, (0, 0), (WIDTH - 1, HEIGHT - 1), WHITE, 2)
    cv2.line(court, (WIDTH // 2, 0), (WIDTH // 2, HEIGHT), WHITE, 2)
    cv2.circle(court, (WIDTH // 2, HEIGHT // 2), 3 * SCALE, WHITE, 2)
    return court


def draw_frame(trail, others=(), space=None):
    """Draws the court, the other players, and the followed player with their trail.

    The ring around the player is green when nobody is within 3 m, orange when someone is.
    """
    picture = draw_court()
    for pos in others:
        cv2.circle(picture, to_pixels(pos), 8, WHITE, -1)

    points = []
    for pos in trail:
        if pos is not None:
            points.append(to_pixels(pos))
    for i in range(1, len(points)):
        cv2.line(picture, points[i - 1], points[i], YELLOW, 3)

    if trail and trail[-1] is not None:
        if space is not None:
            ring_color = OPEN_GREEN if space >= OPEN_SPACE else ORANGE
            cv2.circle(picture, to_pixels(trail[-1]), OPEN_SPACE * SCALE, ring_color, 3)
        cv2.circle(picture, to_pixels(trail[-1]), 14, RED, -1)
    return picture


def draw_original(frame, box):
    """Draws a red box around the followed player and resizes the frame to the court's height."""
    picture = frame.copy()
    if box is not None:
        x1, y1, x2, y2 = [int(v) for v in box]
        cv2.rectangle(picture, (x1, y1), (x2, y2), RED, 4)
    width = round(picture.shape[1] * HEIGHT / picture.shape[0] / 2) * 2  # even, for H.264
    return cv2.resize(picture, (width, HEIGHT))


def side_by_side(left, right):
    """Puts two pictures of the same height next to each other."""
    return np.hstack([left, right])


def save_video(pictures, output_path, fps):
    """Saves the pictures as an .mp4 that browsers can play."""
    # OpenCV can't make H.264 (the format browsers need), so save a temporary video first,
    # then convert it with ffmpeg.
    temp_path = str(output_path) + ".tmp.mp4"
    video = None
    for picture in pictures:
        if video is None:
            size = (picture.shape[1], picture.shape[0])
            video = cv2.VideoWriter(temp_path, cv2.VideoWriter_fourcc(*"mp4v"), fps, size)
        video.write(picture)
    if video is None:
        raise ValueError("There was nothing to put in the video.")
    video.release()

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", temp_path, "-vcodec", "libx264",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output_path)], check=True)
    os.remove(temp_path)


def save_heatmap(path, output_path):
    """Saves a picture of the court colored by where the player spent the most time."""
    heat = np.zeros((HEIGHT, WIDTH), dtype=np.float32)
    for pos in path:
        if pos is not None:
            x, y = to_pixels(pos)
            if 0 <= x < WIDTH and 0 <= y < HEIGHT:
                heat[y, x] += 1

    heat = cv2.GaussianBlur(heat, (0, 0), 1.5 * SCALE)  # spread each spot over ~1.5 m
    if heat.max() > 0:
        heat = heat / heat.max()
    colors = cv2.applyColorMap((heat * 255).astype(np.uint8), cv2.COLORMAP_JET)

    picture = draw_court()
    hot = heat > 0.05  # only color where the player actually was
    picture[hot] = (0.4 * picture[hot] + 0.6 * colors[hot]).astype(np.uint8)
    cv2.imwrite(str(output_path), picture)
