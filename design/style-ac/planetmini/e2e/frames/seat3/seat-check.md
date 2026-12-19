# Seat check, round 3 (2026-12-19)

Seat: ROBE_BODY faceFront 0.17, chinLift 0.05 (packages/shared/src/head3dSeat.ts). Columns from `node scripts/head3d/seat-check.mjs`
(body units), plus the lab scene's mesh clearance: the least signed distance from the face / beard (above the jaw, ahead of the
neck) to the robe's collar and shoulder vertices; negative = inside the collar. Round 2's seat (faceFront 0.13, chinLift 0.02) on the
same, whole collar is shown for comparison (measured before the round-3 chin rescan, so e08 / e11 / e12 / w02 / d01 differ in more than the seat).

| head | face over chest | chin above collar | visible neck / head | collar rim clearance | rim push | jaw clamped | QA | mesh clearance r3 | mesh clearance r2 seat |
|---|---|---|---|---|---|---|---|---|---|
| e01 | 0.065 | 0.05 | 0.1269 | 9 | 0 | yes | ok | 0.0212 | 0.01 |
| e02 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0146 | -0.0032 |
| e03 | 0.065 | 0.05 | 0.1269 | 9 | 0 | yes | ok | 0.0092 | -0.0093 |
| e04 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.009 | -0.0122 |
| e05 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0086 | -0.006 |
| e06 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0214 | 0.0115 |
| e08 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0073 | 0.0073 |
| e09 | 0.065 | 0.05 | 0.1269 | 0.0775 | 0 | no | ok | 0.0178 | 0.0071 |
| e10 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0053 | 0.0057 |
| e11 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0089 | 0.0094 |
| e12 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0179 | -0.009 |
| e13 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0079 | -0.0097 |
| w01 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0077 | 0.0091 |
| w02 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0047 | 0.0131 |
| e07 | 0.065 | 0.05 | 0.1269 | 9 | 0 | yes | ok | 0.0136 | -0.0069 |
| d01 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0065 | 0.0046 |
| d03 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0084 | 0.0099 |
| d04 | 0.065 | 0.05 | 0.1269 | 9 | 0 | yes | ok | 0.0135 | -0.0096 |
| d05 | 0.065 | 0.05 | 0.1269 | 9 | 0 | no | ok | 0.0073 | -0.0047 |

all heads within SEAT_LIMITS

Mesh clearance > 0 on 19 / 19 (round 2's seat: 9 / 19 inside the collar). Collar rim clearance 9 = no lower-face point beside the rim.
