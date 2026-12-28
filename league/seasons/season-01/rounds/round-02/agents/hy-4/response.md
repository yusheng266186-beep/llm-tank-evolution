## RAW COT 原始思考链

Let me analyze this carefully. The task is a tank battle bot competition. I need to:

1. Write "## 复盘与思考" (retrospective & thinking) - what to change, why, how to verify next round
2. Optionally update "## 战术笔记" (tactical notes) full text
3. "## 赛后发言" (post-match speech) - one or two sentences, max 24 chars per say
4. Deliver a complete standalone controller in a ```javascript code block

Let me first understand the situation deeply.

**Round 2 results (ffa · 自由混战), 13th place:**
- 0 wins, 0 kills, 0.14 points
- 18 shots fired, 1 hit, hit rate 5.56%
- 14 damage dealt, 400 damage taken
- avg survival 7.8 sec, deaths 4
- zoneDamageTaken = 0 (good - zone handling works)
- stuckRatio 0.43%, mud 5.45%
- 1 shield pickup, 0 heal, 0 rapid
- blockedShotRatio 0, errors none, avgMs 0.33222, maxMs 1.2878, timeouts 0
- ricochetHits 0, ricochetDamage 0 (this was ffa mode with bounces=1, ricochetDamageBonus=0)

Wait, actually the previous round was "ffa" with bounces 1? The rules delta says: mode "ffa" → "ricochet", bounces 1 → 3, ricochetDamageBonus 0 → 0.35. So last round had bounces=1 but no damage bonus.

**Key problem from notes + stats:**
- The private notes say "严容差（0.0487rad）配跳动的 aimAngle = 永远开不了火" (tight tolerance + jittering aimAngle = never fires). But looking at the current bot.js, they already fixed this: lock-on + tolerance based on hitR/d (0.045~0.15). So the notes describe round 1's bot and the fixes that went into round 2's bot.

Wait — let's re-read. The "私有 notes.md" contains notes that seem to be from round 1's retrospective that informed round 2's bot.js. The bot.js already has: target locking, dynamic tolerance, mirror ricochet with verification, large inertia (100), wall repulsion, pickup in-zone with clear ray, safeR = zr - 55.

So round 2 (the just-finished match) used this bot.js. The results: 18 shots, 1 hit, 0 kills, died 4 times at ticks 433, 698, 494, 246 (all very early — 4.1s, 11.6s, 8.2s, 4.1s).

Let me look at the "致命瞬间" (fatal moments) deeply. Every single snapshot shows `"fire":false`! In all four matches' fatal snapshots, fire is false. And aimAngle is wildly jumping around: 1.34, 0.013, 0.187, 0.071, 0.060, 1.16, 1.55, 1.70, 1.47, 1.79, 0.186... These are huge swings. The aimAngle jumps all over the place frame to frame.

Let me look closer: aimAngle values in match 1:
- tick 285: 1.3436 (aiming at ~77°, down-right)
- tick 300: 0.0131 (right)
- tick 315: 0.1877
- tick 330: 0.0712
- tick 345: 0.0606
- tick 360: 1.1628
- tick 375: 1.5562
- tick 390: 1.7038
- tick 405: 1.4705
- tick 420: 1.7985
- tick 433: 0.1862

The nearest enemy angles: -2.182 (up-left), 1.379 (down-right), etc. Hmm, aimAngle 1.16-1.8 points down-right while nearest is at ~1.3-1.4 (glm-5-4 at 1.379 in tick 300)... Actually wait, aimAngle might be pointing at other enemies or ricochet angles.

Actually the key issue: **fire:false on every snapshot, and 18 shots over 4 matches (~90 seconds each but dying early)**. Let's compute: total survival = 433+698+494+246 = 1871 ticks = 31.2 seconds. With cooldown 0.82s, that's up to ~38 potential shots. Only 18 fired, 1 hit. So roughly half the opportunity.

But more importantly — **why aimAngle jumps**: The target selection `sc` has a `+130` for clear, `+35` for "aimToMe", `+30` for lockId. The target lock bonus is only +30 while clear bonus is +130 — so targets switch constantly as line-of-sight flickers. Also `ricochetAim` returns aim at mirror point whose angle is far from target angle. And when bestClear toggles, aimAng jumps between bestAng and ricochet angle.

Hmm wait, but actually let me reconsider: the fatal snapshots are every 15 frames, so aimAngle values 15 frames apart can legitimately change. But jumps of 1.7 → 0.186 in 13 frames suggest something inconsistent. Also `s.turretAngle` might be lagging: turretTurnRate 6.5 rad/s → 0.108 rad/frame. In 15 frames, turret can rotate 1.62 rad. Actually that's plenty. Hmm, so big jumps in 15 frames are possible with turret tracking.

Wait, actually aimAngle is what we command. If the target switches from one enemy to another on opposite sides, aimAngle swings. And the fire condition requires `|wrap(turretAngle - aimAng)| <= tolEff` where tolEff = clamp(21/d, 0.045, 0.15). With turret rotating 0.108 rad/frame, if aimAng keeps moving, turret may never settle within 0.045-0.15. Especially with ric tol = min(tol, 0.05).

Also the fire check requires `cast(...)` with `hit.clear || hit.len >= bestLead.d - 30`. For ric: `if (!hit.clear && hit.tile === T.steel && hit.len < 520) fire = true;` — the ricochet path check uses actual turret angle `fa`, and if it hits steel within 520, fires. But that could fire at steel not corresponding to the intended ricochet.

Let me think about the biggest issue overall: **the bot dies extremely early while never firing back**. 400 damage taken, 14 dealt. Fatal snapshots show `fire:false` in ALL 44 recorded snapshots (11 per match × 4). That's a strong signal: at the moments that mattered, the turret was never aligned with the aim.

Actually, wait. Let me reconsider — these snapshots have `command` with `aimAngle` and `fire`. Since fire=false in all, and given 18 shots over 1871 frames, that's expected to see false in most 15-frame samples. But 44/44 false on the "致命瞬间" windows suggests fire gating too strict in those windows.

Let me examine the aim angle vs turretAngle issue more. There's a subtle bug: `aimAngle` is a world angle for turret. The `fire` gate uses `s.turretAngle` (current turret angle), requiring it within tol of aimAng. But note: the engine applies turretTurn... we return `aimAngle` directly so the engine presumably rotates turret toward aimAngle at max turretTurnRate. If we return a *different* aimAngle each frame (target switching, ricochet toggling), turret chases and rarely lands within 0.05 rad. This is exactly what round-1 notes warned about ("严容差配跳动的 aimAngle = 永远开不了火") — and round 2's fix (target locking +30) wasn't enough to actually stabilize.

Let's quantify: lock bonus +30 vs clear bonus +130, aimAtMe +35, hp-based (100-hp)*0.45 (up to 45), distance term up to ~±... `60 - |d-230|*0.14` ranges ~60 - 0.14*470 = -5.8 to 60. So a clear target in a good position can beat a locked blocked target easily. And ricochet aim only computed when `!bestClear` and cached 14 frames; when bestClear becomes true, ricKey cleared → aimAng snaps back to direct.

Also: the `lead()` function's iterative loop can oscillate: `t = dist(mx,my,px,py)/bs; px = e.x + vx*t;` — 4 iterations usually converges since tankSpeed/bulletSpeed = 105/360 = 0.29 < 1. Fine.

Another thing: **`hitR / Math.max(60, bestLead.d)`** with hitR=21 → at d=200, tol=0.105; at d=460+, tol=0.0456. Fine. But important: this tolerance is an angular tolerance corresponding to ~21px at distance d. However the check `cast` from muzzle out to `far` uses actual `fa`, and for direct fire requires `hit.clear || hit.len >= bestLead.d - 30`. If turret is off by tol (up to 0.15 rad at close range = 21px+25px error at 230px), the ray may be blocked by a wall that's not on the direct line — so `fire=false`. With jitter, rarely alignment + clearance coincide.

**Key structural problem for ricochet mode:** Next round is ricochet with bounces=3 and +35% damage per bounce. So a 3-bounce bullet does 14*(1+1.05) = 28.7 damage. That's huge. The whole mode rewards shooting at steel walls to bounce bullets into enemies. The current bot's ricochetAim only does a single mirror bounce, only when direct is blocked, caches 14 frames, uses tolerance min(tol, 0.05), and requires `hit.tile === T.steel && hit.len < 520`. 

Given the mode change, I should implement a more robust "bank shot" evaluator: simulate candidate aim angles (including mirror images across steel faces for 1-3 bounces), trace the actual bullet path (with reflections off steel and boundary), check if it passes near any enemy (predicted position), score by damage = base*(1+bounces*0.35), and pick the best. Then fire when turret aligned. This is feasible within 16ms? avgMs was 0.33 with max 1.29 — plenty of headroom (16ms limit). So I can afford a proper ray-trace simulation with say 100-200 candidate angles.

Let me design the controller carefully.

**Physics assumptions:**
- arena 1120×720, tileSize 40, cols 28, rows 18.
- grid[r][c]: 0 empty, 1 steel, 2 brick, 3 mud, 4 boost.
- Steel and boundary reflect bullets. Brick absorbs bullets (durability -1 each hit, disappears at 0).
- bulletStep = 4 (bullet moves in steps of 4px presumably), bulletLifeSec = 5 → range 1800px at 360px/s.
- bullets have `bounces`, `maxBounces`, `damage`, `life`. damage = base*(1 + bounces*0.35) where bounces = number of bounces already occurred.
- Reflection: on steel/boundary, mirror velocity component perpendicular to the surface. When it hits a steel tile, need to determine which face was hit. We can approximate with grid-based stepping: step 4px along direction, check tile; if steel/boundary, determine hit face by checking which neighboring tile is non-steel / using axis of entry; mirror velocity.
- Bullet radius 3, tank radius 18 → hit radius 21 for collision with tanks.

For candidate generation, rather than full forward simulation from all angles (expensive), I can:
1. Generate mirror images of each enemy across steel faces (1-bounce and possibly 2-bounce chains), then aim at virtual targets.
2. Verify by forward-simulating the exact ray from muzzle with reflections and check closest approach to enemy predicted positions.

Given 12 enemies, and steel cells possibly many, mirror enumeration could be big. But candidate count can be limited: consider enemies within 700px, steel cells within ~400px of midpoint, and only face segments of steel cells that are exposed (adjacent tile is empty/passable). Limit to e.g. 60 candidates per frame, caching best aim for ~10 frames.

Actually simpler and robust: **sample candidate aim angles** (e.g., 72 angles, plus exact angles to each enemy's lead position, plus mirror angles), then forward-simulate each bullet path with up to 3 bounces, checking min distance to each enemy's predicted position (accounting for travel time and enemy velocity), and score hits. With 72 angles × ~450 steps (1800/4) × 12 enemies → 388k distance checks per frame worst case. That's probably ~2-5ms in JS. But we can prune: for each angle, step along path and check enemy proximity only for enemies near path — precompute enemy predicted positions at each time along path. Actually bullet travels 360px/s, dt per step = 4/360 = 0.0111s. Enemy moves ≤105 px/s → 1.17px per step. We can update enemy positions each step. 72 candidates × 450 steps × 12 enemies = 388k iterations with cheap math — ~3-6ms maybe. Risky with 16ms limit but avgMs was 0.33 previously; could reduce to 48 angles and max path length 1200px (300 steps) → 173k checks. Fine.

Let me think about what actually matters most for the win condition: only "清场成为唯一存活者" gets a win. With 13 tanks and 90s, killing everyone is hard. Points: place 1st = 12 (or 9 if no winner), plus kills +3, plus damage/100 +1. Survival is heavily rewarded by ranking (survivors first, then kills, then HP). Actually standings: "存活车优先，依次比击杀、剩余血量，阵亡车按存活时长排序". So surviving to the end (timeout with multiple alive = draw, but still ranked) gives high placement points. Note "第 9 名起及多车局末名 0 分" — multi-car last place gets 0.

Given last round: died at 4-11 seconds every game, ranked 11-13. The #1 improvement for points is **surviving longer** (avoid dying), then getting damage/kills. Zone damage was 0, so the death cause is incoming bullets (400 damage = ~28 hits of 14). Fatal snapshots show multiple incoming bullets converging — the bot gets focused by many enemies. 

Key survival insight from fatal moments: the bot often has 3-4 incoming bullets simultaneously and it can't dodge all. Also `hp` drops 44→30→16→2→0 steadily, i.e. gets hit repeatedly every ~15-45 frames. The movement: turn values swinging ±1, move values 1 / -1 / 0.55 / 0.25 — looks like oscillation (chassis spinning). `speed` alternates 105, 57.75, 31.76, 26.25, 14.44 — these are mud/boost-scaled speeds (105*0.55=57.75, 105*1.45=152.25, 105*0.25=26.25 → move=0.25). So move gets reduced to 0.25 or 0.55 when turning hard.

Look at match 4 fatal: at tick 105, hp 72, nearest astra 124px, incoming none; by tick 246 (2.35s later) dead. The bot moved back and forth around (935,218)→(807,297). It was in a corner region getting shot by astra repeatedly from ~150px. It never fired back (fire:false on all snapshots) and aimAngle jumped from -1.78 → -1.36 → -0.95 → -0.73 → -1.10 → -0.67 → 1.46 → -0.81 → -0.87 → 2.99 → 2.05. That's wild. The turret is chasing a violently changing target/ricochet solution and never fires. Meanwhile astra hits it ~7 times.

So the core fix: **stabilize the fire solution and actually fire**. Add a "commit" mechanism: pick one firing solution (direct or bank) and hold it until it's fired or clearly invalid (e.g. > 0.5s), while the turret converges. And widen tolerance appropriately (based on hit radius/distance, plus a bit of margin), and gate fire on actual turret alignment with the *held* solution.

Also **dodging priorities**: threats weighting 260*w*(ux*dx+uy*dy) with inertia 100 — the notes said inertia 100 is needed to prevent jitter from 12 enemies. But with incoming bullets from multiple directions, dodging needs to dominate. Maybe scale threat weight by damage (in ricochet mode bullets can be 28+) and by imminence.

Let me also consider **zone**: shrinking from frame 1 at 10px/s, radius 665.7 → 55 at ~61.1s; zone center (560,360). With arena 1120×720, center (560,360) — that's the arena center. Initial radius 665.7 covers whole arena (max corner distance = sqrt(560²+360²)=665.7 exactly!). So circle shrinks toward center. safeR = zr - 55 worked (zoneDamageTaken=0). Keep it.

As zone shrinks to 55px, 13 tanks can't all fit → forced fight near center. Steel walls near center matter a lot. With ricochet bonus, bank shots near center become lethal. So a good strategy: stay near center-ish (but not exactly center where everyone converges early), avoid getting focused, use bank shots off steel to hit enemies behind cover, and prioritize survival/pickups.

**Pickups**: heal 40% = 40 HP, shield blocks 1 bullet (not stacking), rapid halves cooldown for 8s. Last round only 1 shield in 4 games, 0 heal. The notes said "道具只在圈内、射线净空时追；护盾权重最高". But the current code's pickup attraction is weak: `val*(...)*cos(h-pa)*(1-dp/520)` with val ~110 for shield, at dp=200 → 110*0.615 = 68, vs inertia 100 → won't override heading. Need to increase pickup weight meaningfully, especially heal when low and shield always. Also note "补刷只落在当前安全区内" — pickups appear inside zone, so going for them tends to be safe. Careful: initial pickups at (560,360) heal, (220,360) shield, (900,360) rapid — center heal is in the hot zone early.

**Ricochet specifics**: damage bonus 0.35 per bounce. A bullet that bounces 3 times does 14*2.05 = 28.7. Also shield blocks one bullet entirely regardless of damage. Bullets visible in `state.bullets` with `damage` current and `bounces`. Good — dodge based on `b.damage`.

**Brick walls**: absorb bullets, decrease durability by 1, disappear at 0. Can shoot through by breaking them (3 hits). Not a priority but trace should handle: if bullet hits brick, treat as absorbed (stop path) — note durability may change during flight, but ignore.

Let me now design the code concretely.

```
function think(state, memory) {
  // constants, helpers
  // init/recalc on rulesVersion change
  // compute zone, safeR
  // fire control:
  //   - build candidate firing solutions: direct lead shots at each enemy + mirror-bank shots
  //   - evaluate by tracing bullet path with reflections (up to maxBounces), measure closest approach to enemy predicted positions
  //   - score = expected damage (base*(1+bounces*0.35)) minus risk (self-hit? friendly fire false so ignore), minus time-to-hit, plus enemy low hp bonus
  //   - hold solution in memory until fired or timeout (~0.4s) or enemy dead
  //   - aimAngle = solution angle; fire when |wrap(turretAngle - aimAngle)| <= tol and cooldown ready
  //   - optionally verify cast at actual turret angle before firing
  // movement:
  //   - potential field with strong inertia, wall repulsion, zone pull, threat dodge (weighted by b.damage), enemy spacing, pickups
}
```

Let me think about the tracing function carefully. I'll write a `traceBullet(x0, y0, ang, maxLen)` that returns the path as segments and, for collision detection, checks enemy positions along the way.

Steel reflection via grid: 
```
function reflect(x, y, vx, vy) {
  // determine which face was crossed by checking tiles just before/after in each axis
}
```
Simpler approach: step by 4px (bulletStep). At each step compute new position (nx, ny) = (x + vx/vlen*4, ...). Check tile at (nx,ny):
- if outside arena → boundary reflection: if nx<0 or nx>=width → vx = -vx; if ny<0 or ny>=height → vy = -vy; clamp position back inside.
- if steel → determine face: compare previous position's tile vs new: find the axis where crossing happened by checking the tile at (x, ny) and (nx, y):
  - if tileAt(nx, y) is the steel cell (i.e., steel was entered by x movement) → reflect vx
  - else if tileAt(x, ny) is steel → reflect vy
  - else (both or neither) → default: choose based on smaller penetration depth into the steel cell.
  Then pull position back to just before boundary: after reflection, continue from (x, y) with new velocity (or nudge 2px along normal).
- if brick → bullet absorbed (stop).
- bounces++ ; if bounces > maxBounces → stop.

Actually careful: bullet can reflect multiple times within the same steel cell if we don't move out. Pull back approach: keep position at previous (x,y) and continue with mirrored velocity; next step moves away from the wall (since mirrored component points away). That works if the previous position was in a non-steel tile. Good.

Reflection normal detection: Let's define when entering a steel cell at (nx,ny), we know the previous point (x,y) in a non-steel tile. The crossing could be horizontal (x changed from column c to c+1) or vertical. Check `tileAt(nx, y)`: if it's steel → crossing was horizontal (x direction) → reflect vx. Else check `tileAt(x, ny)`: if steel → vertical crossing → reflect vy. If both steel (corner diagonal), reflect both (vx=-vx, vy=-vy). If neither (weird), reflect based on which delta is bigger.

Note: bullets bounce off steel and boundary; brick absorbs. Mud/boost affect tanks only, not bullets.

For enemy hit detection along path: for each step k (time t = k*4/360 = 0.01111*k s), compute enemy predicted position: `e.x + e.vx*t', e.y + e.vy*t'` where t' is time from now to bullet reaching that point (k*4/360). Clamp velocities to tankSpeed. Then if distance from bullet point to enemy position <= hitR (21) → hit. But we should also account for the fact that the enemy might be behind a wall (bullet already traced through walls, so if path is at enemy position, bullet physically got there — fine).

Also need to avoid registering hits on enemies whose tiles are inside steel (impossible).

To limit compute: precompute for each candidate angle a small number of "sample points" along path every ~8px, and check distance to all enemies with time-adjusted positions. Let's do: step = 8px (instead of 4) for the *evaluation* trace; reflection detection with 8px step could miss thin features but tiles are 40px so fine. maxLen = 1400px (3.9s). bounces ≤ 3. That's 175 steps per candidate. With ≤60 candidates → 10500 steps × 12 enemies = 126k distance checks — fine.

Candidate angles generation:
1. For each enemy (≤12), lead position → direct angle. Plus small offsets ±0.04, ±0.09 for tolerance around predicted position? Actually the lead computation gives one angle; offsets help find paths that pass within hitR. At distance d, hitR/d ≈ 0.05-0.15 rad. Adding ±0.05, ±0.1 rad helps.
2. Mirror-bank: for each enemy and each exposed steel face (face of a steel cell adjacent to passable tile), compute mirror image of the lead position across the face line (x = v for vertical face, y = v for horizontal face), aim at mirror point. This gives a 1-bounce solution. To get 2-3 bounce solutions, we can rely on the trace evaluation: aiming near mirror directions can produce multi-bounce paths that happen to hit enemies. Also add a coarse angular sweep (e.g., 48 angles around circle) to cover random bank shots — but scoring many candidates that don't hit anything wastes time; fine since cheap.

Actually a smarter approach for this mode: since bullets bounce up to 3 times and gain damage, and enemies cluster near center late game, a coarse sweep of ~60 angles with trace evaluation can find useful bank shots. Combined with direct aim angles and mirror angles. Total ~100 candidates. 100 × 175 steps × 12 enemies = 210k checks → maybe 2-4ms. OK.

But we also must not fire at ourselves — bullets don't damage owner, so no self risk. Friendly fire false (mode rules say friendlyFire:false), so no ally risk. Great — firing freely is fine. More shots = more damage = more points. Actually with cooldown 0.82s, over 90s = ~110 shots per game max. Last round only 18 shots total across 4 games due to early deaths. So the main fix: **fire whenever there's any plausible solution**, even low-probability ones (a miss costs nothing but the cooldown). Actually a miss costs nothing except opportunity; with 0.82s cooldown and 90s, ~110 shots. Given enemies are plentiful, spraying reasonable angles is fine. But hit rate matters for nothing directly (points from damage). Still, to maximize damage we want good solutions.

So I'll set: if no high-quality solution found, fire a "best-effort" shot at the best candidate (highest score, even if no predicted hit) once ready — but only if turret aligned and ray first wall isn't immediately blocking at muzzle. Actually to keep hit rate decent, prefer solutions with predicted hit; if none, fire at best candidate with score above some floor (e.g., aim at an enemy general direction), or hold fire until target appears. Given last round's problem was never firing, I'll allow firing on best candidate when readyFire and alignment within tol, as long as the traced path isn't a 1px steel block at the muzzle (which would waste). Actually even a straight shot into steel is fine in ricochet mode — it bounces. So basically always fire when ready and aligned. But careful about aim stability: hold solution.

**Held solution / commit**: 
```
memory.sol = {ang, targetId, score, until, key}
```
Each frame:
- If memory.sol exists and tick < until and (target alive or key==='sweep') → keep aimAng = sol.ang.
- Recompute solutions every N frames (e.g., every 6 frames) or when sol expired/fired; if new best score > held score + margin (e.g., 25) or held invalid, switch.
- After firing, clear sol (or set until = tick + cooldown frames so turret doesn't jump). Actually clearing right after firing means next frame recomputes — fine; turret stays roughly where it was.

The held angle still needs to account for moving enemies. Over 0.3-0.5s, enemy moves ~30-50px, so hold ≤ 0.25s for direct shots; for bank shots slightly longer. Let's hold until fire or 18 frames (0.3s).

Turret convergence: turretTurnRate = 6.5 rad/s → 0.108 rad/frame → 180° in ~29 frames (0.48s). So a large aim change takes ~0.5s to settle. Holding solution for ≥0.5s is good; but then the enemy moves. Compromise: hold up to 30 frames but recompute the *angle* toward the same target's updated lead each frame (smooth tracking), while keeping the *choice* of solution (direct vs bank angle relative to target). That's better: hold the "solution identity" (target + bounce pattern), but recompute aim angle each frame from current positions. For bank shots, recompute mirror angle from current lead each frame. That keeps turret tracking smoothly and firing often.

So: `memory.sol = {type:'direct'|'bank'|'sweep', targetId, faceKey?}`, and each frame derive angle from current state. Score-based switching with hysteresis: only switch if new score > current score + 40, or current invalid (target dead / path no longer hits). Recompute scoring every ~8 frames for efficiency, caching on memory with a tick stamp.

Hmm, but heavy trace every frame might be ~5ms; avgMs was 0.33, maxMs 1.29. Let's target trace evaluation every 6 frames (0.1s) and cache result; derive angle each frame from cached solution.

Let me simplify but keep robust:

Per frame:
1. Update `lastFireTick` from recoil rising edge (existing).
2. Build list of live enemies (≤12).
3. Compute candidate solutions every `RECALC=6` frames (or when sol missing):
   - Generate candidate angles (direct leads with small offsets, mirror angles across exposed steel faces, coarse sweep of 48 angles).
   - For each candidate, trace path (step 8, maxLen 1500, bounces up to rules.bounces), compute best hit: for each enemy, min distance to path points with time-adjusted enemy position; if ≤ hitR (plus margin like 22), mark hit with damage = rules.damage*(1+bouncesAtHit*0.35) and travel time.
   - Score: `damage*2.0 + (enemy low hp bonus) - travelTime*12 - angleChangePenalty*...` plus small bonus for bounces (since damage already includes it). Non-hit candidates get score = -(minDistOverall)*0.02 (so we can pick best-effort).
   - Pick best, store `memory.sol` with kind & target & face & angle & score & stamp.
4. Each frame derive `aimAng` from sol (recompute angle to target's lead / mirror based on current positions); if sol invalid, clear.
5. Fire gate: `readyFire && |wrap(turretAngle - aimAng)| <= tol` where tol = clamp(0.5*hitR/..., ...) — need careful: to land a hit within hitR at distance d, angular error ≤ hitR/d. Using tol = 0.75*(hitR/d) gives margin. At d=200: 21/200=0.105 → tol=0.079. At d=400: 0.0525 → 0.039. Turret step 0.108 rad/frame — that's larger than tol at long range! So the turret can jump over the tolerance window and never satisfy it. Need tol ≥ turretPerFrame (0.108) or accept "crossing" condition: fire if aligned now OR if aligning would overshoot, i.e., `|diff| <= max(tol, turretPerFrame*0.6)`. Actually since we command `aimAngle` and engine rotates turret toward it at up to turretPerFrame, when |diff| < turretPerFrame the turret will land exactly on aimAngle next frame — so fire when |diff| <= max(tol, turretPerFrame + 0.01). That means we fire when turret is nearly aligned (within one frame of rotation). But if we fire this frame with turret off by 0.1 rad at 400px → 40px miss. Hmm. Better: fire when `|diff| <= tol` where tol ≥ ~0.11 to ensure catch; but then at long range the shot may be off. Actually engine behavior: we return aimAngle; engine presumably clamps turret rotation to turretTurnRate*dt and sets turretAngle = aimAngle if within reach. So next frame s.turretAngle == aimAng exactly → fire then. So fire with tol ~0.11 catches that frame. But we want to fire using actual `fa = s.turretAngle`; if we wait one more frame, turretAngle == aimAng exactly. So set tol = 0.06 and also allow `fire` when `|diff| < turretPerFrame*1.1` AND next frame... hmm, we can just check: if diff small enough that after this frame's rotation the turret will be within tol → then fire *next* frame. Since we get called every frame, simply require |diff| <= max(tol, 0.0) and trust that eventually a frame lands within. The turret converges monotonically; when diff drops below turretPerFrame, engine snaps to aimAngle → diff becomes 0 next frame. So there will always be a frame with diff≈0 (if solution held ≥2 frames). Thus tol=0.06 is fine as long as we hold solution long enough for turret convergence. The earlier bug was aimAngle jumping every frame so turret never converged. With holding + smooth re-derivation, convergence happens.

So: `fire = readyFire && |wrap(s.turretAngle - aimAng)| <= 0.07` (fixed-ish) and optionally verify first wall not in <10px. Actually also for the ric pattern, tolerance can be similar since we re-derive from mirror geometry. Let's use tol = clamp(0.6*hitR/max(60, distToTarget), 0.05, 0.12), min 0.05.

Also let's add: if sol kind is 'bank' or 'sweep', the traced path may be sensitive to angle; use tol 0.05. Fine.

**Additional fire opportunity**: with rapid pickup, cdEff = 0.41s. Good.

**Movement / survival**: Let's keep the potential field but improve:
- Stronger threat dodge weight scaling with `b.damage/(rules.damage)` and imminence: `w = (1 - tc/1.0)`, `sc += 420*w*damageFactor*(ux*dx+uy*dy)`. Also add "don't move into path" penalty.
- Keep inertia 100 but increase threat dominance: notes said inertia 100 needed against 12 enemies' avoidance terms; but threats must override. With 4 incoming bullets each contributing 420 vs inertia 100, dodge dominates. OK.
- Zone: keep `safeR = zr - 55` logic (zoneDamageTaken=0). But note: with shrinking from frame 1 at 10px/s and center at (560,360), staying near center is good; pull toward center when `dZone > zr-45`.
- Wall repulsion: keep.
- Pickups: increase val: shield 160 when none, heal 130 + (maxHp-hp)*1.4 when hp<0.8*maxHp, rapid 60. And multiply cos by val*(1 - dp/600) with no threat discount (maybe 0.7 when threats). Also require inside zone and clear ray. With inertia 100, a pickup at dp=200 gives ~160*0.67=107 — comparable, good. Let's make it 200 for shield when hp low.
- Enemy spacing: prefer distance 150-350; penalize <110.
- Also add "don't be the closest to many enemies": prefer areas with fewer enemies nearby (avoid focus fire). Could add a term: for each enemy within 350, small penalty scaled by their turret aiming at me. Keep simple.

Also **stuck handling**: keep existing (stuckUntil, reverse). stuckRatio 0.43% is fine.

**Rules version recalc**: on change, reset derived constants, clear paths. Keep that.

**Say**: only when kill; plus maybe first-frame taunt. Keep max 24 chars. The speech is "赛后发言" in the response text, not the bot's say necessarily. But the bot can include `say` optionally. I'll include a kill line.

Now let's think about what to write in the retrospective (复盘与思考). Must "挑一件真影响输赢的事" — pick ONE thing that really affected win/loss, with numbers from the battle report. The most striking: **44 fatal snapshots all fire:false / 18 shots over 31.2s survival with 1 hit; meanwhile taking 400 damage**. The aimAngle thrashing: e.g., match 4 from tick 105→246 aimAngle swung -1.79 → 2.99 → 2.05 while turret never converged; astra hit 7 times in 2.35s. Or "上回猜错就认": last round's note predicted locking + dynamic tolerance would fix firing; result was 18 shots, 5.56% hit rate, 0 kills — the fix didn't work because the target scoring still flips (clear +130 vs lock +30) and ricochet caching toggles aim between direct and mirror, so turret never settles. Admit the guess was wrong.

Also note: last round's notes said "下轮看数：每局发弹数、致命帧开火比例、拾取数、stuckRatio、圈伤". Now we can report: 发弹 18 (1 hit), 致命帧开火比例 0/44, 拾取 1 (shield), stuckRatio 0.43%, 圈伤 0. And verify next round by the same numbers.

Also mention mode change: ricochet with 3 bounces and +35%/bounce → 3-bounce bullet does 28.7 damage; so bank shots become the main damage source, and the fix must include multi-bounce tracing instead of single mirror. Also zone shrinks to 55px → 28.9s close-quarters fight. Steel walls near center matter.

**战术笔记**: Need to update with new facts: last round's diagnosis, the ricochet mode specifics, what the new bot does, and what numbers to check next round. Should be "全文" (full text) since updating. Keep concise but complete. Include:
- 严容差 + 跳动 aimAngle 的修正没生效: 目标评分 clear+130 vs lock+30 仍翻烧饼，ric 缓存 14 帧又在直射/镜像间切；致命帧 44/44 fire:false。新方案: 解身份锁定（目标+反弹面），角度每帧按当前位置重算，火门 |turretAngle-aim|<=0.05~0.12 且解至少持 2 帧。
- ricochet: bounces=3, 每次+35%, 3 反弹 = 28.7 伤; 全图视野; 单帧 16ms, 上轮 avg 0.33ms 有富余 → 每 6 帧跑一次多反弹弹道模拟（step 8px, ≤1500px, ≤3 反弹），按 21px 命中半径 + 敌人提前量打分，选最优解并缓存。
- 钢墙/边界反弹，砖墙吸收（3 发拆一格）；补刷只在圈内；圈 61.1s 缩到 55px，约 28.9s 贴脸。
- 圈处理 safeR=zr-55 保持（上轮圈伤 0）；区中心 (560,360)。
- 躲弹按 b.damage 加权（3 反弹弹 28.7），紧急躲弹要压过 100 惯性；贴墙排斥保留；道具权重提高（上轮 1 盾 0 血包，吃满 400 伤）。
- 下轮看数: 每局发弹数/命中率、致命帧开火比例、拾取数、stuckRatio、圈伤、ricochetHits/ricochetDamage、avgMs/timeouts。
- 对手: astra 4 连胜; helium 3 胜 11 杀 24% 命中 9 拾取; 大家都借钢墙, 别在钢墙夹角久留。

**赛后发言**: one or two sentences, ≤24 chars per say. Something like "四局一发没还手，这轮把炮打响。" (16 chars). Must avoid name-calling? Rules allow pointing names. Could mention astra: "Astra 满血四连胜，这轮借墙算账". Let's keep ≤24 chars: "四局18发1中，先把炮打响再算账" — count: 四局18发1中，先把炮打响再算账 = 18 chars-ish. Fine. Or two short sentences. Let's do one line: "18发1中，这轮借墙把炮打响" (14 chars). Good. Actually "赛后发言" is text to休息室, and "车载无线电 say 会飘在炮塔上，每次最多 24 字" — so each say ≤24 chars. I'll give one line under 24 chars.

Now, the main work: writing the complete controller. Let me be careful about correctness and performance.

Let me write the code step by step.

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1/60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize, grid = arena.grid;
  const T = arena.tiles || {empty:0,steel:1,brick:2,mud:3,boost:4};
  const mx = s.x, my = s.y;
  const clamp = (v,a,b) => v<a?a:(v>b?b:v);
  const wrap = a => { a %= TAU; if (a>PI) a-=TAU; if (a<-PI) a+=TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1,y2-y1);
  const tileAt = (x,y) => {
    if (x<0||y<0||x>=arena.width||y>=arena.height) return T.steel;
    return grid[(y/ts)|0][(x/ts)|0];
  };
  const blocks = t => t===T.steel || t===T.brick;
  const absorb = t => t===T.brick;

  // ---- 规则版本变化时重算 ----
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.heading = Math.atan2(360-my, 560-mx);
    memory.sol = null;
    memory.solStamp = -999;
    memory.steelFaces = [];   // 暴露的钢墙面
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      bonus: (state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0,
      turnPerFrame: (C.chassisTurnRate||3.8)*dt,
      turretPerFrame: (C.turretTurnRate||6.5)*dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 10,
      muzzle: (C.tankRadius||18)+(C.muzzleInset||1),
      hitR: (C.tankRadius||18)+(C.bulletRadius||3),
      step: C.bulletStep || 4,
      lifeSec: C.bulletLifeSec || 5,
      tankSpeed: rules.tankSpeed
    };
    // 暴露钢墙面：相邻格为非钢且非砖时，该面可反弹
    for (let r=0;r<arena.rows;r++) for (let c=0;c<arena.cols;c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0=c*ts, y0=r*ts, x1=x0+ts, y1=y0+ts;
      const adj = (cc,rr) => (cc<0||rr<0||cc>=arena.cols||rr>=arena.rows) ? T.steel : grid[rr][cc];
      if (adj(c,r-1)!==T.steel && adj(c,r-1)!==T.brick) memory.steelFaces.push({hor:true,v:y0,a:x0,b:x1,nx:0,ny:-1,c:c,r:r});
      ... etc
    }
  }
```
Wait: boundary also reflects; steel faces adjacent to another steel are internal (bullets can't reach them), so only exposed faces matter. Also faces adjacent to brick: brick absorbs, bullet can't reach that face through brick, but if bullet travels along the brick boundary... complicated; skip brick-adjacent faces (treat as not exposed). Actually if adjacent tile is brick, a bullet traveling toward the steel would be absorbed by brick first, so that face is unreachable → skip. Good.

Note: arena boundary reflection: for x=0 or x=width, y=0 or y=height. Our trace handles "outside arena" as steel → boundary reflection.

```
  const D = memory.der;
  const enemies = (state.enemies||[]).filter(e => e.hp > 0);
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {};
  const Zn = {x: zone.x!==undefined?zone.x:560, y: zone.y!==undefined?zone.y:360,
              radius: zone.radius>0?zone.radius:665.7-D.zoneRate*tick*dt};
  const zr = Zn.radius;
  const safeR = Math.max(40, zr-55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const rapidOn = (s.rapid||0)>0;
  const cdEff = D.cd*(rapidOn?(C.rapidCooldownScale||0.5):1);
  const recoilNow = (s.recoil||0)>0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick-memory.lastFireTick)*dt >= cdEff-0.03;
```

Lead function:
```
  function lead(e, tExtra) {
    const vx=clamp(e.vx||0,-D.tankSpeed,D.tankSpeed), vy=clamp(e.vy||0,-D.tankSpeed,D.tankSpeed);
    let px=e.x, py=e.y, t=0;
    for (let k=0;k<5;k++) { t=dist(mx,my,px,py)/D.bs + (tExtra||0); px=e.x+vx*t; py=e.y+vy*t; }
    return {x:px,y:py,t:t};
  }
```
Hmm tExtra not needed.

Trace function — evaluate a candidate angle, return best hit info:
```
  function trace(ang, targets) {
    const ux0=Math.cos(ang), uy0=Math.sin(ang);
    let x=mx+ux0*D.muzzle, y=my+uy0*D.muzzle;
    let ux=ux0, uy=uy0, b=0;
    const step=8, maxLen=Math.min(D.bs*D.lifeSec, 1500);
    let best=null, closest=1e9;
    const timePerStep = step/D.bs;
    for (let d=step; d<=maxLen; d+=step) {
      const nx=x+ux*step, ny=y+uy*step;
      const t=d/D.bs;
      // 边界反弹
      if (nx<2||ny<2||nx>=arena.width-2||ny>=arena.height-2) {
        // clamp & reflect
        let cx=clamp(nx,2,arena.width-2), cy=clamp(ny,2,arena.height-2);
        let rvx=ux, rvy=uy;
        if (nx<2||nx>=arena.width-2) rvx=-ux;
        if (ny<2||ny>=arena.height-2) rvy=-uy;
        if (++b > D.maxB) break;
        ux=rvx; uy=rvy; x=cx; y=cy;
        // 记录弹点在 cx,cy
      } else {
        const t2=tileAt(nx,ny);
        if (t2===T.brick) { break; }
        if (t2===T.steel) {
          let rvx=ux, rvy=uy;
          if (tileAt(nx,y)===T.steel) rvx=-ux;
          if (tileAt(x,ny)===T.steel) rvy=-uy;
          if (rvx===ux && rvy===uy) { /* corner fallback */ if (Math.abs(ux)>Math.abs(uy)) rvx=-ux; else rvy=-uy; }
          if (++b > D.maxB) break;
          ux=rvx; uy=rvy;  // 停留在 x,y (前一非钢位置)，下一步沿反射方向前进
          // 弹点在 x,y 附近
        } else {
          x=nx; y=ny;
        }
      }
      // 命中检查（用弹点）
      for (const tg of targets) {
        const px=tg.e.x+tg.vx*t, py=tg.e.y+tg.vy*t;
        const dd=Math.hypot(px-x, py-y);
        if (dd<closest) closest=dd;
        if (dd<=D.hitR+2 && (!best || tg.prio>best.prio)) {
          best={e:tg.e, ang:ang, bounces:b, dist:d, t:t, prio:tg.prio, dd:dd};
        }
      }
      if (b>D.maxB) break;
    }
    return {best:best, closest:closest, bounces:b};
  }
```
Wait, there's an issue: when hitting steel we keep x,y at previous point and change direction; next iteration computes nx=x+ux*step (new direction). Good. But we do the enemy hit check with (x,y) = old point — that's fine, slight duplication. Also `d` increments by step each loop regardless (approximates path length traveled; reflections don't add length — actually path length = sum of steps taken = d since each loop is one step of length `step`; correct).

`tg.prio`: higher for low hp enemies, closer ones. Let's define targets list with prio = (100 - e.hp)*0.5 + (300 - dist(mx,my,e.x,e.y))*0.1 or so.

Score for a candidate:
```
  function scoreOf(res, ang, prevAng) {
    if (!res.best) return -res.closest*0.05 - 40; // 未命中，取最近距离
    const h = res.best;
    const dmg = D.dmg*(1 + h.bounces*D.bonus);
    return 100 + dmg*3.2 + (100-h.e.hp)*0.35 - h.t*14 - Math.abs(wrap(ang-(s.turretAngle||0)))*8;
  }
```
Include angle-change cost to favor solutions turret can reach quickly.

Candidate angles:
```
  function candidates() {
    const out=[];
    const targets = enemies.map(e=>{
      const L=lead(e);
      return {e:e, x:L.x, y:L.y, vx:clamp(e.vx||0,-D.tankSpeed,D.tankSpeed), vy:clamp(e.vy||0,-D.tankSpeed,D.tankSpeed), prio:(100-e.hp)*0.4+ (300-dist(mx,my,e.x,e.y))*0.1};
    });
    // 直射 + 微偏移
    for (const tg of targets) {
      const a=Math.atan2(tg.y-my, tg.x-mx);
      out.push(a);
      out.push(a-0.045); out.push(a+0.045);
      out.push(a-0.10); out.push(a+0.10);
    }
    // 镜像一反弹（钢墙暴露面）
    for (const f of memory.steelFaces) {
      if (Math.abs((f.hor? ((f.a+f.b)/2):f.v) - mx) > 520) ... // skip far
      for (const tg of targets) {
        let ix, iy;
        if (f.hor) { ix=tg.x; iy=2*f.v-tg.y; } else { ix=2*f.v-tg.x; iy=tg.y; }
        const a=Math.atan2(iy-my, ix-mx);
        // 只保留朝向钢墙面的
        const ux=Math.cos(a), uy=Math.sin(a);
        const fx=(f.hor? (f.a+f.b)/2 : f.v), fy=(f.hor? f.v : (f.a+f.b)/2);
        if (Math.abs(ux*(f.hor?0:f.nx)+uy*(f.hor?f.ny:0))<0.15) continue;
        out.push(a);
      }
    }
    // 粗扫
    for (let k=0;k<40;k++) out.push(-PI + k*TAU/40);
    return {angles:out, targets:targets};
  }
```
This could be large: 12*5=60 + faces (say 100 faces × 12 = 1200) + 40 = 1300 candidates. Too many at 175 steps × 12 targets → 2.7M checks — too slow. Need to limit faces: only steel faces within ~450px of my position and within 450px of target midpoint, and take at most ~40 faces. Also limit targets to nearest 5 for mirror computation. Let's cap total candidates at ~140.

Better: precompute face candidates sorted by "usefulness" (distance from me + distance from nearest enemy midpoint) and take top 24 faces; for each face, mirror the top 4 enemy leads → 96 candidates, plus direct 5×5=25, plus sweep 36 → ~157. Each trace 175 steps × 5 targets = 875 checks → 137k total. OK ~2-4ms.

Actually let me restructure: evaluate candidates with `targets` = all enemies filtered to distance ≤ 700 (max 12), but to save compute use top 6 by prio. Since hits matter most on close/low-hp enemies, fine. Let's use all enemies but with early skip: inside trace, check `if (Math.abs(px-x)>D.hitR+2+... )` continue — cheap bbox rejection. Use squared distances and axis checks to reduce cost:
```
const dx=px-x; if (dx>24||dx<-24) continue;
const dy=py-y; if (dy>24||dy<-24) continue;
if (dx*dx+dy*dy <= (D.hitR+2)**2) ...
```
That's cheap. Also track `closest` only loosely (skip). Let's just track best hit and a fallback "min distance" computed with bbox filter of 60px — optional. Actually fallback for best-effort firing: use `-minDist*0.05`. We can compute minDist only when `dx,dy < 80`. Fine.

Let me also dedupe angles (round to 0.01 rad) to avoid duplicates. Use a Set of rounded strings.

Now solution representation & angle derivation each frame:
```
  // 每 RECALC 帧重算最优解
  const RECALC = 6;
  if (!memory.sol || tick - memory.solStamp >= RECALC) {
    const cand = candidates();
    let bestAng=0, bestScore=-1e9, bestHit=null;
    for (const a of cand.angles) {
      const res = trace(a, cand.targets);
      const sc = scoreOf(res, a);
      if (sc > bestScore) { bestScore=sc; bestAng=a; bestHit=res.best; }
    }
    memory.sol = {ang:bestAng, score:bestScore, hit:!!bestHit, targetId:bestHit?bestHit.e.id:null,
                  born:tick, stamp:tick};
    memory.solStamp = tick;
    memory.targets = cand.targets; // for angle derivation
  }
```
Angle derivation each frame: if sol.hit and target alive, recompute angle toward that target's current lead (direct) or keep sol.ang and adjust by target motion? For bank shots, recomputing via mirror is complex (we don't store which face). Simpler: store `faceIdx` for bank solutions so we can recompute mirror each frame. Let's extend trace result to include the candidate's source: kind 'direct'/'mirror'/'sweep', face, targetId. Let me define candidates as objects {ang, kind, face, tg} rather than raw angles. Then derivation recomputes:
- kind 'direct': ang = atan2(lead(tg.e) - me)
- kind 'mirror': compute mirror of lead(tg.e) across face f → ang
- kind 'sweep': keep stored ang (fixed world angle; fine for spraying).

For continuity/hysteresis: keep `memory.sol` but update its `ang` each frame via derivation. Re-evaluate candidate set every 6 frames and switch only if new score > sol.score + 35 (hysteresis), or sol.hit is stale (target dead), or sol older than ~36 frames. Actually if we keep sol beyond 6 frames, we should recompute its score to compare fairly. Let's do: every 6 frames, compute best new candidate; compute current solution's score by tracing its current derived angle; switch if new > cur + 30. Good.

That's 1 extra trace per recalc — negligible.

Fire gate:
```
  let aimAng = derive(memory.sol);  // returns ang or null
  if (aimAng===null) { memory.sol=null; aimAng = s.turretAngle||0; }
  const tol = clamp(0.65*D.hitR/Math.max(60, distToTargetOr300), 0.05, 0.12);
  let fire=false;
  if (readyFire && Math.abs(wrap((s.turretAngle||0)-aimAng)) <= tol) {
    // 复核：沿实际炮塔角的首段射线
    const fa=s.turretAngle||0;
    const fx=Math.cos(fa), fy=Math.sin(fa);
    const hit = castSimple(mx+fx*D.muzzle, my+fy*D.muzzle, mx+fx*60, my+fy*60);
    if (!hit /* 60px 内无阻挡 */ || hit.tile===T.steel) fire=true;
  }
  if (fire) { memory.lastFireTick=tick; memory.sol=null; } // 打完重新选解
```
Hmm clearing sol right after firing: next frame `!memory.sol` triggers full recalc — that's fine (every shot ~49 frames). But aimAng may jump; turret then converges to new solution. Since fire requires alignment, after firing turret is at the old angle; new solution might be far. To avoid wild swings, add a small switch penalty based on angle difference from current turret (already in scoreOf: `-|wrap(ang-turretAngle)|*8`). At 3 rad difference → -24 vs base 100+45=145. Good enough.

Actually careful: don't clear sol on fire if we want sustained tracking of same target. Better: keep sol but set `memory.sol.firedTick=tick`, and allow it to persist (don't force recalc). Since recalc happens every 6 frames anyway, keeping sol is fine and gives stability. Let's just not clear sol on fire; recalc with hysteresis handles switching. Good.

