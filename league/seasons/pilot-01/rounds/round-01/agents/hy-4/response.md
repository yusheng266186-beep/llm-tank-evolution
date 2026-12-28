## RAW COT 原始思考链

Let me analyze the data carefully before writing the controller.

Key facts from round 1:
- Rank 2, 4 points, 0 wins, 1 kill, hit rate 10.67% (8/75), damage dealt 100, damage taken 156, zone damage taken 58, avg survival 57.28s.
- Match 1 (十字要塞): survived full 4500 ticks, hp 86, rank 2, 0 kills, hit rate 0, damage taken 56 (from gpt-6-3-astra), zone damage 0? Actually total zone damage 58 across both matches. Match 1 survived with 86 hp but took 56 damage — likely some heal pickups. Winner gemini-neon (100 hp, 1 kill). doubao died at tick 687.
- Match 2 (砖墙迷宫): died at tick 2374 (39.6s) in zone outside, hp 0. Killed doubao (100 damage dealt, 42 taken from doubao). Hit rate 0.8 on this map (8 hits/10 shots?) Actually 75 shots total, 8 hits. 砖墙迷宫 hitRate 0.8 — that's probably a different metric (fraction of shots that hit within map?). Hmm. Per-map hitRate 0.8 vs 0 for 十字要塞. Overall 0.1067. Likely per-map hitRate is computed differently (maybe hit rate among shots with clear line?). Anyway.

The fatal moment: from tick 2235 to 2374, at x≈145, y≈591, hp dropping 2 hp per 15 ticks (8 hp/s zone damage), no incoming bullets, nearest enemy 410+ px away. The commands oscillate: move alternating ±1, turn alternating ±1. Speed 105 (full) but position barely changes: x oscillates 141-155, y 590-593. This is the classic "steering oscillation" bug: `move = clamp(cos(diff)*1.25, -1, 1)` with `turn = clamp(diff / (turnC*dt*1.5), -1, 1)`. With diff near ±π (target direction behind), move goes negative (reverse) and turn saturates; the bestDir flips each frame because of scoring with jitter and because reverse moves flip position, so the tank oscillates in place at full speed with no net displacement. Also `bestDir` was likely pointing toward zone center but the direction cost terms `3*cos(ang - ca)` + `2*cos(ang - lastDir)` plus reverse-move dynamics cause chatter. The stuckRatio was only 0.6% because speed is high (movement exists) but net displacement ~0 — a "hovering" failure that stuckRatio doesn't capture. Zone damage 58 = death by zone.

So the root cause: **steering oscillation / no net displacement under zone pressure**, plus the potential field's zone penalty not strong enough to force sustained movement toward center, and reverse-turn sign issues.

Let me think about what the potential field does. Zone penalty: `pen = dz > rad - cfg.tr ? 70 + min(60,(dz-rad)*0.8) : 10*(dz/rad)^3`, and `score -= zonePen` where zonePen = max penalty along the path. When outside the zone, ANY direction that remains outside gets ~70-130 penalty, and directions that move inward get slightly less (since dz decreases along path... but zonePen takes max over sampled j, which is at j=1 typically, so it's mostly the immediate penalty — gradient is weak: 0.8 * per-pixel of dz difference over 6*6*dt*speed ≈ 6*6*0.0167*105 ≈ 63 px total; so max 0.8*63 = 50 difference possible but only if moving directly radially. Actually the max is over j, and j=1 has highest dz when moving inward, so zonePen ≈ 70 + 0.8*(dz-rad) evaluated near start, giving gradient 0.8 per px of movement ≈ 50 across directions. That should be decent... but there's also bullet avoidance (46 per hit) and the direction momentum `3*cos(ang-ca) + 2*cos(ang-lastDir)` and `6*(1-|dmin-320|/320)` engagement term.

Wait, actually looking at fatal snapshot: x≈145,y≈591. Zone center presumably around (560,360) with radius shrinking. At tick 2235 in match 2, shrinking is on; zone radius decreases at zoneShrinkRate 6 px/s? With maxTicks 4500 (75s), radius from maybe 400 down to zoneMin 55. At 2235 ticks = 37.25s, radius maybe ~400 - 6*37 = 178? Position (145,591) distance from center (560,360) = sqrt(415² + 231²) = 475. So way outside. The zone penalty wants to move toward center (direction ≈ atan2(-231, 415) ≈ -0.507 rad, i.e., up-right). The commands show aimAngle ≈ -0.99 (pointing at the enemy), turn alternating ±1, move alternating ±1. That suggests bestDir near ±π from ca (i.e., directly behind), causing maximum turn and reverse oscillation. When `diff ≈ π`, `move = cos(π)*1.25 = -1.25 → -1` (reverse), `turn = ±1`. Reversing at full turn rate: chassis rotates 3.8*dt = 0.0633 rad/frame. Reverse moves backward along ca but ca rotates, so the tank does tight circles/oscillation. Over 140 frames it rotated maybe... hmm, position barely moved, so it's oscillating: turn alternates sign each frame → net ~0 rotation; move alternates sign → net ~0 displacement. Classic dithering.

Why does turn alternate? Because pendulum: with `turn = diff / (turnC*dt*1.5)` = diff/0.095, any |diff| > 0.095 saturates ±1. And `move = cos(diff)*1.25`: for |diff| > 0.643 rad, cos < 0.8, move < 1; for |diff| > 2.5 rad, move negative. The chassis angle ca changes by 0.0633 per frame with turn=±1, and bestDir changes sign relative... Actually if bestDir is fixed (toward zone center, ang ≈ -0.5), then diff = norm(-0.5 - ca). With turn = clamp(diff/0.095, -1, 1), ca converges to -0.5 in ~... but move = cos(diff)*1.25. If diff saturates at ±1 turn, ca moves 0.0633/frame toward bestDir. After ~8 frames diff < 0.095, turn becomes small, move ≈ 1.25 → 1. So it should drive forward. Unless bestDir flips each frame due to the `cos(ang-ca)` momentum and the reverse dynamics.

Actually key: the alternating turn sign suggests bestDir is roughly ca + π (behind). Then move = -1 (reverse), turn = ±1 (norm(π) flips sign between +π and -π each frame due to floating noise!). `norm()` maps to (-π, π], so a diff of exactly ±π flips sign frame to frame → turn alternates ±1 → ca oscillates tiny → stuck. Yes! `norm(π)` = π, `norm(-π)` = -π. So if bestDir ≈ ca + π (i.e., want to go backward/opposite facing), we get a sign flip thrash. And with move = -1 it reverses in place with tiny rotation, hence x oscillates ±7 px. That matches: x from 141 to 155, y 590-593, speed 105 (full-speed reverse/forward), net displacement ~0.

Fix: avoid choosing directions ≈ π away from chassis; when target direction is behind, prefer turning (with small move) rather than saturating; add hysteresis on bestDir; add a "net displacement monitor" that detects hovering (position unchanged over N frames) and forces a committed straight-line escape direction for a fixed number of frames (e.g., 30-45 frames), with turn computed as a P-controller that doesn't flip sign, and move=1 with turn toward that direction (or move=-1 with turn=0 for pure reverse). Also add strong zone override: if outside zone (or near edge), compute direct radial direction to zone center, check freeAt along path, commit to it, ignoring engagement/pickup terms. That's the biggest fix — 58 zone damage and death.

Second issue: hit rate 10.67% (8/75), blocked shot ratio 4%. Shooting verified via traceShot but verifyAim uses `traceShot` with target forward-pushed by flight time from t.e's current velocity; but t.t (intercept time) from solveIntercept and the trace uses travelled/bs flight — reasonable. But 8 hits / 75 shots = 10.67%. Only 1 kill (100 damage = ~7.1 hits at 14 dmg, so ~8 hits all on doubao). Against gpt-6-3-astra: 0 damage dealt, took 56. Against gemini-neon: 0/0. So essentially I only hit doubao (who died early both games — tick 687 and 658). The strong opponents (gemini-neon, gpt-6-3-astra) are evasive; firing at long range (avg engagement distance 294, but they're at 285-328 when firing) with bulletSpeed 360 and cooldown 0.82, flight time ~0.8s at 300px → target moves ~85px, so lead prediction must be good. Our solveIntercept assumes constant velocity; opponents actively dodge (they have bullet-dodging: gpt said "来弹已读，航线变更"). Need to predict reactive dodging or only fire at high-probability shots (short range, or target slow/moving predictably, or cornered). Given hit rate 10.67% and 4% blocked, firing discipline matters: each shot costs little (cooldown 0.82) but reveals position and wastes nothing else really. Actually ammo is unlimited; main cost is opportunity (cooldown) and recoil. But note `recoil` — recoilSec 0.14, recoil strength affects accuracy? Possibly firing applies recoil to movement. Low hit rate isn't catastrophic, but 75 shots with 8 hits means our trace verification is over-optimistic: `verifyAim` returns true if ANY target is hit along the traced path, with hit radius = enemy radius + bullet radius + 2 ≈ 23. Fine. But target positions pushed with `e.vx, e.vy` constant — if the target changes direction upon seeing the bullet (dodge), we miss. snapshot says gpt "来弹已读，航线变更" — they dodge.

Improvement: only fire when (a) predicted flight time short (dist < ~260 → t < 0.72s), or (b) target's velocity is roughly toward/away (low angular rate), or (c) target is near a wall/corner (limited dodge options), and always verify no brick/steel blocking plus bounce-consistency. Also consider firing at predicted position with a small spread over time? Can't fire multiple. Perhaps lead with dodge-aware bias: enemies dodge perpendicular to incoming bullet, so aim slightly to the side? Hard. Simpler: prefer close-range shots and high-confidence shots, avoid firing at > 450 px with a fast-moving target. This raises hit rate but lowers damage/kills. But kills matter (+1 each) and placement points: rank by survival first (survivalTicks), then kills, then hp. Actually standings: match 1: gemini rank 1 (5 pts = 4 + 1 kill), hy-4 rank 2 (2 pts), gpt rank 3 (1), doubao rank 4 (0) — all 3 survivors tied at 4500 ticks, so ranked by kills then hp: gemini 1 kill, hy-4 0 kills hp 86, gpt 0 kills hp 81.07. So among survivors, kills then hp decide. That's important: **survival is the primary key**; among survivors, kills and hp. So getting kills matters for winning when everyone survives. gemini-neon won both matches with 100 hp — they never took damage (took 0 from everyone in matrix!). Actually matrix: gemini-neon damageTaken from hy-4 = 0, from gpt = 0, from doubao = 0. So gemini-neon dodges/avoids everything (avg speed 68.24, 3 pickups). They're the benchmark: perfect damage avoidance plus 1 kill (doubao at 688 in match 1, and in match 2 they got 0 kills but doubao was killed by me; gemini still won with 100 hp).

