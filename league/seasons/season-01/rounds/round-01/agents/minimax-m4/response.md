## RAW COT 原始思考链

Let me analyze the data and produce a review, updated notes, a short post-match remark, and a full controller.

Key data:
- Overall: rank 6, 19.28 points, 0 wins, 3 kills, hit rate 17.69%, survival 31.17s (avg). shotsFired 147, hits 26, damageDealt 328, damageTaken 428, zoneDamageTaken 0.
- Deaths at ~1733, 1109, 2545, 2093 ticks → avg survival 31.17s (1870 ticks). So I die around 18-42 seconds. All four deaths were in the mid-game while 8-10 tanks alive.
- hitRate 0.1769 is low vs leaders 28-32%. Shots fired 147 in ~1870*4 ticks... actually 4 matches: total alive ticks = 1733+1109+2545+2093 = 7480 ticks = 124.7s. 147 shots in 124.7s → cooldown 0.82s means max ~152 shots. So I'm firing almost every cooldown — nearly always firing, hit rate only 17.7%. That's the big finding: firing nearly continuously with poor accuracy → wasted, and more importantly my dodging/movement budget goes to strafing while fire is decoupled... Actually fire doesn't cost movement. But the low hit rate shows the aim/lead isn't great, or LOS-less shots (bricks/steel).

Note blockedShotRatio 0 — so muzzle-blocked steel isn't the issue. hitRate per map: 十字要塞 17.1%, 砖墙迷宫 31.8% (best), 空旷狙击场 20.4%, 四象限据点 7.3% (worst).

Also in the death snapshots: fire is false in EVERY snapshot command. Interesting — during the last ~150 frames before each death, `fire:false`. That's a striking fact: in all four death windows (150+ frames each, sampled every 15), fire was never true. That means when in danger/low HP my fire control stops firing — likely because shotClear failed (blocked) or turret alignment not within 0.08 rad, or target beyond 620, or my low-HP range preference pushed me away and LOS broke. Notably: at hp 16 or 2, prefRange adds +80 (hp<40) → I retreat to 330 range and prefer no-LOS cells (bonus +30 for !los when hp<40). So my low-HP logic deliberately seeks to break LOS — which means I can't shoot. And the killer shoots me anyway (they have full vision: vision 0 = full map). Breaking LOS in a full-vision mode where enemies also see everything means I just stop shooting while they keep shooting me. That's the core mistake: "hp<40 → prefer no-LOS cells" — passive death. In all four deaths, I had 16 or 2 HP and never fired in the final ~150 frames.

Let me verify: in the snapshots all have fire:false. Yes, every single one in all four death sequences. That's evidence: 4 deaths, 0 shots fired in the final 150 frames each (sampled). Combined with shotsFired 147 / 124.7s = 1.18 shots/s vs cooldown limit 1.22/s — so overall I fire at 97% of max rate. Hmm, that contradicts. If I fire at 97% of cooldown overall, then I must have been firing constantly early and not firing at all in the low-HP phase. Early phase: 0-1500 ticks with ~13 enemies = lots of shots.

Wait but that also means early on I fire nearly every cooldown regardless of hit quality (hit rate 17.7%) — 121 misses. And in the endgame when I'm low HP I stop firing entirely and die. That's the thing to fix: flip it. Fire only when a shot has a real chance (LOS clear + lead solution converged + enemy not shielded + within range), and when low HP keep LOS and keep shooting instead of hiding — because with vision 0 hiding buys nothing and the damage race matters.