`castSimple` — check first 60px along actual turret angle for brick (absorb) or steel immediate at muzzle (would bounce anyway in ricochet mode, harmless). Actually with bounces=3, shooting into a steel wall right in front is a legit bank shot. So no need to veto. But a bullet that starts inside a wall? muzzleInset 1 + tankRadius 18 → 19px from center; tank radius 18, so bullet spawns just outside tank; if tank hugging steel wall, bullet could spawn inside steel — engine probably handles. Not our concern.

So fire gate can be simply `readyFire && |wrap(turretAngle - aimAng)| <= tol` — no extra cast needed. Simpler and fixes "never fires". But we should avoid firing when no solution hit and turret happens to align with an arbitrary sweep angle — that's fine, spraying is OK in ricochet mode. Actually to maximize damage we prefer hit solutions, but firing on non-hit solution is better than idle. So yes: always fire when aligned.

Wait, but there's a subtlety: `aimAng` is fed to engine as turret target. If we hold a derived angle and turret converges, we fire; then cooldown 0.82s (49 frames); during that time turret stays on aimAng (derived each frame, tracking target). When cooldown ends, turret is aligned → fire immediately. Great: ~110 shots/game if alive.

**Movement field** — let me write it with improvements:

```
  // 威胁：按伤害与紧迫度加权，横移方向 = 最近接近矢量的法向
  const threats=[];
  for (const b of bullets) {
    if (b.owner===s.id) continue;
    const vx=b.vx, vy=b.vy, v2=vx*vx+vy*vy;
    if (v2<1) continue;
    const rx=b.x-mx, ry=b.y-my;
    const tc=-(rx*vx+ry*vy)/v2;
    if (tc<0 || tc>Math.min(b.life||5,0.9)) continue;
    const cx=rx+vx*tc, cy=ry+vy*tc;
    const cd=Math.hypot(cx,cy);
    if (cd>D.hitR+30) continue;
    let dx,dy;
    if (cd>1e-3){dx=cx/cd; dy=cy/cd;} else {const nv=Math.sqrt(v2); dx=-vy/nv; dy=vx/nv;}
    const dmgScale=(b.damage||D.dmg)/D.dmg;
    threats.push({b:b,dx:dx,dy:dy,w:(1-tc/0.9)*clamp(dmgScale,0.8,2.4)});
  }
```
Note: for a bouncing bullet heading toward me, tc computed from current velocity; after a bounce before reaching me, prediction is wrong, but acceptable.

