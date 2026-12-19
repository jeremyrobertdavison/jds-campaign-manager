# Stage 5 acceptance — Creature Artwork

Maintainer-reported manual acceptance: 38/38 passed on a8e7ea1 (2026-12-14). Cumulative Stage 3–5: 132/132. CI run 49441013238 passed 206/207 unit tests; the sole failure was an invalid full-backup destination in the artwork regression test. Commit 5d426ad corrects the fixture without changing application safety controls. CI must pass before closing Stage 5.

Manual checks passed in all categories: image import and validation (9), token creation and settings (10), persistence, attribution, clone independence and revision restoration (11), portability and safe deletion (8). Artwork is normalized to PNG, maximum stored dimensions 2048 pixels per side, generated tokens 512 pixels square. Physical cleanup is best effort after database commit. Foundry native export remains Stage 6; this is not release acceptance.
