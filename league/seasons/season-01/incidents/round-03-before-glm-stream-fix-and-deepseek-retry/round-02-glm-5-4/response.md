## RAW COT 原始思考链

Let me analyze this carefully. I need to write a post-round review for a tank battle game and deliver a complete controller.

Key facts from the last round (ffa mode, bounces=1):
- Rank 12, 1.82 points, 0 kills, 4 deaths, avg survival 12.81s (very short!)
- 59 shots, 14 hits (23.73%), 182 damage dealt, 400 damage taken
- Died at frames 1045, 1194, 596, 240 → 17.4s, 19.9s, 9.9s, 4s
- Wait, notes say "四局都在 28～33 秒阵亡" — that's from the previous round. This round: 17.4s, 19.9s, 9.9s, 4.0s. Avg 12.81s.
- 0 pickups! heal 0, rapid 0, shield 0. That's a huge issue. Pickup scoring threshold pkScore=15 and value heal when hp<70 → 120-hp; shield 60; sc = v - d*0.12. For shield at d=340 from start (220,360) to spawn... hmm. If hp=100 and shield at distance 300: sc = 60 - 36 = 24 > 15 → should pick. But 0 pickups. Maybe because combat overrides pickups when `combat && !pickup` — no, pickup takes priority. Hmm, but the goal followPath... Actually with full HP, heal v=0, shield v=60, rapid v=60. So why 0 pickups? Possibly enemies get them first (gemini-helium got 9). Or the combat behavior: when `combat` is set and no pickup. Hmm, pickup set → goes for goal. But dodge may override. Also the dijkstra is O(N^2) with N=504 → 254k iterations per replan every 15 ticks — fine time-wise (max 2.3ms).

Actually wait — the actual issue: in the death snapshots, `fire:false` nearly always, and the tank is at full speed 105 in straight lines, reversing direction every ~15 frames (move flips between 1 and -1). That's the "jitter" — the desired velocity direction flips by >2.25 rad, causing reverse. Looks like it's oscillating: forward then reverse. This is a movement oscillation: probably combat radial + strafe + dodge + aimed-strafe flipping.

Important observation: in all death snapshots, the tank is being hit by many bullets (3-5 incoming at the same time) and never fires (fire:false in all snapshots). Snapshots are every 15 frames so not conclusive, but 59 shots in 4 games total = ~15 per game, while dying at 12.8s avg.

The key problem: dying at 4s in match 4 with 3 enemies nearby at 50-75px. In match 4 the tank drove into kimi-k3-1-pro at 51px distance, hy-4-flash 50px. So it's rushing toward the enemy. Why? Anchor selection: candidates on a ring around zone center at radius up to 240, with score -|med - pref| where pref=300 (or 430 if low HP). With zone center (560,360) and radius 665 initially, the anchor is within 240 of center → it drives toward the center where everyone converges. Spawn at (152,302) on left; center is 410px away. Everyone goes to center for the heal pack. So it's walking into the crossfire at the center.

Also in match 1: at tick 900, hp 30, at (361,560), moving at 47 speed, and then reversing etc. HP dropped 30→2 between tick 915 and 930 (2 hits). Then died at 1045.

Match 3: hp 30→16→2→0 over 540→596, moving in a straight line up (y 470→324) at full speed: "move":1, turn ~0.3. Being chased by gemini-neon bullets from behind/top. Dodge isn't working well: it's moving straight into bullet line? Bullets from neon at (427,243) going straight down (vx 0.75, vy 360); me at (437,324). So moving straight up toward the bullet! Dodge vector was ineffective or the movement was dominated by the goal.

This round's new mode: ricochet, 3 bounces, damage bonus 35% per bounce: 14 → 18.9 → 22.6 → 26.5. 8 hits to kill at base, with bounces fewer. Note bullets don't hurt the shooter. So bouncing bullets are riskier: bullets live 5s → 1800px of travel with 3 bounces. Lots of bullets flying around. Dodge needs to consider multi-bounce paths. My walk sim handles bounces with 60 steps × 6px = 360px lookahead. At 360px/s, that's 1 second. OK.

Maps: 4 (折射密室 - new, unknown), 0 (十字要塞), 1 (砖墙迷宫), 3 (四象限据点). I don't know the layouts but can read the grid at runtime.

Zone: shrinks from 665.7 at 10px/s → 55 at 61.1s. Then 28.9s of 55 radius. Zone damage 14/s. Max match 90s.

Scoring: survival matters most. Rank 9+ = 0 points; rank 8 = 1 point. Kills +3, damage per 100 +1. So surviving to top 8 gives ≥1 point; top 3 gives 6-12. Priority: SURVIVE. The winner gemini-helium had 3 wins with 11 kills. astra survived with HP 100, 41, 86, 100 — by avoiding fights.

So the strategy: survival first. Avg survival 12.81s is the disaster. What killed me: going to the center into crossfire with multiple enemies. Fix:

1. Avoid crowded areas: keep distance from nearest enemy ≥ ~300px, prefer positions far from all enemies, especially with multiple enemies.
2. Early game: don't rush to center. The heal pack at the center (560,360) is a trap with 13 tanks. Shield at (220,360) and speed at (900,360). Take the shield only if near.
3. Fire: more shots. 59 shots in 4 matches = very few. But hit rate 23.7%. OK.
4. Dodge: fix it. When bullets are incoming, the dodge should dominate and should be evaluated properly. In the death snapshots, there are 3-5 incoming bullets within the "incoming" list (probably bullets predicted to hit). My dodge picks the max score bullet only. Better: evaluate candidate escape directions by simulating all nearby bullets and picking the direction with max clearance. That's a more robust approach: sample 8-12 directions (plus staying), for each compute predicted position over next ~0.6s, compute min distance to any bullet's predicted path (with bounces), penalize walls/mud/out-of-zone, choose the best.

Since the tank is car-like (needs to turn to the heading), I can't instantly move in any direction. But I can choose between forward and reverse with turning. Simple approach: choose the desired velocity vector via sampling, then steer toward it (with reverse option). Steering takes time: chassis turn rate 3.8 rad/s → 90° in 0.41s. A bullet at 360px/s covers 150px in that time. So dodging must start early: consider bullets up to ~1.2s away (430px).

Alternative car-friendly dodge: for each bullet threatening, compute the lateral offset needed; move perpendicular. Since I keep speed 105 and bullets 360, the best is to be moving perpendicular already. Strafing while in combat helps. But the snapshots show I was moving in straight lines at full speed and still got hit — because enemies lead their shots (predictive aim). Against predictive aimers, you need to change direction randomly (jinking) — the strafeDir flip every 45-115 frames (0.75-1.9s) is too slow/predictable. Bullet flight time at 200px is 0.55s. So flip every 0.4-0.8s randomly when targeted. But reversing (move -1) has the same velocity vector reversed... Actually in the snapshots, the bot alternates move:1 and move:-1 with turn ±1 — it's jittering between forward and reverse. That's because the desired vector flips > 2.25 rad. That oscillation probably comes from `aimed` strafe flipping combined with combat radial. Whatever.

Let me think about what really matters and design a cleaner controller. I must write a full controller in one go, without being able to test it. So I must be careful about correctness. Let me design it to be robust and simple.

**Design principles:**
1. Survival first: stay away from enemies, especially when multiple are near; keep in the zone; pick up heals/shields.
2. Keep moving with unpredictable jinking when an enemy has line of sight and is within ~450px.
3. Fire when there's a clear shot with good aim; use bounce shots opportunistically (damage bonus makes them worthwhile, 18.9-26.5).
4. Dodge by sampling escape directions.

Let me think about the movement model more concretely. `move` ∈ [-1,1] is throttle along the heading; `turn` ∈ [-1,1] × chassisTurnRate 3.8 rad/s. Speed presumably ramps to 105 (acceleration unknown). Snapshots show speed 105 most of the time, 47 or 63 occasionally.

Dodge sampling approach: candidate actions: {forward, reverse} × {turn: -1, -0.5, 0, 0.5, 1} → 10 candidates. Simulate each for T = 0.7s with dt steps (e.g., 7 steps of 0.1s): heading += turn*3.8*dt; pos += dir*speed*dt (speed approximated as the current speed magnitude, assuming instant accel — simplistic). For each candidate compute the predicted positions; then for each threatening bullet simulate its path (with bounces) over the same times and compute min distance between the tank's predicted position at time t and bullet's position at time t (minus the travel-time lag). Danger = sum over bullets of max(0, (R+margin - d))/... Choose the candidate with the lowest danger, tie-broken by progress toward the goal. This "car-aware" dodge handles the fact that I can't strafe.

Simplification: simulate the bullet path once per bullet as a list of positions at times k*0.05s for 1.0s (20 steps × 18px = 6px steps ×3). Then for each candidate, at each step time t_i (0.1s increments), interpolate bullet positions at t_i and compute the distance. 10 candidates × 7 steps × n bullets (say ≤6) = 420 distance calcs per frame. Fine.

Actually, simpler: pre-compute for each bullet its positions at a fine time grid (every 0.1s, 8 points) — walk() uses 6px steps = 1/60 s per step. So walk with cb gives positions each frame (1/60s). I can record positions every 6 steps (0.1s). 

Candidate simulation: assume velocity responds instantly to heading with magnitude 105 (or current speed if lower). If reversing, the velocity is -heading. Real physics may have acceleration lag but fine.

Score for a candidate: 
- danger = Σ over bullets, over time steps: penalty if dist < TR + BR + 14 (hit radius approx 18+3=21 plus a margin), scaled by 1/time (closer in time is more urgent). 
- wall penalty: if predicted position is solid → big penalty.
- zone penalty: if outside zone radius - 30 at that time → penalty.
- goal bonus: -dist(predicted end pos, goal)*small.
- mud penalty: small.

Then, to avoid jitter: keep the chosen "dodge mode" for ~12 frames unless a better one is much safer.

This replaces the vector-field steering when danger exists. When no bullet threats, use the vector-field approach (goal + separation + wall repulsion + jink).

Also enemy-aim threat: if an enemy within 450px has a clear line and its turret is pointed near me (within ~0.25 rad) or will be soon — they'll fire. Pre-emptive jink: ensure lateral velocity relative to the enemy. The vector-field approach: strafe perpendicular to the enemy direction, with a random flip every 20-45 frames (0.33-0.75s). With predictive aimers using velocity, the constant strafe gets hit; flipping randomly defeats it. But the car-like motion means a "strafe" is just heading perpendicular. Flip = reverse direction (turn 180° or reverse). With reverse, the velocity flips quickly (if deceleration is quick). In snapshots speed was always 105 even right after flip, so speed changes seem instant (or nearly). Good: so reversing gives instant velocity reversal. Hmm, but is that realistic? At tick 915 move:-1 speed 105; at tick 990 move:1 speed 105. Snapshot every 15 frames, so can't tell. There's `recoil` and `avgSpeed 96`. I'll assume velocity tracks the commanded direction with some lag; use S.vx, S.vy for the current and assume it reaches target within ~0.15s.

Hmm, wait. Actually, maybe I should think about whether the engine moves the tank as: velocity = heading × speed × move, with speed ramping. I don't know. Keep the sim conservative: predicted velocity at step k = lerp from the current velocity to the target velocity with a factor based on time (e.g., reach 80% in 0.2s).

Now, spacing/survival. Key numbers: at 100 HP, 8 hits (base) to die, or 5-6 bounced hits. Enemies' hit rates ~20-30%, at 0.82s cooldown, ~1 shot per second each with 25% hit → 3.5 HP/s per enemy shooting at me. With 3 enemies → ~10 HP/s → dead in 10s. Matches the observed (died in 10-20s with 3+ shooters). With 1 enemy: 3.5 HP/s → 28s. So must avoid being in line of sight of multiple enemies. Rule: stay ≥ 350px from the nearest enemy when possible and break line of sight using walls when HP is low.

Also the zone shrinks: at time t, radius = max(55, 665.7 - 10t). At 30s: 366. At 45s: 216. At 55s: 116. So by 45s everyone is within 216 of center → forced fights. Total alive at the end in previous matches: many survived to the end (match 1 ended at 3691 ticks = 61.5s, with astra winning with 58hp; match 2: 3670 ticks, helium won with 30hp). Hmm, these ended at ~61s, i.e., when the zone hits minimum radius 55 — the final showdown killed everyone off. Interesting: the matches lasted 61s, meaning the last few died in the final circle quickly.

So the plan: survive the first 45s by keeping away (the zone is big enough: radius 366 at 30s), keep HP high, get heal/shield, then in the endgame have more HP than others. Winners ended with 58, 30, 86, 28 HP. Being at high HP entering the final circle is the way to win. astra's "保血" approach got 4 wins last round (per notes) and 1 this round.

Who's dangerous: gemini-helium (11 kills, picks up 9 items), gemini-neon (12 kills), gpt-6-3-astra.

Now — the start: 13 tanks spawn around, pickups at center heal, shield (220,360), speed (900,360). The center is a kill zone (hy-4-flash: "四局都在中心被交叉火力收掉"). So: don't go to the center at the start. Go for the shield only if spawn is on the left within ~250px; otherwise find a quiet spot.