Field:
```
  const probe=60, H=24;
  const zoneAng=Math.atan2(Zn.y-my,Zn.x-mx);
  let bestH=memory.heading, bsScore=-Infinity;
  for (let k=0;k<H;k++){
    const h=-PI+k*TAU/H, ux=Math.cos(h), uy=Math.sin(h);
    const px=mx+ux*probe, py=my+uy*probe;
    let sc=0;
    const dz=dist(px,py,Zn.x,Zn.y);
    if (dz>safeR) sc-=(dz-safeR)*(dZone>zr?2.6:1.3);
    if (dZone>zr-45) sc+=130*Math.cos(wrap(h-zoneAng));
    // 贴墙排斥 + 探路
    let wall=0;
    for (let j=1;j<=4;j++) if (blocks(tileAt(mx+ux*j*15,my+uy*j*15))) { wall+=(j<=2?700:260); break; }
    const sx=-uy, sy=ux;
    for (const sg of [-1,1]) if (blocks(tileAt(mx+ux*30+sx*sg*20,my+uy*30+sy*sg*20))) wall+=90;
    sc-=wall;
    for (const off of WALL_OFF) if (blocks(tileAt(px+off[0],py+off[1]))) sc-=55;
    const tp=tileAt(px,py);
    if (tp===T.mud) sc-=35; else if (tp===T.boost) sc+=25;
    for (const th of threats) {
      sc += 430*th.w*(ux*th.dx+uy*th.dy);
      if (dist(px,py,th.b.x+th.b.vx*0.25, th.b.y+th.b.vy*0.25)<55) sc-=110*th.w;
    }
    // 敌人：别贴脸，也别扎堆
    let dmin=1e9, near=0;
    for (const e of enemies){
      const de=dist(px,py,e.x,e.y);
      if (de<dmin) dmin=de;
      if (de<110) sc-=(110-de)*1.2;
      if (de<330) near++;
      const am=Math.atan2(my-e.y,mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am))<0.3 && dist(mx,my,e.x,e.y)<460)
        sc += 30*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    if (near>=4) sc-=near*8;
    if (dmin>140&&dmin<320) sc+=25;
    // 道具
    for (const p of pickups){
      const dp=dist(mx,my,p.x,p.y);
      let val=0;
      if (p.type==='heal') val = s.hp<s.maxHp*0.8 ? 150+(s.maxHp-s.hp)*1.2 : 20;
      else if (p.type==='shield') val = (s.shield||0)<1 ? 190 : 12;
      else if (p.type==='rapid') val = rapidOn ? 10 : 70;
      if (val<=0||dp>450) continue;
      if (dist(p.x,p.y,Zn.x,Zn.y)>zr-25) continue;
      const path=cast(mx,my,p.x,p.y,8);
      if (!path.clear && path.len<dp-40) continue;
      const pa=Math.atan2(p.y-my,p.x-mx);
      sc += val*(threats.length?0.75:1)*Math.cos(wrap(h-pa))*(1-dp/600);
    }
    if (hill && hill.active) { ... }
    sc += 100*Math.cos(wrap(h-memory.heading));
    if (sc>bsScore){bsScore=sc; bestH=h;}
  }
  memory.heading=bestH;
```
`cast` helper (line-of-sight with first blocker info) — reuse from old code.