Another observation: at tick 1650 in match 1, hp dropped 16 → 2 while I was near the top wall (y~50, near boundary). I was pinned against the top boundary at y≈40-90, x≈630-690 — the wall corner. Actually y=39.88 at tick 1635: the tank is hugging the top wall. Being against a wall with 1 bounce = ricochet risk (killed by astra's bounce shot at tick 1733).

Also in match 2 death: I'm at y≈697 → bottom boundary (height 720, radius 18 → max y = 702). So I was against the bottom wall, moving with move=-1 turn=-1 oscillating. Killed by neon at 197px.

Match 3: open field, no walls, hp 30→16→2→0, enemies at 117-225 px. I was surrounded by 4 shooters (helium, sol, neon, astra) all firing at me simultaneously. Being in the open with 13 tanks alive = crossfire. My avg engagement distance 220 px, and my pref range 250 — I sit in a crowd (crowd penalty exists though).

Key numbers to cite:
- 147 shots, 26 hits, 17.69%; damage dealt 328, damage taken 428. Kills 3.
- Deaths: 4 matches, died at 28.9s/18.5s/42.4s/34.9s. Avg survival 31.17s vs astra surviving all 4 matches to ~59s.
- Zone damage 0 → no blood lost outside the zone; zone handling fine.
- Every death snapshot had fire:false for the last ~150 frames (4/4).
- hp<40 → +80 pref range & prefer no-LOS: implemented to hide, but in full-vision ffa that only stops my own gun.
- Hit rate on 四象限据点 7.3% (worst) with stuckRatio 0.67% highest.
- 弹道: ricochetHits 2, damage 28 — negligible (my notes guessed bounces are low value; confirmed).

So the one thing that truly affected win/loss: I stop shooting when I'm low on HP (and I have no LOS preference), so every death was a passive death where I dealt no damage in the final 2.5 seconds. Meanwhile I waste 121 shots at 17.7% early on. Fix: (1) remove the "prefer no-LOS" and range-extension on low HP — instead keep LOS and use cover that still allows firing (peek), prioritize shield/heal; (2) fire discipline: require predicted hit probability — the lead solution must have LOS clear and target not shielded; require angular error small; require bullet flight time prediction using a proper iterative solve with target velocity; only shoot if the shot's path won't hit steel within muzzle; skip firing if bullet would hit a brick with durability>... etc. Also require an "aim convergence" check: turret within 0.05 rad AND predicted miss distance < ~14 px given target's current velocity (i.e., perpendicular miss).

Also improve: target selection currently gives +130 for LOS which is fine; add "enemy is aiming at me / has cooldown ready" and "enemy low hp" priority. Also add "third-party" awareness: prefer targets that others are shooting? Too complex.

Second improvement: dodge. My dodge only considers bullets with t up to 0.9s and perpendicular push; but when multiple bullets come from different sides, dodge vector sums to ~0 and I oscillate (snapshots show move flipping between -1/0.35/0.9 with turn ±1 — lots of dithering). In match 3 I was hit repeatedly in the open. Improve: choose dodge direction by evaluating candidate headings (8-16 directions) with a scoring function: for each candidate direction, simulate a short path (0.4s) and compute bullet clearance; pick the best combined with goal direction. That's a bigger rewrite but more robust and cheap (16 dirs × ~few bullets × 4 steps).

Let me design the new controller. Requirements: complete, standalone JS, no external deps, single think function. Must handle: pathfinding (A*), zone, pickups, dodging, fire control, unstick, say. Keep it under 16ms — fine.

Plan of implementation:

1. Setup, memory init keyed on matchIndex/rulesVersion.
2. Geometry helpers: solid, circleFree, walkable, raycast (with brick handling).
3. A* with terrain costs (mud 1.7, boost 0.75), 8-dir with corner rule.
4. Target selection: score = distance, LOS, low hp, shield, zone-out, threat (enemy aiming at me with cooldown ready), persistence.
5. Fire control: iterative lead solve, then verify with a *simulated bullet raycast* that accounts for one bounce off steel/boundary? Keep simple: direct shots + optional bank shot search (a small set of mirror angles). My notes said bank shots are low value (2 hits, 28 dmg) — confirmed low; but they allow hitting enemies behind cover. Let's keep a limited bank-shot attempt: reflect target across wall lines... that's complex. Instead: keep direct fire only, but allow shooting through bricks when it's cheap (≤2 bricks, total durability ≤3) as before — that worked in 砖墙迷宫 (31.8% hit rate, best map).

Actually one important fire-control upgrade: check that my own bullet's path clears the target's body AND doesn't get blocked earlier by *another* enemy? Not needed.

Important: verify turret can actually reach the aim angle in time — turret turn rate 6.5 rad/s, fine.

Fire discipline additions:
- Don't fire if the target is shielded (shield > 0) unless no other target — shield absorbs one shot.
- Require the lead solution to be "stable": compute predicted intercept with target's current velocity; compute miss distance if target keeps velocity vs if it stops (enemy strafing unpredictably). Fire only if min over {continues, stops} miss distance < threshold? That reduces hits on strafers. Hmm, better: use iterative lead on current velocity and require angular error to turret < 0.06 rad and |aim angle difference to current turret| small. Plus an "aim quality" gate: predicted perpendicular miss if target decelerates... Keep it simple: require solution convergence (difference between iterations < 6 px) OR target speed < 25 px/s (stationary target → fire freely).

Actually the biggest hit-rate killer: firing at long distance where lead error dominates, plus firing at brick-blocked shots? blockedShotRatio 0 says muzzle steel blocking is 0. Let me reason about why 17.7%: I fire whenever LOS is clear per my raycast, at up to 620 px. At 400 px, flight time 1.1s, enemy moving 105 px/s → 116 px displacement; lead assumes constant velocity, enemies dodge → miss. Top shooters have avg engagement distance 185 px. Mine was 220 px with a 250 pref. Hmm.

Simple, effective lever: cap effective fire range, e.g., don't fire beyond ~300 px unless target is stationary or low HP (finishing blow worth it), and scale the aim tolerance with flight time: gate fire on flight time < 0.85s (≈306 px) unless target slow/stationary or enemy hp ≤ 28 (kill shot). This directly raises hit rate and stops wasted shots (which don't cost anything but also don't help... but wasting shots is not itself harmful — firing is free! There's no ammo. So why does firing discipline matter? Because shots don't cost anything except cooldown 0.82s. So firing early with low probability is fine as long as when a high-probability shot comes, cooldown is ready.

So fire discipline per se only matters for cooldown readiness. The real problem: hit rate 17.7% → damage output 328 in 124s = 2.6 dmg/s, while taking 428 = 3.4 dmg/s. Top: astra dealt ~957 damage total across 4 matches (186+312+256+203.4=957) over ~14200 ticks (237s) = 4.0 dmg/s while taking much less. So my damage rate is 35% below the winner's. But the 147 shots at 17.7% = 26 hits = 364 dmg, close to 328 (some absorbed by shields).

Key insight: I fire at nearly max rate yet hit 17.7%. To raise damage: shoot closer and only with a validated lead. Cooldown is 0.82s; a shot that misses costs the whole cooldown. So: raise per-shot hit probability by gating on a *predicted miss distance* estimate that accounts for enemy velocity changes. And also gate on distance: at 220 px average, flight 0.61s.

Hmm, what's a defensible, simple gate? Let me implement a proper "hit probability" estimator:
- Solve lead with iterative fixed-point using target's current velocity (assume constant).
- Estimate uncertainty: sigma = 0.35 * |v_target| * t_flight (enemy may change direction) roughly, plus 4 px.
- p = exp(-(0.5 * (radiusSum / sigma)^2))? Simpler: require sigma < 0.6 * (R_target + bulletRadius) → i.e., the uncertain lateral displacement is less than the target's half-width. So t_flight * |v| * 0.35 < 12.6 → for |v|=105, t < 0.34s → 123 px. That's too strict — everyone moves. Use 0.5 factor and require t_flight * |v_perp| * 0.5 < 14 → v_perp=105 → t<0.27 → 96 px. Too strict.

Alternative practical approach used by good bots: don't gate fire at all, but improve the lead and use "both candidates" (lead and direct) which I already do. Honestly the highest-leverage change is positioning: fight from behind cover at ~150-200 px, keep LOS, strafe, and use my dodge budget to break LOS when my cooldown isn't ready. The winners' avg engagement distance 175-188 px and hit 28-32%. So they shoot from closer.

Given the analysis I should focus on the one real thing: **at low HP I break LOS and stop shooting entirely (fire:false in 100% of the last 150 frames before all 4 deaths), so I die passively with a full magazine** — while dealing 0 damage in the endgame. Fix: at low HP keep firing; use shield/heal pickups; instead of hiding, use cover *peeking*: stay near a corner with LOS and step out when cooldown ready.

So changes for v2:
1. Kill the "hp<40 → prefer no-LOS cell" and "+80 range" behavior. Replace with: low HP → prioritize heal/shield pickups more strongly, tighten range to ~200 (closer means better hit prob and enemy in more crossfire), and bias position toward cells with a brick/steel adjacent (partial cover) while keeping LOS to target.
2. Fire control: add a "peek-fire" rhythm: if my cooldown > 0.35s, prefer breaking LOS (duck behind cover) — a "shoot then hide" cycle. If cooldown ready and target in LOS and solution good → fire. This makes me a harder target and concentrates shots when ready. Implement: position scoring includes cover term; dodge uses the cover cell when cooldown not ready.
3. Hit probability gate: only fire when predicted lateral miss (assuming constant velocity) is achievable: require turret error < 0.05 rad, and t_flight ≤ 1.0s (360 px) unless target speed < 30 (then up to 600 px). Also require the shot path not to be blocked by steel and brick count ≤ 1 unless durability total ≤ 3. And skip shielded targets when another candidate exists.
4. Dodge: replace additive push with candidate-direction scoring (16 directions), each simulated ~0.35s with bullet clearance + goal alignment + wall-free. Fixes the dithering (my move/turn flipped constantly in the snapshots).
5. Multi-bullet awareness: use closest-approach per bullet; weight by time (nearer threats weigh more).
6. Third-party targeting: prefer targets that are being shot by others (enemy hp low or enemy flash/hit flag) — `e.hit`/`e.flash` fields indicate recent hit. Actually `hit` and `flash` exist on tank fields. Use e.flash > 0 to mean recently damaged → focus fire to steal kills (kill = +3 points). That's a points-maximizing behavior in ffa.
7. Zone: keep as is (zone damage 0 — worked). Just keep safeR margin and move toward zone early; my notes said 6px/s shrink but actual is 10 px/s — update notes.
8. Brick-breaking: keep, it worked (13 bricks broken, best hit rate on the maze map).
9. Say: short.

Also from the death snapshots: I was hugging walls/boundaries (y≈40 top wall, y≈697 bottom wall). Wall-hugging with bounces=1 makes me vulnerable to ricochets (killed by a bounce in match 1). Add a boundary/wall proximity penalty in position scoring and in the dodge candidate scoring (avoid ending near a wall when bullets are flying), and importantly never let the escape/stuck routine push me into a wall-hug: add "wall margin" penalty.

Also the stuck escape routine (move=-0.9, turn=±1 for 22 frames) fired a lot in snapshots — move was -0.9 with turn -1 frequently, which might be the escape mode, not normal. Look: match 1 tick 1590 move -0.9 turn -1; 1635 move -1 turn -0.73; 1650 move -0.9 turn -1; 1725 -0.9/-1; 1733 -0.9/-1. The -0.9 signature is exactly the escape mode (`move = -0.9; turn = memory.escTurn`). So my stuck detector was firing repeatedly in open space! Why? Because "moved < 8 && lastMove > 0.3" — in match 1 I was at hp 16 dodging/strafing... moved <8 in 20 frames means speed <24 px/s while commanding move>0.3. In match 1 snapshot speeds were 137, 151, 103... hmm, moved over 20 frames at 105 px/s = 35 px. Unless I was reversing direction every few frames (dithering between forward and reverse → net displacement small!). Yes: my dodge-vs-goal dithering flips the desired heading by >1.75 rad often, causing forward/reverse flip-flopping, and net displacement over 20 frames can be < 8 px even in open space. That's a real bug: the stuck detector triggered false positives in open terrain, and the escape (reverse + spin) is exactly the wrong response — it produced the -0.9/±1 commands seen in the final frames and left me nearly stationary (speed 36.75 = 0.35*105 appears repeatedly → `move=0.35` min forward... hmm 36.75 is 0.35*105, which is my `Math.max(0.35, cos(diff))` floor).

So: **false stuck detection → 22 frames of reverse+spin in open field → I lose position and get killed.** Evidence: stuckRatio is only 0.24% (small) but the escape appears in the death windows; more telling: the -0.9/±1 command signature in the snapshots right before deaths, plus speed dropping to 36.75 (0.35 floor) repeatedly, showing heading thrash.

Also note: "有移动指令但位移不足" stuckRatio 0.24% — so genuine stuck was rare; yet escape mode triggered in open field. Good catch: the detector measures net displacement over 20 frames while I'm dithering forward/reverse → false positive. Fix: track "commanded heading flips" — only count as stuck if displacement < 8 px AND the commanded move direction didn't reverse during the window; better: measure displacement along the commanded direction using an accumulated path? Simplest robust fix: require the wall-proximity condition (circleFree check ahead fails) OR displacement < 4 px while the desired heading was stable (std of want angle small). I'll implement: record desired heading each frame; if the max angular spread over the window < 0.6 rad and displacement < 6 → genuine stuck. If dithering, don't trigger escape; instead apply hysteresis on the forward/reverse decision.

Also add hysteresis: once I commit to reverse vs forward, keep it for at least ~10 frames unless the angular difference crosses a clear threshold (use threshold 1.75 with a ±0.25 hysteresis band based on memory.reverse flag).

That's a solid, evidence-backed set of changes. Focus the review on the main one (low-HP passive death / no shots in final 150 frames + false stuck escape in open field), and cite numbers.

Which is "one thing that truly affected win/loss"? I'll lead with: fire:false in 100% of death-window snapshots — I died with the gun silent, 4/4, and never dealt damage in the last 2.5s of any match, plus I threw away 121 of 147 shots at 17.7%. Combined effect: damage dealt 328 vs taken 428, and survival 31.17s vs winner ~59s.

Let me now compute the numbers for the write-up:
- shotsFired 147, shotsHit 26, 121 misses.
- damageDealt 328, damageTaken 428, deficit 100.
- 4 deaths; the last ~150 frames before each had fire=false in all 41 snapshots (count: match1 has ticks 1590..1733 = 11 snapshots; match2 960..1109 = 11; match3 2400..2545 = 11; match4 1950..2093 = 11 → 44 snapshots, all fire:false). I'll say "44 个快照全部 fire:false".
- Ricochet: 2 hits, 28 damage of 328 → 8.5%. Confirms my earlier guess that bounces aren't worth much. Good "上回猜错就认 / 猜想确认" item: my note guessed low value — confirmed 2 hits/28 dmg. Actually the instruction: "上回猜错就认" — I should admit a wrong guess. My wrong guess was: "自己血 <40 拉到 330 并偏好无视线格" being a survival strategy — that was a guess that failed (hp<40 policy correlated with 4/4 deaths and zero shots). Also I guessed shrinking 6px/s and 4500 frames/局 — actual 10px/s and 5400 frames (well, 5400 per rules; matches lasted ~3549-3642 ticks because of clears). Let me admit: notes said 缩圈 6px/s、4500 帧/局, actual 10px/s、5400 帧上限 → I mis-estimated, and shrink to 55px min radius takes 61s.

Now write the controller. Let me write it carefully, complete and self-contained.

Design (v2):

```js
const DIRS8 = [...];

function think(state, memory) { ... }
```

Components:

1. Init block (match/rulesVersion reset).
2. Helpers: clamp, wrap, solid, circleFree, walkable, ray scan, shotInfo (returns {steel, bricks, dist}), losClear.
3. A*.
4. Target selection (every 3 frames): score with LOS, distance, low hp, flash (recently hit by someone → steal), shield penalty, zone-out bonus, aiming-at-me threat, persistence.
5. Position evaluation (every 8 frames): candidate cells inside zone (step 2), score:
   - range match to pref (pref depends on hp: hp<45 → 190; else 200 base; mapIndex 2 → 240)
   - crowd penalty
   - travel cost
   - LOS to target: +bonus if LOS AND my cooldown will be ready soon; if LOS blocked → penalty (no more "prefer no-LOS")
   - cover bonus: count solid tiles adjacent (orthogonal) → small bonus (partial cover), but penalty if the cell is a "corner pocket" adjacent to boundary (wall-hug penalty: any solid tile within radius 1 tile on ≥3 sides? simpler: penalty for boundary proximity < 40px)
   - mud penalty, zone-center bias
   - hysteresis bonus for current goal.
6. Pickups: shield (if none) > heal (hp<70) > rapid; skip if enemy much closer; must be in zone.
7. Zone escape: if dZ > safeR → head toward zone interior point.
8. Dodge: candidate-direction scoring.
   - Build threat list: for each enemy bullet, compute closest approach time t and distance; consider bullets with t in [0, 1.2].
   - Candidate headings: 12 directions (every 30°) + reverse of each? Movement uses forward/reverse with chassis turn; simpler: candidates = 16 headings; for each, simulate position after 0.15s, 0.3s, 0.45s at 105 px/s along that heading (if circleFree fails at a step, stop there and mark blocked penalty). For each bullet, compute closest approach distance along the candidate path (sample points). Score = min clearance margin + goal alignment weight + wall penalty.
   - Choose best; output heading; then chassis converts to move/turn with hysteresis.
   This is O(16 × steps(3) × bullets(≤20)) = fine.
9. Chassis with hysteresis on forward/reverse: memory.rev boolean; change only if |diff| crosses 1.75 ± 0.2.
10. Stuck detection: track displacement over 24 frames and heading stability; trigger escape only if displacement < 6 AND heading spread small AND (blocked ahead or blocked behind). Escape: pick the free direction (reverse with turn toward a free side), 18 frames.
11. Fire control:
    - iterate lead; compute tFlight.
    - Gate: turret error < 0.06; tFlight ≤ 1.05 unless target speed < 30 (then ≤ 1.7); target shield ≤ 0 OR no better option (still fire? shield blocks one shot — firing at a shielded target wastes cooldown; but it also removes their shield. Prefer unshielded targets; allow if hp low or it's the only target and it's close).
    - Path check: steel blocked → no; bricks: allow if total durability ≤ 3 and count ≤ 2 and d < 300.
    - Second candidate: direct (no lead) if the target's velocity is small or lead vs direct differ by < 6 px.
    - Also "bank shot": implement a cheap one-bounce search? Skip — evidence says low value (2 hits, 28 dmg). Explicitly not doing it; note as confirmed.
    - Fire only when `me.cooldown <= 0.02` — actually fire when cooldown <= 0.
12. Peek rhythm: if cooldown > 0.4 and target exists and a cover cell (LOS-blocked but adjacent to a LOS cell) is close, prefer it. Implement in position eval: term depends on cooldown: if cooldown > 0.35 → prefer cells without LOS to target (bonus small, +20) but ONLY if such a cell is within ~90 px of a LOS cell; else keep LOS. Simpler: if cooldown > 0.35, add +25 to cells with no LOS *and* no enemy within 180px... risky. I'll implement modestly: cover-bonus scaled: when cooldown > 0.4, cells with no LOS get +18 (duck), and when cooldown <= 0.2, LOS cells get +60. Since eval runs every 8 frames, this naturally creates a peek cycle. Also ensure duck cells are still inside zone and near (travel penalty 0.28/px keeps them close).

Let me be careful about performance: evalPos iterates cells in the zone bounding box with step 2 → up to (28/2)*(18/2)=126 cells, each with enemies loop (≤12) plus LOS raycast for the top 6 candidates. Raycast cost: scan up to 640 px in 4px steps = 160 steps × 3 rays. Fine. A* every 18 frames, 800 iterations — fine.

Fire control raycast: per frame, a few rays — fine.

Let me also handle `state.rules` changes / rulesDelta: reset memory on rulesVersion change (done).

Now write the code.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick || 0;
  const sc = state.scenario || {};
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone && state.zone.active ? state.zone : { x: A.width / 2, y: A.height / 2, radius: 2000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  ...
}
```

Init:
```js
  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null; memory.pgr = -1; memory.pgc = -1; memory.pathT = -999;
    memory.cgoal = null; memory.evalT = -999;
    memory.tgt = null; memory.tgtId = null; memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y }; memory.stuckT = tick;
    memory.escUntil = 0; memory.escTurn = 1; memory.escMove = -1;
    memory.rev = false;
    memory.wantHist = [];
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
  }