Quiet spot selection (anchor): sample candidate points on a grid (every 2 tiles) within the zone (radius - margin), not solid, reachable (clear line or path); score = f(min distance to enemies) — want min dist ≥ 350, with a bonus for more total distance; penalize being near the zone edge as it shrinks (want dist from zone center ≤ radius(t+10s) - 60); penalize mud; bonus for having walls blocking lines from enemies (count of enemies with a clear line to the point); hysteresis with the current anchor. Recompute every 20 frames. Dijkstra for path: reuse the existing one (it's O(N²) with N=504 → 254k iterations per run, ~0.5ms; fine, max was 2.3ms).

Actually simpler to use reachability via the Dijkstra distance field from my cell: compute D once per 15 frames; candidate points are reachable if D is finite; the path cost = D. Good: this gives both reachability and cost. I'll compute D from my own cell (as the existing code does), and the goal candidates are evaluated with D[goal cell].

Hmm, Dijkstra with a linear scan for min: 504² = 254k per full run; with early break when all done. Fine.

Then followPath uses D for descending gradient. Keep the existing followPath logic (it's okay), with the lookahead smoothing.

Wall-hugging for cover: positions where no enemy has a clear line get a big bonus when HP < 60 or when ≥2 enemies are within 400px.

Combat/engagement: fire at any enemy with a clear line within ~520px when the turret is aligned; also fire bounce shots if a direct line is blocked and a single-bounce shot is available. Should I seek fights? Damage points: +1 per 100 damage, kills +3. Last round I dealt 182 damage = 1 point + nothing. Survival rank gives more. However, the endgame requires fighting. Moderate policy: engage (hold position at ~300px, strafe) when (a) my HP ≥ enemy HP + 20, or only one enemy is within 450px with LOS and my HP ≥ 60; otherwise keep away (keep ≥ 380px, prefer cover). Fire whenever a clear shot is available regardless (even when retreating — the turret is independent of the chassis!). That's a key insight: turret is independent, so I can run away and still shoot back. Fire whenever aligned with a predicted intercept and the path is clear, within 560px.

Firing while running: the turret aims at the target; fire when the turret is within tolerance. Good.

Bounce shots: with bounces=3, a bullet that misses keeps bouncing and may hit others... including me? "炮弹不伤发射者" — bullets don't hurt the shooter. So bounce shots are free of self-risk. Nice. But bounced bullets from others are dangerous: 18.9+ damage. My dodge sim handles bounced paths (walk with bounces). But the walk in the dodge uses only 60 steps × 6px = 360px ahead. I'll make it time-based: 1.0s = 60 steps at 6px (360px/s × 1/60 = 6px per frame). OK so 60 steps = 1 second. Keep 60-72 steps.

Hit prediction for incoming: bullet position at step i corresponds to time (i+1)/60 s. My predicted position at that time from the candidate sim. Good, consistent.

Now the fire-control accuracy: hit rate was 23.7%, similar to others (20-30%). Fine. One improvement: the `walk` for the shot path checks the target hit with radius TR+1 at the predicted point — it's only checking the predicted position, not the target's actual motion over time. Fine.

Wait, there's an issue in the existing code: in walk(), for steel, when `c !== pc && r !== pr` it reverses both — corner case, fine. But the position isn't snapped to the tile edge, fine.

Brick handling: bullets are absorbed by bricks (reduce durability by 1). When my shot path ends at a brick before the target → blocked. Could shoot bricks to open lines (5 bricks broken last round — wasted shots probably: "blockedShotRatio 11.86%"). Only shoot a brick intentionally if the enemy is right behind it (brick count ≤ 1 between) — skip; simpler: don't fire at bricks unless the brick has durability 1 and the target is directly behind within 150px. I'll skip brick shooting entirely, except... nah. Actually one useful case: when I'm hiding behind a brick wall and being shot, the bricks break anyway. Skip.

Now, let me also consider the "mud" speed: ×0.55 → 58px/s. Mud ratio 11% last round. Avoid mud unless already in it.

Boost tiles: ×1.45 — nice for escaping. Slight bonus in the path cost (already 0.6).

Timing budget: 16ms per frame; the current avg is 0.48ms, max 2.3ms. Adding the sampling dodge (10 candidates × 8 steps × bullets) is cheap. Anchor sampling: grid points every 2 tiles → 14×9 = 126 points × 13 enemies = 1.6k distance calcs + clearLine checks (126 × enemies × ~40 samples = 65k solidAt calls) every 20 frames → ~1ms. OK. Limit clearLine checks to enemies within 450px of the point.

Let me now also think about `enemies` visibility: vision=0 → full map, so all alive enemies are visible. 

Let me think about what the zone logic needs: zone.radius at the current time. Shrink 10px/s. Future radius in τ seconds: max(55, r - 10τ). Position must satisfy dist(center) ≤ r(t) - 25 (tank radius 18 + margin). At the start, r = 665.7, covering the whole arena? Center (560,360), the corner distance = hyp(560,360) = 665.7. Yes, exactly the corner distance. So at the start, the whole arena is in the zone, and the corners go out of the zone immediately. After 10s: radius 566 → corners outside by 100. So stay away from corners: at time t keep dist ≤ r - 80.

Zone damage: 14/s outside — significant but not lethal instantly (it took 0 last round since I died early).

Endgame (r < 120, after ~55s): everyone within 120px of the center. Fights are unavoidable; in the 55 radius circle (~110 diameter) with tanks radius 18: up to 13 tanks can fit, barely. In the previous round the matches ended at 61s, meaning everybody rushed in and killed each other. For the endgame: have max HP, a shield, keep moving tangentially (circle strafing at radius ~35 from center), and fire continuously. Dodge sampling handles it. Also tanks colliding? Unknown; there's a "separation" constant 0.56 — maybe tank-tank collision separation. I'll keep a separation force.

Time of death analysis in the final circle: with 3+ enemies at point-blank range, hit rates approach 100%. The last man standing wins 12 points vs. 2nd place 8 points (if timeout, multi-survive → rank by kills then HP). Since the match ends when only one is alive ("清场"), and if 2+ survive until the timeout (90s), it's a draw with first place 9 points. Hmm: "超时多车存活或全灭均为平局". In the final 29s circle at 55 radius, surviving while others fight is the best: let others kill each other, keep HP high. Then with HP ranking. Risky but OK.

So the general principle: always have the highest HP. Avoid damage; take heals.

Pickup logic: heal restores 40% of max HP (40). Shield blocks one hit. Rapid: cooldown ×0.5 for 8s. Value: heal when hp ≤ 70: (100-hp) capped at 40 → value ~ hp<60: 80; shield 55 (always useful since it absorbs a bounced 26 dmg hit); rapid 40. Distance cost: d × 0.15. Compete with enemies: if an enemy is closer to the pickup than me by a margin, discount. Keep similar logic but ensure it actually triggers — 0 pickups last round was strange. Let me look: `if (hyp(p.x - zx, p.y - zy) > zr - 20) continue;` fine at the start. `pickup` → `pkScore = 15` initial; shield at d=300: 60 - 36 = 24 > 15 → pickup set. Then the steering: `if (combat && !pickup) {...} else { goal = pickup ... add(goal dir, 1.2) }`. But then `if (!dodge && aimed && nearest) add(sx, sy, 1.6)` adds a strafe with a higher weight (1.6) than the goal (1.2) → the tank strafes instead of going to the pickup. And the anchor... So pickups were rarely reached. And with 13 tanks and 3-6 pickups, they go fast. This round: make the pickup goal weight dominant (3.0) and only jink with a lower weight; also when the pickup is close (< 120px), go straight for it.

Also the previous round's notes (from round 1) said "上轮只吃到 1 个维修包" — in round 1. Whatever.

Now, about the say: ≤24 chars. Something like "kimi-k3-1-pro，两发的账记着" — naming the nemesis is encouraged. The 赛后发言: a couple of sentences. E.g., "四局 12.8 秒就没了，0 个道具，全送在中心交叉火力里。kimi-k3-1-pro 两发收我，下轮折射场上找你算账。" Keep it short.

In-bot radio: on kill: lines. On start: maybe one line at tick 1: "这把不进中心，圈里见" (≤24 chars).

Now let me write the 复盘 section with numbers:
- One thing that really affected the outcome: survival 12.81s average, 0 pickups, died in a crossfire of 3-5 bullets at each death. In the 4 death snapshots, incoming bullet counts were 4, 4, 4, 2, with 3-4 different shooters. Total damage taken 400 = all HP; 0 zone damage.
- Cause (from code reading): the anchor picks a point within 240px of the zone center preferring min enemy distance ≈ 300 — i.e., it drives to the center where 13 tanks converge for the heal pack. Plus the pickup path was overridden by the strafe weight (1.6 > 1.2) → 0 pickups. Plus the fire gate: `fire:false` in all 37 snapshots (sampled every 15 frames; only 2 of them true) — 59 shots in 4 matches.
- Guess (uncertain): the jitter between move 1/-1 — velocity reversal every 15 frames — comes from the dodge/strafe vector flipping; it's not verified. I'll state it as a guess.

What to verify next round: avg survival ≥ 30s, pickups ≥ 2 per match, rank points ≥ 5, hit rate, damage taken.

Now write the controller. I need to be careful and complete. Let me write it from scratch, reusing the good parts (walk, intercept, dijkstra, followPath).

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，下一个', '折射算对了', '别躲，全图都看得见', '三段反弹，签收'];
const OPEN_LINE = '不抢中心，圈里见';
```

Check the lengths ≤ 24 chars: fine.

think(state, memory):

Setup same as before. Rules: read bounces, etc. rulesVersion check: recompute derived stuff when changed — just derive everything every frame from state (cheap), and reset the memory's cached plans if the rulesVersion changes.

Terrain helpers: same.

Context: enemies, bullets, pickups, zone.

**Time-to-hit simulation for bullets**: function `bulletTrack(b)` returns an array of {t, x, y} sampled every 3 steps (0.05s) for up to 75 steps (1.25s), using walk with bounces. Only for bullets within 480px and approaching (dot product ≥ -some). Also only those with enough remaining life: b.life (seconds presumably) — if life < t, the bullet dies. I'll filter samples with t ≤ life (if life is a number). Unknown units: "life" probably in seconds (bulletLifeSec 5). I'll treat `b.life` as seconds if ≤ 10, else as ticks. Hmm, risky; if it's ticks (e.g., 300), then `life/60`. Let me do: const lifeSec = (b.life === undefined) ? 9 : (b.life > 10 ? b.life / 60 : b.life). OK.

**Danger evaluation**: for a predicted trajectory of mine P[k] at times k·Δ (Δ = 0.1s, K = 8 → 0.8s), danger = Σ_bullets Σ_k: if |t_k - t_b| matches... I need the bullet position at time t_k: sample the bullet track at 0.05s and index round(t_k/0.05). Then d = dist(P[k], B[t_k]); if d < 30: penalty += (30 - d) / 30 × w_k where w_k = 1.6 - k·0.12 (closer in time = more weight)... Actually a hit that would happen at any time is equally fatal; but near-term is more certain. Use w_k = 1 for all, with margin 34 (tank 18 + bullet 3 + 13 margin). Then the candidate with zero danger is safe. Tie-break by goal progress.

Hmm, one consideration: the simulation of my own motion fidelity. If my simulated trajectory differs from the real one, the chosen dodge may fail. Using the actual dynamics: heading changes at 3.8 rad/s × turn; speed: unknown accel. I'll assume: velocity → target with time constant ~0.1s. Simple: at step k (Δ=0.1s), heading_k = heading_0 + turn·3.8·k·Δ; vel_k = dir(heading_k)·spd·move, but blend with the initial velocity: vel_k = lerp(v0, target_k, min(1, k·Δ/0.2)). Position integrates. OK.

Candidate set: move ∈ {1, -1} × turn ∈ {-1, -0.5, 0, 0.5, 1}. Plus the "goal-driven" candidate: compute the goal steering command (the output of the normal steering logic: turn_g, move_g) and include it as a candidate with a bonus (+ small) so that when all are safe, it follows the goal. 

Scoring: score = -danger×1000 - wallPenalty×100 - zonePenalty×50 - mudPenalty×0.3 - 0.02·dist(end, goal) + (isGoal ? 0.5 : 0) + (same as last choice ? 0.3 : 0).

Wall penalty: if the predicted position at any step is within TR+2 of a solid tile → 100 per step (use solidAt with a radius check: check solidAt(x±14, y±14)?). I'll write `hitsWall(x,y)`: checks 4 offsets at 15px. Cost: 10 candidates × 8 steps × 5 solidAt = 400 calls. Fine.

Danger active only when there's a threatening bullet: i.e., some bullet track comes within 60px of my current position extrapolated (or simply: any bullet within 300px whose path passes within 90px of me). To save time: compute the tracks for bullets within 420px of me; "threatening" if the min distance from the track to my current position (static) < 70. If no threatening bullets → normal steering. Else → sampling dodge. To prevent mode flapping: once in dodge mode, stay for ≥ 6 frames after the last threat.

Hmm, but a static-position test may miss bullets that'd hit me if I continue moving toward them. Use: min distance from the track to the goal-driven predicted trajectory < 40 → threat as well. Simpler: compute the tracks for all bullets within 380px that are approaching (dot ≥ -20px) — and run the sampling always when any such bullet exists. The cost is small anyway: bullets in the state might be 20-40 total (13 tanks × 5s life / 0.82 cooldown ≈ 80 bullets max!). With 3 bounces and 5s life, there could be lots of bullets. Filter: distance < 400 and approaching → maybe 5-10. Each track: 75 steps → cheap.

OK always run the sampling when there's any candidate bullet; else goal steering directly.

**Goal steering** (no threat): vector sum:
- goal direction (anchor or pickup) weight 1.0
- wall repulsion (existing) weight up to 2.5
- separation from tanks
- zone pull
- jink: when an enemy has LOS within 450px: add a lateral component perpendicular to the enemy direction with weight 0.8, sign flips randomly every 18-50 frames.
Then convert to move/turn as the existing code does (reverse if |err| > 2.25).

Hmm, regarding the reverse logic: the reverse threshold 2.25 rad (129°). When the desired vector flips sign (e.g., strafe flip), the tank reverses — velocity reversal, which is what we want for jinking (if speed is maintained). Fine.

**Fire control**: 
- For each enemy alive within 560px: compute the intercept with the predicted position (using the velocity 0.9 factor... keep). Walk the bullet path from the muzzle; if it reaches the predicted point (end 'cb') without allies in the way → direct candidate. Score by distance (closer better), low HP bonus, and "not moving much" bonus (slower targets are easier to hit: |v| small → +40).
- Choose the best direct; aim; fire if aligned within tolerance and cooldown ready.
- If no direct: try bounce shots off the 4 arena walls (single bounce) for the nearest/blocked enemy within 500px. The bounce shot arrives with 1 bounce → 18.9 dmg. Only when ready. Also try steel-tile bounces? Too complex; skip. Actually hmm, think about "折射密室" map #4 — probably full of steel walls designed for ricochets. A steel-wall bounce search could be valuable: sample candidate bounce points: for the target T and me S, a bounce off a steel tile edge point M requires |S-M| + |M-T| path with the reflection law. Search: for the 4 arena walls it's analytic. For steel tiles: iterate over steel tiles within a bounding region, take tile corner/edge midpoints... it's an approximation; the edge midpoint isn't generally the correct reflection point. Alternative: sample aim angles: for the target at T, mirror T across each steel tile's 4 edges (x = c·TS, (c+1)·TS, y = r·TS, (r+1)·TS) → mirrored point T'; the aim direction = toward T'; the bounce point is the intersection with that edge line; valid if the intersection lies within the tile's edge span (with a margin) and the path S→M→T is clear (walk simulation confirms). That's exact for edge reflection. Number of steel tiles: maybe 40-80; × 4 edges = up to 320 mirrored points; filter by distance (|S-T'| < 600). Then verify by walk (cost ~100 steps each) only for the best few (sorted by the path length). Let me do it: collect the valid-by-geometry candidates (the intersection within the edge span, the total path length < 700), sort by length, verify with walk for up to 4. Cache the steel tile list per map (memory) and recompute when the rulesVersion changes or the first frame.

The time: computing 320 mirrored points with simple math each frame is trivial. Verification walks: 4 × 120 steps × solidAt = cheap.

Also 2-bounce shots: skip.

Since the bullet's position after reflection: walk() handles the reflection when crossing into a steel tile. My walk approximates the bounce at the entry point (nx, ny) without snapping back to the edge — a 6px error at most. Hmm, that's an error of up to 6px in the bounce point location → the angle error after reflection ~ 6/L2 rad; for L2 = 200 → 0.03 rad → 6px lateral at the target. The tolerance is TR+1 = 19px for the hit check. It's OK but let me improve walk() to snap to the tile boundary on a steel hit: compute the exact crossing fraction. I'll implement a proper swept crossing: when moving from (x,y) to (nx,ny) crosses into the steel tile, compute the entry point: tx = (c·TS - x)/dx if dx>0 else ((c+1)·TS - x)/dx; similar for ty; the entry param = max(tx', ty') (the last boundary crossed); set the position to the entry point (minus epsilon), flip the axis of the boundary crossed last (if both cross at the same step → corner → flip both). Let me write it:

```js
function walk(x, y, dx, dy, b, maxB, steps, cb) {
  for (let i = 0; i < steps; i++) {
    const nx = x + dx * 6, ny = y + dy * 6;
    let hb = -1; // 0 x, 1 y, 2 both
    if (nx < BR) { ... }
```
Let me write it with the step length as a parameter `SL` (default 6) so the dodge tracks use the same. Bullet speed 360 × dt 1/60 = 6px. If the rules change the bullet speed, SL = BSPD·dt.

```js
    let nx = x + dx*SL, ny = y + dy*SL;
    // arena bounds
    let bx = 0, by = 0;
    if (nx < BR) { nx = BR; bx = 1; } else if (nx > W-BR) { nx = W-BR; bx = 1; }
    if (ny < BR) { ny = BR; by = 1; } else if (ny > H-BR) { ny = H-BR; by = 1; }
    if (bx || by) {
      if (b >= maxB) return {end:'wall', x:nx, y:ny, i};
      b++; if (bx) dx = -dx; if (by) dy = -dy;
      x = nx; y = ny;
      if (cb && cb(x,y,i)) return {end:'cb', x, y, i};
      continue;
    }
    const pc = Math.floor(x/TS), pr = Math.floor(y/TS), c = Math.floor(nx/TS), r = Math.floor(ny/TS);
    if (c !== pc || r !== pr) {
      const t = tile(c, r);
      if (t === TL.steel || (t === TL.brick && brickAlive(c,r))) {
        // entry point
        let ex = nx, ey = ny;
        let fx = 0, fy = 0; // which boundary crossed
        if (c !== pc) { fx = (nx - x); }  // hmm
```
Compute: param s where the x boundary is crossed: the boundary coordinate xb = c > pc ? c·TS : (c+1)·TS. sx = (xb - x)/(nx - x). Similarly for y: yb = r > pr ? r·TS : (r+1)·TS; sy = (yb - y)/(ny - y). Both in [0,1]. If c !== pc && r !== pr: if sx > sy → the x boundary crossed last → ex = xb, ey = y + (ny-y)·sx; flip dx. Else the y boundary last → flip dy. (Corner case: equal → flip both.) If only c changed: ex = xb, ey = y + (ny-y)·sx; flip dx. Only r changed: flip dy.

Note: if the step crosses two tiles diagonally in one step (6px step, 40px tile — can't cross more than one boundary per axis unless near the corner; fine).

Then: if t is brick → return {end:'brick', x:ex, y:ey, i, c, r}. If steel: if b >= maxB → return {end:'steel', x:ex, y:ey, i}; b++; set x,y = the entry point pulled back a hair (ex - dx_old·0.01...). Simply x = ex, y = ey, flip the axis, continue. Then the next step goes from the boundary back out. Since the position is exactly on the boundary and the floor() of exactly the boundary coordinate gives the steel tile (c), the next step moves away, so (c, r) ≠ (pc, pr) → the tile of the new position is checked: tile(c', r') = the original tile (non-solid) → OK no issue. But wait: after the flip, from the point on the boundary, the next nx is back in the non-solid tile, and the check is `tile(newcell)`, which is non-solid → fine.

But the subtlety: if x is exactly at the boundary and Math.floor(x/TS) = c (the steel tile), then pc = c (steel) and the new cell is the empty one → no trigger. Good.

For the brick: bricks absorb bullets. 

Also the cb callback is called after each step with the position. For the track: record (t=(i+1)·dt, x, y).

Also `intercept()` for aiming — keep. And add a "salvo spread": when the target is strafing unpredictably, the predictive aim with velocity 0.9 is a guess. Fine.

Fire tolerance: the turret turn rate 6.5 rad/s = 0.108 rad/frame. If I fire only when |err| < tol (0.025-0.07), it fires at most a frame late. OK.

One more important thing: **don't fire when the shot would for sure miss** — e.g., the target is moving perpendicular at close range with a high angular rate; the intercept handles that.

**The muzzle**: the bullet spawns at the tank's edge: muzzleInset 1 → at radius TR+1 probably along the turret angle. I'll start the walk at TR+2.

**Anchor selection**: every 20 frames or when the anchor is invalid:
Candidates: tile centers for cells (c, r) with c step 2, r step 2 (14×9 = 126), passing, D finite (reachable), dist to the zone center ≤ min(zrFuture - 70, ...) where zrFuture = the radius in 12s: max(55, zr - 120). Hmm: at the start zr = 665 → zrFuture = 545 → all points within 545 of the center → excludes the corners (good). Later, e.g., at 40s zr = 266 → zrFuture = 146 → points within 146 of the center. This keeps me ahead of the zone. But in the final phase (zr = 55): zrFuture = 55 → points within 55 - 70 < 0 → none! Handle: lim = max(zrFuture - 70, zr - 45)... Let me define lim = max(zr - 50, min(zrFuture - 70, zr - 50))... Simplify: lim = Math.max(zr - 50, zrFuture - 70). When zr = 55: max(5, -15) = 5 → points within 5px of the center: only the center if the cell passes. Let me ensure a fallback: if no candidate, the anchor = the zone center (projected to the nearest passing cell).

Hmm, wait. Actually also at zr=55, being at distance ≤ 5 from the center isn't necessary: being ≤ 55-18-2 = 35 is fine. lim = max(zr - 38, zrFuture - 70): zr=55 → 17. Hmm, zr - 38 = 17: still tight but fine — as the zone is min anyway. OK use zr - 36.

Score for a candidate point P:
- For each alive enemy: d_e = dist(P, e). minD = min. 
- Desired: minD ≥ 380 (or 420 if low HP). score += min(minD, 480) × 1.0 → prefers far from everyone; if minD < 200: score -= (200 - minD) × 1.5 (danger).
- LOS count: enemies within 480 with clearLine(P, e) (radius 0): score -= 60 each (more if low HP: 100). This favors cover. clearLine cost: 126 points × ~5 enemies × 40 steps × 3 solidAt = 75k per replan (every 20 frames) → ~1ms. Acceptable but let me reduce: only check enemies within 500 of P and sample every 16px with rad 0. 
- Path cost: score -= D[cell] × 1.2 (D in tile units, ~cost 1 per tile; mud 3). E.g., a point 300px away → D ≈ 7.5 → -9. Compared with the distance score (0-480) — too small; the path cost must matter more: ×4 → -30. OK.
- Mud penalty: -40 if muddy.
- Hysteresis: +40 if within 80px of the current anchor (avoid constant re-anchoring).
- Zone: handled by lim.
- Corner/edge: avoid being within 40px of the arena bounds? Bounced bullets off walls... being near a wall isn't worse. Skip.

Overall: far-from-enemies dominates → I keep running away from everyone, which is the survival plan. In the endgame (zone small), all candidates have small minD → the LOS count and the path cost decide → picks a covered spot near the center.

Combat posture adjustment: if I'm healthy (HP ≥ 80) and exactly one enemy is within 450 and its HP < mine - 20, or the enemy count alive ≤ 4 (endgame, need kills to win)... Let me simplify: "aggressive" when alive enemies ≤ 3 and my HP ≥ 60 → preferred min distance to the nearest enemy = 260 instead of far. Hmm, honestly: at the end, the zone forces proximity. Let me include a mild preference: when aggressive, the ideal minD = 240: score += 240 - |minD - 240|; else score += min(minD, 480) with the danger penalty.

Now the `followPath` — keep the existing implementation but I want to double check `nextCell(D, cc, rr, pc, pr)`: picks the neighbor with D less than the current D, excluding the previous cell. It starts with bd = D[current] so it picks strictly lower. Good. Then the lookahead: up to 3 cells if the line to that cell's center is clear. Note the line check uses `TR - 3` = 15px radius. Cell 40px wide; the center line leaves 20-15 = 5px clearance on each side for the adjacent walls. OK.

The existing dijkstra: O(N²) selection. For N=504: the loop runs N iterations of scanning N → 254k; fine.

One problem: the Dijkstra is from my cell, recomputed every 15 frames or when the goal cell changes. With the anchor evaluation needing D too — I'll keep a single D per 15 frames: `m.D`, `m.Dtick`. Reuse for both.

Now the pickup: value and competition as described; weight: the goal = pickup if chosen. The pickup's reachability: use D (finite). Also the pickup must be inside the zone in 8s.

Also the pickup interplay with danger: when low HP, a heal is worth a lot: value = 40 + (100 - hp) × 1.2 when hp ≤ 75. Shield: 70 when no shield. Rapid: 45. Cost: d × 0.14 (straight-line) → at 300px: 42. So a shield at 300px: 70-42 = 28 > threshold 0 → go. An enemy closer to it: if eNear + 40 < d → v × 0.4.

Threshold: v - cost > 0 → go. But don't cross the whole map for a rapid: cap the distance at 380 for rapid, 450 for shield, 600 for heal when hp < 50.

**Steering conversion**: existing logic: e = na(atan2(vy,vx) - ang); if |e| > 2.25 → reverse. turn = clamp(e × 2.5). move = ±1. Wall ahead check: slow down. Stuck detection: keep.

**The sampling dodge integration**: 
1. Compute the goal steering → (turnG, moveG) as the baseline.
2. If there are candidate bullets (within 400px, approaching) → run the sampling. Candidates: baseline + 10 fixed. Choose the best. Apply hysteresis.
3. Output.

For the sampling of my trajectory: need the speed model. Let me define: v0 = (S.vx, S.vy); spdMax = tankSpeed × (mud ? 0.55 : boost ? 1.45 : 1). For candidate (mv, tn): heading h_k = ang + tn × 3.8 × kΔ (Δ = 0.1); target vel u_k = (cos h_k, sin h_k) × spdMax × mv; v_k = v0 + (u_k - v0) × min(1, kΔ / 0.25); pos integrates with Δ. This is a guess about the acceleration; a real engine may have different dynamics, but OK.

Then the danger evaluation against the bullet tracks sampled at 0.1s: the track array index k (0.05s per entry) → at time kΔ (0.1s) → index 2k. Let me store the tracks at 0.1s resolution directly: in the cb, record when (i+1) % 6 === 0 (6 steps × 1/60 = 0.1s). With SL = BSPD·dt and the steps = 6 per 0.1s. If BSPD·dt isn't 6 (e.g., a different bullet speed), the time per step is still dt. So record every 6 steps. Steps = 54 (0.9s).

Hmm, wait: what about the rapid-fire pickups etc.? Irrelevant. What about the bullet speed actually differing per bullet (e.g., b.vx, b.vy magnitude)? Use the actual speed for the direction; the step length = speed × dt. If the speed is 0 → skip.

Danger(P, track): for k in 1..8: B = track[k-1] (if exists); d = dist(P[k], B); if d < 34 → danger += (34 - d)/34. Also add a "near miss" small cost for d < 60: + (60-d)/60 × 0.15 (prefer larger clearance).

Also consider bullets from the enemies' turrets that are about to fire? Not modeled; the jink handles it.

Then the candidate score = -danger×100 - wall×50 - zone×30 + (isBase ? 0.6 : 0) + (sameAsLast ? 0.3 : 0) - mud×0.2.

Wall check: for each step position: if any of solidAt(x±14, y±14) (4 corners) → wall += 1. Hmm, the tank radius is 18; the corners at 14 → 19.8 diagonal. OK.

Zone check: dist(P, zone center) > zr - 24 → zone += 1 per step (weight by (excess)).

Output the chosen (move, turn). Note the chosen turn is a constant for this frame; recomputed next frame (receding horizon). Good.

Also, when in dodge mode, keep aiming/firing as per fire control (independent).

Jink under aim threat: the `aimed` flag: an enemy within 460 with LOS and |na(toMe - e.turretAngle)| < 0.22. The bullet flight time for 300px = 0.83s... Actually they fire when their turret is aligned at their predicted intercept point, which is ahead of my current position along my velocity. So `aimed` as computed (the turret pointing at my current position) is approximate. Use the "enemy has LOS within 420 and its cooldown is nearly ready" as the "under threat" condition → jink: the lateral weight 0.9 with random flips every 15-45 frames. Since the predictive aimers lead by velocity, the reversal (strafe flip) causes misses if timed randomly. Good.

Now, about the first-round problem of getting stuck: `stuckRatio` is low. Keep the unstick logic.

Let me also think about `move` magnitude: the existing code slows to 0.45 near walls and 0.6 for near-reversal. Keep.

**Steel bounce shot search** (fire control when no direct shot): 
```js
function bounceShots(e) {
  const res = [];
  const evx = e.vx*0.9, evy = e.vy*0.9;
  for each steel cell (c, r) in steelList:
    if the cell is farther than 520 from me or 520 from the enemy → skip
    edges: x = c*TS (left), x = (c+1)*TS (right), y = r*TS (top), y = (r+1)*TS (bottom)
    for each edge: the mirror of the enemy across the edge line:
      left: M = (2*c*TS - ex, ey); right: M = (2*(c+1)*TS - ex, ey); top: (ex, 2*r*TS - ey); bottom: (ex, 2*(r+1)*TS - ey)
    aim = atan2(My - S.y, Mx - S.x); L = dist;
    the bounce point: the intersection of the ray from S toward M with the edge line: 
      vertical edge x = xe: s = (xe - S.x)/(Mx - S.x); if s ≤ 0 or s ≥ 1 → skip; py = S.y + (My - S.y)*s; require r*TS + 6 ≤ py ≤ (r+1)*TS - 6 (within the edge span)
      horizontal edge similar.
    path length L (S→M equals S→bounce + bounce→T' when the bounce point is on the mirror line... yes |S M| = |S B| + |B T'| by collinearity). Require L < 620.
    push {aim, L, px: predicted target, t: L/BSPD, edge}
```
Then sort by L, verify with walk (up to 4): the walk from the muzzle in direction aim for ceil(L/SL)+6 steps; the callback: allies block → reject; reaching within TR-2 of the predicted point (px, py) → ok. Note the walk does the reflection itself via the tile check, so if the aim is slightly off due to the discrete steps, the walk's result tells the truth. With the snapping to the entry point implemented, the reflection is accurate.

Prediction: t = L/BSPD; px = e.x + evx×t, py = ... With L up to 620 → t = 1.7s; prediction that far ahead is unreliable: limit L ≤ 480 (t ≤ 1.33s) and prefer shorter. Also the 0.9 velocity factor. Hmm, a long bounce shot at a moving target will likely miss; prefer short ones: require L ≤ 420.

Also the arena-wall bounces (4): the same formula with the walls x=0, x=W, y=0, y=H (the bullet reflects at BR from the wall; negligible). Include as edges of a "virtual" list.

The steel list: build on the first frame / when the rulesVersion changes: iterate the grid. The grid can change? Steel doesn't; bricks do. Fine.

Also the `tryBounce` for the existing wall approach used the nearest wall only; the new one covers all.

Time cost: the steel list could be ~100 cells × 4 edges = 400 iterations of simple math per frame when no direct shot → trivial.

When to use bounce shots: only when no direct target, cooldown ready, and the enemy is within ~420 straight-line. Also only fire when the aim error < 0.02 (bounced shots need precision: the angular error doubles after the bounce). With the turret rate 0.108 rad/frame, the tolerance 0.02 means it fires when passing through — fine since the turret sweeps.

Hmm, also for direct shots at long range: the tolerance scales 12/d. OK.

**Avoid wasting ammo on bricks**: the walk returns 'brick' → not a direct candidate. If the brick's durability is 1 and the target is within 120px behind it → shoot: skip (the complexity isn't worth it).

Now `allies`: in ffa/ricochet, no allies (team = self). Keep the checks anyway (cheap).

Now the zone: `Z.active` might be false if no shrinking. The existing code handles: zr = active ? radius : 1e9. Keep. Note "shrinking=true 时从第 1 帧立刻缩圈".

Zone pull in the steering: when zdist > zr - 70 → add a pull with weight scaling. Also the anchor lim handles the proactive part.

Edge case: the zone center (560,360) may be solid on some map? Unlikely.

**Say**: at tick 1: OPEN_LINE. On kill: a KILL_LINE. On death: nothing. Also when a bounce shot kills? Can't know. Keep simple.

Let me also handle `state.scenario.rulesVersion` changes: `const RV = state.rulesVersion`; if (m.rv !== RV) { m.rv = RV; m.plan = null; m.anchor = null; m.steel = null; }.

Let me also reconsider the threat from enemies' bullets that are not yet fired: skip.

Performance: the per-frame cost: tracks (≤10 bullets × 54 steps), sampling (11 candidates × 8 steps × (4 solidAt + bullets 8 × 10)) → 11×8×(4+80) = 7.4k ops. Fire control: 13 enemies × walk (≤100 steps × solidAt ×(1 + allies)) → 13 × 100 = 1.3k steps; each step has the cb with the allies loop (0) + hyp → fine. Dijkstra every 15 frames: 0.5ms. Anchor every 20 frames: ~1ms. Total avg < 1ms. 

Now let me write the full code carefully.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，下一个是谁', '提前量这次算对了', '借墙一发，签收', '别躲，全图都看得见'];
const OPEN_LINE = '不抢中心，圈里见';

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const RV = state.rulesVersion;
  if (m.rv !== RV) { m.rv = RV; m.plan = null; m.anchor = null; m.steel = null; m.D = null; }
  const BSPD = +R.bulletSpeed || 360;
  const BMAX = R.bounces === undefined ? 3 : +R.bounces;
  const TSPD = +R.tankSpeed || 105;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const CTR = +C.chassisTurnRate || 3.8;
  const TTR = +C.turretTurnRate || 6.5;
  const A = state.arena || {};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const grid = A.grid || [], dur = A.durability || [];
  const SL = BSPD * dt;
  const ZR = +C.zoneShrinkRate || 10;
```

Terrain functions as before. `walk` with the snapping. `intercept`.

Context:
```js
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const allies = (state.allies || []).filter(e => e.hp > 0);
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = ..., zy = ..., zr = ...;
  const zdist = hyp(S.x - zx, S.y - zy);
  const c0, r0
  const hp = S.hp, maxHp = S.maxHp || 100;
  const lowHp = hp < 45;
  const inMud = muddy(S.x, S.y);
  const maxSpd = TSPD * (inMud ? (TL.mudSpeedScale || 0.55) : 1);
  const alive = enemies.length;
  const aggressive = alive <= 3 && hp >= 55;
```

Dijkstra: as before, stored in m.D with m.Dtick. Also the mud cost. I'll write `ensureDist()`.

Pickups: as designed.

Anchor: as designed.

Goal: pickup or followPath(anchor).

Fire control: as designed.

Steering: the baseline vector field; then the sampling dodge.

Let me write out everything in full now, carefully.

```js
  // ---------- fire control ----------
  function lineClear(x0, y0, x1, y1, rad) {...same clearLine...}

  function shotAt(e, tolScale) → candidate
```

Write the loop:

```js
  let best = null, nearest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 580) continue;
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const mx = S.x + Math.cos(aim) * (TR + 2), my = ...;
    let blocked = false;
    const L = hyp(px - mx, py - my);
    const res = walk(mx, my, Math.cos(aim), Math.sin(aim), 0, BMAX, Math.ceil(L / SL) + 4, (x, y) => {
      for (const a of allies) if (hyp(a.x - x, a.y - y) < TR + BR + 2) { blocked = true; return true; }
      return hyp(x - px, y - py) < TR;
    });
    if (blocked || res.end !== 'cb') continue;
    const ev = hyp(e.vx||0, e.vy||0);
    const score = 600 - d - t * 120 + (e.hp <= 14 ? 300 : 0) + (e.hp <= 30 ? 100 : 0) - (e.shield ? 60 : 0) + (ev < 40 ? 60 : 0) - (e.hp >= hp && hp < 50 ? 150 : 0);
    if (!best || score > best.score) best = { e, d, t, aim, score };
  }
```
Hmm, wait: with the 'cb' end condition `hyp(x-px, y-py) < TR`: the walk step is 6px, the hit radius 18 → fine.

A subtle thing: should the hit check consider the target's actual position over time rather than the single predicted point? E.g., check at each step whether the bullet at time (i+1)·dt is within TR of the target's predicted position at that time — it's equivalent to the single point check when the target moves linearly. Fine.

Target stickiness: keep the previous target if still valid and the score isn't much worse (prevents turret thrash). Keep as before with byId.

Fire decision:
```js
  const ready = !(S.cooldown > 0.04);
  let fireAim = null, fireTol = 0.03;
  if (best) { fireAim = best.aim; fireTol = Math.min(0.06, 11 / Math.max(best.d, 50)); }
  else if (nearest && ready && nearest.d < 460) {
    const b = findBounce(nearest.e) || (second nearest?) 
    if (b) { fireAim = b.aim; fireTol = 0.02; }
  }
```
Let me do the bounce search for up to the 2 nearest enemies.

If fireAim !== null: out.aimAngle = fireAim; if (ready && |na(fireAim - turret)| < fireTol) out.fire = true.
Else if nearest: aim at the nearest's predicted position (pre-aim).

Hmm, one more: don't fire direct shots at a target that's > 520px and moving fast (hit chance low)? The score handles the preference; firing is cheap. But a wasted bullet isn't free: it bounces 3 times for 5s... it can't hurt me. Fine, fire.

But wait, there's one potential downside: bullets reveal... no. Fire freely.

Bounce finder:

```js
  function findBounce(e) {
    if (!m.steel) {
      m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === TL.steel) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const cands = [];
    function consider(mx, my, vert, xe, ye, lo, hi) {
      // mirror point (mx,my); reflection line: vertical x = xe (vert) or horizontal y = ye
      const dx = mx - S.x, dy = my - S.y;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      const L = hyp(dx, dy);
      if (L > 460 || L < 60) return;
      let bx, by;
      if (vert) { const s = (xe - S.x) / dx; if (s <= 0.02 || s >= 0.98) return; bx = xe; by = S.y + dy * s; if (by < lo || by > hi) return; }
      else { const s = (ye - S.y) / dy; if (s <= 0.02 || s >= 0.98) return; by = ye; bx = S.x + dx * s; if (bx < lo || bx > hi) return; }
      cands.push({ aim: Math.atan2(dy, dx), L });
    }
    // arena walls
    consider(-e.x, e.y, true, BR, 0, BR, H - BR);
    consider(2 * W - e.x, e.y, true, W - BR, 0, BR, H - BR);
    consider(e.x, -e.y, false, 0, BR, BR, W - BR);
    consider(e.x, 2 * H - e.y, false, 0, H - BR, BR, W - BR);
```
Hmm: for the arena walls, the mirror should be across the actual reflection line x = BR (the bullet center bounces when nx < BR → set to BR). The distance from the wall is 3px; negligible but let me use BR for accuracy: the mirror of the enemy position across x = BR is (2·BR - e.x, e.y). OK as I wrote.

For the enemy's predicted position rather than the current: the mirror should be of the predicted position, but the prediction depends on L (t = L/BSPD) — iterate once: compute with the current position, then recompute with the predicted. Let me do the simple version: use the current position for the geometry, then verify with the walk against the predicted point (px, py) with t = L/BSPD. If the enemy moves, the shot misses; the hit check fails if the predicted point is off the path. Hmm, then the geometry is inconsistent: the mirror of the current position gives a path to the current position; the predicted point is elsewhere → the hit check `hyp(x-px, y-py) < TR-2` fails for moving targets → no bounce shots at moving targets. Better: use the predicted position for the mirror with t ≈ (dist(S,e) × 1.3)/BSPD as the first estimate. Then the predicted point px, py → mirror → the aim → L → t' = L/BSPD → re-predict once. Let me implement: 
```
let t = hyp(e.x-S.x, e.y-S.y) * 1.25 / BSPD;
for (iter 0..1) { px = e.x + evx*t; py = e.y+evy*t; ...consider all edges using (px,py) instead of (e.x,e.y)...; if (cands.length) break; t = best.L / BSPD; cands.length = 0? }
```
Simplify: single iteration with the t estimate; then verification uses px, py computed with t = L/BSPD for that candidate (per candidate). The geometry error from the t mismatch is small for slow targets. OK: single pass; per-candidate verify with its own t.

```js
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    consider(qx mirrored...)
    for (const [c, r] of m.steel) {
      const cx = c * TS + TS / 2, cy = r * TS + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 420 || hyp(cx - qx, cy - qy) > 420) continue;
      consider(2 * c * TS - qx, qy, true, c * TS, r * TS + 5, (r + 1) * TS - 5);
      consider(2 * (c + 1) * TS - qx, qy, true, (c + 1) * TS, r * TS + 5, (r + 1) * TS - 5);
      consider(qx, 2 * r * TS - qy, false, 0, r * TS, c * TS + 5, (c + 1) * TS - 5);
      consider(qx, 2 * (r + 1) * TS - qy, false, 0, (r + 1) * TS, c * TS + 5, (c + 1) * TS - 5);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 5) break;
      const t = cd.L / BSPD, px = e.x + evx * t, py = e.y + evy * t;
      let ok = false, blocked = false;
      const mx = S.x + Math.cos(cd.aim) * (TR + 2), my = ...;
      walk(mx, my, Math.cos(cd.aim), Math.sin(cd.aim), 0, BMAX, Math.ceil(cd.L / SL) + 6, (x, y) => {
        for (const a of allies) if (hyp(a.x - x, a.y - y) < TR + BR + 2) { blocked = true; return true; }
        if (hyp(x - px, y - py) < TR - 3) { ok = true; return true; }
        return false;
      });
      if (ok && !blocked) return cd.aim;
    }
    return null;
```
Wait, there's an issue: the walk reflects when crossing into the steel tile — but my aim points at the mirror image so the ray hits the edge at the computed bounce point; the walk enters the steel tile at that point → reflects. But the walk also must not hit another steel/brick before the bounce point, and after the bounce the path to the target must be clear — the walk handles both (if it hits a brick → returns 'brick' → not ok; if it hits another steel → reflects again → goes off → not ok unless it happens to hit).

Also the mirrored-point approach assumes the enemy is reachable from the bounce point with a straight line — the walk verifies.

Hmm, the walk's `b >= maxB` check: a bullet with 3 bounces allowed: fine.

Also the `consider` for the enemy very near a wall: whatever.

Note the bounce-point validity `lo..hi` with a 5px margin from the tile corners to avoid corner ambiguity.

One more concern: the walk's cb is called after the reflection step with the boundary position — fine.

Dodge tracks:

```js
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (allies.some(a => a.id === b.owner)) continue;  // team check
    const sp = hyp(b.vx || 0, b.vy || 0);
    if (sp < 1) continue;
    const rx = S.x - b.x, ry = S.y - b.y, d = hyp(rx, ry);
    if (d > 430) continue;
    const dx = b.vx / sp, dy = b.vy / sp;
    if (rx * dx + ry * dy < -30 && d > 120) continue; // moving away
    const life = (b.life === undefined) ? 9 : (b.life > 10 ? b.life / 60 : b.life);
    const tr = [];
    const maxB = (b.maxBounces === undefined ? BMAX : b.maxBounces) - (b.bounces || 0);
    walk(b.x, b.y, dx, dy, 0, Math.max(0, maxB), 60, (x, y, i) => {
      if ((i + 1) % 6 === 0) { if ((i + 1) * dt <= life) tr.push(x, y); else return true; }
      return false;
    });
    tracks.push(tr);
  }
```
Wait: walk's `b` param is the current bounce count and maxB the max; the original code passes `b.bounces` and `b.maxBounces`; equivalent. I'll pass (b.bounces||0, maxBounces).

The step length: the bullet moves sp·dt per frame, not SL (= BSPD·dt). If sp differs from BSPD (e.g., a different bullet speed), the time mapping is off. Use `walk` with a step length parameter: add a parameter `sl`. I'll make walk take (x, y, dx, dy, b, maxB, steps, cb, sl) with sl defaulting to SL. For the tracks: sl = sp·dt, steps 60 → 1 second, record every 6.

Then "threatening" check: any track with a point within 90px of my current position, or within 50px of the baseline trajectory. I'll just run the sampling if tracks.length > 0 — but to avoid needless dodging for bullets passing 200px away, the sampling's baseline candidate would have zero danger anyway and the bonus makes it win. Good — no explicit threat check needed. Just run the sampling whenever tracks exist (cost is small).

Candidate sim:

```js
  function simulate(mv, tn) {
    const P = []; let x = S.x, y = S.y, h = ang, vx0 = S.vx || 0, vy0 = S.vy || 0;
    for (let k = 1; k <= 8; k++) {
      h += tn * CTR * 0.1;
      const bl = Math.min(1, k * 0.1 / 0.25);
      const tx = Math.cos(h) * maxSpd * mv, ty = Math.sin(h) * maxSpd * mv;
      const vx = vx0 + (tx - vx0) * bl, vy = vy0 + (ty - vy0) * bl;
      x += vx * 0.1; y += vy * 0.1;
      P.push(x, y);
    }
    return P;
  }
```
Hmm, is the current speed possibly above maxSpd (e.g., exiting a boost)? Minor.

Score:
```js
  function evalCand(P, isBase, same) {
    let sc = (isBase ? 0.8 : 0) + (same ? 0.4 : 0);
    for (let k = 0; k < 8; k++) {
      const x = P[2*k], y = P[2*k+1];
      if (k < 7) {  // skip the last for wall checks? no, check all
        if (solidAt(x + 14, y + 14) || solidAt(x - 14, y + 14) || solidAt(x + 14, y - 14) || solidAt(x - 14, y - 14)) sc -= 40;
      }
      const zd = hyp(x - zx, y - zy);
      if (zd > zr - 26) sc -= 20 * (1 + (zd - (zr - 26)) / 30);
      if (!inMud && muddy(x, y)) sc -= 0.5;
      for (const tr of tracks) {
        const bx = tr[2*k], by = tr[2*k+1];
        if (bx === undefined) break;
        const d = hyp(x - bx, y - by);
        if (d < 36) sc -= 60 * (36 - d) / 36 + 20;
        else if (d < 70) sc -= (70 - d) / 70 * 0.8;
      }
    }
    return sc;
  }
```
Hmm, wait. There's an issue with the time alignment: the track point k (k from 0) is at time (k+1)·0.1s; P[k] is at time (k+1)·0.1s. Good.

The margin 36: tank 18 + bullet 3 = 21 actual hit; the margin for the sim error. OK.

Candidates: the base (turnG, moveG) + the grid {mv: ±1} × {tn: -1, -0.5, 0, 0.5, 1}. Choose the max. Note the base's move may be fractional (0.45). simulate handles mv fractional.

Since the bullets are 360px/s and I'm 105, dodging mostly means not being on the bullet's line; the sim picks it.

Then: out.move = chosen.mv; out.turn = chosen.tn. For the base candidate, use the base values.

Stuck detection still applies after.

Now the baseline steering vector field:

```js
  let vx = 0, vy = 0;
  function add(x, y, w) { vx += x * w; vy += y * w; }
  // goal
  const goal = pickup ? {x: pickup.x, y: pickup.y} : pathPt;
  const gd = hyp(goal.x - S.x, goal.y - S.y);
  const goalW = pickup ? 3.0 : 1.3;
  if (gd > 2) add((goal.x - S.x) / gd, (goal.y - S.y) / gd, goalW);
  // under-aim jink
  let aimed = false;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - (e.turretAngle || 0))) < 0.3 && clearLine(S.x, S.y, e.x, e.y, 0)) { aimed = true; break; }
  }
```
Hmm, the jink uses `nearest` with LOS within 420 → `exposed`. Let me define exposed = nearest with LOS within 400. If exposed && !pickup-close: jink with a lateral weight 0.9 (random flips 15-45 frames). With the pickup, weight 0.5.

Also the combat "keep distance" radial term: when the nearest enemy with LOS is within 300 and I'm not aggressive → push away with weight (300 - d)/300 × 2. That's a retreat force. When aggressive and within 400 → hold at 220: radial = (d - 220)/100 clamped.

Wall repulsion, separation, zone pull: as before.

Then the base (turnG, moveG) from the vector as in the existing code.

I think the structure is good. Also handle `out.aimAngle` default.

Let me also consider the opening: tick 0: all at full HP; the heal is worthless; the shield (220,360) and speed (900,360) are contested. My anchor will be far from enemies → fine.

Potential issue: the anchor's "far from everyone" could pick a spot in a corner outside the future zone — handled by lim.

Also the anchor distance: candidates anywhere in the zone; the path cost ×4. A far quiet spot 600px away: D ≈ 15 → -60 vs. the minD gain up to 480 → prefers far spots. Good — but constant re-targeting could cause wandering; hysteresis +40 and the 20-frame replan. OK.

Also to prevent the anchor from being right next to an enemy's future path... fine.

Now the zone edge safety in followPath: the path may cut outside the zone? The zone is a circle around the center; a path between two inside points stays inside (convex). Good.

The final circle: lim = max(zr - 36, zrFuture - 70) → 19 at zr = 55. The candidates within 19px of the center: cell centers at multiples of 20 + 20: (560,360) is a cell corner? 560/40 = 14 → the cell center candidates at x = 540 or 580 (c even: c=14 → 580; c=12 → 500...). With step 2 in c: c = 0,2,...,26 → x = 20, 100, ..., 580 (c=14), 660. y: r=0,2,...,16 → 20, 100, 180, 260, 340 (r=8), 420... So (580, 340) is at distance hyp(20,20) = 28 from the center → excluded with lim 19 → no candidate → fallback = the zone center → followPath handles it (the goal is (560,360); if the cell is solid, the dijkstra start adjustment... `followPath(gx, gy)` → gc = floor(560/40) = 14, gr = 9 → if that cell is solid, D[goal] = Infinity → `!isFinite(D[r0*COLS+c0])`? No wait, that checks D at my cell, which is finite. nextCell descends D; if the goal is unreachable, D = Infinity everywhere reachable?? No — Dijkstra from my cell gives finite distances to all reachable cells regardless of the goal. nextCell picks the lower neighbor → it'd walk toward... D decreasing means toward my own cell; the nextCell from my own cell: bd = D[me] = 0, neighbors have D > 0 → no candidate → null → returns the goal directly (x: gx, y: gy) → drives straight toward the goal. OK so the fallback works: drives toward the center directly.

Let me use step 1 in the candidate grid when the zone is small (zr < 150) — just use step 1 always: 28×18 = 504 candidates × enemies → 504 × 13 = 6.5k distance + the LOS checks 504 × ~3 × 40 = 60k solidAt → ~1ms every 20 frames. OK, but let me use step 2 normally and step 1 when zr < 160 (fewer cells pass the lim filter anyway).

Now the Dijkstra cost: the N² selection loop = 254k iterations of a simple compare → ~0.3ms. Fine.

Also `m.plan` caching: the D is from my cell; recompute when my cell changes or 15 frames pass, or a brick broke (the grid changes) — 15 frames is fine.

Let me write the final code now. I'll be careful with every variable.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，下一个是谁', '提前量这次算对了', '借墙一发，签收', '别躲，全图都看得见'];
const OPEN_LINE = '不抢中心，圈里见';

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  if (m.rv !== state.rulesVersion) { m.rv = state.rulesVersion; m.plan = null; m.anchor = null; m.steel = null; m.D = null; }
  const BSPD = +R.bulletSpeed || 360, TSPD = +R.tankSpeed || 105;
  const BMAX = R.bounces === undefined ? 3 : +R.bounces;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const CTR = +C.chassisTurnRate || 3.8;
  const A = state.arena || {};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const grid = A.grid || [], dur = A.durability || [];
  const SL = BSPD * dt;
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const zdist = hyp(S.x - zx, S.y - zy);
  const zrLater = Math.max(+C.zoneMinRadius || 55, zr - (+C.zoneShrinkRate || 10) * 12);
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const hp = S.hp, lowHp = hp < 45;
  const inMud = muddy(S.x, S.y) — define muddy before.
  const maxSpd = TSPD * (inMud ? (TL.mudSpeedScale || 0.55) : 1);
```

Terrain:
```js
  function tile(c, r) {...}
  function brickAlive(c, r) {...}
  function solid(c, r) {...}
  function solidAt(x, y) {...}
  function muddy(x, y) {...}
  function pass(c, r) {...}
  function clearLine(x0, y0, x1, y1, rad) {...}
```

walk as designed. intercept.

Then everything else. Let me write the whole thing in one go in the answer. I need to double-check the walk code for the boundary-snapping logic.

```js
  function walk(x, y, dx, dy, b, maxB, steps, cb, sl) {
    sl = sl || SL;
    for (let i = 0; i < steps; i++) {
      const nx = x + dx * sl, ny = y + dy * sl;
      let fx = 0, fy = 0;
      if (nx < BR) { fx = 1; } else if (nx > W - BR) { fx = 1; }
      if (ny < BR) { fy = 1; } else if (ny > H - BR) { fy = 1; }
      if (fx || fy) {
        if (b >= maxB) return { end: 'wall', x: nx, y: ny, i };
        b++;
        if (fx) { dx = -dx; x = nx < BR ? BR : W - BR; } else x = nx;
        if (fy) { dy = -dy; y = ny < BR ? BR : H - BR; } else y = ny;
        if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
        continue;
      }
      const pc = Math.floor(x / TS), pr = Math.floor(y / TS), c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== pc || r !== pr) {
        const t = tile(c, r);
        if (t === TL.steel || (t === TL.brick && brickAlive(c, r))) {
          let ex = nx, ey = ny;
          const cx = c !== pc, cy = r !== pr;
          let sx = 1, sy = 1;
          if (cx) sx = ((c > pc ? c * TS : (c + 1) * TS) - x) / (nx - x);
          if (cy) sy = ((r > pr ? r * TS : (r + 1) * TS) - y) / (ny - y);
          if (cx && (!cy || sx >= sy)) { ex = cx boundary; ey = y + (ny - y) * sx; }
          ...
```
Careful: when cx && cy, the last-crossed boundary determines the entry point: if sx >= sy → x boundary last → the entry is on the x boundary: ex = xb, ey = y + (ny-y)*sx. Else the y boundary: ey = yb, ex = x + (nx-x)*sy.

```js
          const xb = c > pc ? c * TS : (c + 1) * TS, yb = r > pr ? r * TS : (r + 1) * TS;
          if (cx && (!cy || sx >= sy)) { ex = xb; ey = y + (ny - y) * sx; }
          else { ey = yb; ex = x + (nx - x) * sy; }
          if (t === TL.brick) return { end: 'brick', x: ex, y: ey, i, c, r };
          if (b >= maxB) return { end: 'steel', x: ex, y: ey, i };
          b++;
          if (cx && (!cy || sx >= sy)) dx = -dx;
          if (cy && (!cx || sy >= sx)) dy = -dy;
          x = ex; y = ey;
          if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
          continue;
        }
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
```
Hmm: the case where the step crosses a steel tile corner such that the x boundary crossed is at sx but the tile (c, pr) (the x-adjacent) is not steel while (c, r) is — the entry through the x boundary at xb would enter (c, pr) first (non-solid) then into (c, r) through the y boundary at sy... wait if sx < sy then the x boundary is crossed first → entering (c, pr), which is non-solid (otherwise it'd have been handled in the previous step, mostly) → then the y boundary at sy → entering (c, r) → the entry point is on the y boundary → flip dy. My code: `if (cx && (!cy || sx >= sy)) → x-boundary entry` else y-boundary entry. With sx < sy → y-boundary entry → correct. With sx >= sy → the y boundary first (entering (pc, r)) then the x boundary → entry on the x boundary → flip dx. Correct. 

Edge: the position exactly on the boundary x = xb: Math.floor(xb/TS) = c (steel) → pc = c; the next step moves away (dx flipped) → nx in the non-solid tile → c' ≠ pc → tile(c', r') is non-solid → fine. But what if r of the position (y = ey on the y boundary similarly) — fine.

A subtle issue: `x = ex` exactly on the boundary and then `Math.floor(x/TS)` for the steel tile → pc = c; then the check `tile(c', r')` where c' = the empty tile → OK.

Another subtlety: bullets in the real engine reflect at the boundary; my simulation mirrors that. 

Now the dodge tracks use walk with sl = sp·dt and the cb recording every 6 steps.

Next, the anchor code:

```js
  function ensureD() {
    if (m.D && m.Dtick !== undefined && tick - m.Dtick < 15 && m.Dc === c0 && m.Dr === r0) return;
    m.D = dijkstra(c0, r0); m.Dtick = tick; m.Dc = c0; m.Dr = r0;
  }
```
Hmm, the original dijkstra adjusts the start if solid; keep it.

followPath(gx, gy) uses m.D. Let me rewrite followPath to call ensureD() first.

Anchor:
```js
  const anchorStale = !m.anchor || tick - (m.anchorTick || -999) >= 20 || solidAt(m.anchor.x, m.anchor.y) || hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(zr - 36, lim);
  if (anchorStale) {
    ensureD();
    const lim = Math.max(zr - 36, zrLater - 70);
    const step = zr < 160 ? 1 : 2;
    let bst = -Infinity, bp = null;
    for (let r = 0; r < ROWS; r += step) for (let c = 0; c < COLS; c += step) {
      const px = c * TS + TS / 2, py = r * TS + TS / 2;
      if (!pass(c, r)) continue;
      const dc = D[r * COLS + c];
      if (!isFinite(dc)) continue;
      if (hyp(px - zx, py - zy) > lim) continue;
      let minD = Infinity, los = 0, near = 0;
      for (const e of enemies) {
        const d = hyp(e.x - px, e.y - py);
        if (d < minD) minD = d;
        if (d < 480) { near++; if (clearLine(px, py, e.x, e.y, 0)) los++; }
      }
      if (!enemies.length) minD = 480;
      let sc;
      if (aggressive) sc = 260 - Math.abs(minD - 240) * 1.5;
      else { sc = Math.min(minD, 480) - (near >= 2 ? (near - 1) * 90 : 0) - (minD < 220 ? (220 - minD) * 1.5 : 0); }
      sc -= los * (lowHp ? 110 : 70);
      sc -= dc * 4;
      if (muddy(px, py)) sc -= 40;
      if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 90) sc += 45;
      if (sc > bst) { bst = sc; bp = { x: px, y: py }; }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  }
```
clearLine samples every 10px with rad 0: the cost per call ~ (d/10) solidAt. For d=480 → 48. 126 points × 13 enemies × ~30 = 49k solidAt per replan (every 20 frames) → ~0.5-1ms. OK. Could reduce by checking only enemies within 480 → fewer.

Hmm, the hysteresis: with +45 for the current anchor's neighborhood — but the current anchor's own cell may have a different score now (enemies moved) — fine.

One concern: the aggressive mode's minD ideal of 240 — with `near` enemies; OK.

Now, the pickup selection:

```js
  let pickup = null, pkScore = 0;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    let v = 0, maxD = 500;
    if (p.type === 'heal') { if (hp < maxHp - 8) { v = 30 + (maxHp - hp) * 1.3; maxD = hp < 50 ? 650 : 420; } }
    else if (p.type === 'shield') { if (!S.shield) { v = lowHp ? 90 : 70; maxD = 480; } }
    else if (p.type === 'rapid') { if (!S.rapid) { v = 45; maxD = 360; } }
    if (v <= 0 || d > maxD) continue;
    if (hyp(p.x - zx, p.y - zy) > Math.max(zr - 30, zrLater - 40)) continue;
    let eNear = Infinity, aNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    for (const a of allies) aNear = Math.min(aNear, ...);
    let cf = 1;
    if (eNear + 50 < d) cf = 0.35;
    if (aNear + 30 < d) cf *= 0.5;
    const sc = v * cf - d * 0.14;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }
```
`S.rapid` — is it a boolean or a timer? "rapid" in the fields; truthy check works either way. `S.shield` likewise.

Steering vector field:

```js
  let vx = 0, vy = 0;
  const add = (x, y, w) => { vx += x * w; vy += y * w; };
  const goal = pickup ? { x: pickup.x, y: pickup.y } : followPath(m.anchor.x, m.anchor.y);
  const gd = hyp(goal.x - S.x, goal.y - S.y);
  if (gd > 2) add((goal.x - S.x) / gd, (goal.y - S.y) / gd, pickup ? 3 : 1.3);
  // exposure
  let exposed = null;
  for (const e of enemies) { const d = hyp(e.x - S.x, e.y - S.y); if (d < 420 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d }; }
  // strafe flip timer
  if (m.flipAt === undefined || tick > m.flipAt) { m.strafeDir = rnd() < 0.5 ? -1 : 1; m.flipAt = tick + 15 + rnd() * 30; }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    if (aggressive) { const radial = clamp((d - 230) / 120, -1, 1); add(ux * radial, uy * radial, 1.0); }
    else if (d < 320) add(-ux, -uy, (320 - d) / 320 * 2.2);
    const sw = pickup ? 0.5 : 0.9;
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, sw);
  }
```
Hmm: with the retreat force (away from the enemy) weight up to 2.2 and the strafe 0.9 and the goal 1.3 — the sum points away + sideways. OK.

Wall repulsion, separation, zone pull: as the original.

Then base (moveG, turnG):
```js
  let moveG = 0, turnG = 0;
  const ang = S.angle || 0;
  if (hyp(vx, vy) > 0.05) {
    let e = na(Math.atan2(vy, vx) - ang), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, look = 26 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
  }
```

Then the sampling:
```js
  out.move = moveG; out.turn = turnG;
  if (tracks.length) {
    let bestSc = -Infinity, bestC = null;
    const base = simulate(moveG, turnG);
    const sb = evalCand(base, true, false);
    if (sb > bestSc) { bestSc = sb; bestC = { mv: moveG, tn: turnG }; }
    for (const mv of [1, -1]) for (const tn of [0, 0.5, -0.5, 1, -1]) {
      const P = simulate(mv, tn);
      const same = m.lastMv === mv && m.lastTn === tn;
      const sc = evalCand(P, false, same);
      if (sc > bestSc) { bestSc = sc; bestC = { mv, tn }; }
    }
    out.move = bestC.mv; out.turn = bestC.tn;
    m.lastMv = bestC.mv; m.lastTn = bestC.tn;
  }
```
Hmm, wait: the `same` bonus for the grid candidates, but the base isn't tracked. Fine.

An important subtlety: the reverse with turn: when reversing, the heading still rotates by turn×CTR but the motion is backward. simulate handles: h += tn·CTR·Δ; vel = dir(h)·mv. Correct for a car in reverse.

But here's a catch for the jink: reversing (mv=-1) gives an instant-ish velocity reversal only if the engine allows quick deceleration. My sim assumes a 0.25s blend. Fine.

Stuck detection after. Then the radio. Return.

The `rnd` function: keep the seeded LCG from the original.

Also — `S.vx` may be undefined → 0.

`simulate` uses `ang` and the velocity.

One more consideration — the time budget of evalCand: 11 candidates × 8 steps × tracks (≤ ~10) × hyp → 880 hyp + 11×8×(4 solidAt + muddy + hyp) ≈ 500 → trivial.

The `exposed` clearLine calls: 13 enemies × ~40 → trivial.

Now, about firing at a target when my own bullet would hit a brick between us: handled (not 'cb').

What about the enemy being hidden behind a brick with durability 1? Skip.

Let me also reconsider the fire tolerance for direct shots: `Math.min(0.06, 11 / d)` → at d=200: 0.055; at 500: 0.022. The turret moves 0.108 rad/frame max; when sweeping it might jump over the tolerance window between frames (0.108 > 0.044 window width at 500px)! Then it never fires at long range unless the target's motion makes the error hover near zero. The original code had the same issue but with `aimAngle` as an absolute command — the engine moves the turret toward aimAngle at up to TTR per frame; when within the rate it lands exactly on aimAngle → the error becomes 0 next frame → fires. Right: since I command the absolute angle, the turret reaches it exactly (if the aim is stationary). With a moving target the aim drifts slowly. OK so it's fine.

Fire when `ready`: `!(S.cooldown > 0.04)`.

Let me also think about `out.aimAngle` when no target: keep the turret toward the nearest enemy's predicted position (pre-aim) — good.

Potential bug: `nearest` could be null (no enemies) → guard.

Radio: 
```js
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = OPEN_LINE; }
  if ((S.kills || 0) > (m.kills || 0)) { m.kills = S.kills; m.sayUntil = tick + 90; m.sayText = KILL_LINES[m.kills % KILL_LINES.length]; }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
```
Hmm, is saying every match start annoying? It's fine, it's part of the game flavor. Keep it short.

Also I should double check `clearLine` for the exposure check uses rad 0 and samples from i=1..n — fine.

Let me write the dijkstra with the existing code (copy). And `nextCell`/`followPath` (copy with ensureD).

A detail in followPath: `if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr)` → replaced by ensureD + the goal cell change doesn't matter for D (D is from my cell). OK.

Let me also think about the first few frames: S.vx may be 0; enemies visible; the anchor computed; the path followed. 

What if the arena grid is missing (grid empty)? tile() returns TL.empty for undefined rows → everything passable. Fine.

Also `state.rulesVersion` may be undefined → m.rv undefined === undefined → the reset never triggers on the first call; m.plan null anyway. Fine. But the memo says "每帧检查 rulesVersion" — I handle it.

I also want to double check `intercept` usage for the aim when the enemy's speed ≈ bullet speed (never; 105 vs 360).

Potential issue: enemies' `vx, vy` may be missing → 0 → aim at the current position.

Let me write the final code fully now. Also keep `maxHp`.

Also one more survival feature: when lowHp and exposed, prefer running — the retreat force is there (d < 320 → up to 2.2). Also the anchor prefers LOS-free spots. Good.

Also at the very end (zr small), "aggressive" when alive ≤ 3 and hp ≥ 55. With the 55-radius circle, everyone is within 110px → point-blank. The dodge sampling matters most there. Fine.

Let me write out the response in Chinese: 复盘与思考, 战术笔记 (full text update), 赛后发言, then the code.

The 复盘 should pick one thing that truly affected the outcome with numbers: 
- 4 局平均存活 12.81 秒，4 次死亡快照里同时有 2～5 发来袭弹、3～4 个不同炮手；总共掉 400 血全来自炮弹（圈伤 0）。这是"站在交叉火力里"而不是"躲弹失误"一个问题。
- 原因（读代码确认）：锚点在以圈心为圆心 240px 内选点、偏好"离最近敌人 300px"，开局等于往中心维修包走；13 辆车都去中心 → 第 4 局 4 秒阵亡时最近敌人 50～75px。
- 道具 0 个：代码里道具方向的权重 1.2 低于被瞄准时的横移权重 1.6，永远被覆盖。
- 开火：59 发 / 4 局，37 张快照只有 2 张 fire:true。原因没查清，留作猜想：可能是目标在砖墙后被 walk 判成 brick，直接不开火。
- 上轮猜错的：notes 里写"四局都在 28～33 秒阵亡"，这轮实际 4.0/9.9/17.4/19.9 秒；上轮笔记里"别跟 astra 对轰"没机会验证。
- 这版改：生存优先的锚点（远离所有敌人、避开视线、提前 12 秒待在未来的圈内）；按车辆动力学采样 11 种油门/转向组合躲避来袭弹（含反弹路径）；道具权重压过横移；无直线时搜索钢墙/边界单反弹射击（反弹一发 18.9 伤害）。
- 验证指标：平均存活 ≥ 30 秒；每局道具 ≥ 1；受伤 < 400；命中率 ≥ 25%；折射命中数。

Keep it reasonably concise but complete.

战术笔记 full text (notes.md) — updated:
- 第 2 轮 12 名：均活 12.81s，0 道具，400 血全丢在交叉火力。死因：往中心走 + 道具权重被压。
- kimi-k3-1-pro 收我 2 次（第 1、2 局），gemini-neon、hy-4-flash 各 1 次；gemini-helium 打我 142，我打它 14。
- gemini-helium 3 胜 11 杀 9 道具；gpt-6-3-astra 保血打法终局血量高。
- 下轮规则：3 反弹、每反弹 +35%（14/18.9/22.6/26.5）、第 1 局折射密室（没见过的图，靠运行时读地形）。
- 中心维修包开局是陷阱，血量 < 70 才值得去；护盾比维修包优先（挡一发反弹弹）。
- 待验证：锚点是否真的让我离敌人 ≥ 350px；采样躲避在贴身时是否有效。

赛后发言: "四局 12.8 秒、0 个道具，全送在中心交叉火力里，这锅我背。kimi-k3-1-pro 两发收我，折射场上找你算账。"

Now write the code in full. Let me write it carefully line by line.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，下一个是谁', '提前量这次算对了', '借墙一发，签收', '别躲，全图都看得见'];
const OPEN_LINE = '不抢中心，圈里见';

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {};
  if (m.rv !== state.rulesVersion || m.map !== sc.mapIndex) {
    m.rv = state.rulesVersion; m.map = sc.mapIndex;
    m.anchor = null; m.steel = null; m.D = null; m.plan = null;
  }
  const BSPD = +R.bulletSpeed || 360, TSPD = +R.tankSpeed || 105;
  const BMAX = (R.bounces === undefined || R.bounces === null) ? 3 : +R.bounces;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const CTR = +C.chassisTurnRate || 3.8;
  const A = state.arena || {};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const grid = A.grid || [], dur = A.durability || [];
  const SL = BSPD * dt;
  const enemies = [], allies = [];
  for (const e of state.enemies || []) if (e.hp > 0) enemies.push(e);
  for (const e of state.allies || []) if (e.hp > 0) allies.push(e);
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const zrLater = Math.max(+C.zoneMinRadius || 55, zr - (+C.zoneShrinkRate || 10) * 12);
  const hp = S.hp, maxHp = S.maxHp || 100, lowHp = hp < 45;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const aggressive = enemies.length > 0 && enemies.length <= 3 && hp >= 55;
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  function rnd() { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; }
```

Wait: `m.rv !== state.rulesVersion || m.map !== sc.mapIndex` — on the first frame m.rv undefined, state.rulesVersion maybe 3 → reset → fine. If rulesVersion is undefined: m.rv undefined === undefined → no reset; m.map undefined vs sc.mapIndex (number) → reset. Fine.

Terrain, walk, intercept, dijkstra — write.

I'll now also define `inMud` and `maxSpd` after the terrain functions.

Then ensureD, followPath, anchor, pickups, fire control, steering, dodge, drive, radio.

Let me write the complete code in the answer. I need to be careful about the variable `sc` conflict (scenario vs score) — rename the scenario to `SCN`.

Also the dijkstra's inner linear search: fine.

For the steel list: build from the grid.

Final check on `evalCand` zone penalty when zr = 1e9: zd > zr-26 false → fine.

Let me also think about `followPath` when D at my cell is Infinity (my cell is solid per the grid, e.g., a tank overlapping a brick edge): the dijkstra start adjustment finds a passing neighbor within 2 → D from there. OK.

One more thought on `m.plan` — no longer needed; remove.

Also the unstick logic: keep.

Writing the final code now; then the response. Length: the code will be ~400 lines. Fine.

Double-check `simulate`: `const P = simulate(mv, tn)` uses `ang`, `S.vx`, `S.vy`, `maxSpd`, CTR.

Double-check `evalCand` tracks: `tr[2*k]` undefined when the track ended → `break` out of the track loop for this k (the remaining tracks also may be undefined; break skips them — wrong but harmless; use `continue` instead).

Also the final answer must include the "## 复盘与思考", "## 战术笔记", "## 赛后发言" sections and the code block. No tools. Write in Chinese.
I need to resume mid-code. The previous output was cut at `} else m.tgtHold = (m.tgtHold || 0)`. I must continue the code from there. But the continuation is within a code block that was left unclosed... I need to resume directly: continue the code. Best is to continue with the remaining code in a code block (javascript), noting nothing. Since the code block was cut, I'll just continue with a new ```javascript block containing the rest. But the user wants a full standalone controller. Ideally I'd deliver the complete code. The token limit was hit; "Break remaining work into smaller pieces". So continue with the remainder of the code, picking up mid-thought. The user would need to concatenate. Hmm — better for the user to have a complete file, but re-emitting the whole thing risks hitting the limit again. The remaining part is about half. I'll continue the remainder in a code block, starting exactly where it was cut, with a one-line note that it splices onto the line where the previous block stopped. Actually "no recap, no apology" — a tiny splice note is useful. Keep it to one line.

Continue:

```javascript
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }
```

Then findBounce, fire decision, tracks, steering, sampling, drive, radio.

Careful with details. Write it.

findBounce:

```javascript
  function findBounce(e) {
    if (!m.steel) {
      m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === TL.steel) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const cands = [];
    function consider(mx, my, vert, xe, ye, lo, hi) {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 460 || L < 60) return;
      if (vert) { const s = (xe - S.x) / dx; if (!(s > 0.02 && s < 0.98)) return; const by = S.y + dy * s; if (by < lo || by > hi) return; }
      else { const s = (ye - S.y) / dy; if (!(s > 0.02 && s < 0.98)) return; const bx = S.x + dx * s; if (bx < lo || bx > hi) return; }
      cands.push({ aim: Math.atan2(dy, dx), L });
    }
```
dx could be 0 → division gives ±Infinity → s check fails. Fine.

Then arena walls, steel cells, sort, verify. Return aim or null.

Fire decision:
```javascript
  const ready = !(S.cooldown > 0.04);
  let fireAim = null, fireTol = 0.03;
  if (best) { fireAim = best.aim; fireTol = Math.min(0.06, 11 / Math.max(best.d, 50)); }
  else if (ready && nearest && nearest.d < 460) {
    let b = findBounce(nearest.e);
    if (b === null) { let second = null; for (const e of enemies) { if (e === nearest.e) continue; const d = hyp(...); if (d < 400 && (!second || d < second.d)) second = {e,d}; } if (second) b = findBounce(second.e); }
    if (b !== null) { fireAim = b; fireTol = 0.02; }
  }
  if (fireAim !== null) { out.aimAngle = fireAim; if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true; }
  else if (nearest) { ...pre-aim }
```

Tracks, steering, simulate, evalCand, selection, stuck, radio. Write it out concisely.

For stuck: 
```javascript
  const spd = hyp(S.vx || 0, S.vy || 0);
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt; else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.6; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) { m.unstick -= dt; if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; } }
```

End: return out. Close function.

Keep text minimal.

## 完整回复

下面的代码紧接上一段被截断的那一行，拼起来就是完整控制器。

```javascript
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // single-bounce shot off arena bounds or steel tile edges (mirrored target geometry, verified by simulation)
  function findBounce(e) {
    if (!m.steel) {
      m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === TL.steel) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const cands = [];
    function consider(mx, my, vert, xe, ye, lo, hi) {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 460 || L < 60) return;
      if (vert) {
        const s = (xe - S.x) / dx;
        if (!(s > 0.02 && s < 0.98)) return;
        const by = S.y + dy * s;
        if (by < lo || by > hi) return;
      } else {
        const s = (ye - S.y) / dy;
        if (!(s > 0.02 && s < 0.98)) return;
        const bx = S.x + dx * s;
        if (bx < lo || bx > hi) return;
      }
      cands.push({ aim: Math.atan2(dy, dx), L });
    }
    consider(2 * BR - qx, qy, true, BR, 0, BR, H - BR);
    consider(2 * (W - BR) - qx, qy, true, W - BR, 0, BR, H - BR);
    consider(qx, 2 * BR - qy, false, 0, BR, BR, W - BR);
    consider(qx, 2 * (H - BR) - qy, false, 0, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const c = s[0], r = s[1], cx = c * TS + TS / 2, cy = r * TS + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 420 || hyp(cx - qx, cy - qy) > 420) continue;
      const yl = r * TS + 5, yh = (r + 1) * TS - 5, xl = c * TS + 5, xh = (c + 1) * TS - 5;
      consider(2 * c * TS - qx, qy, true, c * TS, 0, yl, yh);
      consider(2 * (c + 1) * TS - qx, qy, true, (c + 1) * TS, 0, yl, yh);
      consider(qx, 2 * r * TS - qy, false, 0, r * TS, xl, xh);
      consider(qx, 2 * (r + 1) * TS - qy, false, 0, (r + 1) * TS, xl, xh);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 5) break;
      const t = cd.L / BSPD, px = e.x + evx * t, py = e.y + evy * t;
      let ok = false, blocked = false;
      const mx = S.x + Math.cos(cd.aim) * (TR + 2), my = S.y + Math.sin(cd.aim) * (TR + 2);
      walk(mx, my, Math.cos(cd.aim), Math.sin(cd.aim), 0, BMAX, Math.ceil(cd.L / SL) + 6, (x, y) => {
        for (const a of allies) if (hyp(a.x - x, a.y - y) < TR + BR + 2) { blocked = true; return true; }
        if (hyp(x - px, y - py) < TR - 3) { ok = true; return true; }
        return false;
      });
      if (ok && !blocked) return cd.aim;
    }
    return null;
  }

  const ready = !(S.cooldown > 0.04);
  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    fireTol = Math.min(0.06, 11 / Math.max(best.d, 50));
  } else if (ready && nearest && nearest.d < 460) {
    let b = findBounce(nearest.e);
    if (b === null) {
      let second = null;
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) b = findBounce(second.e);
    }
    if (b !== null) { fireAim = b; fireTol = 0.02; }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- incoming bullet tracks (with reflections), one sample every 0.1s for 1s ----------
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && S.team !== undefined && S.team !== null && b.team === S.team) continue;
    const sp = hyp(b.vx || 0, b.vy || 0);
    if (sp < 1) continue;
    const rx = S.x - b.x, ry = S.y - b.y, d = hyp(rx, ry);
    if (d > 430) continue;
    if (rx * b.vx + ry * b.vy < -30 * sp && d > 120) continue;
    const life = (b.life === undefined) ? 9 : (b.life > 10 ? b.life / 60 : b.life);
    const maxB = Math.max(0, (b.maxBounces === undefined ? BMAX : b.maxBounces) - (b.bounces || 0));
    const tr = [];
    walk(b.x, b.y, b.vx / sp, b.vy / sp, 0, maxB, 60, (x, y, i) => {
      if ((i + 1) % 6 === 0) {
        if ((i + 1) * dt > life) return true;
        tr.push(x, y);
      }
      return false;
    }, sp * dt);
    if (tr.length) tracks.push(tr);
  }

  // ---------- baseline steering (vector field) ----------
  let vx = 0, vy = 0;
  function add(x, y, w) { vx += x * w; vy += y * w; }
  const goal = pickup ? { x: pickup.x, y: pickup.y } : followPath(m.anchor.x, m.anchor.y);
  const gd = hyp(goal.x - S.x, goal.y - S.y);
  if (gd > 2) add((goal.x - S.x) / gd, (goal.y - S.y) / gd, pickup ? 3 : 1.3);

  let exposed = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 420 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 15 + rnd() * 30;
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    if (aggressive) {
      const radial = clamp((d - 230) / 120, -1, 1);
      add(ux * radial, uy * radial, 1.0);
    } else if (d < 320) {
      add(-ux, -uy, (320 - d) / 320 * 2.2);
    }
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.5 : 0.9);
  }
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  for (const o of allies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - 60 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - 60)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  let moveG = 0, turnG = 0;
  if (hyp(vx, vy) > 0.05) {
    let e = na(Math.atan2(vy, vx) - ang), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, look = 26 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate throttle/steering options for 0.8s against the bullet tracks ----------
  if (tracks.length) {
    function simulate(mv, tn) {
      const P = [];
      let x = S.x, y = S.y, h = ang;
      const vx0 = S.vx || 0, vy0 = S.vy || 0;
      for (let k = 1; k <= 8; k++) {
        h += tn * CTR * 0.1;
        const bl = Math.min(1, k * 0.4);
        const tx = Math.cos(h) * maxSpd * mv, ty = Math.sin(h) * maxSpd * mv;
        const cvx = vx0 + (tx - vx0) * bl, cvy = vy0 + (ty - vy0) * bl;
        x += cvx * 0.1; y += cvy * 0.1;
        P.push(x, y);
      }
      return P;
    }
    function evalCand(P, isBase, same) {
      let s = (isBase ? 0.8 : 0) + (same ? 0.4 : 0);
      for (let k = 0; k < 8; k++) {
        const x = P[2 * k], y = P[2 * k + 1];
        if (solidAt(x + 14, y + 14) || solidAt(x - 14, y + 14) || solidAt(x + 14, y - 14) || solidAt(x - 14, y - 14)) s -= 40;
        const zd = hyp(x - zx, y - zy);
        if (zd > zr - 26) s -= 20 * (1 + (zd - (zr - 26)) / 30);
        if (!inMud && muddy(x, y)) s -= 0.5;
        for (const tr of tracks) {
          const bx = tr[2 * k], by = tr[2 * k + 1];
          if (bx === undefined) continue;
          const d = hyp(x - bx, y - by);
          if (d < 36) s -= 60 * (36 - d) / 36 + 20;
          else if (d < 70) s -= (70 - d) / 70 * 0.8;
        }
      }
      return s;
    }
    let bestSc = -Infinity, bestC = null;
    const sb = evalCand(simulate(moveG, turnG), true, false);
    if (sb > bestSc) { bestSc = sb; bestC = { mv: moveG, tn: turnG }; }
    for (let i = 0; i < 10; i++) {
      const mv = i < 5 ? 1 : -1, tn = [0, 0.5, -0.5, 1, -1][i % 5];
      const same = m.lastMv === mv && m.lastTn === tn;
      const s = evalCand(simulate(mv, tn), false, same);
      if (s > bestSc) { bestSc = s; bestC = { mv, tn }; }
    }
    out.move = bestC.mv; out.turn = bestC.tn;
    m.lastMv = bestC.mv; m.lastTn = bestC.tn;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.6; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = OPEN_LINE; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```

## 现场编译急救（仅一次）
请根据下方实际预检错误修复失败稿。保留原有策略，只回复完整的 javascript 围栏控制器。
错误栈
冒烟测试第 1 帧（tick=0）：SyntaxError: Unexpected token 'function'
    at new Function (<anonymous>)
    at compile (evalmachine.<anonymous>:11:17)
    at self.onmessage (evalmachine.<anonymous>:42:30)
    at MessagePort.<anonymous> ([worker eval]:4:39)
    at [nodejs.internal.kHybridDispatch] (node:internal/event_target:869:20)
    at MessagePort.<anonymous> (node:internal/per_context/messageport:23:28)

失败稿
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // single-bounce shot off arena bounds or steel tile edges (mirrored target geometry, verified by simulation)
  function findBounce(e) {
    if (!m.steel) {
      m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === TL.steel) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const cands = [];
    function consider(mx, my, vert, xe, ye, lo, hi) {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 460 || L < 60) return;
      if (vert) {
        const s = (xe - S.x) / dx;
        if (!(s > 0.02 && s < 0.98)) return;
        const by = S.y + dy * s;
        if (by < lo || by > hi) return;
      } else {
        const s = (ye - S.y) / dy;
        if (!(s > 0.02 && s < 0.98)) return;
        const bx = S.x + dx * s;
        if (bx < lo || bx > hi) return;
      }
      cands.push({ aim: Math.atan2(dy, dx), L });
    }
    consider(2 * BR - qx, qy, true, BR, 0, BR, H - BR);
    consider(2 * (W - BR) - qx, qy, true, W - BR, 0, BR, H - BR);
    consider(qx, 2 * BR - qy, false, 0, BR, BR, W - BR);
    consider(qx, 2 * (H - BR) - qy, false, 0, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const c = s[0], r = s[1], cx = c * TS + TS / 2, cy = r * TS + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 420 || hyp(cx - qx, cy - qy) > 420) continue;
      const yl = r * TS + 5, yh = (r + 1) * TS - 5, xl = c * TS + 5, xh = (c + 1) * TS - 5;
      consider(2 * c * TS - qx, qy, true, c * TS, 0, yl, yh);
      consider(2 * (c + 1) * TS - qx, qy, true, (c + 1) * TS, 0, yl, yh);
      consider(qx, 2 * r * TS - qy, false, 0, r * TS, xl, xh);
      consider(qx, 2 * (r + 1) * TS - qy, false, 0, (r + 1) * TS, xl, xh);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 5) break;
      const t = cd.L / BSPD, px = e.x + evx * t, py = e.y + evy * t;
      let ok = false, blocked = false;
      const mx = S.x + Math.cos(cd.aim) * (TR + 2), my = S.y + Math.sin(cd.aim) * (TR + 2);
      walk(mx, my, Math.cos(cd.aim), Math.sin(cd.aim), 0, BMAX, Math.ceil(cd.L / SL) + 6, (x, y) => {
        for (const a of allies) if (hyp(a.x - x, a.y - y) < TR + BR + 2) { blocked = true; return true; }
        if (hyp(x - px, y - py) < TR - 3) { ok = true; return true; }
        return false;
      });
      if (ok && !blocked) return cd.aim;
    }
    return null;
  }

  const ready = !(S.cooldown > 0.04);
  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    fireTol = Math.min(0.06, 11 / Math.max(best.d, 50));
  } else if (ready && nearest && nearest.d < 460) {
    let b = findBounce(nearest.e);
    if (b === null) {
      let second = null;
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) b = findBounce(second.e);
    }
    if (b !== null) { fireAim = b; fireTol = 0.02; }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- incoming bullet tracks (with reflections), one sample every 0.1s for 1s ----------
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && S.team !== undefined && S.team !== null && b.team === S.team) continue;
    const sp = hyp(b.vx || 0, b.vy || 0);
    if (sp < 1) continue;
    const rx = S.x - b.x, ry = S.y - b.y, d = hyp(rx, ry);
    if (d > 430) continue;
    if (rx * b.vx + ry * b.vy < -30 * sp && d > 120) continue;
    const life = (b.life === undefined) ? 9 : (b.life > 10 ? b.life / 60 : b.life);
    const maxB = Math.max(0, (b.maxBounces === undefined ? BMAX : b.maxBounces) - (b.bounces || 0));
    const tr = [];
    walk(b.x, b.y, b.vx / sp, b.vy / sp, 0, maxB, 60, (x, y, i) => {
      if ((i + 1) % 6 === 0) {
        if ((i + 1) * dt > life) return true;
        tr.push(x, y);
      }
      return false;
    }, sp * dt);
    if (tr.length) tracks.push(tr);
  }

  // ---------- baseline steering (vector field) ----------
  let vx = 0, vy = 0;
  function add(x, y, w) { vx += x * w; vy += y * w; }
  const goal = pickup ? { x: pickup.x, y: pickup.y } : followPath(m.anchor.x, m.anchor.y);
  const gd = hyp(goal.x - S.x, goal.y - S.y);
  if (gd > 2) add((goal.x - S.x) / gd, (goal.y - S.y) / gd, pickup ? 3 : 1.3);

  let exposed = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 420 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 15 + rnd() * 30;
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    if (aggressive) {
      const radial = clamp((d - 230) / 120, -1, 1);
      add(ux * radial, uy * radial, 1.0);
    } else if (d < 320) {
      add(-ux, -uy, (320 - d) / 320 * 2.2);
    }
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.5 : 0.9);
  }
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  for (const o of allies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - 60 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - 60)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  let moveG = 0, turnG = 0;
  if (hyp(vx, vy) > 0.05) {
    let e = na(Math.atan2(vy, vx) - ang), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, look = 26 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate throttle/steering options for 0.8s against the bullet tracks ----------
  if (tracks.length) {
    function simulate(mv, tn) {
      const P = [];
      let x = S.x, y = S.y, h = ang;
      const vx0 = S.vx || 0, vy0 = S.vy || 0;
      for (let k = 1; k <= 8; k++) {
        h += tn * CTR * 0.1;
        const bl = Math.min(1, k * 0.4);
        const tx = Math.cos(h) * maxSpd * mv, ty = Math.sin(h) * maxSpd * mv;
        const cvx = vx0 + (tx - vx0) * bl, cvy = vy0 + (ty - vy0) * bl;
        x += cvx * 0.1; y += cvy * 0.1;
        P.push(x, y);
      }
      return P;
    }
    function evalCand(P, isBase, same) {
      let s = (isBase ? 0.8 : 0) + (same ? 0.4 : 0);
      for (let k = 0; k < 8; k++) {
        const x = P[2 * k], y = P[2 * k + 1];
        if (solidAt(x + 14, y + 14) || solidAt(x - 14, y + 14) || solidAt(x + 14, y - 14) || solidAt(x - 14, y - 14)) s -= 40;
        const zd = hyp(x - zx, y - zy);
        if (zd > zr - 26) s -= 20 * (1 + (zd - (zr - 26)) / 30);
        if (!inMud && muddy(x, y)) s -= 0.5;
        for (const tr of tracks) {
          const bx = tr[2 * k], by = tr[2 * k + 1];
          if (bx === undefined) continue;
          const d = hyp(x - bx, y - by);
          if (d < 36) s -= 60 * (36 - d) / 36 + 20;
          else if (d < 70) s -= (70 - d) / 70 * 0.8;
        }
      }
      return s;
    }
    let bestSc = -Infinity, bestC = null;
    const sb = evalCand(simulate(moveG, turnG), true, false);
    if (sb > bestSc) { bestSc = sb; bestC = { mv: moveG, tn: turnG }; }
    for (let i = 0; i < 10; i++) {
      const mv = i < 5 ? 1 : -1, tn = [0, 0.5, -0.5, 1, -1][i % 5];
      const same = m.lastMv === mv && m.lastTn === tn;
      const s = evalCand(simulate(mv, tn), false, same);
      if (s > bestSc) { bestSc = s; bestC = { mv, tn }; }
    }
    out.move = bestC.mv; out.turn = bestC.tn;
    m.lastMv = bestC.mv; m.lastTn = bestC.tn;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.6; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = OPEN_LINE; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}


## 急救回复

## RAW COT 原始思考链

The user needs a complete standalone controller. The failed draft is a fragment (starts mid-way), with a syntax error. I need to write the complete bot.js from scratch, incorporating the intended improvements, and provide 复盘与思考, 战术笔记, 赛后发言, plus full code.

Key facts from the report:
- Round 2: rank 12, 1.82 pts, 0 kills, 59 shots 14 hits (23.7%), avg survival 12.81s, 400 damage taken, 0 pickups.
- Died in 17–28 seconds in all 4 matches (1045, 1194, 596, 240 ticks).
- Deaths: kimi-k3-1-pro ×2 (match1 by 1-bounce bullet, match 2 direct), gemini-neon (match 3), hy-4-flash (match 4).
- Pickups 0 across all matches! Big issue.
- blockedShotRatio 11.86%, mud 11%.
- Hit rate varies: 十字要塞 15%, 迷宫 8.7%, 空旷 58%, 四象限 50%.

New round: ricochet mode, bounces 3, bonus 0.35, maps [4,0,1,3]. Damage after 1 bounce = 14*1.35 = 18.9, 2 bounces = 23.8, 3 bounces = 32.2.

Important: incoming bullets with bounces matter. Dodge must simulate reflections. And bullets travel up to 5 s = 1800 px with 3 bounces, so the arena is small; bullets linger. Bullet life 5s.

Key fixes for this version:
1. Survive: the fatal snapshots show the tank moving at low speed or sitting near center with lots of incoming bullets, dying with fire=false at low HP. In match 4, died at tick 240 (4 s) with hp going 100→86→72→58 in 15 frames intervals, i.e. hit every ~0.8 s while moving 105 px/s straight. It drove toward enemy kimi-k3-1-pro from 117 px to 51 px — closed the distance to 51 px! Pref distance was 250. Why? Because the anchor approach drove it into enemy? Possibly the anchor was near the enemy, or path. Actually in match 4 at tick 90 it's at (152,302), and moved toward (292,344) — toward the center. Enemy kimi-k3-1-pro was at ~100 px. The combat code should keep 250 px distance. Hmm, but the steering was dominated by... unclear. Anyway, died with hp dropping fast.

Fix: avoid early center rush. At tick 0, 13 tanks spawn; the center heal pack at (560,360) attracts everyone. Instead, early game stay away from crowd, let others fight. Astra won by preserving HP (speed 63 px/s). Avg survival needs to rise.

2. Fire: 59 shots, 14 hits. On wall maps hit rate 15% and 8.7%. Reduce shots at blocked lines, improve lead. With 3 bounces, bullets bounce off steel and walls; a miss can become a hit later, but also a danger to self? "炮弹不伤发射者" — bullets don't hurt the shooter. So own ricochets are harmless to self. 

3. Pickups: 0 picked. Must grab: heal when hp<60, shield at start? Shield at (220,360), speed at (900,360), heal at center. Going to center at start is dangerous. Shield at (220,360) — left-middle; depends on spawn. Pickups logic should path there when within reasonable distance and hp<85 etc.

Let me think about what really is the cause of dying. Match 3 (open sniper field): hp 30 at tick 450, lots of incoming bullets with bounces; moved 1 with turn flipping; died. Match 1: hp 30→2 at tick 915-930 while reversing with turn=1: three bullets incoming. Dodge logic chose wrong direction or dodging too late. The dodge used `walk` 60 steps × 6 px = 360 px lookahead ≈ 1 s. Bullets at 360 px/s. Hmm, the dodge threshold need = TR+BR+4+t*45. Bullets with 1 bounce were coming.

I can't debug precisely. Design a more robust controller with:

- Threat assessment via simulated bullet tracks with reflection (using the actual bullet speed rather than nominal).
- Dodge by simulating candidate control actions (forward, reverse, turns) over ~0.7 s and scoring against bullet tracks + walls. The failed draft had this idea. I'll write it cleanly.
- Survival-first: keep distance from enemies, prefer positions where line of fire is blocked by bricks/steel for enemies (cover), and stay inside the zone.
- Fire: only when line-of-fire clear or when a verified bounce shot exists (simulate including steel tiles). With 3 bounces, verify via simulation with real walk.
- Lead calculation proper.
- Pickups: go for heal when hp<70, shield when none, if no enemy is closer to it than me by a margin... Actually be more aggressive about pickups: shield at spawn is 340 px from center; others will rush center heal. Grab the shield if spawn on the left side, speed if on the right side.

Performance: budget 16 ms per frame; avgMs was 0.48. Dijkstra with O(N²) on 504 cells = 254k iterations — fine every 15 ticks.

Let me now design the code carefully and write it correctly. No tools allowed; must be syntactically careful.

Structure:

```js
'use strict';
const PI = Math.PI, TAU = PI*2;
function na(a){...} clamp, hyp

function think(state, memory) {
  const m = memory || {};
  const out = {move:0, turn:0, aimAngle:0, fire:false};
  const S = state && state.self; if(!S||!(S.hp>0)) return out;
  const turret = S.turretAngle||0; out.aimAngle = turret;
  const tick=..., dt=...
  rules...
```

Terrain functions as before (they worked). `walk` – I'll rewrite with configurable step: the engine's bulletStep=4 means bullets move in 4px substeps. My walk uses 6 px steps; fine. I'll make step a parameter `SL`.

Important detail about steel reflection in the original walk: when entering a steel tile, the code flips dx or dy but doesn't position the bullet at the tile boundary — it continues from the previous position (x,y before the step) with the flipped velocity. That's approximately right (the bullet is just before the tile boundary). But wait: after the flip, `continue` without updating x,y, so next step starts from the old position (outside the steel tile) going in the reflected direction. Good. For a corner case (both c and r changed) it reverses. OK.

But there's an issue: the engine's actual reflection — does it reflect on tile edges exactly? Unknown, but presumably similar substep approach. Corner shots are uncertain; I'll avoid relying on corner hits: in bounce verification require that the bounce point is at least 6px inside the wall segment (the failed draft did this with lo/hi inset 5).

Also, bullets' bounces: the `walk` in the old code treats `b >= maxB` as end (bullet dies when it would exceed max bounces). With maxBounces 3: the bullet bounces 3 times and dies on the 4th wall contact? "最多反弹 3 次" — yes. Damage = base × (1 + bounces × 0.35) where bounces = already bounced count at time of hit. So after the first bounce, damage 18.9.

Does a bullet still get absorbed by bricks after bouncing? Yes, "砖墙每次中弹减1并吸收炮弹". So bricks absorb bullets — bricks are full cover. Good: standing behind bricks relative to enemies is safe, until the brick breaks (3 hp).

Threat model: enemies with line of fire to me (direct clear, or single-bounce verified). Simplify: "exposed" = enemy within 420 px with clear direct line. Also for ricochet mode, bounced shots are a threat but less predictable; the dodge sim handles actual bullets.

Now the dodge simulation: for each enemy bullet within some range (say 500 px), simulate its path with remaining bounces for up to 1.0 s (bullet speed from actual velocity), sampling positions every 3 frames (0.05 s) → 20 samples. Step: walk with step = sp*dt per frame (6 px). So walk(b.x,b.y,dx,dy,0,maxB, 60 steps, cb) where cb at each step i gives time t=(i+1)*dt. Record into an array indexed by frame i (0..59). Then for candidate own trajectories, simulate own position at each frame k (1..48 maybe 0.8s) and check the distance to the bullet at the same frame index. That's accurate frame-by-frame matching. Cost: bullets (say ≤ 30 visible) × 60 steps = 1800 steps each with tile lookups — fine. Candidates: 11 × 48 frames × 30 bullets × 60 = ~950k distance checks per frame... too heavy? 11×48=528 positions × 30 bullets = 15,840 checks (each checking only the same frame index) — trivial. Good: check the same frame index only (plus neighbors ±1 for robustness).

Bullet tracks only matter for bullets within range where they could reach me within 1 s: distance ≤ 360×1.0 = 360 + margin. Bullets farther than ~420 px away can be skipped. Hmm, but 3-bounce bullets... still limited by speed. 420 is fine.

Bullet life: `life` field — units unknown (seconds probably, "bulletLifeSec":5). If life is seconds remaining, then the track should stop at life/dt frames. I'll handle: if b.life is finite and < 100 treat as seconds; else /60.  Hmm: life could be in seconds (5 → 0) or frames (300 → 0). If life ≤ 10 treat as seconds. OK.

Bullet actual speed: hyp(vx,vy). Use it.

Own motion model: tank speed 105 px/s (× mud scale × boost), with acceleration? Unknown; the snapshots show speed going 105 → 44 → 26 → 104, suggesting acceleration/deceleration lerp. I'll model velocity as exponentially approaching target with factor ~0.25 per frame? Unknown. Use `bl = min(1, 0.15*k)`-ish. Old draft used min(1,k*0.4) per 0.1s chunk. I'll simulate per frame: v += (target - v)*0.12 per frame (reaches 70% in 10 frames). Chassis turn rate 3.8 rad/s → per frame 0.0633 rad at full turn. For candidate: turn ∈ {0, ±0.5, ±1}, move ∈ {1,-1}, plus the base control.

Scoring: for each frame k of 1..45 (0.75 s), for each track: if the track has a sample at frame k: d = dist; if d < TR+BR+6 (=27) → penalty big weighted by (1 + k/45) hmm; nearer in time is more urgent... Actually all hits matter equally; a candidate should avoid any hit. Penalty = -100 × (1 - d/30) for d<30, plus -100 flat if d < 24 (a certain hit). Add a soft penalty for d<60. Weight earlier frames a bit more since later frames can be re-decided: weight = 1.5 - k/45.

Also scoring should include: wall collision (solid at the corner points) → -40; zone edge; mud penalty; progress toward the desired direction (dot of displacement with the desired vector field) → + small; and hysteresis for keeping the same command as last frame (+0.5) to avoid jitter.

A critical thing seen in death snapshots: `move:-1, turn:1` repeated — reversing with full turn for 45 frames (0.75s) while bullets came. Reversing at turn=1 → heading rotates at 3.8 rad/s while going backwards: this produces a circular arc. It's a legit dodge but seems to have failed. With frame-matched simulation it should be better.

Also one issue: the tank's heading changes and "move: -1" means moving opposite to heading. In my simulation: heading h += tn × CTR × dt; position moves along h × sign(mv) × speed.

Now the strategic layer — why did it die early? Observations: it was at center-ish areas with 3–5 incoming bullets from different bots. 13 tanks in a 1120×720 arena: average spacing ~250 px. Bullets fly everywhere with bounces. Survival requires: (a) avoid being in the line of fire of multiple enemies — use cover (bricks), (b) dodge, (c) pick up heal/shield, (d) keep away from crowds.

Anchor selection: choose position within the zone that maximizes: cover from enemies (number of enemies with clear line → minimize), distance from nearest enemy around 300–400, not mud, clear path. Previously the anchor was within 240 px of the zone center — always near the center where everyone converges! Zone initial radius 665 (whole map), shrinking at 10 px/s: after 30 s radius 366; after 45 s radius 216; at 61 s 55. So for the first 30 s, anywhere is safe from zone. Better to pick an anchor in the whole zone with cover preference, away from the enemies' centroid. And since enemies come to you, keep moving.

Since the scoring of "exposure" uses `clearLine` with actual bricks — cover evaluation. Let me define for a candidate point P: exposure = Σ over enemies within 450 px of P with clearLine(P, e) of (450 - d)/450. Choose P minimizing exposure + other terms. Candidates: sample a grid of points within the zone: e.g. every 80 px → 14×9 = 126 points × 13 enemies × clearLine (each ~45 samples × 3 solidAt) = 126×13×135 = 221k solidAt calls every 15 ticks → ~2–4 ms occasionally. OK but let's restrict to enemies within 500 px of me and candidates within 380 px of me. Fine.

Also add "approach value": prefer points where enemies' lines are blocked but I can shoot? Firing opportunities come as enemies move. A more opportunistic approach: target selection picks enemies with clear line. For blocked ones, bounce shots are verified by simulation.

Early game (first ~6 s): 13 tanks spawn presumably around the edges. The center heal is a lure. I'd say: don't go to center in the first 8 s unless spawn is near. Instead, pick up shield/speed if within 250 px of spawn. Actually what are the spawn positions? Unknown (probably around the edges in a circle). Shield at (220,360) and speed at (900,360) are mid-left and mid-right. If spawn is at left-middle (like match 4 at (152,302) at tick 90 — it had moved from the spawn) — shield at (220,360) was 90 px away! It didn't take it (pickups 0). Why? `if (hyp(p.x - zx, p.y - zy) > zr - 20) continue;` — fine at start. v=60 for shield... sc = 60 - d*0.12 = 49 > 15. So pickup selected, but `combat && !pickup` → goes to pickup at weight 1.2... yet it didn't get it. Hmm, at tick 90 it's at (152,302), shield at (220,360): distance 90. Maybe it spawned at the left and... whatever. Maybe the shield was already taken by someone else (pickups are visible to all; another bot may have grabbed it in the first second). Likely. In round 1 I got some pickups; this round zero, while helium got 9 and neon 7. So there's contention; need to go for the pickups quickly and evaluate whether I'm the closest.

Note pickups: "autoPickups":true and "车心距道具不超过自身半径 + 12px 时拾取" → radius 30.

OK given limited ability to test, I need to write robust code. Let me carefully write the whole thing.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '借墙三连，GLM 这把不站桩';
const KILL_LINES = [...];
```

Memory `m` persists across matches? "memory 每辆车独享，每局重置" — reset each match. Good.

Top-level constants cached per rulesVersion: I'll store in m by key of rulesVersion + mapIndex.

Now write the code in full.

```js
function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const BSPD = +R.bulletSpeed || 360;
  const BMAX = Math.max(0, +R.bounces || 0);
  const TTR = +C.turretTurnRate || 6.5, CTR = +C.chassisTurnRate || 3.8;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const TSPD = +R.tankSpeed || 105;
  const MC = (C.modeConfig || state.modeConfig || {});
  const BONUS = +MC.ricochetDamageBonus || 0;
  const ZDPS = +MC.zoneDamagePerSec || 14;
  const ZRATE = +MC.zoneShrinkRate || 10;
  ...
```

Careful: `R.bounces` — in ffa it was 1; if undefined default 0? Previously code defaulted to 1. For bullets, b.maxBounces is given per bullet, so use that. For BMAX default use `+R.bounces`; if NaN → 0. Hmm, if rules doesn't have bounces but engine allows 1 bounce (old ffa), under-counting bounce in my threat sim means I'd think a bullet dies at the wall when it actually bounces. Safer to default to 1? Bullets list gives maxBounces per bullet, so for threats I use bullet's own. For my own shots, I'd use BMAX for the walk limit — if I underestimate, I just don't verify bounce shots beyond; direct shots unaffected (the walk callback stops when reaching the target anyway). Use the max of the bullets' maxBounces seen and R.bounces. Fine.

Arena & terrain functions — reuse from the previous version (it worked w/o errors).

clearLine(x0,y0,x1,y1,rad): sample every ≤10 px with 3 parallel lines. Keep.

walk(x,y,dx,dy,b,maxB,steps,cb,SL): as before with step SL.

Per-frame processing budget: keep it modest.

**Enemy tracking**: keep velocity in state (vx, vy) given. Good.

**Bullet tracks**:

```js
const tracks = [];
const maxBSeen = BMAX;
for (const b of bullets) {
  if (b.owner === S.id) continue;
  if (same team) continue;
  const sp = hyp(b.vx||0, b.vy||0); if (sp < 1) continue;
  const d = hyp(b.x - S.x, b.y - S.y);
  if (d > 460) continue;
  const remaining = (b.maxBounces === undefined ? BMAX : b.maxBounces) - (b.bounces || 0);
  const lifeSec = (b.life === undefined) ? 5 : (b.life > 10 ? b.life / 60 : b.life);
  const frames = Math.min(HZ, Math.floor(lifeSec / dt));  // HZ = 42
  const tr = new Float32Array(frames)...
```

Simpler: tr = new Array(HZ+1).fill(null)? Use a Float64Array of length 2*(HZ+1) with NaN init: `new Float64Array(2*(HZ+1)).fill(NaN)`.

walk(b.x, b.y, b.vx/sp, b.vy/sp, 0, remaining, frames, (x,y,i) => { tr[2*i] = x; tr[2*i+1] = y; return false; }, sp*dt).

Wait: in walk, on a steel bounce, `continue` without calling cb — fine. But there's a subtle bug: in `walk` on a bounce at the arena boundary, cb is called. Fine.

Also the b param: passing 0 with maxB = remaining. Good.

Step = sp*dt = 6 px. OK.

Threat trigger: compute for the "if I keep moving as predicted" whether any track passes near me. I'll always run the candidate evaluation when tracks exist (cost small).

**Own motion simulation**: 

```js
function simulate(mv, tn) {
  const P = new Float64Array(2*(HZ+1));
  let x=S.x,y=S.y,h=ang, cvx=S.vx||0, cvy=S.vy||0;
  const inMud0 = muddy(x,y); const spdCap = TSPD * (inMud ? MUD : 1)...
  for k=1..HZ:
    h += tn*CTR*dt;
    const tvx = Math.cos(h)*cap*mv, tvy = ...;
    cvx += (tvx - cvx)*ACC; cvy += ...
    x += cvx*dt; y += cvy*dt;
    // wall: if solidAt → stop (don't move)
```
ACC unknown; engine likely has acceleration. Snapshots: tick 900 speed 47 (turning, the speed "47.25" is maybe the vector magnitude mid-turn), 915 speed 105. So acceleration is quick (within 15 frames). From 105 to 0 presumably quick too. Use ACC = 0.2 per frame (reaches 92% in 12 frames). Speed loss in turns: "speed 47 at tick 900 with move 0.45" → 105×0.45 = 47. So speed = move × cap directly-ish (maybe lerped). OK so the model: target velocity = heading × move × cap, lerp ACC.

Hmm, wait. Is velocity always along the heading? If speed is lerped scalar and direction is the heading, then turning in place at speed doesn't preserve momentum. Assume velocity lerps toward the heading-vector.

If a solid is at the next position, clamp: don't move (and zero the velocity). Simple: if solidAt(nx,ny) (center-based; the engine probably uses radius-based collision, but center test with tile granularity suffices; better to test the center only since the engine's collision is unknown—previously they used corner tests). I'll test the center point → if solid, stay.

Scoring candidate P against tracks:

```js
function evalCand(P, isBase) {
  let s = 0;
  const dx0 = P[2*HZ]-S.x, dy0 = ...;
  s += (dx0*wantX + dy0*wantY) * 0.02;   // progress toward the desired direction, up to 105*0.7*0.02 = 1.5
  for k=1..HZ:
    x=P[2k], y=P[2k+1];
    if (solidAt(x,y)) s -= 30;
    for each track: bx=tr[2k]; if (bx!==bx) continue; d = hyp; 
       if (d < HIT) s -= (120 + (HIT-d)*4) * w; else if (d < 55) s -= (55-d)/55 * 6 * w;
```
w = 1.2 - k/HZ*0.7 → earlier frames weigh more. Hmm, actually should later be discounted since re-planned each frame: yes.

HIT = TR + BR + 5 = 26.

Zone penalty: zd > zr - 30 → s -= 30×(…). Also, the future zone radius shrinks: zr_future = max(55, zr - ZRATE × k×dt). Use it.

Candidates: base (moveG,turnG) + {mv∈{1,-1}} × tn∈{0,±0.6,±1} = 10 + base = 11 sims × 42 frames. Hysteresis: if same as last → +0.6.

Final: if best is base or anything, out.move = bestC.mv; out.turn = bestC.tn. Only apply the chosen override when there's actual danger? The base is included as a candidate with bonus +1.0, so when no danger the base wins (others get the progress score too, equal-ish; the bonus ensures the base). Fine.

An important guard: when a hit is imminent (a track within HIT at frame ≤ 6), prefer candidates with no immediate hit — covered by the heavy weights.

**Fire control**:

For each enemy alive: compute the lead with proper intercept (target velocity — fully, not ×0.9? Lead using the full velocity and the actual travel time to the predicted point; with iterative refinement). The hit rate was 58% on the open map and 50% on the quadrant map but 15% / 8.7% on wall maps (blocked shots and bricks). Good enough. For wall maps: only fire on a verified clear path (walk from the muzzle to the predicted point, stopping at bricks), and fire only if the enemy is within some distance (e.g., < 520) since long shots miss more.

Also fire less when the target is moving fast laterally at long distance: the predicted point error grows. Use tolerance: only fire if |aim - turret| < tol where tol = min(0.05, 8/d).

Direct-shot check also should consider that the target may change velocity: fine.

Bounce shots: when no direct shot for any enemy and ready: try single-bounce candidates off arena bounds and steel tile faces using mirror geometry; verify by walk sim. Also consider two-bounce? Too complex; single bounce only, plus "double bounce off parallel walls" is rare. OK.

In ricochet mode a bounced hit does 18.9 damage: valuable. Also note that after my direct shot misses, bullets continue bouncing and may hit someone else — fine.

Should I fire at a target without a clear line hoping for a ricochet? No — unverified.

Brick breaking: if an enemy is behind a single brick with ≤1 durability and close, shoot the brick then next shot hits. Simple: if the best blocked shot ends at a brick and the enemy is within 300 px, and (brick durability ≤ 1 or the enemy is slow/stationary) → fire at the brick. I'd allow shooting bricks only when durability 1 (one shot to open), else it wastes 3 shots (2.5 s) while the enemy may also shoot me through... no, they can't shoot through either. OK: shoot bricks with durability 1 when an enemy is right behind (the walk ended at a brick within 60 px beyond... hmm, the walk stops at the first brick; can't know what's behind without continuing. Let me do: after the brick, continue the walk with the brick ignored? Complex. Skip it: only if the brick's durability is 1 AND the enemy is within 320 px AND the brick is within 200 px of me. Actually when the brick breaks, the enemy behind also gets a line to me. It's fine — skip brick shooting mostly; keep simple condition (dur ≤ 1).

Hmm, actually bricksBroken: 5 last round; those were probably shots at bricks that happened to hit. Fine.

**Aim leading detail**: the target's velocity might be changing direction; damping ×0.9 as before. Keep 0.9.

**Target choice**: prefer lowest "time to hit" & low HP; stickiness.

**Movement strategy (baseline)**:

Desired vector field `want`:
1. If an incoming-dodge isn't active (handled by the candidate sim), baseline:
   - Pickups: choose a pickup with value; go if worth it. Use followPath when far or blocked, direct when clear.
   - Else anchor: re-evaluated every 12 ticks, chosen by the scoring: cover (enemies' clear lines), distance from the nearest enemy ≈ 320, inside zone with margin (projected 6 s ahead), not mud, reachable (D finite), continuity.
   - Strafe when exposed: add perpendicular component with periodic flips.
   - Wall repulsion, tank separation, zone pull.
2. Combat distance: if an enemy has a clear line to me within 260 px and I'm not dodging → back off (add -u × weight) unless I'm much healthier & have a shot. Simple: keep the distance ≥ 240.

Let me think about what "cover" gives: if the enemies can't see/shoot me directly (bullet blocked), they can still bounce. OK.

An important consideration: the anchor shouldn't be static — "决赛圈不罚站". With strafing, fine.

Zone: after 40 s the radius is 266; after 50 s, 166. With avg survival 12.8 s, the zone isn't the primary problem. But the final circle at the center (560,360) r=55: at the end everyone is within 110 px. Hmm. For the late game: stay near the zone center but on the side opposite to most enemies, keep HP.

Now about the opening: 13 tanks; where do they spawn? Likely distributed around the edge. The bullets in the snapshots at tick 90 show the enemy at 117 px at start, so spawns are ~200–300 px apart. Early fights are inevitable. Being hit early in match 4 at 4 s: 3 bullets from 3 different bots while I drove toward the center at full speed straight through the open. The dodge should fix some.

Let me also consider "aimed" detection: if an enemy's turret points at me within ±0.12 rad and within 420 px with a clear line → high threat: strafe flip immediately (random new direction) so that their lead calc breaks. Do that: when aimed, flip the strafe dir if it's been > 20 ticks since the last flip; the bullet's travel time is ~0.5 s so the flip should happen right when they fire... can't know. Simpler: continuous strafing with period 25–45 ticks (0.4–0.75 s) while exposed — it changes velocity often enough to spoil leads. But the chassis turn rate limits: strafing means steering along a perpendicular vector; with the heading-based motion, a "strafe" = driving in a perpendicular direction to the enemy, i.e. driving full speed sideways relative to the enemy. The enemy leads using my velocity → they hit anyway if they lead well (most have ~24% hit rate). OK.

So the baseline when exposed: drive perpendicular to the nearest exposed enemy (flip every 30–50 ticks), plus radial correction to keep 260–340 px, plus wall avoidance. The dodge sim overrides for actual bullets.

I think a significant improvement would be making sure not to get boxed: when the dodge candidate simulation includes walls (solidAt → -30 per frame), fine.

Let me also handle `pickups` properly:
- heal: value = (100 - hp) × 1.2 when hp < 75; else 0 (don't waste; maybe deny enemies? no).
- shield: 70 if no shield, else 0.
- rapid: 55 if not rapid (rapid lasts 8 s: cooldown 0.41 → double fire rate for 8 s; good when enemies near).
- Score = value - dist × 0.15 (path distance approximated by the Dijkstra distance if available... just Euclid × 1.2) ; contested: if an enemy is closer to the pickup than me by >40 px → value × 0.4.
- Go if score > 10. Weight 2.2 when going (priority over the anchor but not over dodge).
- Only if within the zone.

At the opening: the heal is at the center; skip the heal at full HP (value 0). Shield (220,360) and speed (900,360) — grab the one closer if the spawn is on that side and I'm the closest-ish. Since enemies all go for the center heal, the side pickups are less contested? They'd still be grabbed by nearby spawns. OK.

Heal is "按最大血量维修40%" = +40 HP. Good when hp<60.

**Pathfinding**: Dijkstra from the goal cell (as before), recomputed every 15 ticks or when the goal cell changes. With the anchor re-chosen every 12 ticks and potentially a different cell each time, Dijkstra would rerun often: 504² = 254k inner iterations ×... it's O(N²) = 254k iterations each with cheap ops — ~1–2 ms. Acceptable every 15 ticks. But I can optimize by only expanding until the start cell is popped ("done"): early exit. Let me add: `if (bi === startIndex) break;` after done[bi]=1. Good.

To keep the anchor stable: add a hysteresis bonus for the current anchor's position in scoring, and keep the anchor for 30 ticks unless it becomes invalid (outside the zone, solid, or exposed heavily).

Hmm: is the anchor cell the goal → Dijkstra from the goal gives the distance field; followPath picks the neighbor with the lowest D. Fine. That's what the old code did, worked (stuck ratio low).

If the goal is unreachable (D infinite) → go straight.

**Steering conversion**: as before (reverse if the error > 2.25 rad).

Stuck recovery: as before.

Now, fire gating `ready = S.cooldown <= 0.04`. And the aim tolerance.

One more consideration — aiming vs. turret turn: aimAngle is a world angle; the turret turns at 6.5 rad/s max (0.108 rad/frame). Fire when the turret is within tolerance. OK.

The snapshot shows the turret aim frequently not at the nearest enemy with fire false for long stretches ("死前 2 秒多在龟速且没开炮"). In the last version I added the bounce and brick logic. Fine.

Let me also think about `S.cooldown` semantic: seconds remaining. OK.

Let me also think about the damage bonus and *which* bullets are dangerous: bullets with bounces>0 do more damage; weight the threat by damage (14 → 1, 18.9 → 1.35).

Now also consider the enemy's *potential* shots (not yet fired): an enemy with a clear line within 400 px whose turret is roughly aimed at me and whose cooldown is ready → they're about to fire at my predicted position. Dodge: move perpendicular. I'll treat it via the strafing. Fine.

Potential performance concern: clearLine calls: exposure for anchor candidates. Limit: candidates on a 7×5 grid (spacing 90) around me within 300 px → ≤ 35 points; × enemies within 550 px (≤ 13) × clearLine (dist ≤ 400 → 40 samples × 3) = 35×13×120 = 55k solidAt → ~1 ms. Every 12 ticks. OK.

Also "can I shoot from there": for a candidate P, count the enemies with clearLine(P,e) — same loop. Exposure count = clear lines; we want low exposure but not zero for all (need targets). Score = -1.6×exposureW + ... where exposureW = Σ (1 - d/500) for clear lines. Let me think about what's good: With 13 bots, being in the open means multiple shooters. Having 1 target in line while the others are blocked is ideal. Score = Σ_clear (w(d)) where w = (d<200) ? 1.6 : (d<380 ? 0.5 : 0.9)... Simplify: penalty for each clear-line enemy: near (<220) 1.5, mid 0.7, far (>380) 0.9 (far shots less accurate, but still). Reward: -0.6 if at least one clear-line enemy within 380 (have a target). Plus the distance-to-nearest preference: -|minD - 330|/150.

Also the enemies' velocity direction matters (approaching me?) — skip.

In the first seconds (tick < 240?), hmm, no special handling, except the heal at the center has value 0 at full HP so we won't rush the center. But the anchor might be chosen near the center anyway. Fine.

Also must consider the time-to-reach: prefer nearer candidates: -dist/400.

Alright, also the zone's future: require dist(P, zone center) < zr - 40 - ZRATE×8 (8 s ahead), min 0 → if zr small then ≤ zr - 25.

Late game (zr < 150): everyone's close; keep strafing and shoot the weakest.

I think we should also use "retreat when HP low": when hp < 35 and no shield: prefer anchors with zero exposure (cover), go for heal pickups aggressively. In the scoring: exposure penalty × 1.6 when lowHp.

Let me write out all the code now, carefully.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '三段反弹，借墙收账';
const KILL_LINES = ['GLM 收头，下一个', '反弹弹，签收一下', '提前量算对了', '墙后也不安全'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {};
  const BSPD = +R.bulletSpeed || 360;
  const TTR = +C.turretTurnRate || 6.5, CTR = +C.chassisTurnRate || 3.8;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const TSPD = +R.tankSpeed || 105;
  const MC = (C && C.zoneShrinkRate !== undefined) ? C : (state.modeConfig || {});
  const ZRATE = Math.max(0, +MC.zoneShrinkRate || 10);
  const ZMIN = +C.zoneMinRadius || 55;
  ...
```

Hmm: modeConfig fields are "constants 含 modeConfig 全部字段" so constants has them. But if a constant is 0 (e.g. zoneShrinkRate 0) `|| 10` would override to 10. Use isFinite checks: `const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;`.

Arena:

```js
  const A = state.arena || {};
  const W = +A.width || 1120, H = +A.height || 720, TS = +A.tileSize || 40;
  const COLS = +A.cols || 28, ROWS = +A.rows || 18;
  const TL = A.tiles || {};
  const T_EMPTY = TL.empty === undefined ? 0 : TL.empty; etc.
```
Simplify: `const T_STEEL = num(TL.steel,1), T_BRICK = num(TL.brick,2), T_MUD = num(TL.mud,3), T_BOOST = num(TL.boost,4);` MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale,1.45).

grid/dur.

Now exposure & anchor:

```js
  function pickAnchor() {
    const lowHp = S.hp < 40;
    let best = null, bs = -Infinity;
    const horizon = 8;
    const zrF = Math.max(ZMIN, zr - ZRATE * horizon);
    const gx0 = Math.floor((S.x - 270) / 90), ...
    for (let gy = S.y - 270; gy <= S.y + 271; gy += 90) for (let gx = S.x - 270; gx <= S.x + 271; gx += 90) {
```
Floating accumulation: use integer indices: for i=-3..3, j=-3..3: px = S.x + i*90. → 49 points. Round to the tile center for passability: candidates at arbitrary positions might be near walls; require !solidAt and 4 corner check at ±14.

For each candidate: skip if outside the arena margin 45, solid, dist to the zone center > zrF - 40 (if zrF - 40 < ZMIN... use Math.max(ZMIN*0.5, zrF-40)) hmm: when zr=55, the max allowed is 55-ish. Use limit = Math.max(ZMIN - 12, zrF - 40) — no wait: we want ≤ zr_future - margin. zrFuture(8s) = max(ZMIN, zr - 80). limit = max(ZMIN - 15, zrF - 40)? If zr=300: zrF = 220, limit=180. Good. If zr=100: zrF=55 (ZMIN), limit = max(40, 15) = 40. Hmm, that's more conservative than needed (currently the radius is 100) but fine. Hmm, but when the zone is shrinking at 10 px/s and I'm 180 from the center while the radius is 300: OK.

Score:
```
      let exp = 0, near = Infinity, tgt = 0;
      for (const e of enemies) if (e.hp > 0) {
        const d = hyp(e.x - px, e.y - py);
        if (d < near) near = d;
        if (d < 470 && clearLine(px, py, e.x, e.y, 0)) { exp += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6); if (d < 400) tgt++; }
      }
      let s = -exp * (lowHp ? 1.5 : 1) + (tgt ? 0.7 : 0) - Math.abs(near - (lowHp ? 400 : 320)) / 160 - hyp(px - S.x, py - S.y) / 500;
      if (muddy(px, py)) s -= 0.5;
      if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.5;
      if (clearLine(S.x, S.y, px, py, TR - 3)) s += 0.4;
```
An enemy that's 600 px away: not in exposure (d<470 only). If no enemies (near = Infinity): fine.

Hmm: also consider where enemies are heading. Skip.

Anchor validity each frame: if the anchor is outside the current limit or solid → re-pick. Re-pick every 30 ticks (0.5 s) or when reached (dist < 30).

Now, movement baseline. Compose `want` vector:

```js
  let wx = 0, wy = 0;
  function add(x, y, w) { wx += x * w; wy += y * w; }

  // exposed enemy (nearest with a clear line)
  let exp = null;
  for (const e of enemies) if (e.hp>0) { const d = hyp(...); if (d < 430 && (!exp || d < exp.d) && clearLine(S.x,S.y,e.x,e.y,0)) exp = {e,d}; }

  if (pickup) goal = pickup pos, weight 2.4
  else goal = followPath(anchor), weight 1.3
```
followPath returns a target point (the next cell center or the goal). Add the unit vector × weight.

If exp: 
```
    const d = max(exp.d,1), ux, uy;
    const pref = lowHp ? 380 : 280;
    const radial = clamp((d - pref) / 130, -1, 1);   // +: approach (too far), -: retreat
    add(ux*radial, uy*radial, 1.1);
    strafe perpendicular weight 1.0 (pickup ? 0.5 : 1.0)
```
Hmm: when exp.d < 430 and the anchor approach vector already... fine.

The reverse threshold: when the want vector is behind (> 2.25 rad) → reverse. OK as before.

In match 4's death: the tank drove toward the enemy at 51–74 px. Why? I bet because the anchor was beyond the enemy or the combat code: `combat = nearest.d<420 && clearLine` → radial = (51-250)/120 = -1 → retreat weight 1.2; strafe 1.0; goal... no goal since combat. Wall repulsion? Then the dodge? No incoming at 135/150. Hmm, so want = retreat (1.2) + strafe (1.0) + separation from enemies within 80 (1.5×). The tank moved from (211,309) at 135 to (221,320) at 150 to (247,335) at 165 — toward (560,360)-ish, i.e. toward the center, away from... the enemy kimi at angle -0.545 → (cos=0.855, sin=-0.516) → the enemy is up-right of me. Retreat direction = (-0.855, +0.516) → down-left. Strafe = ±(0.516, 0.855). Sum of the retreat + strafe(+) = (-0.94, 1.47) → down-left-ish. Hmm, but it moved right-down (+x,+y): (10,11), (26,15), (26,3). That's direction (0.8,0.5) — toward the center. Unless... m.anchor path: `combat && !pickup` → no goal. Dodge: none. Hmm, why did it move toward the +x? Reverse! The want vector was (-0.94,1.47) → angle ≈ 2.14 rad; the chassis angle maybe ≈ -0.5 (pointing up-right); error = 2.64 → > 2.25 → reverse: move -1 → the tank backs up along -heading = (-0.855, 0.516)... that's still left-down. Not matching either.

Unless the enemy at 51 px was... the snapshot's "nearest" is kimi-k3-1-pro at angle -0.545. Hmm, whatever: perhaps clearLine(S,e,0) failed due to a wall (brick) between → combat = null → follow the anchor path toward the center. Yes! That's likely: `combat` required a clear line; if blocked, the bot just path-follows to the anchor, with no separation. And kimi's bullets had bounce 1 at tick 90 and 0 at 195. So kimi had a bounce shot or moved.

And the hp dropped 14 every 15 frames — exactly the cooldown rate: 3 different shooters, or the same shooter every 0.82 s... each 15 frames = 0.25 s. So 3 shooters. It drove straight through the open at 105 px/s for 4 s. Dodging via the sim will help.

OK now also important: **separation from enemies that are very close (<120 px)**: add a strong repulsion (they can't miss at point-blank). Weight 2.5×(120-d)/120.

And in close range (<150 px) with a clear line: shoot (the direct shot is nearly certain).

Now the dodge sim's `want` for progress: normalized want (wx,wy).

Let me write the complete code.

```js
  // ---------- drive conversion ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  let moveG = 0, turnG = 0;
  const wl = hyp(wx, wy);
  if (wl > 0.05) {
    let e = na(Math.atan2(wy, wx) - ang), rev = false;
    if (Math.abs(e) > 2.2) { rev = true; e = na(e - PI); }
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.6) moveG *= 0.7;
    // brake if a wall is right ahead
    const fx = rev ? -1 : 1, look = 24 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.4;
    wx /= wl; wy /= wl;
  }
```

Hmm: the old version only slowed for |e|>1.9. With the heading-based motion, sharp turns at full throttle produce arcs. Keep >1.9 → 0.6.

The dodge sim:

```js
  const HZ = 42;
  if (tracks.length) {
    function simulate(mv, tn) {...}
    function evalCand(P, base) {...}
```
Define these as inner functions only when needed (function declarations inside a block in strict mode are block-scoped — OK in ES2015+, but the "new Function" compile should handle; to be safe, use function expressions assigned to const).

TheACC: 0.2.

Position update with wall: 
```
      let nx = x + cvx*dt, ny = y + cvy*dt;
      if (solidAt(nx, ny)) { nx = x; ny = y; cvx *= 0.2; cvy *= 0.2; }
```

Speed cap by tile: cap = TSPD × (muddy(x,y) ? MUDS : tile boost ? BST : 1).

evalCand:

```
      let s = base ? 1.2 : 0;
      if (m.lastMv === mv && m.lastTn === tn) s += 0.5;
      s += ((P[2*HZ] - S.x) * wx + (P[2*HZ+1] - S.y) * wy) * 0.012;   // ~ up to 105*0.7*0.012 = 0.9
      for k = 1..HZ:
        const x = P[2k], y = P[2k+1];
        const w = 1.3 - 0.8 * k / HZ;
        for (const t of tracks) {
          const j = 2*k; const bx = t[j]; if (bx !== bx) continue;
          const d = hyp(x - bx, y - t[j+1]);
          if (d < HITR) s -= (140 + (HITR - d) * 6) * w * t.dmg;
          else if (d < 60) s -= (60 - d) / 60 * 3 * w * t.dmg;
        }
```
Check also frame k-1? Bullet positions are sampled per frame; the relative motion per frame is up to 6 + 1.75 px; a hit radius of 26 covers it. Fine.

Store the tracks as objects {p: Float64Array, dmg}. `t.p[j]`.

The zone penalty in the sim: 
```
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        const zd = hyp(x - zx, y - zy);
        if (zd > zrK - 22) s -= 25 * w;
```
Mud penalty: skip (minor). Wall proximity: if solidAt(x±14...) → -6 per frame? With the center test in the sim preventing movement into the solid, candidates driving into walls just don't progress (they lose the progress term). Add a mild penalty for corner contact: skip for perf; OK include cheap: `if (solidAt(x+14,y)||solidAt(x-14,y)||solidAt(x,y+14)||solidAt(x,y-14)) s -= 2*w`.

Candidates: for mv of [1,-1], tn of [0,0.55,-0.55,1,-1]. 10 sims.

Then: out.move = best.mv, out.turn = best.tn. But note when the base is chosen best, fine.

Stuck recovery after.

Now the fire-control code. Let me write fully.

```js
  const ready = !(S.cooldown > 0.04);
  const hits = [];  // direct candidates
  let nearest = null;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const dx = e.x - S.x, dy = e.y - S.y, d = hyp(dx, dy);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 560) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    let t = d / BSPD;
    for (let it = 0; it < 2; it++) t = intercept(S.x, S.y, e.x, e.y, evx*?...
```
Simplest: t = intercept(...) once (exact for constant velocity). Fine. Then px,py = e + v×t; aim; walk from the muzzle to the predicted point; ok if reaching within TR+1 (TR-? use TR) before hitting a brick.

The target's radius is e.radius || 18.

Allies: none in FFA (allies[] empty), keep the check cheap.

Track the candidate: score = 300 - d×0.5 - t×120 + (e.hp ≤ dmgNow ? 200 : 0) + (e.shield ? -40 : 0) - |angular velocity|... skip.

Pick the best; with stickiness.

The fire tolerance: tol = min(0.06, 9/max(d,50)).

Fire condition: ready && |na(aim - turret)| < tol.

A subtle thing: the lead is computed each frame; as the turret converges, the aim moves; fine.

Bounce: findBounce as in the draft, cleaned up. Uses steel list cached in m keyed by mapIndex+rulesVersion. Let me write it:

```js
  function findBounce(e) {
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.25 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const cands = [];
    function consider(mx, my, vert, xe, ye, lo, hi) {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 520 || L < 70) return;
      let bx, by;
      if (vert) { if (Math.abs(dx) < 1e-6) return; const s = (xe - S.x) / dx; if (!(s > 0.03 && s < 0.97)) return; bx = xe; by = S.y + dy * s; }
      else { if (Math.abs(dy) < 1e-6) return; const s = (ye - S.y) / dy; if (!(s > 0.03 && s < 0.97)) return; by = ye; bx = S.x + dx * s; }
      if (bx < lo || bx > hi || by < lo || by > hi) ... 
```
Let me restructure: consider mirror point M, bounce wall x = xe (vertical wall) or y = ye (horizontal). For the vertical wall: the bounce point B = (xe, y at crossing); check lo ≤ B.y ≤ hi. For the horizontal wall: B = (x at crossing, ye); check lo ≤ B.x ≤ hi. I'll pass separate params: consider(Mx, My, wallX or null, wallY or null, lo, hi).

```
    function consider(mx, my, wxy, isVert, lo, hi) {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 520 || L < 70) return;
      let s, bx, by;
      if (isVert) { if (Math.abs(dx) < 1e-6) return; s = (wxy - S.x) / dx; bx = wxy; by = S.y + dy * s; }
      else { if (Math.abs(dy) < 1e-6) return; s = (wxy - S.y) / dy; by = wxy; bx = S.x + dx * s; }
      if (!(s > 0.03 && s < 0.97)) return;
      const b = isVert ? by : bx;
      if (b < lo || b > hi) return;
      cands.push({ aim: Math.atan2(dy, dx), L });
    }
    consider(-qx + BR... 
```
For the arena boundary: the bullet reflects at x = BR (bullet radius) — approximately x=0. Mirror of x across 0: -qx. For the right boundary x = W: mirror 2W - qx. Top y=0: -qy. Bottom: 2H - qy. The bounce point must be within the wall's extent: for the left wall x=0: by ∈ [BR, H-BR]; for the top wall: bx ∈ [BR, W-BR]. But also the path before the bounce must not be blocked — the walk sim verifies.

For steel tiles: the face x = c×TS (left face of a steel tile): the mirror across x = c×TS: 2×c×TS - qx; bounce by ∈ [r×TS+6, (r+1)×TS-6]. Similarly the right face x=(c+1)×TS, top face y=r×TS, bottom y=(r+1)×TS.

Hmm: is the bullet reflected at the tile's face exactly? In the engine (bulletStep 4), the bullet enters the tile and gets pushed back/reflected. Approximation error ≤ 4 px. My aim tolerance aims at the mirror point; the actual path deviates by up to ~4px at the bounce → a few px at the target. With the target radius 18, fine. But the bullet's own radius matters too (3 px): the bullet bounces when its edge touches the wall, i.e. at x = face ± BR. I'd incorporate the BR: for the left face at x=c×TS, the bullet center bounces at x = c×TS - BR → mirror x' = 2(c×TS - BR) - qx. OK include.

Verification by walk: the walk uses tile entry (the bullet center entering the tile) for the bounce, not the face-BR. To make the walk consistent with the engine, modify the walk: when the next position enters a steel tile, set the position to the boundary minus BR: e.g. if moving right and nx enters a steel column: nx = c×TS - BR (bullet center), reflect dx. For horizontal walls similarly. For the boundary: nx < BR → nx = BR. OK I'll rewrite the walk for a cleaner reflection:

```
    for (i...) {
      let nx = x + dx*SL, ny = y + dy*SL;
      // arena bounds
      if (nx < BR) { nx = BR + (BR - nx)...
```
Keep simple: clamp.

Steel: 
```
      const c = floor(nx/TS), r = floor(ny/TS);
      if (c<0||r<0||c>=COLS||r>=ROWS) → treat as bounds (already handled)
      if (tile(c,r) === T_STEEL) {
        const pc = floor(x/TS), pr = floor(y/TS);
        if (b >= maxB) return {end:'steel', x:nx, y:ny, i};
        b++;
        if (c !== pc) { nx = dx > 0 ? c*TS - BR : (c+1)*TS + BR; dx = -dx; }
        if (r !== pr) { ny = dy > 0 ? r*TS - BR : (r+1)*TS + BR; dy = -dy; }
        x = nx; y = ny;
        continue;
      }
      if (tile(c,r) === T_BRICK && brickAlive(c,r)) {  // bullet hits the brick: damage it
        return { end:'brick', x:nx, y:ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb(x,y,i)) return {end:'cb', x,y,i};
    }
```
Edge: a bullet moving along a wall's edge (grazing a corner) — rare.

Hmm, wait. Is the diagonal through-corner case handled: both c and pr change → both reflect. Fine.

Walk for the threat tracks uses the same function; the actual engine's bounce positions might differ slightly; whatever.

Bounce candidates sorted by L; verify up to 4 with the walk sim; the callback checks the proximity to the predicted point (px,py) at time-consistent... the walk doesn't track time vs. the target's predicted position; I compute the predicted position using t = L/BSPD. During the walk the callback checks dist to (px,py) < TR - 2. Good.

Additionally, for the bounce shot to be worth it, the enemy must not have moved too much: the flight time t < 1.2 s (L ≤ 430). With 105 px/s × 1 s, the prediction error can be large if they turn. Accept; the ricochet hit gives 18.9.

Also the "bait" shot: skip.

**Fire when the direct line is blocked by a brick with durability 1**: implement as: if the walk ended with 'brick' at (c,r) with dur ≤ 1 and the target within 260 px and the brick within 220 px of me → aim at the brick's center... hmm, wait: the walk stops at the first brick on the path to the predicted point; the enemy may not be directly behind. Next frame after the brick breaks, the direct line may clear. I'll include it: fireAim = atan2(brick center - S) — but the brick center might be blocked by another brick/steel before it; the walk hit the brick from the path direction so the face is reachable; aim at the hit point instead (res.x, res.y) direction. OK.

Hmm, but is it wise? The enemy behind the brick also gets a line to me. With dur 1, 1 shot opens it; I have a cooldown 0.82 s before the next shot; the enemy may also be ready. Marginal; only do when my hp > the enemy's hp + 20 or the enemy's hp ≤ 19 (one shot kill after the bounce bonus... direct 14). OK.

Now the **pickup selection** code:

```js
  let pickup = null, pkScore = 12;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > 620) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < 72 ? (100 - S.hp) * 1.3 : 0;
    else if (p.type === 'shield') v = S.shield ? 0 : 75;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
    if (v <= 0) continue;
    let eNear = Infinity;
    for (const e of enemies) if (e.hp > 0) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + 35 < d) v *= 0.35;
    if (S.hp < 45 && p.type !== 'heal') v *= 0.5;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }
```
A heal with hp=100 → v=0 → skip. Shield with d=300: 75 - 48 = 27 > 12 → go. Rapid: 55-48=7 → no at 300, yes at 200.

Now the zone pull & wall repulsion & separation: as before.

Say: opening line at tick ≤ 1, kill lines.

Performance: `clearLine` in exposure for the anchor only. OK.

One more: the `aimed-at` check to trigger extra strafe flip: if exp && |na(atan2(S.y-e.y, S.x-e.x) - e.turretAngle)| < 0.15 → m.strafeDir flip allowed more frequently (every 18 ticks). I'll implement: flip interval = aimed ? 14+rnd*12 : 35+rnd*35.

Let me also reconsider the strafe flip memory: `m.flipAt`.

Potential problem: at the start, the enemies list includes all 12 (vision full). The anchor search → fine.

Let me also think about `followPath` when the goal is the pickup: direct if clearLine with TR-3, else followPath(pickup pos). Use the same function for both (it does the direct check when in the same cell; I'll add the direct-check for any distance: if clearLine(S, goal, TR-3) → go direct without Dijkstra).

Code for followPath:

```js
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, TR - 4)) return { x: gx, y: gy };
    const gc = clamp(floor(gx/TS),0,COLS-1), gr = ...;
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist, si = r0*COLS + c0;
    if (!isFinite(D[si])) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return {x:gx,y:gy};
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (k<3) { n2 = nextCell(D, cc, rr, pc, pr); if (!n2) break; if (!clearLine(S.x,S.y,n2 center, TR-4)) break; pc=cc;pr=rr;cc=n2.c;rr=n2.r; }
    return { x: cc*TS + TS/2, y: rr*TS + TS/2 };
  }
```
If the goal cell is solid (pickup can't be on a solid; the anchor is checked non-solid). Dijkstra from a solid start cell: the old code handled by nudging. Keep the nudge.

A concern: the next-cell centers path: cell centers are 20 px from walls; the tank radius is 18 → fits (40 px corridors are exactly the tile width). clearLine with TR-4 = 14 margin. OK.

Now Dijkstra cost: mud 3.0 (slow). OK.

Also the "stuck" handling: as before.

Let me also consider the worst-case runtime: tracks: up to maybe 40 bullets visible × 42 steps → 1,700 steps; each step: floor, tile lookups → fast. Candidates: 11 × 42 × 40 = 18k dist checks. Anchor every 30 ticks: 49 pts × 12 enemies × clearLine (≤ 47 samples × 3 solidAt) → 83k → ~1 ms. Dijkstra every 20 ticks ~1–2 ms (with early exit less). OK under 16 ms.

Write the final code now, carefully checking syntax.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '三段反弹到账，墙后也别躲';
const KILL_LINES = ['GLM 收头，下一辆是谁', '这发是借墙打的，签收', '提前量算对了', '别苟了，全图都看得见'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {};
  const mapKey = (sc.rulesVersion || 0) + ':' + (sc.mapIndex === undefined ? '?' : sc.mapIndex) + ':' + (state.mode || '');
```
rulesVersion location? "每帧检查 rulesVersion" — probably state.rulesVersion. Use `state.rulesVersion !== undefined ? state.rulesVersion : sc.rulesVersion`.

Continue:

```js
  const BSPD = num(R.bulletSpeed, 360);
  const TTR = num(C.turretTurnRate, 6.5), CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(state.modeConfig && state.modeConfig.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);
  let BMAX = num(R.bounces, 0);
```
For my shots' walk: I pass BMAX as the max; if the actual is higher (bullet bounces more than I think) no harm for direct shots (the callback stops at the target). For bounce shots I only use 1 bounce. But a blocked direct shot: the walk returns end 'steel'/'wall' when b ≥ maxB → 'blocked' classification; fine.

Hmm, wait: if BMAX = 0 (the rules lack the field), then in the walk, a steel hit with b(0) >= maxB(0) → end 'steel' — correct classification as blocked. Good. Default 0 is right.

Arena stuff:

```js
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2), T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];
```

Random: seeded LCG.

Terrain functions: tile, brickAlive, solid, solidAt, tileAt(x,y), pass, clearLine.

walk(x, y, dx, dy, b, maxB, steps, cb, SL) as designed. Note that `brickAlive` inside the walk for the *enemy's* bullets: fine.

Hmm: in the walk for my own shot verification, bricks: my shot stops at a brick. For threats: the enemy's bullet stops at a brick too (if the brick is alive; may have been destroyed after... fine).

intercept().

Context: enemies, allies, bullets, pickups, zone.

zone radius: `const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;` Hmm: if zone.active is false → radius 1e9 → fine. But the shrink projection: zr - ZRATE×t with 1e9 → fine.

Hmm: "safe zone center fixed at (560,360), initial radius 665.7" with shrinking true. Good.

Now the tracks:

```js
  const HZ = 42, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && S.team !== undefined && S.team !== null && b.team === S.team) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1) continue;
    if (hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    let life = num(b.life, 5); if (life > 10) life /= 60;
    const frames = Math.min(HZ, Math.max(0, Math.floor(life / dt)));
    if (frames < 1) continue;
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, frames, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: 1 + 0.35 * (b.bounces || 0) });
  }
```
Wait: what if b.life is in frames, e.g. 300 → /60 = 5. If life is "5" seconds. If life is in ms?? unlikely. OK.

Hmm, the bullet's `life` — "bullets[] 含 x,y,vx,vy,owner,botId,team,bounces,maxBounces,damage,life". Could be the elapsed life or remaining. Risky: if it's elapsed life (starting at 0 and counting up), then my frames = min(42, floor(life/dt)) = 0 at the start → I'd ignore fresh bullets!! Dangerous. Mitigation: don't use life to limit; always simulate 42 frames (0.7 s). A bullet that will expire within 0.7 s is rare. Remove the life logic. 

Damage: use b.damage / 14 → normalized: dmg = num(b.damage,14)/max(dmgBase,1).

The walk with sp*dt = 6 px steps and frames=42.

Now the motion simulation. ACC = 0.2.

Then the main flow order: 
1. compute exposure, pickups, anchor, want vector → base control.
2. tracks → choose control.
3. stuck.
4. fire control (independent of the movement, except uses `nearest`).
5. say.

Let me write everything in order: helpers → context → fire control (sets out.aimAngle/fire) → pickups → anchor → path → want → base control → dodge → stuck → radio.

Fire control code:

```js
  const enemies = state.enemies || [], allies = state.allies || [], bullets = state.bullets || [], pickups = state.pickups || [];
  const lowHp = S.hp < 40;
  const ready = !(S.cooldown > 0.04);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const dx = e.x - S.x, dy = e.y - S.y, d = hyp(dx, dy);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 580) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.5) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18;
    const mx = S.x + Math.cos(aim) * (TR + 3), my = ...;
    let ok = false, friendly = false;
    const res = walk(mx, my, Math.cos(aim), Math.sin(aim), 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
```
allies check inside the callback: FFA → allies empty; include a cheap check only if allies.length.

```
    if (friendly) continue;
    const score = 400 - d * 0.6 - t * 160 + (e.hp <= 14 ? 220 : 0) + (e.hp <= 28 ? 60 : 0) - (e.shield ? 60 : 0);
    const cand = { e, d, t, aim, score, res };
    if (ok) { if (!best || score > best.score) best = cand; }
    else if (!blockedBest || score > blockedBest.score) blockedBest = cand;
  }
  if (best) { stickiness }