Stuck handling & move/turn: keep.

Say: kill-based.

Let me now double-check the trace's boundary handling. I set `nx<2||...` as boundary. Actually arena.width=1120; bullets reflect at x=0 and x=1120 presumably (bulletRadius 3 might matter, center can't go below 3?). Use threshold 3 (bulletRadius). Let's use 3. On boundary reflection, position clamps to 3 or width-3. Good.

But careful: `tileAt` returns T.steel when outside arena, so if we let nx go outside, tileAt gives steel → treated as steel reflection with `tileAt(nx,y)===T.steel` checks; messy. So handle boundary explicitly first. Good.

When hitting steel, I keep x,y at previous position (which is a valid empty tile) and reflect. But note the previous position was computed as `x=nx; y=ny;` from last non-steel step. Yes.

Corner case: if both `tileAt(nx,y)` and `tileAt(x,ny)` are steel (diagonal corner entry), we reflect both components → bullet goes back the way it came. Reasonable.

Edge case: `if (rvx===ux && rvy===uy)` fallback: choose axis by larger |component|. But careful if both reflect we set rvx=-ux and rvy=-uy. Fine.

Also need to handle: bullet enters steel tile diagonally such that `tileAt(nx,y)` is steel but actually that steel is a *different* cell than (nx,ny)... For axis determination, checking whether the horizontally-adjacent cell at same row is steel: if entering from the left (moving +x), `tileAt(nx,y)` is the new cell itself (steel) → reflect vx. If entering from above (moving +y), `tileAt(x,ny)` is new cell → reflect vy, while `tileAt(nx,y)` = old column, new row = tile at (x column, ny row) which is empty → so vx stays. Good. My check `tileAt(nx,y)===T.steel` — note y is the old y, nx is new x. For vertical entry, nx==x, so tileAt(nx,y) = old position tile = empty → vx unchanged. Correct.

One more: after reflection we don't advance position this step, but we still count `d` (path length) as one step. Slight underestimate of path by step per bounce; negligible (3 bounces max = 24px).

Damage at hit: `D.dmg*(1+h.bounces*D.bonus)` where h.bounces is bounces already occurred before reaching that point. Correct per spec: "伤害 = 基础伤害 × (1 + 已反弹次数 × 0.35)".

