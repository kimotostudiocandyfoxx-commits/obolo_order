# c50-audit

| Vehicle | Identified Defects | Score (0-10) | Recommended Fixes |
| :--- | :--- | :---: | :--- |
| **None** | Low seat depth hides torso; hands clip interior rim; slight collar compression. | 6 | Adjust seat height; clear rim collision geometry. |
| **Jupiter** | Lower body fully clips into creature back; camera framing broke in QA close-up; neck sunken into collar. | 4 | Add proper saddle anchor point; fix QA framing; raise head slightly. |
| **Uranus** | Basket ropes slightly intersect hair/shoulders; hands clip front rim at angle. | 6 | Reposition basket suspension lines; offset hands above edge. |
| **Mars** | Torso terminates abruptly inside opening; hands embed into rim; compressed neck. | 5 | Model an interior hollow/seat; raise torso slightly to reveal neck. |
| **Mercury** | Hands sink directly into gelatinous top; lower body missing beneath surface; neck feels short. | 5 | Add contact indentation on mount surface; lengthen neck anchor. |
| **Venus** | Legs and coat tails clip through cloud bumps; feet float off geometry at 45°. | 6 | Conform seating pose to cloud curvature; adjust coat tail rigging. |
| **Saturn** | Torso sinks directly through solid surface without an opening; hands hover slightly. | 5 | Add cockpit cavity or distinct saddle depression; anchor hands to mesh. |
| **Pluto** | Lower torso clips through crescent base; collar touches inner edge at 45°. | 6 | Deepen cradle pocket; pull collar geometry away from backrest. |
| **Neptune** | Severe torso clipping straight into star body; hands clip top edge; neck hidden. | 4 | Create cutout/cockpit on top point; raise character root bone. |

usage: {"completion_tokens":400,"completion_tokens_details":{"reasoning_tokens":940},"extra_properties":{"google":{"traffic_type":"ON_DEMAND"}},"prompt_tokens":2293,"total_tokens":3633}