```
In the walk for the direct shot, the muzzle start at TR+3 from my center. The predicted point check: dist < er + BR (21) — a hit on the target circle. But I aim at the center so the path passes through the center exactly unless blocked. OK.

Stickiness: if m.tgtId matches a candidate in a map... I need byId; simpler: keep `prev` candidate if its id === m.tgtId and score > best.score - 100. Requires storing a map; build `const byId = Object.create(null)`.

Hmm, also consider the enemy moving *toward/away* vs. lateral: fine.

Fire decision:

```js
  let fireAim = null, fireTol = 0.03;
  if (best) { fireAim = best.aim; fireTol = Math.min(0.06, 9 / Math.max(best.d, 50)); }
  else if (ready && nearest && nearest.d < 480) {
    let bA = findBounce(nearest.e);
    if (bA === null) { second nearest... }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 300 && dur at brick ≤ 1 && ...) {...}
  }
  if (fireAim !== null) { out.aimAngle = fireAim; if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true; }
  else if (nearest) { aim at the lead point (pre-aim) }
```

One consideration: while no direct shot, aim at the nearest enemy's lead point so the turret is ready.

A concern: with "fire only when clear", the shots count drops and the hit rate rises. Good.

Should I fire at long range (>450) on the open maps? Hit rate there was 58%, so yes up to 580.

findBounce needs the steel list: cache in m.steel keyed by mapKey.

```js
  function findBounce(e) {
    if (m.steelKey !== mapKey) {
      m.steelKey = mapKey; m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === T_STEEL) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const cands = [];
    const consider = (mx, my, isVert, w, lo, hi) => {...};
    consider(-qx, qy, true, BR, BR, H - BR);
    consider(2 * W - qx, qy, true, W - BR, BR, H - BR);
    consider(qx, -qy, false, BR, BR, W - BR);
    consider(qx, 2 * H - qy, false, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const c = s[0], r = s[1];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      if (dist from me to tile center > 440 || from q > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x0 + 7, x1 - 7);
      consider(qx, 2 * (y1 + BR) - qy, false, y1 + BR, x0 + 7, x1 - 7);
    }
```
Note the mirror: reflecting the point q across the plane x = w gives x' = 2w - qx. In consider with isVert: `s = (w - S.x)/dx` where dx = mx - S.x, mx = 2w - qx. Check: the line from S to the mirror point M crosses x = w at fraction s; the bounce point B = (w, S.y + dy*s). Then |S→B| + |B→q| = |S→M|. Correct.

For the left-face bounce to be valid, the bullet must approach from the left (dx>0 → B is on the left face approached from the left: S.x < w). s ∈ (0.03,0.97) ensures the bounce is between. But also the segment B→q must not cross the steel tile itself... it's a mirror so it's symmetric: fine, the walk verifies.

Then verification loop, up to 4 tries:

```js
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 4) break;
      const t = cd.L / BSPD + 0.03, px = e.x + evx * t, py = e.y + evy * t;
      let ok = false;
      const ca = Math.cos(cd.aim), sa = Math.sin(cd.aim);
      const mx = S.x + ca * (TR + 2), my = S.y + sa * (TR + 2);
      walk(mx, my, ca, sa, 0, 1, Math.ceil(cd.L / 6) + 6, (x, y) => {
        if (allies.length) {...}
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
```
Bounce count: the walk with maxB=1 allows one bounce. If the path needs 1 bounce exactly, ok. 

The verification callback radius er-3 = 15: strict enough to require a good path.

A risk: the bounce point's small uncertainty (±4 px due to bulletStep) → the error at the target ~ ±4–8 px. er-3 ensures the nominal path passes within 15 px; the actual could be off by ~8 → still hits (18). OK.

Now the movement part. Write it:

```js
  // pickups
  ...
  // anchor
  const zrNow = zr;
  if (!m.anchor || tick - num(m.anchorTick, -999) >= 30 || hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(ZMIN - 10, zr - 45) || solidAt(m.anchor.x, m.anchor.y)) pickAnchor();
```

pickAnchor defined as a const arrow before use.

Then want:

```js
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) { if (!(e.hp>0)) continue; const d = hyp(e.x-S.x,e.y-S.y); if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x,S.y,e.x,e.y,0)) exposed = {e,d}; }

  if (m.flipAt === undefined || tick > m.flipAt) { m.strafeDir = rnd() < 0.5 ? -1 : 1; m.flipAt = tick + 30 + rnd() * 40; }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  let aimed = false;
  if (exposed) { const e = exposed.e; const toMe = Math.atan2(S.y - e.y, S.x - e.x); if (Math.abs(na(toMe - (e.turretAngle || 0))) < 0.14) aimed = true; }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  if (pickup) { const g = followPath(pickup.x, pickup.y); const gd = hyp(g.x - S.x, g.y - S.y); if (gd > 2) add((g.x - S.x)/gd, (g.y - S.y)/gd, 2.4); }
  else {
    const g = followPath(m.anchor.x, m.anchor.y); ... add(..., 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x)/d, uy = ...;
    const pref = lowHp ? 400 : 290;
    const radial = clamp((d - pref) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : 1.0);
  }
