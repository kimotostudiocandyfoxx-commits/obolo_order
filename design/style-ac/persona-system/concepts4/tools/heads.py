"""Head ellipses on the 16 secret-society bodies (concepts round 3 picks), measured by hand: (cx, cy, rx, ry, neck half-width,
neck bottom). The first 7 come from concepts3/tools/masks.py. Hoodless bodies (c08, c15) get a short neck box so the
chest cloth is never touched (round-3 smear)."""
H = {
 'c01-f': (545, 150, 78, 92, 34, 255),
 'c03-f': (452, 178, 82, 98, 34, 285),
 'c05-f': (513, 172, 74, 92, 32, 270),
 'c07-f': (500, 165, 74, 92, 32, 262),
 'c09-f': (479, 160, 76, 92, 32, 258),
 'c11-f': (520, 172, 74, 92, 32, 268),
 'c13-f': (522, 170, 82, 98, 34, 280),
 'c16-f': (512, 168, 80, 98, 34, 278),
 'c04-m': (558, 112, 80, 100, 38, 222),
 'c08-m': (508, 105, 105, 112, 34, 190),
 'c15-m': (556, 115, 100, 112, 34, 200),
 'c17-m': (540, 150, 80, 98, 36, 255),
 'c18-m': (510, 150, 80, 98, 36, 255),
 'c19-m': (565, 146, 80, 98, 36, 250),
 'c20-m': (560, 150, 80, 98, 36, 255),
 'c21-m': (522, 156, 80, 98, 36, 250),
}
HOODLESS = {'c08-m', 'c15-m'}