```

Helpers as before.

scan with brick accumulation and returning hit distance. I'll write `scanRay(x0,y0,ang,maxD,acc)` returning {type:0|1|2, d}.

```js
  function scanRay(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 6; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return { t: 2, d };
      const v = grid[r][c];
      if (v === 1) return { t: 2, d };
      if (v === 2) {
        if (acc && acc.indexOf(r * cols + c) < 0) acc.push(r * cols + c);
        return { t: 1, d };
      }
    }
    return { t: 0, d: maxD };
  }
```

shotInfo(x0,y0,ang,dist) → {ok, bricks, steel, brickHp}:
```js
  function shotInfo(x0, y0, ang, dist) {
    const bricks = [];
    const c = scanRay(x0, y0, ang, dist + 12, bricks);
    if (c.t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scanRay(x0 + px, y0 + py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    if (scanRay(x0 - px, y0 - py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    let hp = 0;
    for (const k of bricks) {
      const br = (k / cols) | 0, bc = k % cols;
      hp += dur ? (dur[br][bc] || 1) : 1;
    }
    return { ok: true, steel: false, bricks, hp };
  }
```

losClear(x0,y0,x1,y1): use shotInfo(...).ok.

A* same as before.

Target selection:
```js
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const dx = e.x - me.x, dy = e.y - me.y;
      const d = Math.hypot(dx, dy);
      let s = -d * 0.6 + (100 - e.hp) * 1.2;
      if (e.shield > 0) s -= 70;
      if (d < 240) s += 35;
      if (e.hp <= 28) s += 110;             // 补刀优先
      if (e.flash > 0 || e.hit > 0) s += 30; // 别人在打，蹭击杀
      if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) s += 40;
      if (e.id === memory.tgtId) s += 40;
      if (losClear(me.x, me.y, e.x, e.y)) s += 120;
      // 威胁：对方炮口指向我且冷却就绪
      const ta = Math.atan2(me.y - e.y, me.x - e.x);
      if (Math.abs(wrap(ta - (e.turretAngle || 0))) < 0.25 && (e.cooldown || 0) < 0.3) s += 25;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best; memory.tgtId = best ? best.id : null; memory.tgtT = tick;
  }
```
Note: tgt may be dead; check tgt exists in enemies — reselect every 3 frames anyway. Add: if tgt not in enemies list, force reselect. I'll verify by scanning ids.

prefRange:
```js
  function prefRange() {
    let p = sc.mapIndex === 2 ? 230 : 195;
    if (me.hp < 45) p = Math.min(p, 185);        // 残血靠近：提高命中，缩短逃跑距离
    if (me.shield > 0) p -= 15;
    return p;
  }
```
Key change: no more +80 at low hp, no no-LOS preference.

evalPos with cover/peek:
```js
  function wallAdj(x, y) {
    // 统计贴墙/贴边：返回 0..1
    let n = 0;
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (solid(r + dr, c + dc)) n++;
    }
    return n / 8;
  }
```
Also boundary: if x < 45 || x > A.width-45 || y < 45 || y > A.height-45 → penalty (wall hug / ricochet risk).

evalPos:
```js
  function evalPos() {
    const pref = prefRange();
    const cd = me.cooldown || 0;
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    const c1 = Math.min(cols - 1, Math.floor((zone.x + safeR) / ts));
    const r0 = Math.max(0, Math.floor((zone.y - safeR) / ts));
    const r1 = Math.min(rows - 1, Math.floor((zone.y + safeR) / ts));
    for (let r = r0; r <= r1; r += 2) {
      for (let c = c0; c <= c1; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (dz > safeR) continue;
        if (!circleFree(x, y, R)) continue;
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 200) crowd += (200 - d) * 0.3;
        }
        let s = -Math.abs(de - pref) * 0.8 - crowd - Math.hypot(x - me.x, y - me.y) * 0.3;
        if (de < 120) s -= (120 - de) * 2.0;
        if (grid[r][c] === 3) s -= 40;
        if (dz < safeR * 0.4) s += 10;
        s -= wallAdj(x, y) * 22;                      // 少贴墙角：反弹弹会找上门
        if (x < 50 || x > A.width - 50 || y < 50 || y > A.height - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 32) s += 30;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(6, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        if (cd > 0.4) bonus += los ? -8 : 26;   // 冷却中：短暂缩回掩体
        else bonus += los ? 70 : -40;           // 冷却好了：探头保证有炮线
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }
```

Wait: evalPos is only run every 8 frames and cd changes continuously; using the cd at eval time is fine.

Goal selection: same structure (zone first, then pickups, then cgoal).

Dodge with candidate headings:

```js
  // 威胁弹：计算最近点
  const threats = [];
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const tca = (rx * b.vx + ry * b.vy) / (sp * sp);
    if (tca < -0.05 || tca > 1.1) continue;
    const cx = b.x + b.vx * tca - me.x, cy = b.y + b.vy * tca - me.y;
    const miss = Math.hypot(cx, cy);
    if (miss > R + 3 + 22) continue;
    threats.push({ b, tca, miss, sp });
  }
```

Candidate path simulation: for heading h, positions p_k = me + (cos h, sin h) * TS * t_k for t_k in [0.1, 0.2, 0.3, 0.4, 0.5]? That's a lot. Use steps of 0.1s up to 0.5 → 5 points; if a point isn't circleFree, stop (and record blockedAt). For each threat, bullet position at time t_k: b.x + b.vx*t_k. Compute distance from candidate position to the bullet's *segment* between t_k-0.1 and t_k — approximate with sampling at each t_k plus midpoint. Simpler: for each candidate point p_k and each threat, compute bullet pos at t_k and also at t_k+0.05 → distance min. Cost: 16 cands × 5 steps × threats(≤8) × 2 = 1280 distance computations per frame. Fine.

Score: penalty = sum over threats of max(0, (safe - dist)) * weight(1/(0.15+t_k))? Let's do: clearance d; if d < R+6 → penalty += (R+6-d) * 30 * urgency where urgency = 1/(0.1 + tca)... Hmm, simpler: penalty for each (cand, threat) = max(0, R + 8 - dmin) * (dmin < R+8 ? 40 : 0) + small term for closeness. Plus reward for goal alignment: dot(heading, dir) * 20. Plus wall-hug penalty at final point. Plus blocked path penalty.

Then desired heading = best candidate. If no threats → use dir directly.

This is cleaner than the additive push. Also handle: if best candidate's score has zero penalty and dir alignment is fine, it just follows dir.

Let me define:
```js
  let wantX = dir.x, wantY = dir.y;
  if (threats.length) {
    const N = 16;
    let bestS = -1e9, bx = dir.x, by = dir.y;
    const gx = dir.x, gy = dir.y;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      let pen = 0, px = me.x, py = me.y, blocked = false;
      for (let k = 1; k <= 5; k++) {
        const t = k * 0.1;
        const nx = me.x + ux * TS * t, ny = me.y + uy * TS * t;
        if (!circleFree(nx, ny, R)) { blocked = true; break; }
        px = nx; py = ny;
        for (const th of threats) {
          const b = th.b;
          const qx = b.x + b.vx * t, qy = b.y + b.vy * t;
          const d = Math.hypot(qx - nx, qy - ny);
          const lim = R + 3 + 6;
          if (d < lim) pen += (lim - d) * 30 / (0.6 + t);
        }
      }
      if (blocked) pen += 25;
      // 目标点可达性
      let s = -pen + (ux * gx + uy * gy) * 22;
      const ex = me.x + ux * 60, ey = me.y + uy * 60;
      if (!circleFree(ex, ey, R)) s -= 18;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx; wantY = by;
  }
```
Note bullets move in straight lines and only 1 bounce; ignoring future bounces is acceptable (a bounce could come back at me — can't predict cheaply; my wall-hug penalty helps).

Also we should consider that bullet positions at t should use their future path; ignoring bounces is fine.

Then, if threatened, should I also consider not moving (braking)? Movement is via heading; a candidate with penalty 0 and goal alignment... fine.

Chassis with hysteresis:
```js
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.95) rev = true;
  else if (Math.abs(diff) < 1.55) rev = false;
  memory.rev = rev;
  let move, turn;
  if (!rev) {
    move = Math.max(0.4, Math.cos(diff));
    turn = clamp(diff * 3.2, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3.2, -1, 1);
  }