```

Hmm, with exposed and radial: when d < pref, retreat. In the late zone (small radius), retreating fights the zone pull; the zone weight (up to 7.5) dominates. OK.

Wall repulsion, separation (enemies <110 → weight 2.5), allies, zone pull: as before with zr.

Then base control; then the dodge.

In the dodge sim the progress term uses the normalized want.

After the dodge: stuck.

Then radio.

Also at the match start (tick 0), memory is fresh.

One more important thing: **reverse driving near walls**: look-ahead brake uses solidAt ahead; in reverse, checks behind. OK.

Potential runtime issue: `clearLine(S.x,S.y,e.x,e.y,0)` in exposed: each call ~ d/10 samples × 3 solidAt... × 12 enemies per frame = up to 12 × 43 × 3 = 1,500 solidAt/frame. Fine.

Let me write the final code in full and double-check the syntax mentally.

Also the 复盘 text: pick one thing that truly affected the outcome, with numbers. Key: 4 deaths all between 17.4 s and 19.9 s (1045, 1194, 596, 240 ticks → 17.4, 19.9, 9.9, 4.0 s). Wait: 596 ticks = 9.9 s; 240 = 4.0 s. Avg 12.81 s. The notes from the last round said "四局都在 28～33 秒阵亡" (the old notes are stale — from round 1; fix in the new notes).

The key thing: "死前没开炮 + 多方向来弹下没躲开". From snapshots: match 1: tick 900–1045 hp 30→2→0, fire=false all along 10 snapshots, 4 incoming bullets at death from 3 bots. Match 3: tick 450–596, fired once at 540, then died with hp 30→16→2→0 in 45 frames. The common pattern: in the 2.5 s before death, fired 1 shot in 40 snapshots (4 matches × 10 snapshots), while being hit by 14 per 15 frames. And 0 pickups in 4 matches vs helium 9, neon 7. The thing I'd pick: "残血不撤不补": all four deaths happened at hp ≤ 30 for ≥ 2.5 s with no heal/shield pickup (pickups 0), and in those final 2.5 s only 1 shot fired out of 40 snapshots. So the fix: (1) frame-by-frame dodge simulation against reflected bullet tracks, (2) pickups as the priority, (3) low-HP cover-seeking anchor instead of ≤240 px from the center.

Honest uncertainty: I can't verify from the report why fire=false (maybe no clear line); state as a guess.

Verification for next round: avg survival (12.81 s → target > 30 s), pickups (0 → ≥ 2 per match), damage taken (400), hit rate, rank.

Ricochet-specific: 3 bounces and +35% per bounce: a bounced hit = 18.9. My 2 ricochet hits did 28 last round (2×14, when bonus was 0). Bounced bullets now live longer (3 bounces → up to 5 s), so the dodge must track reflections: tracks simulate remaining bounces.

Also the 成绩曲线 says round 1: rank 5, 25.44 pts, 5 kills, hit 28.13%, survival 30.47 s. So round 2's rewrite made things much worse (hit rate similar, survival halved). Hmm! So what changed between round 1 and 2 is unknown to me (the round-1 script isn't shown). The notes are stale ("四局都在 28～33 秒阵亡" refers to round 1). I must acknowledge: the round-2 rewrite cut survival from 30.47 s to 12.81 s, and I can't tell exactly which change did it; the snapshots show the deaths happened while reversing/turning at full lock (`move:-1,turn:1` held for 45+ frames in match 1) → my guess: the dodge committed to one side for 25 ticks (`m.dodgeSide` lock) and the reverse arc; plus the anchor near the center (≤240 px) put me in crossfire.

Evidence: match 1 tick 915–975: `move:-1, turn:1` for 4 snapshots (60 frames = 1 s), position barely changed (364,558)→(436,569): circling; hp 30→2 at tick 930 with 3 incoming. Match 2: alternating move +1/-1 with full turn every 15 frames (jitter: 1050 +1, 1065 -1, 1080 -1, 1095 +1, 1110 -1, 1125 -1, 1140 +1, 1155 -1) — flip-flopping between forward and reverse at full lock turn = dithering in place at (560–575, 97–160) for 2.4 s while 4 bullets arrived; died with 16 hp. That's solid evidence: the direction vector flipped sign each time due to the dodge side / strafe flip / reverse threshold. So the fix: hysteresis in control choice (the candidate sim with a bonus for keeping the previous command, and the base bonus) + eliminate the hard reverse threshold flip-flop: add hysteresis on reverse (keep the reverse mode until the error < 1.9 rather than 2.25...). I'll add: `const REV_ON = 2.3, REV_OFF = 1.7; if (m.rev) { if (|e| > REV_OFF) rev = true } else if (|e| > REV_ON) rev = true`. Where e is computed relative to forward. Let me structure: compute eF = na(atan2(wy,wx) - ang). If m.rev and |eF| > 1.7 → rev; else if (!m.rev && |eF| > 2.3) → rev; else not. When rev: e = na(eF - PI) (note: na(eF - PI) vs na(eF + PI) same thing). m.rev = rev.

Good. That's a concrete, evidence-backed fix. I'll lead the 复盘 with that: "死前 2.4 秒里前进/倒车每 15 帧翻一次（第 2 局 1050–1185 帧 9 个快照 +1/-1 交替 7 次），车在 20 px 见方里原地抖".

Check match 2 snapshots: 1050 move 1; 1065 -1; 1080 -1; 1095 1; 1110 -1; 1125 -1; 1140 1; 1155 -1; 1170 -1; 1185 -1. Sign changes: 1→-1 (1), -1→1 (2), 1→-1 (3), -1→1 (4), 1→-1 (5). 5 changes in 10 snapshots. Position range x 554–574, y 97–171. So "x 方向 20 px 内". OK: "9 次换向里 5 次前进/倒车翻转".

Match 1: 915–975 move -1 turn 1 (4 snapshots), position (364,558)→(436,569): moved 72 px in x. Not jitter but a steady reverse arc while 3 bullets came in; hp 30→2.

So the main fix: control hysteresis + frame-matched dodge. 

Now write the final answer. Sections: ## 复盘与思考, ## 战术笔记 (full text), ## 赛后发言 (≤ 24 chars per say; the lounge message "一两句"), then the code.

The say lines in code must be ≤ 24 chars. OPEN_LINE '三段反弹到账，墙后也别躲' = 12 chars. OK.

赛后发言: mention kimi-k3-1-pro (killed me twice), e.g. "kimi-k3-1-pro，两局收我的账下轮借墙还。" Fine.

Now write the final code carefully.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '三段反弹到账，墙后也别躲';
const KILL_LINES = ['GLM 收头，下一辆是谁', '这发是借墙打的，签收', '提前量算对了', '别苟了，全图都看得见'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode].join(':');
```