So the winning strategy: **near-perfect damage avoidance + survival**, plus opportunistic kills. Our zone death cost us match 2's 2nd place → we got rank 3 (2 pts). If we had survived to 4500 with hp > 0, we'd rank likely 2nd (behind gemini 100 hp) or 1st if kills tie... Actually match 2: gemini 100hp 0 kills, gpt 87.33hp 0 kills, hy-4 died at 2374, doubao died at 658. If we survived with any hp and 1 kill, we'd rank 1 with 5 points (4+1). So the zone bug cost ~3 points and a win. Fixing zone navigation is the highest-value change: from 4 points to ~7-9.

Let's estimate: match 1 we took 56 damage from gpt-6-3-astra (4 hits), and had 86 hp at end (2 heals presumably). gemini got 100 with 3 pickups. Improving dodge could save 56 damage → but with heals it matters for ranking among 0-kill survivors (hp tiebreak). Getting a kill on doubao in match 1 would be +1 point and possibly rank 1 (gemini got the kill on doubao at 688; we got 0). doubao dies early (tick 687, 658) — likely killed by gemini in match 1 and by me in match 2. In match 1 doubao took 56? No: matrix gpt-6-3-astra → doubao: 0; gemini → doubao: 100 damage, 1 kill; hy-4 → doubao: 0 in match 1. So doubao died at 687 to gemini. We could contest that early kill.

Key tactical read: doubao is the weak link, dies ~11s in both matches. gemini-neon is untouchable (0 damage taken entire round, 9 points, 2 wins). gpt-6-3-astra is moderately evasive, dealt us 56 damage, hits 3.11%. So we should: (1) never die to zone (fix), (2) reduce incoming damage via better bullet avoidance, (3) grab early kill on doubao (contest), (4) conserve hp for tiebreak, (5) pick up heals/shields.

Let's think about the zone mechanics more. `zone{active,x,y,radius}`, shrinking: true, zoneShrinkRate 6 (px/s presumably), zoneMinRadius 55, zoneDamagePerSec 8. At tick 0 maybe radius ~ 400? Let's check the fatal: at tick 2235 (37.25s) we were at (145,591) taking 8 hp/s. Our potential field should have pushed us to center. But the oscillation killed us. Also note `zone` might appear only after some time. `timeLeftSec` etc. The `zonePen` computed with `rad = max(zoneMin, zone.radius)` and `pen = dz > rad - tr ? 70 + min(60, (dz-rad)*0.8) : 10*(dz/rad)^3`. When far outside (dz - rad = 300), pen = 70+60 = 130 saturated — **no gradient at all**! That's the bug: penalty saturates at 60 for anything >75px outside, so all directions get the same -130, and the tiny differences come from other terms (momentum, engagement, cover), causing dithering. So the potential field gives NO useful gradient when deeply outside the zone → oscillation and death. Fix: make zone penalty a strong smooth linear function of distance to safe area, e.g., `pen = max(0, dz - (rad - tr - margin)) * 2.5` with no clamp (or clamp at high value but keep slope), plus an absolute override: when outside the zone, head straight to zone center with highest priority, using committed steering.

Design of new controller (based on existing code, keep the good parts: grid, freeAt, stepBullet, intercept solver, traceShot, bullet paths, potential field) but add:

1. **Zone override / committed escape**: if `zone.active` and `dz > rad - tr - 30` (near or outside), compute desired direction toward zone center with obstacle-aware search (try radial direction ± small offsets, choose the one with clear freeAt path), and set `memory.escape = {ang, until: tick + 45}`. While active, force bestDir to that angle and use dedicated steering: turn = clamp(diff/0.35,-1,1) (smooth, no sign flip), move = |diff| < 0.7 ? 1 : (move small or 1). Actually if diff is large, turning in place (move=0, turn=±1) is best to avoid circling. Let's do: if |diff| > 1.0, move = 0.15, turn = sign(diff); else move = 1, turn = clamp(diff/0.3,-1,1). No reverse. Also add hysteresis: keep escape until tick+50 or until safely inside (dz < rad - 60), then clear.

2. **Hover detection**: track position over a window (e.g., memory.hist of last 20 positions every 5 ticks). If net displacement over ~30 frames < 25 px while |move| > 0.5, force a "committed" direction: pick direction with best freeAt clearance and zone improvement, drive straight (turn small, move=1) for 40 frames, ignoring potential field. This catches stuck/oscillation anywhere.

3. **Fix steering sign flip at |diff|≈π**: use `norm` but with hysteresis; better: `turn = clamp(diff / (turnC*dt*2.2), -1, 1)` and `move = clamp(cos(diff)*1.3 - 0.15, -1, 1)` — hmm, avoid reverse mostly. Actually reverse is useful for escaping walls; but the fatal oscillation used reverse. Let me use: when |diff| > 1.9 rad, prefer turn-in-place: move = 0.2, turn = ±1 (sign from diff with hysteresis memory to prevent flip). When |diff| > 0.8, move = 0.6, turn = ±1. Otherwise move = 1, turn = diff/(turnC*dt*2). This avoids the cos(diff) negative reversal entirely except in dedicated escape/unstick logic. Simpler: `move = |diff| > 1.4 ? 0.25 : clamp(1.0 - Math.abs(diff)*0.45, 0.2, 1)`; `turn = clamp(diff/(turnC*dt*2), -1, 1)`.

4. **Shot discipline**: fire only when cooldown ready and verified aim, AND (flightTime < 0.75 or target slow/low angular velocity) and target not too far, and prefer lowest-hp / closest targets. Also handle `self.recoil`. Add a "confidence" from trace: if hit distance is close to the intercept distance (direct hit) vs bounce, fine. Might also aim at predicted dodge: enemies dodge perpendicular; could fire slightly at both? No. Instead, prefer firing when target's velocity is small OR when the shot can be verified at multiple lead offsets — e.g., check that the target's perpendicular dodge room is limited: sample ±30° of target's future position; if only the direct lead hits, it's fragile. Not enough info. I'll keep it simple: require `t.t <= 0.9` and `d < 520`, plus prefer targets whose speed is low or whose motion is radial (low angular change), plus reduce wasted shots on shielded targets (skip if e.shield > 0 unless rapid). Actually shield blocks one shot; still fine to shoot to strip it.

Also important: **don't fire when about to die from zone** — irrelevant.

5. **Incoming bullet avoidance improvement**: currently `bulletPaths` includes virtual bullets from enemies with cooldown <= 0.12 only if `los` clear and d < 760. Good. But the potential field penalty `46*(1-d/R)` with R = tr+br+11 = 32, and path sample at k = j*GAP where GAP=6 frames and S=6 → k up to 36 frames = 0.6s, K=60. Actually K = min(72, ceil(1/dt)) = 60. So paths are predicted 60 frames = 1s. Sampling at k=6,12,...,36 covers 0.6s. Fine. But there's a flaw: it compares position at step j (which advanced j*GAP frames = j*0.1s) with bullet path point at k=j*GAP frames. Consistent. Good.

But note `bulletPaths` virtual bullets start at `e.x + cos(ang)*off` and step Bullet with dt each frame — okay.

Potential field scoring has `score -= p.w*46*(1-d/R)*(1.25-0.1*j)*(p.dmg/cfg.dmg)` — max ~57 per bullet path per direction step, 6 steps → up to ~300. Zone penalty up to 130 (saturated). Engagement term 6, cover 1.2*4≈5, momentum 5, speed 3. So bullet avoidance dominates — good. But in the fatal case no incoming bullets, so zone penalty (130 flat) dominated equally across directions, leaving momentum/engagement ~5-11 to decide, and dithering with π flips. So flat saturation is the killer. Fix zone gradient: `pen = 0.9 * Math.max(0, dz - (rad - tr - 24)) + 3*Math.pow(clamp(dz/rad,0,1),3)`; no cap (or cap at 900 but keep slope up to large dz). Also apply at every step with max but that's fine since it's monotonic decreasing if moving inward: max at j=1 → slope gives gradient. With slope 0.9/px and ~10px per sample step... wait: the sampled positions advance `GAP=6` frames × `sp*dt` ≈ 6*105/60 = 10.5 px per step j. Over 6 steps = 63 px. So max pen difference across directions ≈ 0.9 * 63 * (cos alignment) ≈ 57 — bigger than momentum. But `zonePen` is max over j, and for inward direction j=1 has the largest dz so it's the max; for outward direction j=6 has largest dz so it's the max. Actually with max-over-j, an inward-moving direction's max is at j=1 (start, dz0), and outward's max is at j=6 (dz0+63), giving a difference of 0.9*63=57 → strong preference inward. Good. But we should use the final distance too. Let's use `zonePen = max over j of (slope * max(0, dz_j - safe))` plus `+ slope*0.5*max(0, dz_final - safe)`. Simpler: use `score -= pen` accumulated per step with weight increasing for later steps (so final position matters): `zonePen = max(zonePen, pen_j * (0.6 + 0.4*j/S))`. Hmm, let me just make it `zonePen = Math.max(zonePen, pen)` where `pen = 0.9*max(0, dz - safe)`, and add `score -= 0.5*0.9*max(0, dz_final - safe)`. That gives both start and end gradients.

6. **Boost/mud**: mudRatio 11.42% — fine. Speed term already prefers boost pads. Could add stronger: `score += 6*(speedAt/cfg.ts - 1)` → boost gives +2.7, mud gives -2.7. Fine.

7. **Pickups**: autoPickups true, so just drive over them. Heal heals 40% of max = 40 hp. gemini got 3 pickups, we got 4 total (2 heal, 1 rapid, 1 shield). Actually we got more pickups than gemini but still took 56 damage. Fine.

8. **Target selection & early aggression on doubao**: 2 matches, doubao dies ~11s (660-690 ticks). Our first engagement distance avg 294 and hit rate on them 100 damage (8 hits). Actually our 8 hits were all on doubao in match 2. So when we do engage a predictable target we hit well. Fine.

9. **Kills tiebreak**: prioritize finishing low-hp targets. Add score bonus in target selection for low hp (already `8*(1-hp/maxHp)`). Good.

10. Also: `rulesVersion` handling fine. `memory.path` unused. Fine.

Now let me also consider: our traceShot uses `stepBullet` with `sub/cfg.bs` as dt where sub = max(2, cfg.step=4) → dt = 4/360 = 0.0111 s, so each iteration moves 4 px. `iter = ceil(maxDist/4)*2+8` — for maxDist 600, iter=308. That's fine but findBounce does N=18 × 2 targets × 308 iterations × stepBullet (which itself may do n=1 step) ≈ 11k iterations per bounce search, every 6 ticks when ready. avgMs 0.59, maxMs 3.5 — fine, timeout 16ms. Keep but maybe reduce N to 14 and cache better. Fine.

Wait — there's a subtle bug in `stepBullet` for steel: it checks `tile(G, nx, ny)` where nx,ny is 4px ahead; when hitting steel, it reverses vx/vy but doesn't move p, and `continue`s; next sub-step tries again from same p with reversed velocity — good. But `p.nb++` and if `p.nb > p.maxB` die. With maxB=1, one bounce allowed. OK.

Another subtle issue: `traceShot` computes `flight = travelled/cfg.bs` and pushes target by velocity; for bounce shots, the target moves during the longer flight — good.

