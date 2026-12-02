COURT_LENGTH = 40  # meters
COURT_WIDTH = 20
MAX_JUMP = 1.0          # meters a player can move between two tracked frames
MAX_JUMP_PER_MISS = 0.5 # extra meters allowed for each frame the player was missing
OPEN_SPACE = 3          # meters: nobody this close means the player is open


def distance(a, b):
    """Distance between two (x, y) points."""
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


def pick_player(players, click):
    """Returns the ID of the player whose box was clicked (or the closest one), or None."""
    closest_id = None
    closest_distance = None
    for player in players:
        x1, y1, x2, y2 = player["box"]
        if x1 <= click[0] <= x2 and y1 <= click[1] <= y2:
            return player["id"]
        center = ((x1 + x2) / 2, (y1 + y2) / 2)
        if closest_distance is None or distance(center, click) < closest_distance:
            closest_id = player["id"]
            closest_distance = distance(center, click)
    return closest_id


def follow_player(frames, player_id):
    """Returns the followed player in every frame (None when they weren't found).

    frames is a list of player lists, each player like {"id": 3, "pos": (x, y)} in meters.
    When the tracker loses the player and gives them a new ID, we switch to whoever is
    closest to where they were last seen.
    """
    path = []
    last_pos = None
    missed = 0
    for players in frames:
        found = None
        for player in players:
            if player["id"] == player_id:
                found = player

        if found is None and last_pos is not None:
            allowed = MAX_JUMP + MAX_JUMP_PER_MISS * missed
            for player in players:
                if distance(player["pos"], last_pos) <= allowed:
                    if found is None or distance(player["pos"], last_pos) < distance(found["pos"], last_pos):
                        found = player
            if found is not None:
                player_id = found["id"]

        if found is None:
            path.append(None)
            missed += 1
        else:
            path.append(found)
            last_pos = found["pos"]
            missed = 0
    return path


def on_court(pos):
    """True if the position is on the court (with 1 m extra around it)."""
    return -1 <= pos[0] <= COURT_LENGTH + 1 and -1 <= pos[1] <= COURT_WIDTH + 1


def others_on_court(players, followed):
    """Positions of everyone on the court except the followed player."""
    others = []
    for player in players:
        if (followed is None or player["id"] != followed["id"]) and on_court(player["pos"]):
            others.append(player["pos"])
    return others


def space(pos, others):
    """Meters from the player to the closest other player (None if unknown)."""
    if pos is None or not others:
        return None
    closest = distance(pos, others[0])
    for other in others:
        closest = min(closest, distance(pos, other))
    return closest


def smooth(path, frames=5):
    """Averages each position with the ones just before it, so the dot doesn't jump."""
    smoothed = []
    recent = []
    for pos in path:
        if pos is None:
            smoothed.append(None)
            continue
        recent.append(pos)
        recent = recent[-frames:]
        x = sum(p[0] for p in recent) / len(recent)
        y = sum(p[1] for p in recent) / len(recent)
        smoothed.append((x, y))
    return smoothed


def stats(path, fps, spaces=()):
    """Distance, speeds, time in each half, and how much space the player had."""
    known = []
    for i, pos in enumerate(path):
        if pos is not None:
            known.append((i, pos))
    if len(known) < 2:
        return {"distance_m": 0, "top_speed_kmh": 0, "average_speed_kmh": 0, "left_half_pct": 0,
                "average_space_m": 0, "open_pct": 0}

    # Distance: add up the steps, checking about 4 times a second (fewer wobbles).
    step = max(1, round(fps / 4))
    total = 0
    for n in range(step, len(known), step):
        total += distance(known[n - step][1], known[n][1])

    # Top speed: the most ground covered in any 1 second.
    one_second = max(1, round(fps))
    top = 0
    for n in range(one_second, len(known)):
        seconds = (known[n][0] - known[n - one_second][0]) / fps
        top = max(top, distance(known[n - one_second][1], known[n][1]) / seconds)

    seconds_tracked = (known[-1][0] - known[0][0]) / fps
    left = 0
    for _, pos in known:
        if pos[0] < COURT_LENGTH / 2:
            left += 1

    known_spaces = []
    open_count = 0
    for meters in spaces:
        if meters is not None:
            known_spaces.append(meters)
            if meters >= OPEN_SPACE:
                open_count += 1

    return {
        "distance_m": round(total, 1),
        "top_speed_kmh": round(top * 3.6, 1),
        "average_speed_kmh": round(total / seconds_tracked * 3.6, 1) if seconds_tracked else 0,
        "left_half_pct": round(100 * left / len(known)),
        "average_space_m": round(sum(known_spaces) / len(known_spaces), 1) if known_spaces else 0,
        "open_pct": round(100 * open_count / len(known_spaces)) if known_spaces else 0,
    }