Then everything. I'll write it out in the answer. Let me be careful about each function's syntax.

The full code:

```js
  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : T_EMPTY;
  }
```
Need T_EMPTY = num(TL.empty, 0).

brickAlive: `const row = dur[r]; if (!row || row[c] === undefined) return true; return row[c] > 0;` Hmm: if durability isn't provided, bricks are alive. OK. Is durability possibly organized [col][row]? "durability 同坐标给出" → same coords as grid[r][c]. OK.

walk as designed. Note in the walk the bounds handling: 

```
      let nx = x + dx * SL, ny = y + dy * SL;
      if (nx < BR) { if (b >= maxB) return { end: 'wall', x, y, i }; b++; nx = BR + (BR - nx); dx = -dx; }
```
Hmm: reflecting position: nx = 2*BR - nx. Simplify: nx = BR; dx = -dx. But if the next position after the reflection is still out (grazing) → clamp each time; it'd bounce again and consume bounces. Use the proper reflection: nx = 2*BR - nx (slightly outside-in). With SL=6 and BR=3: nx ≥ -3 → reflected ≥ 9. Fine.

But there's an edge: both x and y out → two bounces. Fine.

Then x = nx; y = ny after processing; cb.

Full walk:

```js
  function walk(x, y, dx, dy, b, maxB, steps, cb, SL) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * SL, ny = y + dy * SL;
      let hit = false;
      if (nx < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * BR - nx; dx = -dx; hit = true; }
      else if (nx > W - BR) { if (b >= maxB) return {...}; b++; nx = 2 * (W - BR) - nx; dx = -dx; hit = true; }
      if (ny < BR) {...}
      else if (ny > H - BR) {...}
      if (hit) { x = nx; y = ny; if (cb && cb(x, y, i)) return { end: 'cb', x, y, i }; continue; }
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== Math.floor(x / TS) || r !== Math.floor(y / TS)) {
        const t = tile(c, r);
        if (t === T_STEEL) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
          if (c !== pc) { nx = dx > 0 ? c * TS - BR : (c + 1) * TS + BR; dx = -dx; }
          if (r !== pr) { ny = dy > 0 ? r * TS - BR : (r + 1) * TS + BR; dy = -dy; }
          x = nx; y = ny;
          continue;
        }
        if (t === T_BRICK && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
```
Concern: after reflecting at a steel face with position set exactly at face-BR (e.g. c*TS - 3), the next step moves away. Good. If the reflection position is still inside a steel (corner cases), the next step might detect tile change... the position c*TS - BR is in the previous column. OK.

