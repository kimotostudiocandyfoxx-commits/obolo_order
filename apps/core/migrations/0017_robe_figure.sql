-- Stage 3B round 4: the robe-repainted figure variants (the image model repaints the robe at confirm; only the robe is composited over the original figure).
ALTER TABLE users ADD COLUMN robe_figure jsonb;
