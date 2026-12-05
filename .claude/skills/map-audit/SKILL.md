---
name: map-audit
description: Run automated Zombie Survival map QA via tools/map-audit.mjs (detects bypassable paid doors, closed-door zone leaks, open hollow building walls, broken stair slopes, unreachable machines, and perf budget violations, plus captures multi-angle screenshots). Mandatory before shipping any new map or map modification.
---

# Map QA Audit

Requires the Vite dev server on port 5173 (see `play-test`).

```bash
node tools/map-audit.mjs --map citadelle --url http://localhost:5173/ --out /tmp/audit-citadelle --shots
node tools/map-audit.mjs --map strasbourg --url http://localhost:5173/ --out /tmp/audit-strasbourg
```

Exit code `0` means:
- `0` console/page errors
- `0` closed-door zone leaks (`significantLeaks`)
- `0` bypassable paid doors (`bypasses`)
- `0` hollow non-room building breaches (`hollowLeaks`)
- `0` unreachable surface machines/stations
- All `Levels` stair links have valid smooth elevation transitions
- Perf within `<= 300` draw calls, `<= 1.5M` triangles, `<= 60` shader programs, `<= 400 MB` JS heap