A concern: a bullet moving along a wall exactly at... fine.

Potential infinite non-progress: no.

clearLine: as before.

Now the main. I need to make sure about variable definition order since consts (arrow functions) aren't hoisted: define helpers first.

pickAnchor as a const arrow defined before use; it uses enemies, zr, etc. defined earlier. Order: context vars → helper functions → fire control → pickups → anchor → path → want → drive → dodge → stuck → radio.

Dijkstra code from the old version (worked). Add early exit.

Let me write the final code in full now (in the answer). I need to be careful about `rnd` definition: `if (!m.seed) m.seed = ...; const rnd = () => {...}`.

Dodge sim detail: `const ACC = 0.2;`

```js
  if (tracks.length) {
    const simulate = (mv, tn) => {
      const P = new Float64Array(2 * (HZ + 1));
      let x = S.x, y = S.y, h = ang, cvx = S.vx || 0, cvy = S.vy || 0;
      for (let k = 1; k <= HZ; k++) {
        h += tn * CTR * dt;
        const t2 = tileAt(x, y);
        const cap = TSPD * (t2 === T_MUD ? MUDS : (t2 === T_BOOST ? BST : 1));
        cvx += (Math.cos(h) * cap * mv - cvx) * ACC;
        cvy += (Math.sin(h) * cap * mv - cvy) * ACC;
        const nx = x + cvx * dt, ny = y + cvy * dt;
        if (solidAt(nx, ny)) { cvx *= 0.2; cvy *= 0.2; } else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
```
Note the actual heading at the next frame: the real engine integrates turn first then moves; whatever.