Now the `lead` for candidate direct angles: target predicted position at bullet travel time. In trace, we check enemy position at time t using actual velocity — so we don't need lead for candidate angles to be exact; the ±0.045/±0.1 offsets and coarse sweep cover error. But direct angles based on lead help. Good.

Let me also consider: enemies' velocity `vx,vy` may reflect their current chassis direction; they can turn, so long-flight predictions degrade. Prefer shorter paths: score `-h.t*14` (at t=1s → -14). Fine.

**Performance check**: candidates ~ up to:
- direct: enemies ≤ 12 × 5 = 60
- mirror: faces limited to 24 × targets limited to 4 = 96
- sweep: 36
Total ~192, deduped maybe ~160. Each trace: maxLen=1500, step=8 → 187 steps; each step loops over targets (≤ 12) with cheap bbox rejection → ~2244 ops per trace; 160 traces → 359k iterations. Each iteration ~ a few arithmetic ops. Should be ~2-5ms. Plus potential field ~24×12 enemies etc. total under 16ms likely. To be safe, set maxLen = 1200 (150 steps) and RECALC=6. Also cache `targets` array once per recalc. Let's cap candidates to 140 by slicing after sorting by rough priority (direct first, then mirror, then sweep). Actually simpler: limit mirror faces to 18 and targets to 3, sweep 32 → 54+25+32 = 111. Good.

Let me reconsider the "modes": ricochet mode with `modeConfig.ricochetDamageBonus=0.35`, `rules.bounces=3`. Good, D.bonus from modeConfig. Also `constants` includes modeConfig fields (per spec: "constants 含固定物理常量（如 maxPickups=6）和 modeConfig 全部字段"), so also could read C.ricochetDamageBonus. Use modeConfig first, fallback constants.

Also `state.rulesVersion` check — done.

Let's make sure `derive` handles sol.targetId lookups:
```
  function findTarget(id){ if(id===null||id===undefined) return null; for(const e of enemies) if(e.id===id) return e; return null; }
  function derive(sol){
    if(!sol) return null;
    if(sol.kind==='sweep') return sol.ang;
    const e=findTarget(sol.targetId);
    if(!e) return null;
    const L=lead(e);
    if(sol.kind==='direct') return Math.atan2(L.y-my,L.x-mx);
    if(sol.kind==='mirror' && sol.face){
      const f=sol.face;
      const ix=f.hor?L.x:2*f.v-L.x, iy=f.hor?2*f.v-L.y:L.y;
      return Math.atan2(iy-my,ix-mx);
    }
    return sol.ang;
  }
```
Note `sol.face` stored as object — memory persists within a match, fine (plain JS object). But memory may be serialized? It says "memory 每辆车独享，每局重置" — likely plain object in memory, no serialization. Storing plain objects is fine (previous bot stored `memory.ricKey` as object with `ang`, `key`). OK.

Hysteresis recalc:
```
  if (!memory.sol || tick-memory.solStamp>=RECALC) {
    memory.solStamp=tick;
    const cand=buildCandidates();
    let best=null, bestScore=-1e9;
    for (const cd of cand){
      const res=trace(cd.ang, cand.targets);
      let sc=res.best ? (110 + D.dmg*(1+res.best.bounces*D.bonus)*3.2 + (100-res.best.e.hp)*0.3 - res.best.t*14 - Math.abs(wrap(cd.ang-(s.turretAngle||0)))*9) : (-45 - res.closest*0.05 - Math.abs(wrap(cd.ang-(s.turretAngle||0)))*6);
      if (sc>bestScore){bestScore=sc; best={kind:cd.kind, face:cd.face, targetId:res.best?res.best.e.id:null, ang:deriveRaw(cd), score:sc, born:tick};}
    }
    // 当前解重评分
    let curScore=-1e9;
    if (memory.sol){
      const ca=derive(memory.sol);
      if (ca!==null){ const r=trace(ca,cand.targets); curScore = r.best ? (110+D.dmg*(1+r.best.bounces*D.bonus)*3.2+(100-r.best.e.hp)*0.3-r.best.t*14-Math.abs(wrap(ca-(s.turretAngle||0)))*9) : (-45-r.closest*0.05-Math.abs(wrap(ca-(s.turretAngle||0)))*6); }
    }
    if (!memory.sol || bestScore>curScore+30 || curScore===-1e9 || tick-memory.sol.born>48) {
      memory.sol=best; memory.sol.born=tick;
    }
  }
```
`deriveRaw(cd)` returns candidate angle (already cd.ang). But for 'direct'/'mirror' candidates, we want to store a derived-from-current-state angle; cd.ang is fine at recalc time. Then derive() recomputes each frame. OK.

Note `born` reset on switch; force refresh after 48 frames (0.8s) to avoid stale target.

Also `res.closest` — I need to compute it in trace. Let's track `closest` with bbox 90:
```
const dx=px-x; if (dx<-90||dx>90) continue;
const dy=py-y; if (dy<-90||dy>90) continue;
const dd=dx*dx+dy*dy;
if (dd<closest2) closest2=dd;
if (dd<=hr2 && ...) best=...
```
then `closest=Math.sqrt(closest2)`.

Note: `best` should prefer higher prio and higher damage; let's store the *first* hit along path (earliest t) since bullet stops at first enemy hit. Currently I overwrite `best` if `tg.prio>best.prio` — that could pick a later hit over earlier one. Better: record the earliest hit along path (since bullet would have hit the first enemy encountered), i.e., set best only if none yet. But multiple enemies at same step: choose higher prio. Let's do:
```
let stepBest=null; for targets ... if hit && (!stepBest || tg.prio>stepBest.prio) stepBest={...};
if (stepBest && !best) best=stepBest;
```
Actually simpler: `if (dd<=hr2 && !best) best={...}` — picks first hit in iteration order; order enemies by prio descending so preferred enemy wins ties at same step. Let's sort targets by prio desc. Fine.

Also we should stop tracing once we found a hit? Not necessary, but we can `return` early to save time — but then `closest` etc irrelevant. Yes! Return immediately on first hit:
```
if (stepBest) return {best:stepBest, closest:0, bounces:b};
```
This greatly speeds up candidates that hit early. Good.

Now `buildCandidates()`:
```
  function buildCandidates(){
    const tg = [];
    for (const e of enemies) {
      const de=dist(mx,my,e.x,e.y);
      if (de>760) continue;
      const L=lead(e);
      tg.push({e:e, x:L.x, y:L.y, vx:clamp(e.vx||0,-D.tankSpeed,D.tankSpeed), vy:clamp(e.vy||0,-D.tankSpeed,D.tankSpeed), prio:(100-e.hp)*0.4+(320-de)*0.1});
    }
    tg.sort((a,b)=>b.prio-a.prio);
    const out=[];
    const seen=new Set();
    const push=(ang,kind,face,targetId)=>{
      let a=wrap(ang);
      const key=a.toFixed(3)+'|'+(face?face.key:'');
      if (seen.has(key)) return;
      seen.add(key); out.push({ang:a,kind:kind,face:face,targetId:targetId});
    };
    // 直射（含微偏移）
    for (const t of tg.slice(0,6)){
      const a=Math.atan2(t.y-my,t.x-mx);
      push(a,'direct',null,t.e.id);
      for (const off of [-0.04,0.04,-0.09,0.09]) push(a+off,'sweep',null,null);
    }
    // 镜像一反弹：选离我和离目标中点近的暴露钢墙面
    const faces=memory.steelFaces;
    const scored=[];
    for (const f of faces){
      const fx=f.hor?(f.a+f.b)/2:f.v, fy=f.hor?f.v:(f.a+f.b)/2;
      const dm=dist(mx,my,fx,fy);
      if (dm>480) continue;
      let bestT=1e9;
      for (const t of tg.slice(0,5)) bestT=Math.min(bestT,dist(t.x,t.y,fx,fy));
      if (bestT>480) continue;
      scored.push([dm+bestT*0.6,f]);
    }
    scored.sort((a,b)=>a[0]-b[0]);
    const fl=scored.slice(0,18);
    for (const [,f] of fl) for (const t of tg.slice(0,3)){
      const ix=f.hor?t.x:2*f.v-t.x, iy=f.hor?2*f.v-t.y:t.y;
      const a=Math.atan2(iy-my,ix-mx);
      const ux=Math.cos(a), uy=Math.sin(a);
      const toward = f.hor ? (uy*f.ny) : (ux*f.nx);
      if (toward<0.2) continue;   // 必须朝墙面打
      push(a,'mirror',f,t.e.id);
    }
    // 粗扫：偏重中心方向附近
    for (let k=0;k<32;k++) push(-PI+k*TAU/32,'sweep',null,null);
    return {angles:out, targets:tg};
  }
```
Wait `toward = f.hor ? uy*f.ny : ux*f.nx` — for a horizontal face with ny=-1 (top face), the bullet must travel downward (uy>0) to hit it from above. uy*ny = uy*(-1) = -uy <0 when uy>0. So my condition `toward<0.2` would reject correct ones. Let's think: to hit a face from outside, the bullet direction should be *opposite* to the outward normal. Outward normal f.nx,f.ny points away from steel into empty. Bullet traveling toward the face has direction dot (f.nx,f.ny) < 0. So condition should be `dot = ux*f.nx + uy*f.ny; if (dot > -0.2) continue;`. For top face ny=-1, uy>0 → dot=-uy<0 ✓. Let's use generic: `const dot = ux*f.nx + uy*f.ny; if (dot > -0.15) continue;`.

Also for mirror candidates, the derived angle uses `L` recomputed; fine.

`memory.steelFaces` construction: exposure check adjacent tile not steel/brick:
```
const adj=(cc,rr)=> (cc<0||rr<0||cc>=arena.cols||rr>=arena.rows) ? T.steel : grid[rr][cc];
const ok=t=>t!==T.steel && t!==T.brick;  // 空/泥/加速带都可通行
if (ok(adj(c,r-1))) faces.push({hor:true,v:r*ts,a:c*ts,b:(c+1)*ts,nx:0,ny:-1,key:'h'+r+'t'+c});
if (ok(adj(c,r+1))) faces.push({hor:true,v:(r+1)*ts,a:c*ts,b:(c+1)*ts,nx:0,ny:1,key:'h'+r+'b'+c});
if (ok(adj(c-1,r))) faces.push({hor:false,v:c*ts,a:r*ts,b:(r+1)*ts,nx:-1,ny:0,key:'v'+c+'l'+r});
if (ok(adj(c+1,r))) faces.push({hor:false,v:(c+1)*ts,a:r*ts,b:(r+1)*ts,nx:1,ny:0,key:'v'+c+'r'+r});
```
Wait for `hor:false` faces, `a,b` are the y-range of the face, `v` is the x coordinate. In mirror code I used `f.a,f.b` only via `(f.a+f.b)/2` for fx when hor, fy when !hor — consistent: for vertical face, fy=(a+b)/2 = center y, fx=f.v. Good. And in the earlier ricochetAim I used `hit.col` etc — gone now.

Also to avoid huge faces list: maps have steel walls; #4 折射密室 likely many steel cells. Steel cells maybe 100-300 → faces up to ~600. Storing is fine (once per match). The per-recalc face scoring loops over all faces (600) × 5 targets = 3000 cheap ops — fine.

**Potential field `cast` helper**: from old code, returns {clear,len,x,y,tile,col,row}. Keep.

Let me also ensure `WALL_OFF` defined.

**Stuck detection**: keep.

**move/turn computation**: keep from old code.

Also note `turn` semantics: turn chassis toward `bestH`. Fine.

**Final structure**: Let's assemble the full code carefully, making sure no syntax errors and no undefined variables.