```
Hmm: when reversing, turning the chassis to align the rear with `want` means the turret keeps independent aim (turret is absolute via aimAngle). Good.

But careful: if diff is near ±π, rev=true; and cos-based forward. Also avoid excessive speed floor 0.4 — it kept me at 36.75 px/s. That's fine for turning in place-ish.

Stuck detection:
```js
  memory.wantHist.push(want);
  if (memory.wantHist.length > 24) memory.wantHist.shift();
  if (tick - memory.stuckT >= 24) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    let spread = 0;
    for (const w of memory.wantHist) spread = Math.max(spread, Math.abs(wrap(w - want)));
    const blockedF = !circleFree(me.x + Math.cos(me.angle) * 26, me.y + Math.sin(me.angle) * 26, R);
    const blockedB = !circleFree(me.x - Math.cos(me.angle) * 26, me.y - Math.sin(me.angle) * 26, R);
    if (moved < 7 && spread < 0.7 && (blockedF || blockedB)) {
      memory.escUntil = tick + 20;
      memory.escTurn = blockedF ? (blockedB ? 1 : -1) : 1;
      memory.escMove = blockedF && !blockedB ? -1 : (blockedF && blockedB ? -1 : 1);
      memory.path = null; memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist.length = 0;
  }
```
Hmm, if blockedF only → reverse. If blockedB only → forward. If both → pick the side with more free space; just reverse with a turn.

Escape: during escUntil, move = escMove * 0.9, turn = escTurn. But if not actually blocked (wall-free), it could push me off. Acceptable — only triggers with a blocked probe.

But careful: "spread < 0.7" — if my want flips due to dodging, no escape. Good. Also require |move| command > 0.3? implied.

Fire control:
```js
  let aimAngle = me.turretAngle, fire = false;
  const tgt = memory.tgt;  // need tgt defined before evalPos uses it -> define earlier
  if (tgt) {
    const tvx = tgt.vx || 0, tvy = tgt.vy || 0;
    const tsp = Math.hypot(tvx, tvy);
    let tt = Math.hypot(tgt.x - me.x, tgt.y - me.y) / BS;
    let sx = tgt.x, sy = tgt.y;
    for (let i = 0; i < 6; i++) {
      sx = tgt.x + tvx * tt; sy = tgt.y + tvy * tt;
      tt = Math.hypot(sx - me.x, sy - me.y) / BS;
    }
    const maxT = tsp < 30 ? 1.7 : 0.95;      // 移动目标不远程抽奖
    const cands = [{ x: sx, y: sy, t: tt }];
    if (tsp >= 30) cands.push({ x: tgt.x, y: tgt.y, t: Math.hypot(tgt.x - me.x, tgt.y - me.y) / BS });
    let chosen = null;
    for (const c of cands) {
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d > 640 || c.t > maxT) continue;
      const a = Math.atan2(c.y - me.y, c.x - me.x);
      const info = shotInfo(me.x, me.y, a, d);
      let ok = info.ok;
      if (!ok && !info.steel && info.bricks.length <= 2 && info.hp <= 3 && d < 300 && me.hp > 30) ok = true;
      if (!ok) continue;
      chosen = { a, d, c };
      break;
    }
    if (chosen) {
      aimAngle = chosen.a;
      const err = Math.abs(wrap(chosen.a - me.turretAngle));
      const tol = Math.max(0.03, Math.min(0.09, 6 / Math.max(40, chosen.d)));
      const shieldOk = (tgt.shield || 0) <= 0 || me.cooldown <= 0 && (tgt.hp <= 28 || enemies.length === 1);
      if (me.cooldown <= 0.02 && err < tol && shieldOk) fire = true;
    } else {
      // 没有炮线：炮口仍然跟住目标位置，方便下一帧
      aimAngle = Math.atan2(sy - me.y, sx - me.x);
    }
  }