`verifyAim` uses `d = min(range, dist+520)` — fine.

Now, the main structural changes. Let me write the full controller carefully, keeping it robust and within 16ms.

Let me define the new think() flow:

```
function think(state, memory) {
  self, cfg derivation, G, enemies, bullets, pickups, zone
  compute targets (solveIntercept each)
  compute best target/hit
  bounce search (cached)
  aimAngle, fire with discipline
  paths = bulletPaths(...)
  // decide steering
  let steer = null;  // {ang, mode}
  // 1) zone escape override
  const zInfo = zone analysis: if active, dz, rad, safe = rad - tr - 26
  if (zone active && dz > safe) {
     choose escape angle via candidate search (radial ± offsets up to 1.2 rad), scoring by freeAt path clearance (lookahead ~120px), zone improvement and bullet path danger.
     memory.esc = {ang, expires: tick+60}
  }
  if (memory.esc && tick < memory.esc.expires && zone active && dz > rad*0.55?) clear when dz < safe - 30
  // 2) hover/unstick detection
  memory.posHist ... if net displacement < 20 over 36 frames and |move| high → committed direction
  // 3) potential field as before with fixed zone gradient
  // steering conversion fixed
}
```

Let me write hover detection concretely:
```
memory.win = memory.win || [];
if (tick % 6 === 0) { memory.win.push({x:self.x,y:self.y,t:tick}); if (memory.win.length > 8) memory.win.shift(); }
let hover = false;
if (memory.win.length >= 7) {
  const a = memory.win[0], b = memory.win[memory.win.length-1];
  hover = hyp(b.x-a.x, b.y-a.y) < 26 && (memory.lastMove != null && Math.abs(memory.lastMove) > 0.4);
}
```
7 samples × 6 ticks = 36 frames = 0.6s; displacement < 26 px means avg 43 px/s while commanded ~105 → hovering. Then committed direction: pick from 16 directions the one with best (clear lookahead 140px + zone improvement + away from bullets), and commit for 45 ticks with `memory.esc` (reuse commit structure with mode 'unstick').

Note in fatal case speed was 105 and displacement ~0 → detected quickly (~0.6s = 36 frames), then escape toward center. Good. But zone override would already handle it. Both reinforce.

Let me combine: `memory.commit = {ang, until, why}`. Zone escape sets commit; hover sets commit if none active; potential field ignored while commit active (except bullet danger for steer magnitude? Let's keep committed direction but still allow slight danger adjustment? No — keep simple, committed for ~50 ticks or until condition met).

Steering for commit:
```
const diff = norm(commit.ang - ca);
const ad = Math.abs(diff);
const turn = clamp(diff / (cfg.turnC*dt*2.2), -1, 1);  // ~0.139 for full? turnC*dt = 0.0633; *2.2 = 0.139 → saturate at |diff|>0.139
const move = ad > 1.2 ? 0.15 : clamp(1 - ad*0.5, 0.35, 1);
```
With turn saturating ±1 and move 0.15 when large diff, tank turns in place mostly, then drives. No sign flip since diff is norm'd and continuous; near ±π, norm flips sign — but with move=0.15 and turn saturating, ca rotates toward... hmm, if diff is exactly π, norm returns π or -π with sign flip → turn alternates → ca stuck at π away. That's still possible if commit.ang ≈ ca + π. Add hysteresis for sign: `if (Math.abs(Math.abs(diff) - Math.PI) < 0.25) turn = memory.turnSign || 1;` and set memory.turnSign when in that band. Actually simpler: use `norm` but if |diff| > 2.8, force turn = (memory.lastTurn >= 0 ? 1 : -1) with memory.lastTurn persisted — ensures rotation continues in one direction until diff resolves. Let me implement:

```
let turn;
if (ad > 2.7) turn = (memory.spin || 1);
else turn = clamp(diff / 0.14, -1, 1);
if (ad > 2.7 && !memory.spinLock) memory.spin = turn >= 0 ? 1 : -1, memory.spinLock = true;
if (ad < 2.4) memory.spinLock = false;
```
Hmm, careful: when ad>2.7 and spin=1, ca increases, diff decreases from π → good. When spin=-1, diff goes from -π toward 0 → also good. Either works. So pick a consistent spin using lastTurn or tick parity. Let me do: `if (ad > 2.7) { if (!memory.spin) memory.spin = (tick % 2 ? 1 : -1); turn = memory.spin; } else memory.spin = 0;`. Actually storing spin with detent: set memory.spin when first entering the band, clear when leaving (ad < 2.4). Fine.

Also normal potential-field steering should use the same `diff` handling to avoid π flip:
```
const diff = norm(bestDir - ca), ad = Math.abs(diff);
let turn = ad > 2.7 ? (memory.spin || 1) : clamp(diff/(cfg.turnC*dt*2), -1, 1);
const move = ad > 1.4 ? 0.25 : clamp(1 - ad*0.55, 0.25, 1);
```
And no reverse by default. But reverse is useful to escape walls — handled by unstick commit (which can pick any direction, and steering turns in place). That's fine because tank can rotate in place presumably (turn with move small). Actually does turning require movement? In these tank sims, chassis rotation is typically `angle += turn * chassisTurnRate * dt` independent of move. So turn-in-place works. Good — that's actually a big realization: we never need reverse to change direction! Just turn in place. The old code used `move = cos(diff)*1.25` which gave reverse when diff > π/2 — causing oscillation. New: turn toward direction, move forward only when aligned. This is cleaner.

Wait, but in the fatal snapshot turn alternates ±1 with move alternating — consistent with π-band flip. New spin detent fixes it.

Potential field scoring - keep most, but:
- zone gradient fixed (no saturation cap or high cap with slope).
- Add `score += 8 * (speedAt/cfg.ts - 1)` maybe 6.
- Keep momentum but reduce `3*cos(ang-ca) + 2*cos(ang-lastDir)` to avoid dithering: use `2*cos(ang - lastDir)` only.
- Add hysteresis bonus to previous chosen direction: `score += 3*cos(ang - memory.lastDir)` (already 2). Set 3.5 maybe. Keep moderate.

Also add explicit "commit to direction for a few frames" hysteresis: `memory.hold` — if last chosen dir within 0.4 rad, add 3. This reduces frame-to-frame flip even with jitter. Let me include jitter removed entirely (use fixed direction set with rotating offset small deterministic, e.g., `jitter = ((tick/7|0)%5)*0.01` — actually constant directions are better for stability). I'll set `jitter = 0` and add 24 directions for finer resolution. N=24, S=6, GAP=6 → 24*6*6 = 864 speedAt/freeAt calls plus paths: 24*6*(paths) ~ maybe 144*10 = 1440 → fine.

Let's also fix `freeAt` check: it uses `tile(G, cc*ts+ts/2, rr*ts+ts/2)` — that's fine.

Also consider `zone` not active early. `shrinking` true → zone active from start? Unknown. Our zone logic only when active.

Now about `zone.radius` shrinking direction: zone center might shift? No info; assume center fixed, radius shrinks. We can estimate target safe radius: `rad = Math.max(cfg.zoneMin, zone.radius || 200)`. With zoneMin 55, at the end the zone radius is 55 — very small. Being within 55 px of center is necessary; note 4 tanks all converge to center → close combat at end. Our controller should position near center early (the zone term with `10*(dz/rad)^3` does that mildly). Let's boost center preference as radius shrinks: `score -= 6*Math.pow(clamp(dz/rad,0,1), 2)` inside zone, plus stronger outside gradient. Also avoid being too close to others at the very end? Actually kills matter; with 55 radius, everyone's within ~110px, and bullets hit quickly. Bullet avoidance helps. Let's add a term preferring being near center when rad small but with some offset from enemies (dmin ~ 150). Current `6*(1-|dmin-320|/320)` prefers 320 distance — at end zone is 55 radius, impossible; it will just penalize close range, fine.

Let me reconsider the engagement distance preference: prefer 320? Bullet flight at 320px is 0.89s, target can dodge. Our own hit rate suffers at long range. But at 320 we're safe-ish. Given survival priority, keep.

Also: `fire` discipline — add:
```
if (shotOK && cd<=0.02) {
  actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
  if (verifyAim(...)) {
    const bt = best && best.hit ? best.t : null;  // bounce shots: use nearest target
    const tconf = ... 
    fire = confidence;
  }
}
```
Define confidence: choose from `targets` the one whose verified trace hits with `actual` angle (we can just recompute). Let me restructure: compute for each target `t` a `hit = traceShot(G,cfg,self,t.angle,t, min(range,d+90))`, store in target list. Then best target selection uses hit. For firing with actual turret angle, we check `verifyAim` (hit any target). Then discipline: 
```
let fireOK = true;
const bt = targets.filter(t=>t.hit && |norm(t.angle-actual)|<0.02)[0] || nearest target;
if (bt) {
   const sp = hyp(bt.e.vx||0, bt.e.vy||0);
   const flight = bt.t;  // seconds
   // dodging risk: fast target with long flight
   if (flight > 0.85 && sp > 0.45*cfg.ts) fireOK = false;
   if (flight > 1.2) fireOK = false;
   if (bt.e.shield > 0 && self.rapid<=0 && bt.e.hp > cfg.dmg) ... still fine, strip shield
}
```
Hmm, but bounce shots have longer flight > 1.2 often; and ricochetHits=1 gave 14 damage. In ffa bounces=1 and ricochetDamageBonus=0, so bounce shots aren't specially rewarded. Keep bounce but allow flight up to 1.6 for bounce? Actually the `traceShot` already verified the hit given constant velocity; long flight means more dodge risk. Let's allow bounce shots only when the target is slow (sp < 0.35*ts) or when we have rapid. Simpler: set `flightCap = bounce ? 1.0 : 0.9`, and require `sp < 0.6*cfg.ts` for bounce. I'll write a helper `fireDecision`.

Actually let's quantify: bulletSpeed 360, cooldown 0.82, tankSpeed 105. At 300px, flight 0.83s, target can move up to 87px — more than hit radius 23. So constant-velocity lead only works if target keeps velocity. Dodgers change velocity when they see the bullet. But our virtual-bullet dodge logic suggests opponents do dodge. Our 8 hits were at close-ish range on doubao (avg engagement 294 though). Hmm.

Better idea: **fire at the target's current position plus a small lead based on velocity scaled by a "dodge discount"**: enemies dodge perpendicular, so leading with full velocity is often wrong; aiming at midpoint between current and fully-led position can catch both. But `traceShot` verifies against full-velocity prediction, so we'd need to modify verification. Let's implement a "dual-check": compute shot hit against three motion models: full lead, half lead (0.5*v), and zero lead (current pos). Score = number of models hit. Require ≥2 of 3 (or ≥1 at close range). This is a smart, verifiable improvement: it makes shots robust to velocity changes (constant-velocity assumption error). Implementation: `traceShot(G,cfg,self,angle,t,maxDist)` currently pushes target by `t.e.vx*flight`. Let me generalize with a `leadScale` parameter: `t = {px,py,e,lead}` and inside use `(t.e.vx||0)*(t.lead==null?1:t.lead)`. Then `verifyAim` can check multiple leads. But careful: solveIntercept's `t.angle` was computed for full lead; checking half-lead with the same angle means the bullet passes at some offset — that's fine, we want robustness.

Let me define:
```
function hitCount(G,cfg,self,angle,targets,maxD) {
  let n=0;
  for (const t of targets) {
    const d = Math.min(cfg.range, hyp(t.px-self.x,t.py-self.y)+520);
    for (const lead of [1,0.55,0]) {
      const tt = {e:t.e, lead:lead, px:t.px, py:t.py};
      if (traceShot(G,cfg,self,angle,tt,Math.min(maxD||d,d))) { n++; break; }  // count target once if any lead hits
    }
  }
  return n;
}
```
Hmm, counting targets hit under any lead gives robustness but a shot that hits target A at lead 0 and target B at lead 1 is ambiguous. Fine.

Actually simpler and more valuable: for each candidate aim angle (direct intercept of each target, and bounce angles), compute a "hit probability score" = fraction of lead models {1, 0.6, 0.2} that hit that target, then choose the angle maximizing it, and fire only if score ≥ 0.66 (2 of 3) OR (score>0 and flight<0.45). This directly addresses low hit rate with reactive dodgers. Let's do that. Cost: for each target (≤3), 3 traces × ~300 iterations = 2700 stepBullet calls per frame. That's maybe 0.5ms. Plus findBounce occasionally. avgMs 0.59 currently; adding ~1ms still fine under 16ms. But we can restrict to every 3rd tick with caching of aim angle. Let's cache: compute firing solution every 3 ticks (or when cooldown ready), store `memory.sol = {angle, score, tick}`. Then aim turret toward it each frame, fire when cooldown ready and current turret angle verified.

Let me structure the shooting module:

```
if (tick - (memory.solTick||-99) >= 3 || memory.sol == null) {
  let cand = [];
  for each target t: cand.push(t.angle)  // full-lead intercept angle
  // also angles at half lead: recompute solveIntercept with scaled velocity? 
  // simpler: angle to (e.x + vx*t*0.6, ...)
  // bounce angle from findBounce (cached)
  for each cand angle:
     score = 0
     for each target t:
        for lead of [1,0.6,0.25]:
           if traceShot(... angle, {e:t.e,lead,...}, maxD) then score += weight (t weight: low hp bonus, close bonus)
     candScore = ...
  pick best; memory.sol = {angle, score}
}
```
This is getting heavy. Let's keep it moderate: 3 targets × 3 angles (direct, half-lead, zero-lead) = 9 candidate angles × 3 lead models × 3 targets = 81 traces × ~200 iterations ≈ 16k stepBullet calls per solve, every 4 ticks → ~4k/frame. Each stepBullet does a tile lookup etc. Might be ~1-2ms. Current avgMs 0.59, maxMs 3.5. Risk of timeout 16ms — with 4x cost, max maybe 8-10ms. Acceptable but let's reduce: candidates = direct angle for each target + bounce candidate = up to 4 angles; lead models = [1, 0.55, 0]; targets = all (≤3); maxDist = min(range, dist+120). traceShot iterations ≈ ceil((dist+120)/4)*2 ≈ 200 for dist=300. So 4*3*3*200 = 7200 stepBullet per solve every 4 ticks = 1800/frame. Fine.

Let me now write the final code. I'll rewrite from the existing base with modifications. Keep all helpers, modify `traceShot` to accept `t.lead`, add `findBounce` (N=16), add `shootSolution`, add zone/commit logic, fix steering.

Let me write out the code:

```javascript
/* HY-4 R2：生存优先 · 反震荡转场 · 多模型弹道置信度开火 */
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function derive(state, self) { ... same ... }
function makeGrid ... tile ... solid ... freeAt ... speedAt ... los ... stepBullet ... bulletPaths ... solveIntercept ... 
```

I'll keep most functions identical (they're proven: no timeouts, no errors) and modify only what's needed. Let me carefully produce the complete final code.