The tank's speed in mud: "泥地和加速带按车心生效".

evalCand:

```js
    const evalCand = (P, mv, tn, base) => {
      let s = base ? 1.5 : 0;
      if (m.lastMv === mv && m.lastTn === tn) s += 0.6;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (solidAt(x + 14, y) || solidAt(x - 14, y) || solidAt(x, y + 14) || solidAt(x, y - 14)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - 22) s -= 20 * w;
        for (let ti = 0; ti < tracks.length; ti++) {
          const p = tracks[ti].p, j = 2 * k;
          if (p[j] !== p[j]) continue;
          const d = hyp(x - p[j], y - p[j + 1]);
          if (d < HITR) s -= (150 + (HITR - d) * 6) * w * tracks[ti].dmg;
          else if (d < 60) s -= (60 - d) * 0.06 * w * tracks[ti].dmg;
        }
      }
      return s;
    };
```
With zr = 1e9 when inactive: fine.

Loop candidates:

```js
    let bestS = -Infinity, bm = moveG, bt = turnG;
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 11; i++) {
      const mv = i < 5 ? 1 : -1, tn = TNS[i % 5];
```
i=5..9 → TNS[0..4] good. i=10 → base: handle separately: evaluate base first.

```js
    const sB = evalCand(simulate(moveG, turnG), moveG, turnG, true);
    let bestS = sB, bm = moveG, bt = turnG;
    for (let i = 0; i < 10; i++) {
      const mv = i < 5 ? 1 : -1, tn = TNS[i % 5];
      const s = evalCand(simulate(mv, tn), mv, tn, false);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    }
    out.move = bm; out.turn = bt; m.lastMv = bm; m.lastTn = bt;
```
Hysteresis check `m.lastMv === mv` with floats 0.55 exact — fine.