Let me write it out fully now.

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize, grid = arena.grid;
  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const WALL_OFF = [[26, 0], [-26, 0], [0, 26], [0, -26]];
  const tileAt = (x, y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y / ts) | 0][(x / ts) | 0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0, y0, x1, y1, step) {
    step = step || 6;
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 1e-6) return { clear: true, len: 0 };
    const ux = dx / len, uy = dy / len;
    for (let d = step; d <= len; d += step) {
      const px = x0 + ux * d, py = y0 + uy * d;
      const t = tileAt(px, py);
      if (blocks(t)) return { clear: false, len: d, x: px, y: py, tile: t };
    }
    return { clear: true, len: len };
  }

  // 规则版本变化：重算派生量、钢墙面索引，清掉过期解
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.sol = null;
    memory.solStamp = -999;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      bonus: mc.ricochetDamageBonus !== undefined ? mc.ricochetDamageBonus : (C.ricochetDamageBonus || 0),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed
    };
    memory.steelFaces = [];
    const adj = (c, r) => (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) ? T.steel : grid[r][c];
    const ok = t => t !== T.steel && t !== T.brick;
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.cols; c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0 = c * ts, y0 = r * ts;
      if (ok(adj(c, r - 1))) memory.steelFaces.push({ hor: true, v: y0, a: x0, b: x0 + ts, nx: 0, ny: -1, key: 'T' + c + '_' + r });
      if (ok(adj(c, r + 1))) memory.steelFaces.push({ hor: true, v: y0 + ts, a: x0, b: x0 + ts, nx: 0, ny: 1, key: 'B' + c + '_' + r });
      if (ok(adj(c - 1, r))) memory.steelFaces.push({ hor: false, v: x0, a: y0, b: y0 + ts, nx: -1, ny: 0, key: 'L' + c + '_' + r });
      if (ok(adj(c + 1, r))) memory.steelFaces.push({ hor: false, v: x0 + ts, a: y0, b: y0 + ts, nx: 1, ny: 0, key: 'R' + c + '_' + r });
    }
  }
  const D = memory.der;
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill;
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - D.zoneRate * tick * dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx, my, Zn.x, Zn.y);
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  function lead(e) {
    const vx = clamp(e.vx || 0, -D.tankSpeed, D.tankSpeed);
    const vy = clamp(e.vy || 0, -D.tankSpeed, D.tankSpeed);
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 5; k++) {
      t = dist(mx, my, px, py) / D.bs;
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
  }

  // 多反弹弹道模拟：钢墙/边界镜面反射，砖墙吸收
  function trace(ang, targets) {
    const u0x = Math.cos(ang), u0y = Math.sin(ang);
    let x = mx + u0x * D.muzzle, y = my + u0y * D.muzzle;
    let ux = u0x, uy = u0y, b = 0;
    const step = 8, maxLen = 1200, hr2 = (D.hitR + 2) * (D.hitR + 2);
    let closest2 = 1e9;
    for (let d = step; d <= maxLen; d += step) {
      const nx = x + ux * step, ny = y + uy * step;
      if (nx < 3 || ny < 3 || nx > arena.width - 3 || ny > arena.height - 3) {
        if (nx < 3 || nx > arena.width - 3) ux = -ux;
        if (ny < 3 || ny > arena.height - 3) uy = -uy;
        x = clamp(nx, 3, arena.width - 3); y = clamp(ny, 3, arena.height - 3);
        if (++b > D.maxB) break;
      } else {
        const t2 = tileAt(nx, ny);
        if (t2 === T.brick) break;
        if (t2 === T.steel) {
          let rvx = ux, rvy = uy;
          if (tileAt(nx, y) === T.steel) rvx = -ux;
          if (tileAt(x, ny) === T.steel) rvy = -uy;
          if (rvx === ux && rvy === uy) { if (Math.abs(ux) > Math.abs(uy)) rvx = -ux; else rvy = -uy; }
          ux = rvx; uy = rvy;
          if (++b > D.maxB) break;
        } else { x = nx; y = ny; }
      }
      const t = d / D.bs;
      let stepBest = null;
      for (const tg of targets) {
        const dxs = tg.e.x + tg.vx * t - x;
        if (dxs < -90 || dxs > 90) continue;
        const dys = tg.e.y + tg.vy * t - y;
        if (dys < -90 || dys > 90) continue;
        const dd = dxs * dxs + dys * dys;
        if (dd < closest2) closest2 = dd;
        if (dd <= hr2 && (!stepBest || tg.prio > stepBest.prio))
          stepBest = { e: tg.e, bounces: b, t: t, prio: tg.prio };
      }
      if (stepBest) return { best: stepBest, closest: 0 };
    }
    return { best: null, closest: Math.sqrt(closest2) };
  }

  function solutionScore(res, a) {
    const turnCost = Math.abs(wrap(a - (s.turretAngle || 0))) * 8;
    if (!res.best) return -45 - res.closest * 0.05 - turnCost;
    const h = res.best;
    return 110 + D.dmg * (1 + h.bounces * D.bonus) * 3.2 + (100 - h.e.hp) * 0.3 - h.t * 14 - turnCost;
  }

  function buildCandidates() {
    const tg = [];
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      if (de > 760) continue;
      tg.push({ e: e, vx: clamp(e.vx || 0, -D.tankSpeed, D.tankSpeed),
                vy: clamp(e.vy || 0, -D.tankSpeed, D.tankSpeed),
                prio: (100 - e.hp) * 0.4 + (320 - de) * 0.1 });
    }
    tg.sort((a, b) => b.prio - a.prio);
    const out = [], seen = new Set();
    const push = (ang, kind, face, targetId) => {
      const a = wrap(ang), key = a.toFixed(3) + '|' + (face ? face.key : '');
      if (seen.has(key)) return;
      seen.add(key); out.push({ ang: a, kind: kind, face: face, targetId: targetId });
    };
    for (const t of tg.slice(0, 6)) {
      const L = lead(t.e), a = Math.atan2(L.y - my, L.x - mx);
      push(a, 'direct', null, t.e.id);
      for (const off of [-0.04, 0.04, -0.09, 0.09]) push(a + off, 'sweep', null, null);
    }
    const scored = [];
    for (const f of memory.steelFaces) {
      const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
      const dm = dist(mx, my, fx, fy);
      if (dm > 480) continue;
      let bt = 1e9;
      for (const t of tg.slice(0, 5)) bt = Math.min(bt, dist(t.e.x, t.e.y, fx, fy));
      if (bt > 480) continue;
      scored.push([dm + bt * 0.6, f]);
    }
    scored.sort((a, b) => a[0] - b[0]);
    for (const [, f] of scored.slice(0, 18)) for (const t of tg.slice(0, 3)) {
      const L = lead(t.e);
      const ix = f.hor ? L.x : 2 * f.v - L.x, iy = f.hor ? 2 * f.v - L.y : L.y;
      const a = Math.atan2(iy - my, ix - mx);
      const dot = Math.cos(a) * f.nx + Math.sin(a) * f.ny;
      if (dot > -0.15) continue;
      push(a, 'mirror', f, t.e.id);
    }
    for (let k = 0; k < 32; k++) push(-PI + k * TAU / 32, 'sweep', null, null);
    return { angles: out, targets: tg };
  }

  function findTarget(id) {
    if (id === null || id === undefined) return null;
    for (const e of enemies) if (e.id === id) return e;
    return null;
  }
  function derive(sol) {
    if (!sol) return null;
    if (sol.kind === 'sweep') return sol.ang;
    const e = findTarget(sol.targetId);
    if (!e) return null;
    const L = lead(e);
    if (sol.kind === 'direct') return Math.atan2(L.y - my, L.x - mx);
    if (sol.kind === 'mirror' && sol.face) {
      const f = sol.face;
      const ix = f.hor ? L.x : 2 * f.v - L.x, iy = f.hor ? 2 * f.v - L.y : L.y;
      return Math.atan2(iy - my, ix - mx);
    }
    return sol.ang;
  }

  // 每 6 帧重算解，带迟滞：解身份稳定，角度每帧按当前位置重算
  if (!memory.sol || tick - memory.solStamp >= 6) {
    memory.solStamp = tick;
    const cand = buildCandidates();
    let best = null, bestScore = -1e9;
    for (const cd of cand.angles) {
      const sc = solutionScore(trace(cd.ang, cand.targets), cd.ang);
      if (sc > bestScore) {
        bestScore = sc;
        best = { ang: cd.ang, kind: cd.kind, face: cd.face, targetId: cd.targetId, born: tick };
      }
    }
    let cur = -1e9;
    if (memory.sol) {
      const ca = derive(memory.sol);
      if (ca !== null) cur = solutionScore(trace(ca, cand.targets), ca);
    }
    if (!memory.sol || bestScore > cur + 30 || cur === -1e9 || tick - memory.sol.born > 48)
      memory.sol = best;
  }

  let aimAng = derive(memory.sol);
  if (aimAng === null) { memory.sol = null; aimAng = s.turretAngle || 0; }
  const tDist = memory.sol && memory.sol.kind !== 'sweep' ? (() => { const e = findTarget(memory.sol.targetId); return e ? dist(mx, my, e.x, e.y) : 300; })() : 300;
  const tol = clamp(0.65 * D.hitR / Math.max(60, tDist), 0.05, 0.12);
  let fire = false;
  if (readyFire && Math.abs(wrap((s.turretAngle || 0) - aimAng)) <= tol) {
    fire = true;
    if (rules.friendlyFire) {
      const fa = s.turretAngle || 0;
      for (const a of allies) {
        const da = dist(mx, my, a.x, a.y), aa = Math.atan2(a.y - my, a.x - mx);
        if (da < 500 && Math.abs(wrap(aa - fa)) < Math.atan2(D.hitR, da) + 0.06) { fire = false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：伤害越高、越紧迫，横移权重越大
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx * vx + vy * vy;
    if (v2 < 1) continue;
    const rx = b.x - mx, ry = b.y - my;
    const tc = -(rx * vx + ry * vy) / v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 0.9)) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc, cd = Math.hypot(cx, cy);
    if (cd > D.hitR + 30) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx / cd; dy = cy / cd; }
    else { const nv = Math.sqrt(v2); dx = -vy / nv; dy = vx / nv; }
    const scale = clamp((b.damage || D.dmg) / D.dmg, 0.8, 2.4);
    threats.push({ b: b, dx: dx, dy: dy, w: (1 - tc / 0.9) * scale });
  }

  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // 24 向势场：强惯性 + 贴墙排斥 + 按伤害加权躲弹 + 追圈内道具
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y - my, Zn.x - mx);
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = 0;
    const dz = dist(px, py, Zn.x, Zn.y);
    if (dz > safeR) sc -= (dz - safeR) * (dZone > zr ? 2.6 : 1.3);
    if (dZone > zr - 45) sc += 130 * Math.cos(wrap(h - zoneAng));
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 15, my + uy * j * 15))) { wall += (j <= 2 ? 700 : 260); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1])
      if (blocks(tileAt(mx + ux * 30 + sx * sg * 20, my + uy * 30 + sy * sg * 20))) wall += 90;
    sc -= wall;
    for (const off of WALL_OFF) if (blocks(tileAt(px + off[0], py + off[1]))) sc -= 55;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 35; else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 430 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.25, th.b.y + th.b.vy * 0.25) < 55) sc -= 110 * th.w;
    }
    let dmin = 1e9, near = 0;
    for (const e of enemies) {
      const de = dist(px, py, e.x, e.y);
      if (de < dmin) dmin = de;
      if (de < 110) sc -= (110 - de) * 1.2;
      if (de < 330) near++;
      const am = Math.atan2(my - e.y, mx - e.x);
      if (Math.abs(wrap((e.turretAngle || 0) - am)) < 0.3 && dist(mx, my, e.x, e.y) < 460)
        sc += 30 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    if (near >= 4) sc -= near * 8;
    if (dmin > 140 && dmin < 320) sc += 25;
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp * 0.8 ? 150 + (s.maxHp - s.hp) * 1.2 : 20;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 190 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 70;
      if (val <= 0 || dp > 450) continue;
      if (dist(p.x, p.y, Zn.x, Zn.y) > zr - 25) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.75 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
    }
    if (hill && hill.active) {
      sc += 45 * Math.cos(wrap(h - Math.atan2(hill.y - my, hill.x - mx)));
      if (dist(px, py, hill.x, hill.y) < hill.radius * 0.8) sc += 20;
    }
    sc += 100 * Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = bestH;

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH - PI - s.angle) / D.turnPerFrame, -1, 1) * 0.7;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > 2.2) {
      move = -1;
      turn = clamp(wrap(bestH - PI - s.angle) / D.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff / D.turnPerFrame, -1, 1);
      move = ad < 0.55 ? 1 : (ad < 1.4 ? 0.55 : 0.25);
    }
  }

  let say;
  if ((s.kills || 0) > (memory.kills || 0) && tick - memory.lastSayTick > 120) {
    say = '借墙一发，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return { move: clamp(move, -1, 1), turn: clamp(turn, -1, 1), aimAngle: aimAng, fire: fire, ...(say ? { say: say } : {}) };
}
```

Let me double-check a few things:

1. `trace` boundary: condition `nx > arena.width - 3` (strictly greater) — fine. When boundary reflection happens, `x = clamp(nx,3,width-3)`, `y=clamp(...)` — but we also reflect components. Then next step flies inward. Good.

2. In `trace`, when steel hit, we don't update x,y — position stays at previous point, then enemy-hit check uses that point, then next iteration moves along new direction. Good. But note the `d` counter still increases by 8, so path length is slightly overestimated by steps spent on reflection (each bounce costs an extra 8px of "time" but no travel). Actually t = d/bs is used for enemy prediction; slight overestimate, negligible.

3. `solutionScore` uses `res.closest` which is 0 for hits; fine.

4. Recalc: `if (!memory.sol || tick - memory.solStamp >= 6)`. memory.solStamp set to tick inside. Good.

5. `derive` for 'sweep' returns fixed ang — good, stable. For 'direct'/'mirror' tracks target's lead. If target dies, returns null → sol cleared, aimAng = current turret angle (so turret holds). Then next frame recalc since !memory.sol. Good.

6. Fire tolerance: `clamp(0.65*21/max(60,tDist), 0.05, 0.12)`. At tDist=150: 0.091; at 300: 0.0455→0.05; at 600: 0.02275→0.05. Good, min 0.05 > 0? Turret convergence: engine sets turretAngle toward aimAngle with max step 0.108 rad. If diff is 0.108 and aimAng constant, next frame turretAngle = aimAng exactly → diff 0 ≤ tol → fire. So no dead zone. 

7. One risk: `aimAngle` returned each frame may differ from `s.turretAngle` by <0.108; we fire when within tol (0.05-0.12). When tol=0.05 and diff = 0.06 (less than one turret step), engine snaps turret to aimAngle next frame → diff=0 → fire. Fine.

8. `readyFire` uses recoil rising edge detection. After we set `memory.lastFireTick = tick` on our own fire command, and recoil rising edge might set it again next frame — consistent (off by 1 frame, harmless). Note: `s.recoil > 0` for recoilSec=0.14 → ~8 frames. Rising edge detection via memory.wasRecoil works.

9. Potential issue: firing `fire=true` every frame while cooldown ready and aligned. But `lastFireTick=tick` prevents repeated until cd elapsed. Good.

10. `allies` friendlyFire check only when rules.friendlyFire — ricochet rules say friendlyFire:false. Fine.

11. `hill` unused in ricochet; harmless.

12. `state.rulesVersion` — compared to memory.rulesVersion. Good.

13. `arena.grid` indexing: `grid[(y/ts)|0][(x/ts)|0]` with y in [0,720), x in [0,1120) → row 0..17, col 0..27. Good.

14. Performance: `buildCandidates` loops over `memory.steelFaces` (could be up to ~1000) plus `tg.slice(0,5)` → 5000 dist calls per recalc; fine. `trace` per candidate: 150 steps × up to 12 targets with bbox check → ~1800 iterations; 111 candidates → 200k. Fine. Plus field 24 × (12 enemies + 12 enemies + pickups + threats) — trivial. Should be well under 16ms. avgMs was 0.33 before with much less work; this maybe 1-3ms. Good.

15. `Math.hypot` is somewhat slow but used moderately. In trace I use simple arithmetic + sqrt at end. Good.

One issue: in `buildCandidates`, `tg` items have `e`, `vx`, `vy`, `prio` but trace uses `tg.e.x + tg.vx*t`, good. `lead(t.e)` recomputed for direct/mirror candidates — fine.

Another issue: the `push` dedupe key includes `face.key` for mirror candidates, but different faces with same angle produce different keys — fine, more candidates. Cap: 18 faces × 3 targets = 54, minus dot filter. Direct 6 + 24 offsets = 30; sweep 32; total ~116. Fine.

Potential bug: `scored.slice(0,18)` destructuring `for (const [, f] of ...)` — valid JS.

Let me double check `memory.steelFaces` faces for `hor:false`: `a=y0`, `b=y0+ts`, `v=x0` — for the mirror computation `ix = 2*f.v - L.x`, `iy = L.y` — correct for vertical face (x = v). And `fx = f.v`, `fy = (a+b)/2`. Good. And `nx` for left face = -1, bullet going right (+x) toward it has dot = 1*(-1) = -1 < -0.15 ✓.

Now `dot` check for mirror: e.g., top face of steel (ny=-1), mirror point below face (iy = 2*v - L.y where v = top y, L.y > v typically if enemy below steel). Mirror point is above steel (iy < v). To hit the top face, bullet travels upward (uy<0): dot = uy*ny = (-)(-1) = +1 > -0.15 → rejected! Wait let's recompute: to hit the top face of a steel cell from above, bullet direction must be downward (+y), i.e., uy>0, dot = uy*(-1) = -uy < 0 ✓. But the mirror point across the top face is above the steel (iy < v), so aiming at the mirror point means shooting upward (uy<0), which would hit the *bottom* face from above? Hmm, geometry: mirror method — to bounce off a horizontal surface at y=v and hit target at (L.x, L.y) below the surface (L.y > v), you reflect the target across the surface to get virtual target at (L.x, 2v - L.y) above the surface, and aim *toward* the virtual target (upward), so the bullet travels upward and hits the surface at y=v, then reflects downward toward the target. Wait no — if you aim upward from below the surface at a point above the surface, the bullet hits the underside of the surface (bottom face of steel, y=v if v is the bottom edge). Let's set concrete: steel cell occupies y∈[v, v+40] with v=r*ts. Top face at y=v (ny=-1), bottom face at y=v+40 (ny=+1). If enemy is above the steel (L.y < v), then to bounce off the top face (y=v), you aim at mirror point (L.x, 2v - L.y) which is below the top face (inside steel and beyond), meaning bullet travels downward (uy>0) and hits top face y=v, reflects upward (uy<0) toward enemy. Yes! So for top face (ny=-1), mirror target is at y=2v-L.y > v, so aiming downward → dot = uy*ny = (+)*(-1) < 0 ✓. Good, so my dot check is correct: bullet direction toward the face = opposite to outward normal → dot < 0. And the mirror automatically produces such direction for a target on the outward-normal side of the face. If the target is on the wrong side, the dot check rejects. 

But careful: `f.v` for top face = y0, for bottom face = y0+ts. `ix/iy` computed with `f.hor ? ... : ...`: for horizontal faces, `iy = 2*f.v - L.y`, `ix = L.x`. Correct. For vertical faces, `ix = 2*f.v - L.x`, `iy = L.y`. Correct.

Also `toward` check uses `Math.cos(a)*f.nx + Math.sin(a)*f.ny` where a = angle from me to mirror point. Good.

16. `derive` for mirror recomputes mirror from current lead — good.

17. `tDist` computation uses IIFE — fine, but note when sol.kind==='sweep' tDist=300 → tol=0.05. Good.

Now, about `state.mode` — the mode is ricochet; I don't use mode explicitly, but derive bonus from modeConfig. Good. Also `state.constants` includes modeConfig fields, so fallback works.

Let me reconsider `Zn.radius` fallback: `665.7 - D.zoneRate*tick*dt`. zone is active from frame 1, so given zone.radius should be present. Fine.

One more consideration: **the old bot's `move` oscillation** — `turn` swinging ±1 in snapshots. Our field inertia 100 helps, but threats with weight 430*w and `near>=4` penalty may still cause oscillation. Keep as is; stuckRatio was low and notes endorse inertia 100.

Now let's write the retrospective text with concrete numbers:

复盘与思考:
- 上轮实测: 第13名, 0胜0杀, 18发1中(5.56%), 14 伤 / 400 伤, 存活 7.8s/局, 死亡帧 433/698/494/246 → 合计 1871 帧=31.2s. 圈伤 0, stuck 0.43%, 1 盾 0 血包.
- 挑一件事: 火控。致命瞬间 44 帧快照 fire 全为 false; 第4局 tick105→246 (2.35s, 141帧) aimAngle 从 -1.79 跳到 2.99 再到 2.05, 炮塔永远追不上, 期间吃 astra 7 发 100 血。上轮笔记猜"锁定+动态容差"能修好, 结果命中率 42.86%→5.56%, 认错: 目标评分里 clear +130、瞄准我 +35 压过锁定 +30, 且 ric 缓存 14 帧在直射/镜像间来回切, aimAngle 每帧跳, 容差再宽也抓不住。
- 改法: 火控改成"解身份锁定 + 角度按帧重算": 每 6 帧用多反弹弹道模拟(step 8px, ≤1200px, ≤3 反弹, 钢墙/边界镜面反射, 砖墙吸收)给候选打分(命中 21px 半径 + 提前量, 伤害按 14*(1+b*0.35)), 迟滞 30 分才换解; 解只记 目标/反弹面/扫描角, 角度每帧按当前位置重算, 让炮塔平滑收敛; 火门只用当前炮塔角与 aimAng 的差 ≤0.05~0.12rad, 不再叠加射线复核; 火解至少保持到炮塔转到位。上轮 avgMs 0.33 / max 1.29, 16ms 限额有富余。
- 为什么适配下一轮: ricochet bounces=3、每次反弹 +35%, 3 反弹弹 28.7 伤, 一发顶两发; 单镜像反弹不够, 直接跑完整弹道模拟。圈 61.1s 缩到 55px, 后 28.9s 贴脸, 钢墙夹角里的反弹弹最致命 → 躲弹权重按 b.damage 放大(最高 2.4 倍), 势场惯性 100 保留。道具权重提高(上轮 1 盾 0 血包却吃满 400 伤), safeR=zr-55 保持(圈伤 0)。
- 下场验证: 每局发弹数(目标 >60)、命中率、ricochetHits/ricochetDamage、致命帧开火比例(目标不再 0/44)、拾取数、stuckRatio、圈伤、avgMs/timeouts。若发弹上去了但 ricochetDamage 仍 0, 说明弹道模拟的反射面判定或提前量有偏差, 下轮改这块。

战术笔记 — full text, updated.

赛后发言: "18发1中，这轮借墙把炮打响" (14 chars). Or include pointing at astra: "Astra 的账先记着，先把炮打响" — 15 chars. Let's do one line with a bit of swagger: "四局哑火，这轮借墙把炮打响" = 14 chars. Good, ≤24.

Actually the "赛后发言" section is sent to 休息室, and say floats on turret max 24 chars. I'll give one sentence.

Let me finalize the response structure:
```
## 复盘与思考
...
## 战术笔记
...
## 赛后发言
...
```javascript
...
```
```

Let me make the retrospective concise but with the numbers. Not too long, but thorough enough.

Double-check the notes say "「## 战术笔记」是你自己看的 notes.md" and "需要更新私有备忘时写「## 战术笔记」全文" — so writing full text is right since we're updating.

Let me also verify no tool calls needed — the user explicitly says "只根据题面作答，不调用工具或读写文件" and "只在回复里交付复盘和完整控制器，不调用工具或读写文件". So no tools. Good.

Let me finalize code once more for syntax: the IIFE in tDist:
```
const tDist = memory.sol && memory.sol.kind !== 'sweep'
  ? (() => { const e = findTarget(memory.sol.targetId); return e ? dist(mx, my, e.x, e.y) : 300; })()
  : 300;