For `traceShot`, add lead:
```
const lv = t.lead == null ? 1 : t.lead;
const ex = t.e ? t.e.x + (t.e.vx || 0) * flight * lv : t.px;
const ey = t.e ? t.e.y + (t.e.vy || 0) * flight * lv : t.py;
```
Note when `t.e` is null (shouldn't happen), uses px/py.

`verifyAim` replaced by `shotConfidence`:
```
function shotConf(G, cfg, self, angle, targets) {
  let best = 0, bestT = null;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 140);
    let n = 0;
    for (let q = 0; q < LEADS.length; q++) {
      const tt = { e: t.e, lead: LEADS[q], px: t.px, py: t.py };
      if (traceShot(G, cfg, self, angle, tt, d)) n++;
    }
    const conf = n / LEADS.length;
    const w = conf * (1 + 0.6 * (1 - clamp((t.e.hp||0)/(t.e.maxHp||cfg.hp),0,1))) * (1 - 0.25*clamp(t.t/1.2,0,1));
    if (w > best) { best = w; bestT = {t:t, conf:conf}; }
  }
  return bestT;
}
```
LEADS = [1, 0.55, 0.1]. With 3 models, conf ∈ {0,1/3,2/3,1}. Fire if conf >= 2/3 (or conf>=1/3 and t.t < 0.42). That should raise hit rate.

Solution search:
```
function solveShot(G, cfg, self, targets, bounceAng) {
  const cands = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    cands.push(t.angle);
    // half-lead angle
    const mx = self.x + Math.cos(t.angle)*0, ... 
    const hx = t.e.x + (t.e.vx||0)*t.t*0.55, hy = t.e.y + (t.e.vy||0)*t.t*0.55;
    cands.push(Math.atan2(hy - self.y, hx - self.x));
  }
  if (bounceAng != null) cands.push(bounceAng);
  let best = null;
  for (...) {
    const s = shotConf(G,cfg,self,ang,targets);
    if (s && s.conf>0) {
      const sc = s.conf*10 + ... - small turret turn cost
      if (sc > bestSc) best = {angle:ang, conf:s.conf, t:s.t};
    }
  }
  return best;
}
```
Careful: turret turn cost should be applied at fire decision rather than solution (since we aim over multiple frames). But adding a mild preference is okay.

Then in think:
```
if (tick - (memory.solTick||-99) >= 4 || !memory.sol) {
  memory.sol = solveShot(G,cfg,self,targets, bounce?bounce.angle:null);
  memory.solTick = tick;
}
let aimAngle = memory.sol ? memory.sol.angle : (best ? best.t.angle : tur);
let fire = false;
if (memory.sol && (self.cooldown==null || self.cooldown<=0.02)) {
  const mt = cfg.turnT*dt + 1e-6;
  const actual = tur + clamp(norm(aimAngle-tur), -mt, mt);
  const s = shotConf(G,cfg,self,actual,targets);
  if (s) {
    const ok = s.conf >= 0.66 || (s.conf >= 0.33 && s.t.t < 0.45);
    fire = ok;
  }
}
```
Note `shotConf` returns bestT with conf; s.t is intercept info. Good. This means we fire only when the *actual* turret angle this frame yields a robust hit. Nice.

Bounce search: keep findBounce but make it return angle; use `traceShot` with `t.lead=1` default (t objects from targets have e and no lead field → lead defaults 1). Fine.

Actually `findBounce` currently loops N=18 angles × up to 2 targets with `d = min(range, dist+500)` → iter up to ~ (1800/4)*2 = 900 → 18*2*900 = 32k stepBullet when ready and no direct hit. That's heavy every 6 ticks. Let's reduce: N=16, targets nearest 1, d = min(range, dist+260) → 16*1*(~550)*... ~9k. Fine. And only search when no robust direct solution (memory.sol == null or conf < 0.33) and cooldown ready-ish. Let's do `if ((!memory.sol || memory.sol.conf < 0.33) && ready && tick - (memory.bounceTick||-99) >= 10)`.

Now zone/commit steering module. Let me write helper:

```
function clearance(G, cfg, x, y, ang, len) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let c = 0;
  for (let d = 12; d <= len; d += 12) {
    if (!freeAt(G, x + dx*d, y + dy*d, cfg.pad)) break;
    c = d;
  }
  return c;
}
function zoneEscape(G, cfg, self, zone, paths, K, dt) {
  const rad = Math.max(cfg.zoneMin, zone.radius || 200);
  const dz = hyp(self.x - zone.x, self.y - zone.y);
  const safe = Math.max(cfg.zoneMin * 0.7, rad - cfg.tr - 30);
  if (dz <= safe) return null;  // safe enough
  const base = Math.atan2(zone.y - self.y, zone.x - self.x);
  let best = null, bv = -Infinity;
  for (let i = -6; i <= 6; i++) {
    const ang = base + i * 0.16;
    const cl = clearance(G,cfg,self.x,self.y,ang,150);
    if (cl < 36) continue;
    const nx = self.x + Math.cos(ang)*cl, ny = self.y + Math.sin(ang)*cl;
    const nd = hyp(nx-zone.x, ny-zone.y);
    let v = (dz - nd) * 3 + cl*0.12;
    // bullet danger along first 0.5s
    let danger = 0;
    for (let m=0;m<paths.length;m++){
      const p=paths[m];
      for (let k=0;k<=Math.min(K,30);k+=6){ const pt=p.pts[k]; if(!pt) break;
        const d=hyp(nx-pt.x,ny-pt.y); if(d<40) danger += p.w*(1-d/40); }
    }
    v -= danger*18;
    if (v>bv){bv=v;best=ang;}
  }
  return best;
}
```
Note clearance requires freeAt at 12px increments; if the tank itself is inside a wall-adjacent spot, pad = tr+2 = 20, so freeAt at current pos might be false (nearWall false in snapshot, so fine).

Commit logic in think:
```
let commit = memory.commit;
if (commit && tick >= commit.until) commit = null;
// refresh zone escape each frame if outside
const zEsc = (zone && zone.active) ? zoneEscape(...) : null;
if (zEsc != null) {
  if (!commit || commit.why !== 'zone') commit = {ang: zEsc, until: tick+50, why:'zone'};
  else { commit.ang = zEsc; commit.until = tick+50; }  // refresh
}
if (commit && commit.why==='zone' && zone && zone.active) {
  const rad = Math.max(cfg.zoneMin, zone.radius||200);
  if (hyp(self.x-zone.x,self.y-zone.y) < Math.max(cfg.zoneMin*0.7, rad-cfg.tr-70)) commit=null;
}
// hover detection
...
if (hover && !commit) { choose unstick ang; commit = {ang, until: tick+45, why:'stuck'}; }
memory.commit = commit;
```

Then if commit, steering uses commit.ang (with spin detent). Else potential field for bestDir, then same steering conversion.

Also note: while committed to zone escape, we might still want to dodge bullets; the escape angle selection includes danger term, and refreshed every 6 ticks (we can recompute each frame — cost moderate). Let's recompute zoneEscape every 4 ticks and store; use stored angle otherwise. Actually recomputing each frame is ~13 angles × 13 clearance steps + ~13*6*paths → trivial. Fine, do each frame but with path loop limited.

Let me also handle `zone.active` false but `shrinking` true — no info; skip.

Now the potential field zone gradient:
```
const rad = Math.max(cfg.zoneMin, zone.radius||200);
const safe = Math.max(cfg.zoneMin*0.7, rad - cfg.tr - 24);
const dz = hyp(x-zone.x, zone.y-y);
const pen = Math.max(0, dz - safe) * 1.1 + 7*Math.pow(clamp(dz/rad,0,1),3);
pen *= cfg.zoneDmg/8;
if (pen > zonePen) zonePen = pen;
```
No saturation. At dz=475, rad=178: pen = (475-130)*1.1 + 7 = 387. Across directions difference ~ 1.1*63 = 69 → dominates momentum (5). Good. And add final-position term `score -= 0.5 * max(0, dzEnd - safe)*1.1`? The max-over-j already handles outward direction well (max at j=6 = 63px further → +69). For inward direction, max at j=1 = start (0 improvement counted in max) — so inward gets pen(start) and outward gets pen(start+63); difference 69. Good enough.

But careful: `zonePen` is max over the 6 sampled positions; for inward direction, the first sample (j=1) is 10px in, so pen ≈ start - 11; outward j=6 gives start + 69. Total spread ~80. Good.

Also add a center-hugging term when rad small: `7*(dz/rad)^3` at rad=55 and dz=50 → 7*0.75=5.25, not huge. Add `score -= pen` where pen includes that. Fine.

Now, let me double-check `bulletPaths` virtual-bullet generation: uses `e.cooldown <= 0.12`; cooldown field likely is remaining seconds. When ready, ~0. Good.

One more improvement: **don't wander into mud** (11.42% mud ratio): `score += 3*(speedAt(...)/cfg.ts - 1)` gives mud -1.35, boost +1.35. Modest. Increase to 6 → mud -2.7. Also add mud penalty along path samples: for each j, `score -= 2*(1 - speedAt(G,cfg,x,y)/cfg.ts)` → mud costs 0.45 per sample ×6 = 2.7. Fine, add.

Let's also consider the "首杀" honor and early kill contest. Our target scoring already prefers low hp and close. doubao dies early to gemini in match 1 — we dealt 0 damage to doubao in match 1. Could we contest? Hard to guarantee. The bigger win is survival + hp.

Let me also double-check the ranking rule: "常规模式存活优先。限时仍存活的按击杀、剩余血量排序，阵亡的按生存时间排序". So surviving to 4500 with 1 kill and hp>0 beats gemini's 0 kills 100hp in match 2. In match 1 gemini had 1 kill; we had 0 → even with 100 hp we'd rank 2. So match 1 improvement requires a kill (likely on doubao before gemini at tick 688, or on gpt later). gpt-6-3-astra took 0 damage from everyone in match 1 — hard to kill. gemini took 0. So the only killable target is doubao who dies at 687. Contesting that kill is worth 1 point + possibly a win. Our early game: 75 shots across 2 matches ≈ 37 per match, 8 hits in match 2. In match 1 hitRate 0 — we never hit anyone. Why? Map 0 十字要塞 (cross fortress) has steel walls blocking; 4% blocked shot ratio. Maybe our `verifyAim` prevented firing (good) but no clear shots. Also we took 56 damage from gpt. So map 0 is a steel-heavy map where direct shots are hard. Bounce shooting (1 ricochet hit total) might help. Our new solution search includes bounce candidates.

Let me make sure `findBounce` returns an angle that `solveShot` includes, and that `shotConf` can verify bounce angles with lead models — yes since traceShot traces the full path including bounce.

One risk: `traceShot` with `maxDist` = min(range, dist+140) for direct shots might be too short for bounce shots whose path is longer than the straight-line distance + 140. For bounce candidates, pass a larger maxD. Let me handle: in `shotConf`, `d = Math.min(cfg.range, hyp(...)+ (bounce? 420 : 140))` — but shotConf doesn't know if angle is bounce. Just use `+ 420` for all; cost higher but safe. Actually `cfg.range = bs*bl = 360*5 = 1800`, so d ≈ 720 for a 300px target — trace iterations = ceil(720/4)*2 = 360. × 4 cands × 3 leads × 3 targets = 13k stepBullet per solve, every 4 ticks → 3.2k/frame. Probably ~1-2 ms. Let's use `+ 260` and for bounce candidates `+ 520`. I'll just use `+ 300` uniformly and set findBounce's `d` similarly. Fine.

Let me also gate solveShot to run every 4 ticks AND when cooldown ready (cooldown>0 mostly). Actually cooldown is 0.82s = 49 ticks; solving every 4 ticks wastes CPU. Solve every 4 ticks is fine but let's do every 5. With `rapid`, cooldown 0.41 → 25 ticks. Fine.

Actually there's a subtlety: `aimAngle` is the turret world angle we command; turret turns at `turretTurnRate*dt = 0.108 rad/frame`, quite fast. If we aim at a stale solution for 4 ticks (0.067s), targets move ~7px — small. Good. But for robust firing we recompute `shotConf` at the actual angle each frame when cooldown ready — good.

Let's also add a "don't fire into brick/steel at muzzle" check — `traceShot` starts at `off = tr+3 = 21px` from center, and `stepBullet` handles tile collisions; `verifyAim`/`shotConf` handles it. blocked shot ratio 4% — could add explicit muzzle check: `if (!freeAt(G, self.x+cos(aim)*24, self.y+sin(aim)*24, 3))` skip fire. Actually `traceShot` would return null if steel at start (stepBullet reverses velocity but still counts travelled... hmm, `stepBullet` on steel doesn't move p, `travelled += hyp(p.x-bx,p.y-by)` = 0, so infinite-ish loop until iter exhausted; with `iter` bounded, returns null. Fine.)

Let me now also handle `self.shield`/`shieldRegen`, `self.rapid` — rapid shortens cooldown: our firing uses `self.cooldown` directly, so fine. Rapid pickup priority already there.

Now write the final answer sections:

## 复盘与思考
- Data: rank2, 4 pts, 0 wins; 75 shots/8 hits (10.67%), 100 dmg dealt (all on doubao), 156 taken, 58 zone; hit rate 0 on 十字要塞, 砖墙迷宫 hitRate 0.8 but died at tick 2374 outside zone.
- Root cause of death: 致命瞬间 shows no incoming bullets, nearest enemy 410+ px, hp dropping exactly 2/15 frames (8 hp/s = zoneDamagePerSec), position x 141-155, y 590-593 over 140 frames while speed 105 → zero net displacement. commands move/turn alternate ±1 → steering oscillation. Two code bugs: (a) `move = clamp(cos(diff)*1.25,-1,1)` with `norm` at diff≈±π flips turn sign each frame → reverse-in-place thrash; (b) zone penalty `70 + min(60,(dz-rad)*0.8)` saturates at 130 when >75px outside → no inward gradient, so potential field gave no escape direction. Hover not caught by stuckRatio (0.6%) because "有移动指令但位移不足" measured per-frame displacement at full speed.
- Misjudgment last round: I bet on 提前量+一次折射 as the win condition ("胜负押在提前量与一次折射上"), but the rules make survival the primary key; among 4500-tick survivors, kills then hp decide. gemini-neon won both with 100 hp and 0 damage taken. My 4% blocked shots and 10.67% hit rate show that aggressive long-range fire was a low-value bet; the real loss was 58 zone damage and the tick-2374 death, which cost the match-2 win (surviving with 1 kill = 5 pts vs actual 2).
- Alternatives abandoned: (1) stronger bounce search / more折射 — bounces=1, ricochetDamageBonus=0 in ffa, only 1 ricochet hit for 14 dmg all round; keep as occasional candidate, not main bet. (2) pure camp-in-center — with zoneMin 55 and 4 tanks converging, need bullet avoidance, not static camping. (3) chasing gemini/gpt — both took 0 damage from me and gpt took 0 from everyone; they're evasive; not worth the exposure. (4) general reverse-based unstick — replaced by turn-in-place since chassisTurnRate is independent of move.
- This round's bet: (a) smooth unbounded zone gradient + committed zone escape with spin detent + hover detection; (b) fire only on multi-lead-model confidence ≥2/3; (c) keep cover/boost/pickup potential field. Validation metrics: zoneDamageTaken → ~0, deaths → 0, survivalTicks 4500 both matches, hitRate > 20%, damageTaken < 60, stuckRatio stays <1%, no timeouts/errors (avgMs < 4).
- Assumptions/unknowns: zone center assumed fixed (no spec of movement); zone.radius shrink law from zoneShrinkRate=6 assumed px/s; opponent dodge model unknown (we only know gpt's "来弹已读" and gemini's 0 damage taken); no evidence enemies can be reliably led at >0.8s flight, hence multi-lead confidence. No fake wins claimed.

Note the instruction: 首轮列出假设 — this is round 1 复盘 (round 2 design? "第 1 轮 · HY 4 战术复盘"). Actually first round's data given; I should list assumptions since "首轮列出假设" — we're writing the first review, so list assumptions about the engine. I'll include an explicit 假设 line.

## 战术笔记 — long-term memo. Should include concrete bug facts, parameter values, validation questions. Keep it as 机密手记 notes.md update (whole rewrite).

## 赛后发言 — 1-2 sentences public, ≤ reasonable. Not too boastful.

## say (车载无线电) — optional, ≤24 chars each. I'll keep two similar messages, updated to reflect new strategy:
- tick<3: '全图视野，先活到终圈再算账' (13 chars)
- zone outside: '圈外不恋战，锁定中心直线脱离' (14)
- hp<35: '残血找维修，绕钢墙' 
- hover: '别原地打转，转向即走'
Keep ≤24 chars — fine.

Now let's write the actual full controller code carefully. I need to be meticulous about syntax and completeness.

Let me draft the whole code:

```javascript
/* HY-4 R2 控制器：生存优先 · 抗震荡转场 · 多模型置信度射击 */
const TAU = Math.PI * 2;
const LEADS = [1, 0.55, 0.1];
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, m = state.modeConfig || {};
  const T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || 360, tr = c.tankRadius || self.radius || 18;
  const br = c.bulletRadius || 3;
  return {
    ts: r.tankSpeed || 105, bs: bs, bl: c.bulletLifeSec || 5,
    range: bs * (c.bulletLifeSec || 5), leadCap: c.bulletLifeSec || 5,
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: br, tr: tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: m.mudSpeedScale != null ? m.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    pickupR: c.pickupRadius || 12,
    zoneDmg: m.zoneDamagePerSec != null ? m.zoneDamagePerSec : 8,
    zoneShrink: m.zoneShrinkRate != null ? m.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: m.hillRadius || 92, hillWindow: m.hillShiftSec || 18,
    hillTarget: m.targetScore || 100, hillPps: m.kothPointsPerSec || 10,
    dodgeR: tr + br + 11, pad: tr + 2,
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts: ts, cols: a.cols || 28, rows: a.rows || 18,
           grid: a.grid || [], ST: ST, BR: BR, MU: MU, BO: BO };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) {
  const ts = G.ts;
  const c0 = Math.floor((x - pad) / ts), c1 = Math.floor((x + pad) / ts);
  const r0 = Math.floor((y - pad) / ts), r1 = Math.floor((y + pad) / ts);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const t = tile(G, cc * ts + ts / 2, rr * ts + ts / 2);
    if (!solid(G, t)) continue;
    const nx = clamp(x, cc * ts, cc * ts + ts), ny = clamp(y, rr * ts, rr * ts + ts);
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < pad * pad) return false;
  }
  return true;
}
function speedAt(G, cfg, x, y) {
  const t = tile(G, x, y);
  if (t === G.MU) return cfg.ts * cfg.mud;
  if (t === G.BO) return cfg.ts * cfg.boost;
  return cfg.ts;
}
function los(G, x0, y0, x1, y1, step) {
  const d = hyp(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (step || 10)));
  for (let i = 1; i <= n; i++) {
    const q = i / n;
    if (solid(G, tile(G, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q))) return false;
  }
  return true;
}
function stepBullet(G, cfg, p, dt) {
  const v = hyp(p.vx, p.vy) || 1;
  const n = Math.max(1, Math.ceil(v * dt / Math.max(2, cfg.step)));
  for (let i = 0; i < n; i++) {
    const sx = p.vx * dt / n, sy = p.vy * dt / n;
    const nx = p.x + sx, ny = p.y + sy;
    const tn = tile(G, nx, ny);
    if (tn === G.BR) { p.alive = false; return; }
    if (tn === G.ST) {
      const sh = tile(G, nx, p.y) === G.ST, sv = tile(G, p.x, ny) === G.ST;
      if (sh && !sv) p.vx = -p.vx;
      else if (sv && !sh) p.vy = -p.vy;
      else { p.vx = -p.vx; p.vy = -p.vy; }
      p.nb++;
      if (p.nb > p.maxB) { p.alive = false; return; }
      continue;
    }
    p.x = nx; p.y = ny;
  }
}
function bulletPaths(G, cfg, self, enemies, bullets, K, dt) {
  const paths = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const p = { x: b.x, y: b.y, vx: b.vx || 0, vy: b.vy || 0,
                nb: b.bounces || 0,
                maxB: b.maxBounces != null ? b.maxBounces : cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 1, dmg: b.damage || cfg.dmg });
  }
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.cooldown == null || e.cooldown > 0.12) continue;
    const d = hyp(e.x - self.x, e.y - self.y);
    if (d > 760 || !los(G, e.x, e.y, self.x, self.y, 10)) continue;
    const t = d / cfg.bs;
    const ang = Math.atan2(self.y + (self.vy || 0) * t - e.y,
                           self.x + (self.vx || 0) * t - e.x);
    const off = (e.radius || cfg.tr) + 3;
    const p = { x: e.x + Math.cos(ang) * off, y: e.y + Math.sin(ang) * off,
                vx: Math.cos(ang) * cfg.bs, vy: Math.sin(ang) * cfg.bs,
                nb: 0, maxB: cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 0.5, dmg: cfg.dmg });
  }
  return paths;
}
function solveIntercept(self, e, cfg, guess) { ... same ... }
function traceShot(G, cfg, self, angle, t, maxDist) {
  const off = cfg.tr + 3;
  const p = { x: self.x + Math.cos(angle) * off, y: self.y + Math.sin(angle) * off,
              vx: Math.cos(angle) * cfg.bs, vy: Math.sin(angle) * cfg.bs,
              nb: 0, maxB: cfg.maxB, alive: true };
  const hitR = (t.e && t.e.radius ? t.e.radius : cfg.tr) + cfg.br + 2;
  const sub = Math.max(2, cfg.step);
  const iter = Math.ceil(maxDist / sub) * 2 + 8;
  const lv = t.lead == null ? 1 : t.lead;
  let travelled = 0;
  for (let i = 0; i < iter && p.alive; i++) {
    const bx = p.x, by = p.y;
    stepBullet(G, cfg, p, sub / cfg.bs);
    if (!p.alive) return null;
    travelled += hyp(p.x - bx, p.y - by);
    const flight = travelled / cfg.bs;
    const ex = t.e ? t.e.x + (t.e.vx || 0) * flight * lv : t.px;
    const ey = t.e ? t.e.y + (t.e.vy || 0) * flight * lv : t.py;
    if (hyp(p.x - ex, p.y - ey) <= hitR) return { dist: travelled, angle: angle };
    if (travelled > maxDist) return null;
  }
  return null;
}
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 16, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    const t = targets[0];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 420);
    const h = traceShot(G, cfg, self, ang, t, d);
    if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist };
  }
  return best;
}
/* 多提前量模型命中置信度：抵抗目标见弹变向 */
function shotConf(G, cfg, self, angle, targets) {
  let best = null, bv = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 300);
    let n = 0;
    for (let q = 0; q < LEADS.length; q++) {
      const tt = { e: t.e, lead: LEADS[q], px: t.px, py: t.py };
      if (traceShot(G, cfg, self, angle, tt, d)) n++;
    }
    if (!n) continue;
    const conf = n / LEADS.length;
    const v = conf * (1 + 0.5 * (1 - clamp((t.e.hp || 0) / (t.e.maxHp || cfg.hp), 0, 1)))
              * (1 - 0.2 * clamp(t.t / 1.2, 0, 1));
    if (v > bv) { bv = v; best = { t: t, conf: conf }; }
  }
  return best;
}
function solveShot(G, cfg, self, targets, tur, bounceAng) {
  const cands = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    cands.push(t.angle);
    const hx = t.e.x + (t.e.vx || 0) * t.t * 0.55;
    const hy = t.e.y + (t.e.vy || 0) * t.t * 0.55;
    cands.push(Math.atan2(hy - self.y, hx - self.x));
  }
  if (bounceAng != null) cands.push(bounceAng);
  let best = null, bv = 0;
  for (let i = 0; i < cands.length; i++) {
    const s = shotConf(G, cfg, self, cands[i], targets);
    if (!s) continue;
    const v = s.conf * 10 + 0.6 * (1 - clamp(Math.abs(norm(cands[i] - tur)) / Math.PI, 0, 1));
    if (v > bv) { bv = v; best = { angle: cands[i], conf: s.conf, t: s.t }; }
  }
  return best;
}
/* 候选方向净空 */
function clearance(G, cfg, x, y, ang, len) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let c = 0;
  for (let d = 12; d <= len; d += 12) {
    if (!freeAt(G, x + dx * d, y + dy * d, cfg.pad)) break;
    c = d;
  }
  return c;
}
/* 圈外/贴边：找一条能真正向中心位移的直线 */
function zoneEscape(G, cfg, self, zone, paths, K) {
  const rad = Math.max(cfg.zoneMin, zone.radius || 200);
  const dz = hyp(self.x - zone.x, self.y - zone.y);
  const safe = Math.max(cfg.zoneMin * 0.7, rad - cfg.tr - 30);
  if (dz <= safe) return null;
  const base = Math.atan2(zone.y - self.y, zone.x - self.x);
  let best = null, bv = -Infinity;
  for (let i = -6; i <= 6; i++) {
    const ang = base + i * 0.16;
    const cl = clearance(G, cfg, self.x, self.y, ang, 156);
    if (cl < 36) continue;
    const nx = self.x + Math.cos(ang) * cl, ny = self.y + Math.sin(ang) * cl;
    let v = (dz - hyp(nx - zone.x, ny - zone.y)) * 3 + cl * 0.12;
    let danger = 0;
    for (let m = 0; m < paths.length; m++) {
      const p = paths[m];
      for (let k = 0; k <= Math.min(K, 30); k += 6) {
        const pt = p.pts[k];
        if (!pt) break;
        const d = hyp(nx - pt.x, ny - pt.y);
        if (d < 44) danger += p.w * (1 - d / 44);
      }
    }
    v -= danger * 16;
    if (v > bv) { bv = v; best = ang; }
  }
  return best;
}
```

Then think:

```javascript
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60, tick = state.tick || 0;

  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.commit = null; memory.sol = null; memory.win = [];
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(function (e) { return e.hp > 0; });
  const bullets = state.bullets || [], pickups = state.pickups || [], zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;
  const zon = zone && zone.active ? zone : null;
  const zrad = zon ? Math.max(cfg.zoneMin, zon.radius || 200) : 0;
  const zsafe = Math.max(cfg.zoneMin * 0.7, zrad - cfg.tr - 30);
  const zdz = zon ? hyp(self.x - zon.x, self.y - zon.y) : 0;

  const targets = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const t = solveIntercept(self, e, cfg, Math.atan2(e.y - self.y, e.x - self.x));
    t.e = e;
    targets.push(t);
  }

  /* 折射只在无可靠直射时搜索并限流 */
  let bounceAng = null;
  if (cfg.maxB >= 1) {
    const ready = (self.cooldown == null || self.cooldown <= 0.3);
    if ((!memory.sol || memory.sol.conf < 0.33) && ready && tick - (memory.bounceTick || -99) >= 10) {
      const order = targets.slice().sort(function (p, q) { return p.dist - q.dist; }).slice(0, 1);
      const b = findBounce(G, cfg, self, order);
      memory.bounceTick = tick;
      memory.bounce = b ? { angle: b.angle, tick: tick } : null;
    }
    if (memory.bounce && tick - memory.bounce.tick <= 24) bounceAng = memory.bounce.angle;
  }

  /* 射击解：多提前量模型置信度，炮塔实际可达角复核 */
  if (tick - (memory.solTick == null ? -99 : memory.solTick) >= 4 || !memory.sol) {
    memory.sol = solveShot(G, cfg, self, targets, tur, bounceAng);
    memory.solTick = tick;
  }
  const aimAngle = memory.sol ? memory.sol.angle : tur;
  let fire = false;
  if (memory.sol && (self.cooldown == null || self.cooldown <= 0.02)) {
    const mt = cfg.turnT * dt + 1e-6;
    const actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
    const s = shotConf(G, cfg, self, actual, targets);
    if (s && (s.conf >= 0.66 || (s.conf >= 0.33 && s.t.t < 0.45))) fire = true;
  }

  const K = Math.min(72, Math.ceil(1.0 / dt));
  const paths = bulletPaths(G, cfg, self, enemies, bullets, K, dt);

  /* 悬停检测：有速度指令却无净位移（stuckRatio 抓不到） */
  if (tick % 6 === 0) {
    if (!memory.win) memory.win = [];
    memory.win.push({ x: self.x, y: self.y });
    if (memory.win.length > 7) memory.win.shift();
  }
  let hover = false;
  if (memory.win && memory.win.length >= 7) {
    const w0 = memory.win[0], w1 = memory.win[memory.win.length - 1];
    hover = hyp(w1.x - w0.x, w1.y - w0.y) < 26 && Math.abs(memory.lastMove || 0) > 0.4;
  }

  /* 提交式转向：圈外脱险 / 悬停脱困，期间忽略势场抖动 */
  let commit = memory.commit;
  if (commit && tick >= commit.until) commit = null;
  if (zon && zdz > zsafe) {
    const esc = zoneEscape(G, cfg, self, zon, paths, K);
    if (esc != null) commit = { ang: esc, until: tick + 50, why: 'zone' };
  } else if (commit && commit.why === 'zone' && zon && zdz < zsafe - 40) commit = null;
  if (hover && !commit) {
    let ba = ca, bv = -Infinity;
    for (let i = 0; i < 16; i++) {
      const ang = i * TAU / 16;
      const cl = clearance(G, cfg, self.x, self.y, ang, 144);
      let v = cl * 0.2 + 2 * Math.cos(ang - ca);
      if (zon) v += (zdz - hyp(self.x + Math.cos(ang) * cl - zon.x,
                               self.y + Math.sin(ang) * cl - zon.y)) * 2;
      if (v > bv) { bv = v; ba = ang; }
    }
    commit = { ang: ba, until: tick + 45, why: 'stuck' };
    memory.win = [];
  }
  memory.commit = commit;

  let bestDir = null;
  if (commit) bestDir = commit.ang;
  else {
    /* 道具权重 */
    let bp = null, bpScore = 0;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      let w = 0;
      if (p.type === 'heal') w = self.hp < cfg.hp * 0.65 ? 1.5 : (self.hp < cfg.hp ? 0.7 : 0.15);
      else if (p.type === 'shield') w = self.shield > 0 ? 0.25 : 1.3;
      else if (p.type === 'rapid') w = self.rapid > 0 ? 0.3 : 1.1;
      else w = 0.6;
      const d = hyp(p.x - self.x, p.y - self.y);
      if (d > 520) w *= 0.3;
      if (zon && hyp(p.x - zon.x, p.y - zon.y) > zrad - 20) w *= 0.25;
      const s = w / (1 + d / 260);
      if (s > bpScore) { bpScore = s; bp = { x: p.x, y: p.y, w: w }; }
    }

    /* 24 方向势场：圈外线性无饱和梯度 + 弹道避险 */
    const N = 24, S = 6, GAP = 6;
    let bestVal = -Infinity;
    for (let i = 0; i < N; i++) {
      const ang = i * TAU / N;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let x = self.x, y = self.y, valid = true, score = 0, zonePen = 0;
      for (let j = 1; j <= S; j++) {
        for (let q = 0; q < GAP; q++) {
          const sp = speedAt(G, cfg, x, y);
          x += dx * sp * dt; y += dy * sp * dt;
        }
        if (!freeAt(G, x, y, cfg.pad)) { valid = false; break; }
        score -= 2 * (1 - speedAt(G, cfg, x, y) / cfg.ts);
        const k = Math.min(K, j * GAP);
        for (let m = 0; m < paths.length; m++) {
          const p = paths[m], pt = p.pts[k];
          if (!pt) continue;
          const d = hyp(x - pt.x, y - pt.y), R = cfg.dodgeR;
          if (d < R) score -= p.w * 46 * (1 - d / R) * (1.25 - 0.1 * j) * (p.dmg / cfg.dmg);
          else if (d < 2 * R) score -= p.w * 5 * (1 - d / (2 * R));
        }
        if (zon) {
          const dz = hyp(x - zon.x, y - zon.y);
          const pen = (Math.max(0, dz - zsafe) * 1.1 + 7 * Math.pow(clamp(dz / zrad, 0, 1), 3)) * (cfg.zoneDmg / 8);
          if (pen > zonePen) zonePen = pen;
        }
      }
      if (!valid) continue;
      score -= zonePen;
      let dmin = Infinity, cross = 0;
      for (let m = 0; m < enemies.length; m++) {
        const e = enemies[m], d = hyp(x - e.x, y - e.y);
        if (d < dmin) dmin = d;
        if (d < 620 && los(G, e.x, e.y, x, y, 14)) cross++;
      }
      if (dmin < Infinity) {
        score += 6 * (1 - clamp(Math.abs(dmin - 320) / 320, 0, 1));
        if (dmin < 120) score -= 22 * (120 - dmin) / 120;
        score -= 2.5 * Math.max(0, cross - 1);
      }
      if (memory.sol && memory.sol.t) score += los(G, x, y, memory.sol.t.px, memory.sol.t.py, 14) ? 4 : -1.5;
      if (bp) score += bp.w * 10 * (1 - clamp(hyp(x - bp.x, y - bp.y) / 420, 0, 1));
      if (cfg.mode === 'koth' && state.hill && state.hill.active) {
        const dh = hyp(x - state.hill.x, y - state.hill.y);
        score += 9 * (1 - clamp(dh / 320, 0, 1)) + (dh < cfg.hillR ? 6 : 0);
      }
      let cover = 0;
      if (tile(G, x + 50, y) === G.ST) cover++;
      if (tile(G, x - 50, y) === G.ST) cover++;
      if (tile(G, x, y + 50) === G.ST) cover++;
      if (tile(G, x, y - 50) === G.ST) cover++;
      score += 1.2 * cover;
      score += 3.5 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
      score += 6 * (speedAt(G, cfg, self.x + dx * 30, self.y + dy * 30) / cfg.ts - 1);
      if (score > bestVal) { bestVal = score; bestDir = ang; }
    }
    if (bestDir == null) {
      let bv = -Infinity;
      const dd = [22, 44, 66];
      for (let i = 0; i < N; i++) {
        const ang = i * TAU / N;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        let sc = 0;
        for (let j = 0; j < dd.length; j++) {
          if (freeAt(G, self.x + dx * dd[j], self.y + dy * dd[j], cfg.pad)) sc += dd[j] / 22;
          else break;
        }
        sc += 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
        if (sc > bv) { bv = sc; bestDir = ang; }
      }
    }
  }
  if (bestDir == null) bestDir = ca;
  memory.lastDir = bestDir;

  /* 转向即走，不再用 cos(diff) 倒车；π 邻域自旋消抖 */
  const diff = norm(bestDir - ca), ad = Math.abs(diff);
  let turn;
  if (ad > 2.7) {
    if (!memory.spin) memory.spin = 1;
    turn = memory.spin;
  } else {
    memory.spin = 0;
    turn = clamp(diff / (cfg.turnC * dt * 2), -1, 1);
  }
  const move = ad > 1.4 ? 0.25 : clamp(1 - ad * 0.55, 0.25, 1);
  memory.lastMove = move;

  let say;
  if (tick - (memory.lastSay == null ? -1000 : memory.lastSay) > 200) {
    let msg = null;
    if (tick < 3) msg = '全图视野，先活到终圈';
    else if (zon && zdz > zsafe) msg = '圈外不恋战，直线回中心';
    else if (hover || (memory.commit && memory.commit.why === 'stuck')) msg = '别原地打转，转向即走';
    else if (self.hp < 35) msg = '残血找维修，绕钢墙';
    if (msg) { say = msg; memory.lastSay = tick; }
  }
  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```

Check: `memory.spin` set to 1 when ad>2.7; but if diff is -π-ish (norm returns -π... norm returns in (-π,π], so -π becomes -π? norm(-π): a%TAU=-π, not > π, not < -π → returns -π). So ad=π possible with diff=-π; spin=1 → ca increases → diff = norm(bestDir - ca) decreases from -π toward... if ca increases and bestDir fixed, diff = bestDir - ca decreases from -π (i.e., -3.14 → -3.2 → wraps to +3.08). So spin=1 with diff=-π moves diff toward -π-ε → wraps to +π-ε, still >2.7, continues increasing ca → diff decreases to 0 eventually. Good, spin=1 always works to rotate ca up, diff decreases monotonically (mod wrap). Actually as ca increases by 0.0633/frame, diff = norm(bestDir-ca) decreases by 0.0633 (wrapping once). Yes, from -π to -π+... hmm: diff=-π initially. ca += 0.0633 → diff = bestDir - ca = -π - 0.0633 → norm → +π - 0.0633 (since -3.2049 + 2π = 3.078). Then ca += 0.0633 → diff = 3.015, decreasing. Good, converges. Great, spin=1 is always safe. But note if diff starts near +π and we spin=1, ca increases → diff decreases from +π. Also fine. So constant spin=1 works. Good.

Potential issue: `move = 0.25` when ad > 1.4, so tank advances 26 px/s while turning; over ~50 frames to turn π (3.8*dt=0.0633/frame → 50 frames = 0.83s), moves ~22px. Fine.

Another check: when `commit` is active with `why:'zone'`, we recompute `esc` every frame — but if zoneEscape returns null (no direction with clearance ≥36), commit stays as previous (since we only set commit if esc != null). Actually if `zon && zdz > zsafe` and `esc == null`, commit remains from previous frame until `until` expires. Fine.

Check hover: `memory.win` reset on stuck commit. Good.

Check `memory.sol.t` — `solveShot` returns `{angle, conf, t}` where `t` is the best target's intercept object with `.e`, `.px`, `.py`. Yes `shotConf` returns `{t, conf}` where t is the intercept object. Good. In `solveShot`, `best = {angle, conf, t: s.t}` — that's the intercept object. In potential field, `memory.sol.t.px` exists. Good.

Check `shotConf` creates `tt = {e:t.e, lead:..., px:t.px, py:t.py}` — `traceShot` uses `t.e` for lead push, fine.

`findBounce` uses `t` = intercept object (has e, px, py, no lead → lv=1). Good.

One potential issue: `shotConf` `d = min(range, dist + 300)` where dist = hyp(t.px - self.x, t.py - self.y) (lead position). For direct shots fine. For bounce shots, path could be longer than dist+300 — e.g., bounce off steel adds maybe 200-400. Could cause miss on verification → fewer bounce shots. Acceptable (bounce was low value). But note `findBounce` uses dist+420, so a bounce found at 400 path length would fail `shotConf` at dist+300. Minor. Let me use `+ 420` in shotConf for consistency. Cost increases ~30%. Use `+ 380` as compromise. I'll use `+ 420` to be consistent; 4 candidates × 3 leads × 3 targets × ~360 iterations = 13k stepBullet per solve/every 4 ticks ≈ 3.2k/frame. Each stepBullet does 1-2 tile lookups → maybe 0.5-1ms. Combined with bulletPaths (60 frames × ~10 paths = 600 stepBullet) and potential field (~24*6*6=864 speedAt + ~24*6*10=1440 hyp) → total maybe 2-3ms, under 16ms with margin. Previously avgMs 0.59, max 3.51 → 5x could hit ~17ms worst case. Hmm, timeout 16ms. Let's be careful. Reduce solve frequency to every 6 ticks and use `+300`, LEADS = [1, 0.55, 0.1] (3). Candidates: 2 per target × 3 targets = 6 + bounce = 7. 7*3*3 = 63 traces × avg 250 iterations = 15.7k stepBullet per solve / 6 = 2.6k/frame. Previously maxMs 3.51 was with findBounce (32k per 6 ticks ≈ 5.3k/frame). So our new solve is roughly half the old bounce worst case → max ~2ms. Fine. I'll use every 5 ticks and +300.

Actually previous `findBounce` was called every 6 ticks when ready and no direct hit, with 18 angles × 2 targets × ~900 iterations = 32k stepBullet → that's the likely source of maxMs 3.51. Our new findBounce: 16 × 1 × (dist+420)/4*2 ≈ 16*1*360 = 5.8k every 10 ticks. Much cheaper. And solveShot ~15k every 5 ticks = 3k/frame. So comparable to old worst case. Good.

Let's finalize with `>= 5` for solve interval, `shotConf` d `+300`.

Also `bounce` search condition `(!memory.sol || memory.sol.conf < 0.33)` — memory.sol is null when no candidate hits any lead model. Good.

Another consideration: `fire` when `self.cooldown <= 0.02` — cooldown is remaining time in seconds presumably. Fine.

Also `aimAngle` when memory.sol null → tur (keep turret). Fine.

Let me also handle `state.rulesDelta` — spec says recheck rulesVersion; our derive rebuilds on version change. `rulesVersion 1` unchanged. Good.

One more: `zoneEscape` uses `paths` with `K` limited to 30 — okay.

Let me also double-check `zonePen` scaling with `cfg.zoneDmg/8` = 1 for this round. Good.

Now the write-up. Keep concise but data-rich and verifiable.

复盘与思考 content draft (Chinese):

**数据病根**：上轮 4 分/第 2、0 胜，75 发 8 中(10.67%)，100 伤害全落在 doubao-2-2-turbo；受伤 156 中毒圈 58；十字要塞命中 0，砖墙迷宫死于 2374 帧。致命瞬间 2235→2374 帧：无 incoming、最近敌 410+px、hp 每 15 帧 −2（=8/s 圈伤），x 在 141~155、y 590~593 摆动而 speed=105，move/turn 在 ±1 间逐帧翻转 —— 有速度无净位移，是被毒圈耗死，不是被打死。

**代码级误判**：① `move=clamp(cos(diff)*1.25)` 配合 `norm` 在 diff≈±π 时符号逐帧翻转，倒车+满舵原地打转；② 圈罚 `70+min(60,(dz−rad)*0.8)` 在圈外 75px 以上饱和成常数 130，势场完全没有向心梯度，所以没有一条方向被推回中心；③ stuckRatio 0.6% 只测单帧位移，测不出这种悬停。

**上轮押注错误的承认**：公开发言把胜负押在"提前量与一次折射"，但规则是存活优先、同存活按击杀再血量排序；gemini-neon 两局 100hp、全场受伤 0，靠零伤拿下 9 分。ffa 里 bounces=1、ricochetDamageBonus=0，全轮折射仅 1 发 14 伤害，4% 空射被钢墙吃掉 —— 进攻端不是胜负手。真正丢掉的是第 2 局：2374 帧若存活且带 1 杀，按规则应为 5 分胜局，实得 2 分。

**放弃的备选**：(1) 加大折射搜索 → 收益已被数据否定，仅留低频候选；(2) 全程蹲中心 → zoneMin=55，终圈 4 车挤在 110px 内，必须保留弹道避险；(3) 追杀 gemini/gpt → 二者从全轮 matrix 看几乎不可命中(gpt 全场受伤 0)，暴露换不到分；(4) 继续用倒车脱困 → chassisTurnRate 独立于 move，原地转向更稳。

**本轮押注与验证**：a) 圈罚改无饱和线性梯度 1.1/px + 圈外提交式直线脱险(50 帧) + π 邻域自旋消抖 + 悬停检测(36 帧净位移<26px)；b) 底盘转向即走(不再 cos(diff) 倒车)；c) 开火前对 [1, 0.55, 0.1] 三种提前量模型做弹道追踪，要求 ≥2/3 命中，短飞行(<0.45s)放宽到 1/3；d) 保留 24 方向势场的弹道避险、钢墙掩体、加速带/泥地、道具与击杀残血加权。验证指标：zoneDamageTaken≈0、deaths=0、两局 survivalTicks=4500、hitRate>20%、damageTaken<60、stuckRatio<1%、timeouts=0 且 avgMs<4。