```
Hmm shieldOk logic: firing at a shielded target strips its shield — that's actually valuable if I'll fire again soon (0.82s). But better to shoot an unshielded target. I'll simplify: don't fire at shielded targets unless no other enemy is a valid alternative; the target-selection already penalizes shields by -70, so if tgt has shield it means there's no better option → fire (strip). Simplify: shieldOk = true always? Then the penalty in selection handles preference. But when the only target in range is shielded, firing to strip is right. So drop the gate and rely on selection. Simpler code. I'll note it.

Also tolerance: tol from 6/d — at 200px → 0.03; hmm 6/200 = 0.03 rad → at 200px lateral error = 6 px. Target radius 18 + bullet 3 = 21 px hit window, so 6px error is conservative. But turret turn rate 6.5 rad/s → 0.108 rad/frame, so requiring err < 0.03 means turret must be essentially aligned; it can align within a frame or two. Fine. Use tol = clamp(10/d, 0.03, 0.09): at 200 → 0.05; at 400 → 0.03 (10/400=0.025→0.03); at 100 → 0.09. Good.

Also I want "don't shoot when the target is about to be out of reach / when I'm mid-dodge"? Not needed.

One more: while my cooldown is ready and LOS clear, also consider firing at a *closer* enemy than tgt if tgt has no shot. Let me add a fallback: if no chosen candidate for tgt, try the nearest enemy with a clear line. Cheap: iterate enemies sorted by distance, try up to 3. Implement:

```js
    if (!chosen) {
      for (const e of enemies) {
        if (e === tgt) continue;
        ... same solve, quick ...
        if (ok) { chosen = ...; break; }
      }
    }
