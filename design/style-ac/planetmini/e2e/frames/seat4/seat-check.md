# Seat check, round 4 (2026-12-19): no neck, e03 as the gold standard

Gold (e03, turban + beard, as the owner liked it): eye line 0.845, nose 0.16 (0.055 over the chest), chin 0.043 over the collar's
front edge. Every head: eyes at 0.845, nose at 0.16, neck cut off and capped. Columns 2-8 from `node scripts/head3d/seat-check.mjs`
(job, body units); the last three from the lab scene: the face skin's least mesh clearance over the collar / shoulders before and
after the mesh clamp, and the clamp's lift (body units).

| head | eye line | nose over chest | chin above collar | chin lift | collar rim clearance | rim push | jaw clamped | QA | mesh clearance before | after | mesh lift |
|---|---|---|---|---|---|---|---|---|---|---|---|
| e01 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | yes | ok | -0.0268 | 0.0068 | 0.0413 |
| e02 | 0.845 | 0.055 | 0.0796 | 0 | 9 | 0 | no | ok | 0.0122 | 0.0122 | 0 |
| e03 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | yes | ok | 0.0111 | 0.0111 | 0 |
| e04 | 0.845 | 0.055 | 0.0819 | 0 | 9 | 0 | no | ok | -0.0048 | 0.0048 | 0.0088 |
| e05 | 0.845 | 0.055 | 0.0468 | 0 | 9 | 0 | no | ok | -0.0068 | 0.0044 | 0.0108 |
| e06 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | no | ok | 0.0119 | 0.0119 | 0 |
| e08 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | no | ok | 0.0439 | 0.0439 | 0 |
| e09 | 0.845 | 0.055 | 0.0597 | 0 | 9 | 0 | no | ok | 0.01 | 0.01 | 0 |
| e10 | 0.845 | 0.055 | 0.0558 | 0 | 9 | 0 | no | ok | 0.012 | 0.012 | 0 |
| e11 | 0.845 | 0.055 | 0.0636 | 0 | 9 | 0 | no | ok | 0.0157 | 0.0157 | 0 |
| e12 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | no | ok | -0.0187 | 0.0073 | 0.0227 |
| e13 | 0.845 | 0.055 | 0.0798 | 0 | 9 | 0 | no | ok | 0.0016 | 0.004 | 0.0048 |
| w01 | 0.845 | 0.055 | 0.0744 | 0 | 9 | 0 | no | ok | 0.0046 | 0.0046 | 0 |
| w02 | 0.845 | 0.055 | 0.061 | 0 | 9 | 0 | no | ok | 0.0127 | 0.0127 | 0 |
| e07 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | yes | ok | 0.0099 | 0.0099 | 0 |
| d01 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | no | ok | 0.0582 | 0.0582 | 0 |
| d03 | 0.845 | 0.055 | 0.0772 | 0 | 9 | 0 | no | ok | -0.0072 | 0.0114 | 0.0112 |
| d04 | 0.845 | 0.055 | 0.0428 | 0 | 9 | 0 | yes | ok | 0.0088 | 0.0088 | 0 |
| d05 | 0.845 | 0.055 | 0.0515 | 0 | 9 | 0 | no | ok | 0.0093 | 0.0093 | 0 |

all heads within SEAT_LIMITS

Mesh clearance after the clamp ≥ 0.004 on 19 / 19 (e01, e12: long chins, lifted 0.041 / 0.023; d03, e04, e05, e13 lifted ≤ 0.011).