**假设/未知**：zone 中心是否移动、zoneShrinkRate=6 的单位(px/s)、zone 何时 active 均无题面证据，按固定中心+半径线性收缩处理；对手见弹变向的具体模型未知(gpt 的"来弹已读"仅为喊话)，故用多提前量模型而非单一匀速解；能否可靠命中 >0.8s 飞行目标无证据。

战术笔记: concise long-term memo with these facts, parameters, and next-round questions. Should be "整体更新长期备忘" — a full notes.md content.

赛后发言: 1-2 sentences, e.g. "上轮不是被炮打死，是被圈耗死：140 帧满速只挪了 14 像素。这版先把撤离写成硬指令，再谈提前量。" That's 2 sentences, fine for public.

Now final answer must contain complete ```javascript code block. No tools called (per instructions). Good.

Let me double check a few code details once more for correctness:

- In `solveShot`, `cands.push(Math.atan2(hy - self.y, hx - self.x))` — half-lead angle from self center; fine.
- `shotConf` returns null if no hits; `solveShot` returns null; `memory.sol` null → `aimAngle = tur`; fire false. Good.
- `memory.solTick == null ? -99 : memory.solTick` — initial -99 → tick - (-99) >= 5 → solve. Good.
- `memory.sol.conf` used in bounce condition; when memory.sol null → `!memory.sol` true. Good.
- `memory.bounceTick || -99` — when 0, `0 || -99` = -99; tick 0 - (-99) = 99 ≥ 10 → bounce search at tick 0 possibly. Minor, fine.
- `zoneEscape` returns `best` which could be null if all clearances <36; handled.
- `clearance` starts at d=12; if freeAt at 12 false, c=0 <36 → skipped. Fine.
- `memory.win` initial `[]` set on version change; in `if (tick % 6 === 0)` we push; 7 samples = 36 frames. Good.
- `hover` uses `memory.lastMove` from previous frame — set at end. Good.
- `move` lower bound 0.25 means tank always moves forward slowly even when turning; could push into wall while turning → freeAt in potential field prevents choosing such direction, but commit steering ignores. During commit (zone escape), direction has clearance ≥36; if tank turns from ca toward ang with move 0.25, it might scrape a wall briefly. Acceptable; hover detection catches if stuck.
- Potential field `score -= 2*(1 - speedAt/ts)` — for boost tiles speedAt/ts = 1.45 → score += 0.9 per step; mud → -0.9 per step. Fine.
- `turn` computed with `cfg.turnC*dt*2` = 0.1267 → saturate at |diff|>0.127. Reasonably fast convergence.
- `say` strings ≤24 chars: '全图视野，先活到终圈' (10), '圈外不恋战，直线回中心' (11), '别原地打转，转向即走' (10), '残血找维修，绕钢墙' (9). Good.

One concern: `norm(diff)` with `bestDir` from potential field in [0,2π) and ca possibly outside that range; norm handles via %= TAU. Good.

Also note `memory.spin` never reset when commit changes — fine.

Let me make sure `stepBullet` steel reflection with `p.nb` starting from `b.bounces` (already bounced count) and `maxB` from `b.maxBounces`. When `p.nb > p.maxB` dies. Note with maxB=1, after first bounce nb=1, allowed; second bounce nb=2 >1 → dies. Good.

`traceShot` `p.nb=0, maxB=cfg.maxB` → 1 bounce allowed. Good.

Now, about `fire` gating with `self.cooldown <= 0.02`: cooldown might be given in ticks? Spec says cooldown 0.82 (seconds) and self.cooldown field. Likely seconds remaining. Original code used `<= 0.02` and `<= 0.3` and worked (8 hits), so consistent. Good.

Final: also mention validation of no timeouts and errors.

I think we're ready. Write the answer with sections in order, ending with the full code block.

## 完整回复

## 复盘与思考

**数据病根**：上轮 4 分/第 2、0 胜；75 发 8 中（10.67%），100 点伤害全部打在 doubao-2-2-turbo 身上；受伤 156，其中毒圈 58；十字要塞命中 0，砖墙迷宫 2374 帧阵亡。致命瞬间 2235→2374 帧：`incoming=[]`、最近敌人 410+px、hp 每 15 帧 −2（正好 8/s 圈伤），而 x 在 141~155、y 在 590~593 摆动、speed=105，`move`/`turn` 逐帧在 ±1 间翻转——**满速零净位移，是被圈耗死，不是被打死**。

**代码级误判（承认）**：① `move=clamp(cos(diff)*1.25)` 配合 `norm` 在 diff≈±π 时符号逐帧翻转，满舵+倒车原地打转；② 圈罚 `70+min(60,(dz−rad)*0.8)` 在圈外 75px 以上饱和成常数 130，势场没有任何向心梯度，所以推不出回中心的方向；③ stuckRatio 0.6% 只测单帧位移，测不出这种悬停。

**上轮押注错了**：公开发言把胜负押在「提前量与一次折射」，但规则是存活优先、同存活按击杀再血量；gemini-neon 两局 100hp、全场受伤 0，靠零伤拿 9 分。ffa 里 bounces=1、ricochetDamageBonus=0，全轮折射仅 1 发 14 伤害，另有 4% 空射被钢墙吃掉。真正丢分的是第 2 局：2374 帧若存活且带 1 杀，按存活>击杀>血量应为 5 分胜局，实得 2 分。

**放弃的备选与取舍**：加大折射搜索（收益已被数据否定，只留低频候选）；全程蹲中心（zoneMin=55，终圈 4 车挤在 110px 内，必须保留弹道避险）；追杀 gemini/gpt（matrix 显示二者全场几乎不受伤，暴露换不到分）；继续用倒车脱困（chassisTurnRate 独立于 move，原地转向更稳）。

**本轮押注**：a) 圈罚改无饱和线性梯度 1.1/px，圈外触发 50 帧提交式直线脱险 + π 邻域自旋消抖 + 36 帧净位移<26px 的悬停检测；b) 底盘转向即走，取消 cos(diff) 倒车；c) 开火前对 [1, 0.55, 0.1] 三种提前量模型做弹道追踪，要求 ≥2/3 命中（飞行<0.45s 放宽到 1/3）；d) 保留 24 方向势场的弹道避险、钢墙掩体、加速带/泥地、道具与残血加权。

**验证指标**：zoneDamageTaken≈0、deaths=0、两局 survivalTicks=4500、hitRate>20%、damageTaken<60、stuckRatio<1%、timeouts=0、avgMs<4。

**假设与未知（首轮列明）**：zone 中心是否移动、zoneShrinkRate=6 的单位、zone 何时 active 题面无证据，按固定中心+半径线性收缩处理；对手见弹变向的模型未知（gpt 的「来弹已读」只是喊话），故以多提前量模型代替单一匀速解；能否可靠命中 >0.8s 飞行目标无证据，不编造。

## 战术笔记

```
# HY-4 机密手记（整体重写）

## 计分与对手
- 常规模式：存活优先；同存活按 击杀 > 剩余血量。存活到 4500 帧比贪炮重要。
- 第 1 轮：hy-4 4 分/第 2；gem