```
That's extra raycasts (3 × 3 rays) — fine. I'll implement a helper `solveShot(e)` returning {a, d, t} or null, then loop over [tgt, ...others by distance].

Say: keep short. "上一版残血断火，这版带炮进圈" (≤24 chars). Count: 上一版残血断火，这版带炮进圈 = 14 chars. Good. Only at tick<5 and on kills.

Also: don't say on every kill with the same text? Fine, keep 2 lines.

Now check the memory of `rev` and the escape.

Potential issue: `tgt` used inside evalPos before definition — define target selection before evalPos (as in original). Yes.

Another: enemy list may include dead? No, only alive.

Zone urgency: also when the zone is small (radius < 120) everything converges — fine.

Also handle: if dZ > safeR → goal toward zone. Also if the zone is shrinking fast and I'm inside but near the edge, position eval already restricts candidates to safeR. Good.

One more consideration: the `threats` dodge overrides the goal direction entirely when threats exist, which could pull me out of the zone. Add zone penalty to candidate scoring: if candidate end point is outside zone.radius - 20 → penalty 40 (or scale with zone damage). Let me add: `if (Math.hypot(px - zone.x, py - zone.y) > zone.radius - 15) pen += 45;` — that's important since zone damage is 14/s ignoring shields.

Also when out of zone (dZ > zone.radius), reduce dodge weight? Keep the zone penalty dominant: 45 vs bullet penalty up to ~(21*30/0.6)=1050 for a direct hit. Hmm, a direct hit is 14 dmg once; zone is 14/s continuous. Balance: zone penalty should be significant but a guaranteed bullet hit should probably still be dodged if the alternative keeps me out of the zone for 0.5s (7 dmg). Make zone penalty 60 — still much less than bullet penalty, so I'll dodge a real hit and eat zone time briefly. OK.

Let me now also double check `circleFree` handles bounds: solid() returns true for out-of-range → yes.

Also the `walkable` + A* path following, keep.

Let me write out the final code carefully and completely.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone && state.zone.active ? state.zone : { x: A.width / 2, y: A.height / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  ...
```

I'll write it all out now. Also must be careful: `me.cooldown` semantics — countdown, 0 = ready. Use `(me.cooldown || 0) <= 0.02`.

For the pickups scoring, adjust: heal val: hp<50 → 150; hp<75 → 90; else 10. shield: none → 130 else 20. rapid: 75 else 15. Skip if enemy closer by 40 → -90.

Also: prefer pickups that are safer (fewer enemies near) — already via enemy-closer rule.

Let me write final code. Also add `memory.shots`? Not needed.

One more check on the A* open-list: fine.

Final: write the review.

复盘 numbers to cite:
- 147 发 26 中（17.69%），121 发打空；伤害 328 对 428。
- 4 次阵亡，最后 150 帧的 44 个快照里 fire 全为 false。
- 残血策略 hp<40 → 射程 +80 且偏好无视线格：4 次阵亡时 hp 分别 16/16/30→/16，3 次在 hp≤16 时已经停火。
- 致死帧里 move=-0.9 / turn=±1 是脱困动作，在空地上误触发（stuckRatio 仅 0.24% 说明真卡墙很少）。
- 圈外 0 伤害 —— 圈处理没问题。
- 折射 2 发 28 伤害，占 8.5%，上版"反弹收益低"的猜想成立。
- 承认猜错：notes 写缩圈 6px/s、4500 帧/局，实际 10px/s、5400 帧；"残血躲视线"这条判断是错的。

验证：命中率（目标 >24%）、残血阶段开火数、阵亡前 150 帧是否还在开火、误脱困次数、四图名次。

Notes update: rewrite full notes.

Post-match say: "残血不再熄火，带炮进圈" or the taunt. The say field in code — but "赛后发言" section is the lounge message. I'll write one line, maybe naming gemini-helium / astra. astra killed me once and won all 4. Say: "Astra 四连吃鸡，钢墙借弹我服；下把贴脸算账。" ≤24 chars? Count: Astra(5)+空格... let me count characters: "Astra四连吃鸡，借墙那发我认；下把贴脸算账" ≈ 22 chars. Good.

Now write everything.

Code detail check — the `tgt` validity: after selection, if memory.tgt exists but enemy died, enemies list won't include it; my selection runs every 3 frames and will pick a new one. But between, tgt may be stale for ≤2 frames. Add a check: `if (memory.tgt && !enemies.some(e => e.id === memory.tgt.id)) memory.tgtT = -999` before selection to force reselect. Fine.

Writing the code now, carefully and completely.

For `dirTo` reuse with goal; keep as in original (works).

Final code assembly. I'll be careful with variable ordering (no TDZ issues: use function declarations, and define tgt before evalPos).

