"""Run with animations/.cache/render/bin/python animations/check_kinetic_motion.py."""
import numpy as np

from kinetic_molecular_theory import FPS, N, paths, speed_factor, temperature


def check():
    tracks = np.array([paths(side) for side in range(2)])
    assert tracks.shape == (2, 210 * FPS + 1, N, 2)
    assert np.isfinite(tracks).all()
    i, j = np.triu_indices(N, 1)
    distances = np.linalg.norm(tracks[:, :, i] - tracks[:, :, j], axis=-1)
    assert distances.min() > .405  # Greater than the width of a molecular symbol.
    speeds = np.linalg.norm(np.diff(tracks, axis=1), axis=-1) * FPS
    assert speeds.min() > 0

    def interval(start, stop):
        return speeds[:, (start - 30) * FPS:(stop - 30) * FPS]

    # Compare frame-to-frame displacements over the full observation windows.
    # Collisions within a frame can shorten an individual displacement.
    for start, stop in [(34, 70), (71, 110), (193, 240)]:
        cold, warm = interval(start, stop)
        assert cold.mean() < warm.mean()
        assert (cold ** 2).mean() < (warm ** 2).mean()
        assert np.all(cold.max(axis=1) > warm.min(axis=1))
    assert interval(112, 121)[0].mean() < interval(137, 145)[0].mean()
    assert interval(152, 162)[0].mean() > interval(178, 186)[0].mean()
    for t in range(30, 241):
        left = temperature(t, 0)
        assert 10 <= left <= 50 and temperature(t, 1) == 50
        assert np.isclose(speed_factor(left) ** 2, (left + 273.15) / 283.15)
    print("Both samples passed count, separation, continuous motion and speed checks.")


if __name__ == "__main__":
    check()