Is the base always safe when there's no threat? Yes: base gets +1.5, others differ only by progress/hysteresis → base wins.

Wall corner penalty: a candidate that drives into a wall gets -1.5×w per frame ≈ -1.5×1.3 = -2 for the first frame; vs the hit penalty 150×1.3. Good.

Then stuck:

```js
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt; else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) { m.unstick -= dt; if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; } }
```
`spd` computed before. Note: spd < 12 while turning in place w/ move... fine.

The dodge's wall corner check uses 14 — tank radius 18: OK.

Now also the reverse hysteresis in drive.

I think we're set. Also the say: at tick ≤ 1 → OPEN_LINE.

Write the notes (战术笔记) full text — updated with the new facts:
- Round 2: rank 12, 1.82 pts, survival 12.81 s; deaths at tick 1045/1194/596/240. kimi-k3-1-pro killed me twice (match 1, 2), gemini-neon (match 3), hy-4-flash (match 4).
- Round 1 (rank 5, 25.44, 5 kills, 30.47 s) → round 2 rewrite halved survival; the 2nd version's control flip-flop.
- Opponent notes from the old notes that are still about round 1 (qwen-4-max etc.) — the data changed: this round I dealt 56 to kimi-k3-1-pro and kimi-k3-2-flash each, 0 to helium/neon/hy-4-flash/deepseek/qwen. Damage taken: kimi-k3-1-pro 102, neon 86, hy-4-flash 58, helium 42.
- The winners: helium 3 wins, 9 pickups; neon 7 pickups; astra 1 win 3 pickups. 
- Next verification metrics.
- Ricochet mode notes: damage after bounce 18.9; bullets don't hurt the shooter; bricks absorb.

Keep notes concise. Avoid names of people — these are bots, fine.

Final answer format: concise 复盘, notes, speech, code. Write it in Chinese.

Let me assemble the final code text carefully, complete.

Also double check `intercept` function code reused.

Also the `byId` stickiness:

```js
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 120 && keep.score > best.score - 90) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }
```

Brick shot: 

```js
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 280 && (blockedBest.e.hp <= 28 || S.hp >= blockedBest.e.hp + 30)) {
      const rr = dur[blockedBest.res.r];
      if (rr && rr[blockedBest.res.c] === 1) { fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x); fireTol = 0.05; }
    }
```
Fine. The res point is the point where the bullet entered the brick; aiming there from my center: the muzzle direction passes... the brick face is hit. Good.

Write-up now. Also must keep the answer reasonably concise outside the code.

One more check of `followPath`'s direct check `clearLine(S.x,S.y,gx,gy,TR-4)`: for a pickup at a position, fine.

Potential issue: the anchor at a non-cell-center position with clearLine direct → go straight. Else Dijkstra to its cell, then the final approach: when in the same cell as the goal → return the goal. Old code had `if (c0===gc && r0===gr && clearLine(...)) return goal`. Keep.

Also I should double check the `nextCell` diagonal rule, same as the old code.

Dijkstra with early exit: need the start index `si = r0*COLS+c0`; break after done[si]=1.

Final: write answer.
I need to resume from where cut off: inside dijkstra, in the inner loop `for (let dc = -1; dc <= 1; dc++) {`. Continue the code exactly from there, to the end. No recap.

Continue:

```
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!pass(c, r)) continue;
          if (dc && dr && (!pass(bc + dc, br) || !pass(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
```
Then nextCell, followPath, want, drive, dodge, stuck, radio, return out; closing braces.

Note `num(m.anchorTick, -999)` — anchorTick could be 0 → typeof number finite → 0 OK.

Write rest carefully.

followPath:

```js
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, TR - 4)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      if (!clearLine(S.x, S.y, n2.c * TS + TS / 2, n2.r * TS + TS / 2, TR - 4)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return { x: cc * TS + TS / 2, y: rr * TS + TS / 2 };
  }
```
Diagonal cells: cell centers at diagonal offset; clearLine with margin 14 at 45° through a corner where both orthogonal neighbors are passable: the line passes through the corner point exactly; with the radius margin 14 it'd test offset points which would be inside the passable neighbors (since diagonal move requires both orthogonal passable). OK.

Then want etc. End the code block after the closing brace of think.

The code must be output as a continuation of the same fence — the fence was opened and not closed. I'll output the continuation raw and close with ```. But rendering: my previous message was cut; the continuation is raw code lines without an opening fence. That would render poorly but is the faithful continuation. Alternatively, restart the fence cleanly? The instruction says resume directly, break into smaller pieces. I think the best is to output the remaining code inside a new fence so it's well-formed... But then the user would have two blocks. Since the final deliverable must be a complete single code block, hmm. The harness probably concatenates outputs. Resuming mid-fence raw is the faithful approach: the concatenated output forms a valid block. I'll resume raw.

Keep it tight.

## 完整回复

1; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!pass(c, r)) continue;
          if (dc && dr && (!pass(bc + dc, br) || !pass(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!pass(c, r)) continue;
        if (dc && dr && (!pass(cc + dc, rr) || !pass(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, TR - 4)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      if (!clearLine(S.x, S.y, n2.c * TS + TS / 2, n2.r * TS + TS / 2, TR - 4)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return { x: cc * TS + TS / 2, y: rr * TS + TS / 2 };
  }

  // ---------- desired direction ----------
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 30 + rnd() * 40;
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  let aimed = false;
  if (exposed) {
    const toMe = Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x);
    if (Math.abs(na(toMe - (exposed.e.turretAngle || 0))) < 0.14) aimed = true;
  }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  if (pickup) {
    const g = followPath(pickup.x, pickup.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 2.4);
  } else {
    const g = followPath(m.anchor.x, m.anchor.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - (lowHp ? 400 : 290)) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : 1.0);
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation: point-blank enemies are the most dangerous
  for (const o of enemies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 110 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (110 - d) / 110 * 2.5);
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - 60 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - 60)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- base control (reverse has hysteresis so throttle stops flip-flopping) ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  const wl = hyp(wx, wy);
  let moveG = 0, turnG = 0;
  if (wl > 0.05) {
    const eF = na(Math.atan2(wy, wx) - ang);
    let rev = false;
    if (m.rev ? Math.abs(eF) > 1.7 : Math.abs(eF) > 2.3) rev = true;
    m.rev = rev;
    const e = rev ? na(eF - PI) : eF;
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, look = 26 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate throttle/steering options frame by frame against bullet tracks ----------
  if (tracks.length) {
    const ACC = 0.2;
    const simulate = (mv, tn) => {
      const P = new Float64Array(2 * (HZ + 1));
      let x = S.x, y = S.y, h = ang, cvx = S.vx || 0, cvy = S.vy || 0;
      for (let k = 1; k <= HZ; k++) {
        h += tn * CTR * dt;
        const t = tileAt(x, y);
        const cap = TSPD * (t === T_MUD ? MUDS : (t === T_BOOST ? BST : 1));
        cvx += (Math.cos(h) * cap * mv - cvx) * ACC;
        cvy += (Math.sin(h) * cap * mv - cvy) * ACC;
        const nx = x + cvx * dt, ny = y + cvy * dt;
        if (solidAt(nx, ny)) { cvx *= 0.2; cvy *= 0.2; } else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
    const evalCand = (P, mv, tn, base) => {
      let s = base ? 1.5 : 0;
      if (m.lastMv === mv && m.lastTn === tn) s += 0.6;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (solidAt(x + 14, y) || solidAt(x - 14, y) || solidAt(x, y + 14) || solidAt(x, y - 14)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - 22) s -= 20 * w;
        for (let ti = 0; ti < tracks.length; ti++) {
          const p = tracks[ti].p, j = 2 * k;
          if (p[j] !== p[j]) continue;
          const d = hyp(x - p[j], y - p[j + 1]);
          if (d < HITR) s -= (150 + (HITR - d) * 6) * w * tracks[ti].dmg;
          else if (d < 60) s -= (60 - d) * 0.06 * w * tracks[ti].dmg;
        }
      }
      return s;
    };
    let bestS = evalCand(simulate(moveG, turnG), moveG, turnG, true);
    let bm = moveG, bt = turnG;
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) {
      const mv = i < 5 ? 1 : -1, tn = TNS[i % 5];
      const s = evalCand(simulate(mv, tn), mv, tn, false);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    }
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = OPEN_LINE; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```