Let me write it.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone && state.zone.active ? state.zone : { x: A.width / 2, y: A.height / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) { ... }

  const clamp = ...; const wrap = ...;
  const solid = ...;
  function circleFree(x, y, rad) {...}
  function walkable(...) {...}
  function scanRay(...) {...}
  function shotInfo(...) {...}
  function losClear(...) {...}
  function nearestFree(...) {...}
  const gA = memory.g, ...
  function astar(...) {...}
  function dirTo(goal) {...}
  // target
  // prefRange
  // evalPos
  // goal
  // dir
  // threats + candidate dodge
  // chassis
  // stuck
  // fire
  // say
  return
}
```

I'll write it out fully in the answer. Let me be careful with every function.

One thing: in `dirTo`, when the goal is a pickup and the goal cell is solid → nearestFree. OK.

Also when no goal (cgoal null) → dir {0,0}. Then in the "vm < 0.15" fallback... I removed that fallback since the candidate dodge handles no-threat case: if no threats, wantX=dir.x which may be 0 → want angle atan2(0,0)=0 → move forward east. Better: if dir magnitude is 0, strafe around target as before. Keep a small fallback: if hypot(dir) < 0.1 and no threats → strafe perpendicular to target (with wall check) — keep the original code.

Now write.

For candidate dodge, I need `wantX/wantY` normalized. If dir is zero, gx=gy=0, alignment term 0 → picks the lowest-penalty direction, tie → first. Acceptable.

Write the final answer. Keep 复盘 concise but data-backed.

Length: the code is long, that's fine. Notes full text.

Let me write the code for real now, double-checking syntax mentally.

```javascript
function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone && state.zone.active ? state.zone : { x: A.width / 2, y: A.height / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;
```

init block as above.

```javascript
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const solid = (r, c) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? true : grid[r][c] === 1 || grid[r][c] === 2;
```

circleFree etc. as original.

Target selection with forced refresh.

evalPos uses `tgt` — defined as const tgt = memory.tgt after selection.

Goal section: keep.

Now the dodge. Then chassis. Then stuck. Then fire. Then say.

I'm fairly confident. Write it.

One more: the `say` at tick<5 — "带炮进圈，残血不停火" (11 chars).

Also on kill: "收一个，继续开火".

Final answer structure:
## 复盘与思考
## 战术笔记
## 赛后发言
```javascript ...```

Keep 复盘 tight (~10-14 lines).

## 完整回复

## 复盘与思考

**一件真影响输赢的事：残血就熄火，四次都是空着炮管死的。**

数据：147 发只中 26 发（17.69%），121 发打空；造成 328、挨 428，净亏 100。四次阵亡（1733/1109/2545/2093 帧）前最后 150 帧的 44 个快照里，`fire` 全部是 false——一炮没开。原因是上版策略写着「自己血 <40 拉到 330 并偏好无视线格」：视野全图，躲视线只会让我的炮打不出去，对手的炮照样打得到我。阵亡时血量分别是 16、16、16（30→16）、16，全是这个模式。

**第二个真问题：脱困逻辑在空地上误触发。** 致死帧里反复出现 `move:-0.9, turn:±1`，这正是脱困动作签名；但 stuckRatio 只有 0.24%，说明真卡墙极少。判定用「20 帧净位移 <8px」，而我躲弹时前进/倒车来回翻，净位移本来就小，于是在开阔地原地打转——第 3 局空旷狙击场在 4 个人交叉火力里就是这么站死的。

**这版改三处：**
1. 删掉残血拉远 + 偏好无视线。残血改为**保持炮线、缩短射程**（185px 内命中率高）、更狠地抢护盾/维修包；冷却好了必须站有视线的格子，冷却中才短暂缩回掩体，形成探头节奏。
2. 火控加闸：移动目标飞行时间 >0.95s 不开火（静止目标放宽到 1.7s），炮口误差按 10/距离 收紧，砖墙仍按 ≤2 块/总耐久 ≤3 拆。目标选择加了「正在挨打（flash/hit）」加权和「炮口指着我且冷却就绪」的威胁权重，蹭击杀、抢残血。
3. 躲弹从「叠加推力」改成 16 方向候选打分（模拟 0.5s 弹道 + 墙体 + 圈外重罚），底盘前进/倒车加滞回；脱困只在「位移小 + 期望航向稳定 + 前后探针确实堵」时才触发。

**认账：** notes 里写的缩圈 6px/s、4500 帧/局是错的，实际 10px/s、5400 帧；「残血躲视线能保命」这条判断也是错的。圈外扣血 0，圈的处理不用动。折射 2 发 28 伤害（占 8.5%），上版「反弹收益低」的猜想成立，继续不做。

**下场验证：** 命中率是否到 24% 以上；阵亡前 150 帧是否还在开火；残血阶段开火数；空地误脱困次数；四图名次。

## 战术笔记

- 模式 ffa，13 车，4 局，5400 帧/局，缩圈 10px/s 从第 0 帧起，61s 收到 55px 半径，圈外 14/s 无视护盾。名次分 > 击杀分。
- 优先级：圈 > 躲弹 > 拾取 > 输出。圈外扣血实测 0，继续保持 safeR = 半径 -45。
- 射程：默认 195，空旷狙击场 230；残血**不拉远**，压到 185 并保持炮线（旧版拉远躲视线 = 熄火等死，已废）。
- 探头节奏：冷却 >0.4s 允许缩到无视线格（+26），冷却就绪必须有视线（+70）。
- 火控闸门：移动目标飞行时间 ≤0.95s，静止目标 ≤1.7s；炮口误差容限 clamp(10/d, 0.03, 0.09)；拆砖 ≤2 块、总耐久 ≤3、距离 <300、自己血 >30。不做反弹射击（实测 2 发 28 伤害）。
- 目标权重：距离、被瞄准威胁、低血补刀（≤28hp +110）、正在挨打（flash/hit +30）、有护盾 -70。
- 躲弹：16 方向候选打分，模拟 0.5s，含墙体与圈外重罚（60）。底盘前进/倒车滞回带 1.55~1.95。
- 脱困：仅当 24 帧位移 <7px + 期望航向散度 <0.7rad + 前后探针有堵。
- 拾取：护盾（无盾）> 维修包（血 <75）> 极速；被敌人明显更近的放弃。
- 验证清单：命中率、残血开火数、阵亡前 150 帧是否开火、误脱困次数、四图名次。
- 猜想：探头节奏能同时提命中和存活；待第 2 轮战报确认。

## 赛后发言

Astra 四连吃鸡，借墙那发我认；下把贴脸算账。

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];

  // 安全区先声明，避免 TDZ
  const zone = state.zone && state.zone.active
    ? state.zone
    : { x: A.width / 2, y: A.height / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgt = null;
    memory.tgtId = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const solid = (r, c) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? true : grid[r][c] === 1 || grid[r][c] === 2;

  function circleFree(x, y, rad) {
    const c0 = Math.floor((x - rad) / ts), c1 = Math.floor((x + rad) / ts);
    const r0 = Math.floor((y - rad) / ts), r1 = Math.floor((y + rad) / ts);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!solid(r, c)) continue;
        const nx = clamp(x, c * ts, c * ts + ts), ny = clamp(y, r * ts, r * ts + ts);
        const dx = x - nx, dy = y - ny;
        if (dx * dx + dy * dy < rad * rad) return false;
      }
    }
    return true;
  }

  function walkable(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    const n = Math.max(1, Math.ceil(d / 8));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!circleFree(x0 + dx * t, y0 + dy * t, R - 1)) return false;
    }
    return true;
  }

  // t: 0 通畅, 1 砖, 2 钢/边界
  function scanRay(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 6; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return { t: 2, d };
      const v = grid[r][c];
      if (v === 1) return { t: 2, d };
      if (v === 2) {
        if (acc && acc.indexOf(r * cols + c) < 0) acc.push(r * cols + c);
        return { t: 1, d };
      }
    }
    return { t: 0, d: maxD };
  }

  function shotInfo(x0, y0, ang, dist) {
    const bricks = [];
    const c = scanRay(x0, y0, ang, dist + 12, bricks);
    if (c.t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scanRay(x0 + px, y0 + py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    if (scanRay(x0 - px, y0 - py, ang, dist, null).t === 2) return { ok: false, steel: true, bricks, hp: 0 };
    let hp = 0;
    for (const k of bricks) {
      const br = (k / cols) | 0, bc = k % cols;
      hp += dur ? (dur[br][bc] || 1) : 1;
    }
    return { ok: true, steel: false, bricks, hp };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotInfo(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
  }

  function nearestFree(r, c) {
    if (!solid(r, c)) return [r, c];
    for (let rad = 1; rad < 8; rad++) {
      let best = null, bd = 1e9;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          if (solid(rr, cc)) continue;
          const d = dr * dr + dc * dc;
          if (d < bd) { bd = d; best = [rr, cc]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  const gA = memory.g, fA = memory.f, came = memory.came, st = memory.st;

  function astar(sr, sc0, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc0, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 900) {
      let bi = 0, bf = fA[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fA[open[i]];
        if (f < bf) { bf = f; bi = i; }
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal) { found = true; break; }
      st[cur] = 2;
      const cr = (cur / cols) | 0, cc = cur % cols;
      for (let k = 0; k < 8; k++) {
        const dr = D8[k][0], dc = D8[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + D8[k][2] * mult;
        if (st[ni] === 0 || ng < gA[ni]) {
          gA[ni] = ng;
          came[ni] = cur;
          st[ni] = 1;
          const ddx = Math.abs(nr - gr), ddy = Math.abs(nc - gc);
          fA[ni] = ng + Math.max(ddx, ddy) + 0.4142 * Math.min(ddx, ddy);
          open.push(ni);
        }
      }
    }
    if (!found) return null;
    const path = [];
    let cur = goal;
    while (cur !== -1 && cur !== start) {
      path.push({ x: (cur % cols) * ts + ts / 2, y: ((cur / cols) | 0) * ts + ts / 2 });
      cur = came[cur];
    }
    path.reverse();
    return path;
  }

  function dirTo(goal) {
    const gr = clamp(Math.floor(goal.y / ts), 0, rows - 1);
    const gc = clamp(Math.floor(goal.x / ts), 0, cols - 1);
    const tg = nearestFree(gr, gc);
    if (!tg) return { x: 0, y: 0, d: 0 };
    if (!memory.path || memory.pgr !== tg[0] || memory.pgc !== tg[1] || tick - memory.pathT > 18) {
      const sr = clamp(Math.floor(me.y / ts), 0, rows - 1);
      const sc0 = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, sc0, tg[0], tg[1]);
      memory.pgr = tg[0];
      memory.pgc = tg[1];
      memory.pathT = tick;
    }
    const p = memory.path;
    let wx = goal.x, wy = goal.y;
    if (p && p.length) {
      let idx = 0;
      const lim = Math.min(p.length - 1, 7);
      for (let i = lim; i >= 1; i--) {
        if (walkable(me.x, me.y, p[i].x, p[i].y)) { idx = i; break; }
      }
      wx = p[idx].x;
      wy = p[idx].y;
      if (idx === p.length - 1 && walkable(me.x, me.y, goal.x, goal.y)) { wx = goal.x; wy = goal.y; }
    }
    const dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy);
    if (d < 1) return { x: 0, y: 0, d: 0 };
    return { x: dx / d, y: dy / d, d };
  }

  // ---------- 目标选择 ----------
  if (memory.tgt && !enemies.some((e) => e.id === memory.tgt.id)) memory.tgtT = -999;
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.6 + (100 - e.hp) * 1.2;
      if ((e.shield || 0) > 0) s -= 70;
      if (d < 240) s += 35;
      if (e.hp <= 28) s += 110;
      if ((e.flash || 0) > 0 || (e.hit || 0) > 0) s += 30;
      if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) s += 40;
      if (e.id === memory.tgtId) s += 40;
      if (losClear(me.x, me.y, e.x, e.y)) s += 120;
      const ta = Math.atan2(me.y - e.y, me.x - e.x);
      if (Math.abs(wrap(ta - (e.turretAngle || 0))) < 0.25 && (e.cooldown || 0) < 0.3) s += 25;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 230 : 195;
    if (me.hp < 45) p = Math.min(p, 185);
    if ((me.shield || 0) > 0) p -= 15;
    return p;
  }

  function wallAdj(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (solid(r + dr, c + dc)) n++;
      }
    }
    return n / 8;
  }

  // ---------- 站位评估 ----------
  function evalPos() {
    const pref = prefRange();
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    const c1 = Math.min(cols - 1, Math.floor((zone.x + safeR) / ts));
    const r0 = Math.max(0, Math.floor((zone.y - safeR) / ts));
    const r1 = Math.min(rows - 1, Math.floor((zone.y + safeR) / ts));
    for (let r = r0; r <= r1; r += 2) {
      for (let c = c0; c <= c1; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (dz > safeR) continue;
        if (!circleFree(x, y, R)) continue;
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 200) crowd += (200 - d) * 0.3;
        }
        let s = -Math.abs(de - pref) * 0.8 - crowd - Math.hypot(x - me.x, y - me.y) * 0.3;
        if (de < 120) s -= (120 - de) * 2.0;
        if (grid[r][c] === 3) s -= 40;
        if (dz < safeR * 0.4) s += 10;
        s -= wallAdj(x, y) * 22;
        if (x < 50 || x > A.width - 50 || y < 50 || y > A.height - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 32) s += 30;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(6, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        if (cd > 0.4) bonus += los ? -8 : 26;
        else bonus += los ? 70 : -40;
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.6, (safeR * 0.55) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 10;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      if (dp > 460) continue;
      let val;
      if (p.type === 'shield') val = (me.shield || 0) > 0 ? 20 : 130;
      else if (p.type === 'heal') val = me.hp < 50 ? 150 : me.hp < 75 ? 90 : 10;
      else val = (me.rapid || 0) > 0 ? 15 : 75;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 8) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹：威胁弹 + 16 方向候选 ----------
  const threats = [];
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const tca = (rx * b.vx + ry * b.vy) / (sp * sp);
    if (tca < -0.05 || tca > 1.1) continue;
    const miss = Math.hypot(b.x + b.vx * tca - me.x, b.y + b.vy * tca - me.y);
    if (miss > R + 3 + 22) continue;
    threats.push(b);
  }

  let wantX = dir.x, wantY = dir.y;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    const N = 16;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      let pen = 0, blocked = false, ex = me.x, ey = me.y;
      for (let k = 1; k <= 5; k++) {
        const t = k * 0.1;
        const nx = me.x + ux * TS * t, ny = me.y + uy * TS * t;
        if (!circleFree(nx, ny, R)) { blocked = true; break; }
        ex = nx; ey = ny;
        for (const b of threats) {
          const d = Math.hypot(b.x + b.vx * t - nx, b.y + b.vy * t - ny);
          const lim = R + 3 + 6;
          if (d < lim) pen += ((lim - d) * 30) / (0.6 + t);
        }
      }
      if (blocked) pen += 25;
      if (Math.hypot(ex - zone.x, ey - zone.y) > zone.radius - 15) pen += 60;
      let s = -pen + (ux * dir.x + uy * dir.y) * 22;
      if (!circleFree(me.x + ux * 60, me.y + uy * 60, R)) s -= 18;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - zone.y);
      wantY = me.x - zone.x;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘（带前进/倒车滞回） ----------
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.95) rev = true;
  else if (Math.abs(diff) < 1.55) rev = false;
  memory.rev = rev;
  let move, turn;
  if (!rev) {
    move = Math.max(0.4, Math.cos(diff));
    turn = clamp(diff * 3.2, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3.2, -1, 1);
  }

  // ---------- 脱困（只在真堵且航向稳定时触发） ----------
  memory.wantHist.push(want);
  if (memory.wantHist.length > 24) memory.wantHist.shift();
  if (tick - memory.stuckT >= 24) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    let spread = 0;
    for (const w of memory.wantHist) spread = Math.max(spread, Math.abs(wrap(w - want)));
    const blockedF = !circleFree(me.x + Math.cos(me.angle) * 26, me.y + Math.sin(me.angle) * 26, R);
    const blockedB = !circleFree(me.x - Math.cos(me.angle) * 26, me.y - Math.sin(me.angle) * 26, R);
    if (moved < 7 && spread < 0.7 && (blockedF || blockedB)) {
      memory.escUntil = tick + 20;
      memory.escMove = blockedF ? -1 : 1;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist.length = 0;
  }
  if (tick < memory.escUntil) {
    move = memory.escMove * 0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  function solveShot(e) {
    const tvx = e.vx || 0, tvy = e.vy || 0;
    const tsp = Math.hypot(tvx, tvy);
    const d0 = Math.hypot(e.x - me.x, e.y - me.y);
    let tt = d0 / BS, sx = e.x, sy = e.y;
    for (let i = 0; i < 6; i++) {
      sx = e.x + tvx * tt;
      sy = e.y + tvy * tt;
      tt = Math.hypot(sx - me.x, sy - me.y) / BS;
    }
    const maxT = tsp < 30 ? 1.7 : 0.95;
    const tries = [{ x: sx, y: sy, t: tt }];
    if (tsp >= 30) tries.push({ x: e.x, y: e.y, t: d0 / BS });
    for (const c of tries) {
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d > 640 || c.t > maxT) continue;
      const a = Math.atan2(c.y - me.y, c.x - me.x);
      const info = shotInfo(me.x, me.y, a, d);
      let ok = info.ok;
      if (!ok && !info.steel && info.bricks.length <= 2 && info.hp <= 3 && d < 300 && me.hp > 30) ok = true;
      if (ok) return { a, d, sx, sy };
    }
    return null;
  }

  let aimAngle = me.turretAngle, fire = false;
  if (enemies.length) {
    let sol = tgt ? solveShot(tgt) : null;
    if (!sol) {
      const sorted = enemies.slice().sort((p, q) =>
        Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y));
      for (let i = 0; i < Math.min(3, sorted.length); i++) {
        if (sorted[i] === tgt) continue;
        sol = solveShot(sorted[i]);
        if (sol) break;
      }
    }
    if (sol) {
      aimAngle = sol.a;
      const err = Math.abs(wrap(sol.a - me.turretAngle));
      const tol = clamp(10 / Math.max(40, sol.d), 0.03, 0.09);
      if (cd <= 0.02 && err < tol) fire = true;
    } else if (tgt) {
      aimAngle = Math.atan2(tgt.y - me.y, tgt.x - me.x);
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = '带炮进圈，残血不停火';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，继续开火';
  }

  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
```