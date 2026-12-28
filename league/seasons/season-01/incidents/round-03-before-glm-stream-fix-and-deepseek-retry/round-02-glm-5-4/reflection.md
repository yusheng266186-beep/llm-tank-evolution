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