```
Fine. But note after `if (aimAng === null) { memory.sol = null; ... }`, memory.sol may be null → tDist 300. Fine.

Also `push` inside buildCandidates uses `a.toFixed(3)` — fine.

One more: `memory.sol.born` used in `tick - memory.sol.born > 48`; if memory.sol was just created `born: tick`. Fine. But when we keep memory.sol from previous recalc, born stays. Good.

Also `memory.solStamp` initialized -999 → first frame triggers recalc. Good.

Edge: `enemies` empty → buildCandidates tg=[] → only sweep angles; sol chosen with score -45-closest*0.05-turnCost, closest=1e9 → score huge negative (-5e7). All candidates similar, picks first with least turnCost. Fine — will fire at sweep angles into walls, harmless. Actually `-45 - res.closest*0.05` where closest = sqrt(1e9)=31623 → -1626. All equal, turnCost decides. Fine.

Note trace returns `closest: Math.sqrt(closest2)` with closest2=1e9 → 31622.8. Fine.

Let me also double check `trace` initial `x = mx + u0x*D.muzzle`. D.muzzle=19. Good.

Potential issue: `tileAt` with `nx` possibly slightly > width-3 but < width → fine. With `nx` >= width, we handle boundary branch first. Good.

Another potential issue: when steel is hit and we reflect, `x,y` stays at previous non-steel point. But the `tileAt(nx, y)` check: `nx` might be in a different column that is also steel (e.g., corner). We handle both → reflect both. Fine.

Let me also add a guard: `if (++b > D.maxB) break;` — for maxB=3, b becomes 4 → break, so at most 3 reflections. Good, matches "最多反弹 3 次".

Alright. Also note `"bullets[] ... bounces(已反弹次数), maxBounces, damage(当前伤害)"` — our dodge scale uses b.damage which is current damage — good.

I think it's solid. Let me write the final answer with high-quality concise Chinese.

Actually let me reconsider one thing in fire gating: previously fire required `cast` verification which could veto; now removes it — good for firing rate but might fire into brick walls (absorbed, wasted) or immediate steel. In ricochet, even immediate steel bounces back (could hit me? no self damage). It's fine. Firing rate is the priority given 18 shots.

But we could cheaply prefer candidates whose trace doesn't hit brick immediately — already handled by score (brick absorption → no hit → low score). Sweep candidates that hit brick early get low score, so best solution avoids them generally. Good.

Final answer now. Let me count the say string: "四局哑火，这轮借墙把炮打响" — 四(1)局(2)哑(3)火(4)，(5)这(6)轮(7)借(8)墙(9)把(10)炮(11)打(12)响(13) = 13 chars, fine.

Write it.

## 完整回复

## 复盘与思考

**一句话：火控没响，其他都白搭。** 上轮实测第 13 名、0 胜 0 杀、0.14 分，18 发 1 中（5.56%），造成 14 伤、吃 400 伤，四局死在 433/698/494/246 帧，合计 31.2 秒。四局「致命瞬间」共 44 帧快照，`fire` 全是 false；第 4 局 tick 105→246 这 141 帧里 aimAngle 从 -1.79 跳到 2.99 再到 2.05，炮塔一直追不上，同期被 astra 打了近 100 血。上轮笔记猜「目标锁定 + 动态容差」能治好，结果命中率反而从 42.86% 掉到 5.56%——猜错了：评分里净空 +130、瞄我 +35 压过锁定 +30，加上 ric 缓存 14 帧在直射/镜像之间来回切，aimAngle 每帧跳，容差再宽也抓不住对准的一瞬。

**这版改什么。** 火控改成「解身份锁定、角度按帧重算」：每 6 帧跑一次多反弹弹道模拟（8px 步进、≤1200px、≤3 次反弹，钢墙/边界镜面反射、砖墙吸收），按 21px 命中半径 + 敌人提前量给候选打分，伤害按 `14×(1+b×0.35)` 计；选中的解只存「目标 / 反弹面 / 扫描角」，角度每帧用当前位置重算，让炮塔平滑收敛，迟滞 30 分才换解。火门只剩 `|turretAngle - aimAng| ≤ 0.05~0.12`，去掉叠床架屋的射线复核。上轮 avgMs 0.33、maxMs 1.29，16ms 限额有富余，够跑这套模拟。

**为什么正好适配下一轮。** ricochet 是 bounces=3、每次反弹 +35%，三反弹弹 28.7 伤，一发顶两发；单镜像反弹不够用，索性直接跑完整弹道。圈 61.1 秒缩到 55px、后 28.9 秒贴脸，钢墙夹角里的反弹弹最致命，所以躲弹权重按 `b.damage` 放大（最高 2.4 倍），势场惯性 100 保留。道具权重提高（上轮 1 盾 0 血包，却吃满 400 伤），`safeR = zr - 55` 保持不动（上轮圈伤 0、stuck 0.43%）。

**下场看数验证：** 每局发弹数、致命帧开火比例、ricochetHits / ricochetDamage、拾取数、stuckRatio、圈伤、avgMs / timeouts。若发弹数上去了但 ricochetDamage 仍是 0，说明反射面判定或提前量有偏差，下轮专修这块。

## 战术笔记

- 上轮实测：13 名 / 0 胜 0 杀 / 18 发 1 中 / 14 伤对 400 伤 / 存活 7.8s 每局 / 圈伤 0 / stuck 0.43% / 1 盾 0 血包。
- 「锁定 + 动态容差 + 射线复核」的修正没生效，认账：clear +130、瞄我 +35 压过锁定 +30，ric 缓存又在直射/镜像间切，44 帧致命快照 fire 全 false，aimAngle 第 4 局 141 帧内从 -1.79 跳到 2.99。别再靠放宽容差救跳动的瞄准角。
- 新火控：解身份锁定（direct / mirror / sweep + 目标 id + 钢墙面），角度每帧按当前 lead 重算；每 6 帧重算候选解，迟滞 30 分才换、超 48 帧强制刷新；火门只用当前炮塔角与 aimAng 之差。
- ricochet 参数：bounces=3，每次反弹 +35%（3 反弹 = 28.7 伤），bonus 取 modeConfig.ricochetDamageBonus，别写死。全图视野，单帧 16ms，上轮 0.33ms 有富余。
- 弹道模拟：钢墙与边界镜面反射（进格方向判定反射轴）、砖墙吸收；命中半径 21px，敌人按 vx,vy 做提前量；打分含伤害、残血、飞行时间、转炮代价。暴露钢墙面（相邻格非钢非砖）开局索引一次。
- 圈：中心 (560,360)，第 1 帧起 10px/s 缩，61.1s 到 55px，后 28.9s 贴脸。`safeR = zr - 55` 已验证圈伤 0，别动。
- 躲弹按 `b.damage / 14` 加权（0.8~2.4），紧急项要压过势场惯性 100；贴墙排斥、卡墙倒车脱困保留。道具权重提高且只在圈内、射线净空时追：护盾 190、残血血包 150+、极速 70。
- 对手：astra 四连胜 10 杀、helium 3 胜 11 杀 9 拾取、24% 命中；全场大量借钢墙一段反弹，别在钢墙夹角久留。
- 下轮看数：每局发弹数、致命帧开火比例、命中率、ricochetHits/ricochetDamage、拾取数、stuckRatio、圈伤、avgMs/timeouts。

## 赛后发言

四局哑火，这轮借墙把炮打响

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize, grid = arena.grid;
  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const WALL_OFF = [[26, 0], [-26, 0], [0, 26], [0, -26]];
  const tileAt = (x, y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y / ts) | 0][(x / ts) | 0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0, y0, x1, y1, step) {
    step = step || 6;
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 1e-6) return { clear: true, len: 0 };
    const ux = dx / len, uy = dy / len;
    for (let d = step; d <= len; d += step) {
      const px = x0 + ux * d, py = y0 + uy * d;
      const t = tileAt(px, py);
      if (blocks(t)) return { clear: false, len: d, x: px, y: py, tile: t };
    }
    return { clear: true, len: len };
  }

  // 规则版本变化：重算派生量、暴露钢墙面索引，清掉过期解
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.sol = null;
    memory.solStamp = -999;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      bonus: mc.ricochetDamageBonus !== undefined ? mc.ricochetDamageBonus : (C.ricochetDamageBonus || 0),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed
    };
    memory.steelFaces = [];
    const adj = (c, r) => (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) ? T.steel : grid[r][c];
    const ok = t => t !== T.steel && t !== T.brick;
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.cols; c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0 = c * ts, y0 = r * ts;
      if (ok(adj(c, r - 1))) memory.steelFaces.push({ hor: true, v: y0, a: x0, b: x0 + ts, nx: 0, ny: -1, key: 'T' + c + '_' + r });
      if (ok(adj(c, r + 1))) memory.steelFaces.push({ hor: true, v: y0 + ts, a: x0, b: x0 + ts, nx: 0, ny: 1, key: 'B' + c + '_' + r });
      if (ok(adj(c - 1, r))) memory.steelFaces.push({ hor: false, v: x0, a: y0, b: y0 + ts, nx: -1, ny: 0, key: 'L' + c + '_' + r });
      if (ok(adj(c + 1, r))) memory.steelFaces.push({ hor: false, v: x0 + ts, a: y0, b: y0 + ts, nx: 1, ny: 0, key: 'R' + c + '_' + r });
    }
  }
  const D = memory.der;
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill;
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - D.zoneRate * tick * dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx, my, Zn.x, Zn.y);
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  function lead(e) {
    const vx = clamp(e.vx || 0, -D.tankSpeed, D.tankSpeed);
    const vy = clamp(e.vy || 0, -D.tankSpeed, D.tankSpeed);
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 5; k++) {
      t = dist(mx, my, px, py) / D.bs;
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
  }

  // 多反弹弹道模拟：钢墙/边界镜面反射，砖墙吸收
  function trace(ang, targets) {
    const u0x = Math.cos(ang), u0y = Math.sin(ang);
    let x = mx + u0x * D.muzzle, y = my + u0y * D.muzzle;
    let ux = u0x, uy = u0y, b = 0;
    const step = 8, maxLen = 1200, hr2 = (D.hitR + 2) * (D.hitR + 2);
    let closest2 = 1e9;
    for (let d = step; d <= maxLen; d += step) {
      const nx = x + ux * step, ny = y + uy * step;
      if (nx < 3 || ny < 3 || nx > arena.width - 3 || ny > arena.height - 3) {
        if (nx < 3 || nx > arena.width - 3) ux = -ux;
        if (ny < 3 || ny > arena.height - 3) uy = -uy;
        x = clamp(nx, 3, arena.width - 3); y = clamp(ny, 3, arena.height - 3);
        if (++b > D.maxB) break;
      } else {
        const t2 = tileAt(nx, ny);
        if (t2 === T.brick) break;
        if (t2 === T.steel) {
          let rvx = ux, rvy = uy;
          if (tileAt(nx, y) === T.steel) rvx = -ux;
          if (tileAt(x, ny) === T.steel) rvy = -uy;
          if (rvx === ux && rvy === uy) { if (Math.abs(ux) > Math.abs(uy)) rvx = -ux; else rvy = -uy; }
          ux = rvx; uy = rvy;
          if (++b > D.maxB) break;
        } else { x = nx; y = ny; }
      }
      const t = d / D.bs;
      let stepBest = null;
      for (const tg of targets) {
        const dxs = tg.e.x + tg.vx * t - x;
        if (dxs < -90 || dxs > 90) continue;
        const dys = tg.e.y + tg.vy * t - y;
        if (dys < -90 || dys > 90) continue;
        const dd = dxs * dxs + dys * dys;
        if (dd < closest2) closest2 = dd;
        if (dd <= hr2 && (!stepBest || tg.prio > stepBest.prio))
          stepBest = { e: tg.e, bounces: b, t: t, prio: tg.prio };
      }
      if (stepBest) return { best: stepBest, closest: 0 };
    }
    return { best: null, closest: Math.sqrt(closest2) };
  }

  function solutionScore(res, a) {
    const turnCost = Math.abs(wrap(a - (s.turretAngle || 0))) * 8;
    if (!res.best) return -45 - res.closest * 0.05 - turnCost;
    const h = res.best;
    return 110 + D.dmg * (1 + h.bounces * D.bonus) * 3.2 + (100 - h.e.hp) * 0.3 - h.t * 14 - turnCost;
  }

  function buildCandidates() {
    const tg = [];
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      if (de > 760) continue;
      tg.push({ e: e, vx: clamp(e.vx || 0, -D.tankSpeed, D.tankSpeed),
                vy: clamp(e.vy || 0, -D.tankSpeed, D.tankSpeed),
                prio: (100 - e.hp) * 0.4 + (320 - de) * 0.1 });
    }
    tg.sort((a, b) => b.prio - a.prio);
    const out = [], seen = new Set();
    const push = (ang, kind, face, targetId) => {
      const a = wrap(ang), key = a.toFixed(3) + '|' + (face ? face.key : '');
      if (seen.has(key)) return;
      seen.add(key); out.push({ ang: a, kind: kind, face: face, targetId: targetId });
    };
    for (const t of tg.slice(0, 6)) {
      const L = lead(t.e), a = Math.atan2(L.y - my, L.x - mx);
      push(a, 'direct', null, t.e.id);
      for (const off of [-0.04, 0.04, -0.09, 0.09]) push(a + off, 'sweep', null, null);
    }
    const scored = [];
    for (const f of memory.steelFaces) {
      const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
      const dm = dist(mx, my, fx, fy);
      if (dm > 480) continue;
      let bt = 1e9;
      for (const t of tg.slice(0, 5)) bt = Math.min(bt, dist(t.e.x, t.e.y, fx, fy));
      if (bt > 480) continue;
      scored.push([dm + bt * 0.6, f]);
    }
    scored.sort((a, b) => a[0] - b[0]);
    for (const [, f] of scored.slice(0, 18)) for (const t of tg.slice(0, 3)) {
      const L = lead(t.e);
      const ix = f.hor ? L.x : 2 * f.v - L.x, iy = f.hor ? 2 * f.v - L.y : L.y;
      const a = Math.atan2(iy - my, ix - mx);
      const dot = Math.cos(a) * f.nx + Math.sin(a) * f.ny;
      if (dot > -0.15) continue;
      push(a, 'mirror', f, t.e.id);
    }
    for (let k = 0; k < 32; k++) push(-PI + k * TAU / 32, 'sweep', null, null);
    return { angles: out, targets: tg };
  }

  function findTarget(id) {
    if (id === null || id === undefined) return null;
    for (const e of enemies) if (e.id === id) return e;
    return null;
  }
  function derive(sol) {
    if (!sol) return null;
    if (sol.kind === 'sweep') return sol.ang;
    const e = findTarget(sol.targetId);
    if (!e) return null;
    const L = lead(e);
    if (sol.kind === 'direct') return Math.atan2(L.y - my, L.x - mx);
    if (sol.kind === 'mirror' && sol.face) {
      const f = sol.face;
      const ix = f.hor ? L.x : 2 * f.v - L.x, iy = f.hor ? 2 * f.v - L.y : L.y;
      return Math.atan2(iy - my, ix - mx);
    }
    return sol.ang;
  }

  // 每 6 帧重算解，带迟滞：解身份稳定，角度每帧按当前位置重算
  if (!memory.sol || tick - memory.solStamp >= 6) {
    memory.solStamp = tick;
    const cand = buildCandidates();
    let best = null, bestScore = -1e9;
    for (const cd of cand.angles) {
      const sc = solutionScore(trace(cd.ang, cand.targets), cd.ang);
      if (sc > bestScore) {
        bestScore = sc;
        best = { ang: cd.ang, kind: cd.kind, face: cd.face, targetId: cd.targetId, born: tick };
      }
    }
    let cur = -1e9;
    if (memory.sol) {
      const ca = derive(memory.sol);
      if (ca !== null) cur = solutionScore(trace(ca, cand.targets), ca);
    }
    if (!memory.sol || bestScore > cur + 30 || cur === -1e9 || tick - memory.sol.born > 48)
      memory.sol = best;
  }

  let aimAng = derive(memory.sol);
  if (aimAng === null) { memory.sol = null; aimAng = s.turretAngle || 0; }
  const tDist = memory.sol && memory.sol.kind !== 'sweep'
    ? (() => { const e = findTarget(memory.sol.targetId); return e ? dist(mx, my, e.x, e.y) : 300; })()
    : 300;
  const tol = clamp(0.65 * D.hitR / Math.max(60, tDist), 0.05, 0.12);
  let fire = false;
  if (readyFire && Math.abs(wrap((s.turretAngle || 0) - aimAng)) <= tol) {
    fire = true;
    if (rules.friendlyFire) {
      const fa = s.turretAngle || 0;
      for (const a of allies) {
        const da = dist(mx, my, a.x, a.y), aa = Math.atan2(a.y - my, a.x - mx);
        if (da < 500 && Math.abs(wrap(aa - fa)) < Math.atan2(D.hitR, da) + 0.06) { fire = false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：伤害越高、越紧迫，横移权重越大
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx * vx + vy * vy;
    if (v2 < 1) continue;
    const rx = b.x - mx, ry = b.y - my;
    const tc = -(rx * vx + ry * vy) / v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 0.9)) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc, cd = Math.hypot(cx, cy);
    if (cd > D.hitR + 30) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx / cd; dy = cy / cd; }
    else { const nv = Math.sqrt(v2); dx = -vy / nv; dy = vx / nv; }
    const scale = clamp((b.damage || D.dmg) / D.dmg, 0.8, 2.4);
    threats.push({ b: b, dx: dx, dy: dy, w: (1 - tc / 0.9) * scale });
  }

  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // 24 向势场：强惯性 + 贴墙排斥 + 按伤害加权躲弹 + 追圈内道具
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y - my, Zn.x - mx);
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = 0;
    const dz = dist(px, py, Zn.x, Zn.y);
    if (dz > safeR) sc -= (dz - safeR) * (dZone > zr ? 2.6 : 1.3);
    if (dZone > zr - 45) sc += 130 * Math.cos(wrap(h - zoneAng));
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 15, my + uy * j * 15))) { wall += (j <= 2 ? 700 : 260); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1])
      if (blocks(tileAt(mx + ux * 30 + sx * sg * 20, my + uy * 30 + sy * sg * 20))) wall += 90;
    sc -= wall;
    for (const off of WALL_OFF) if (blocks(tileAt(px + off[0], py + off[1]))) sc -= 55;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 35; else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 430 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.25, th.b.y + th.b.vy * 0.25) < 55) sc -= 110 * th.w;
    }
    let dmin = 1e9, near = 0;
    for (const e of enemies) {
      const de = dist(px, py, e.x, e.y);
      if (de < dmin) dmin = de;
      if (de < 110) sc -= (110 - de) * 1.2;
      if (de < 330) near++;
      const am = Math.atan2(my - e.y, mx - e.x);
      if (Math.abs(wrap((e.turretAngle || 0) - am)) < 0.3 && dist(mx, my, e.x, e.y) < 460)
        sc += 30 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    if (near >= 4) sc -= near * 8;
    if (dmin > 140 && dmin < 320) sc += 25;
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp * 0.8 ? 150 + (s.maxHp - s.hp) * 1.2 : 20;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 190 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 70;
      if (val <= 0 || dp > 450) continue;
      if (dist(p.x, p.y, Zn.x, Zn.y) > zr - 25) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.75 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
    }
    if (hill && hill.active) {
      sc += 45 * Math.cos(wrap(h - Math.atan2(hill.y - my, hill.x - mx)));
      if (dist(px, py, hill.x, hill.y) < hill.radius * 0.8) sc += 20;
    }
    sc += 100 * Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = bestH;

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH - PI - s.angle) / D.turnPerFrame, -1, 1) * 0.7;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > 2.2) {
      move = -1;
      turn = clamp(wrap(bestH - PI - s.angle) / D.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff / D.turnPerFrame, -1, 1);
      move = ad < 0.55 ? 1 : (ad < 1.4 ? 0.55 : 0.25);
    }
  }

  let say;
  if ((s.kills || 0) > (memory.kills || 0) && tick - memory.lastSayTick > 120) {
    say = '借墙一发，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return { move: clamp(move, -1, 1), turn: clamp(turn, -1, 1), aimAngle: aimAng, fire: fire, ...(say ? { say: say } : {}) };
}
```