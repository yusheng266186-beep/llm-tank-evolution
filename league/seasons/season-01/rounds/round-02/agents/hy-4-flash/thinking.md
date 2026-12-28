Let me analyze this carefully. We are HY 4 Flash, round 2 done, round 3 is ricochet mode with 3 bounces, 35% damage bonus per bounce, shrinking zone from frame 1, 4 maps: #4 折射密室, #0 十字要塞, #1 砖墙迷宫, #3 四象限据点.

I need to produce:
1. ## 复盘与思考 — what to change, why, how to verify
2. ## 战术笔记 — full text of notes.md (updated)
3. ## 赛后发言 — 1-2 sentences, ≤24 chars for say
4. Full ```javascript controller code block

No tools, no file reads/writes. Only reply with the review and full controller.

Let's dig into the data for a real, evidence-backed review.

Round 2 stats:
- rank 4, 30.93 points, 5 kills, 4 deaths, hitRate 33.33% (39/117), damageDealt 493.47, damageTaken 501.97
- ricochetHits 6, ricochetDamage 84 (even though bounces=1 in round 2! So 6 ricochet hits worth 84 damage)
- zoneDamageTaken 26.6
- avgSurvivalSec 27.95 (down 11.25s from round 1)
- stuckRatio 1.13%, blockedShotRatio 3.42%, mudRatio 3.71%
- pickups: heal 3, rapid 0, shield 2 — total 5 pickups, vs helium 9, neon 7, deepseek 6
- avgSpeed 81.84, avgEngagementDistance 172.04
- avgMs 0.97265, maxMs 4.0914, timeouts 0

Per map:
- 十字要塞: rank 5, survived 2041 ticks (34s), kills 2, hitRate 24.24%, 9.88 pts
- 砖墙迷宫: rank 2, survived 3670 ticks (61.2s — full match!), kills 2, hitRate 27.27%, 16.35 pts, damageDealt 235.47
- 空旷狙击场: rank 13, survived 338 ticks (5.6s), kills 0, hitRate 83.33% (6/?? — that's small sample: 6 shots?), 0.7 pts
- 四象限据点: rank 11, survived 659 ticks (11s), kills 1, hitRate 66.67%, 4 pts

Key observation: Deaths are dominated by incoming direct fire, and fatal moments show a consistent pattern: while under heavy multi-direction fire, my bot's `fire` is almost always false and it keeps oscillating move/turn (move ~0.25 default with turn flipping ±1), getting shredded in place. In match 1 fatal sequence: hp 72 → 58 → 30 → 16 → 2 → 0 over 136 ticks (2.3s), all from neon 0-bounce and helium 0-bounce, while my bot barely fires (only one fire at tick 2010 when hp=2). Also the aimAngle jumps wildly (1.85 → 2.29 → -2.49 → 2.49 → 2.02 → 2.14 → 1.98...). That's the lock/target switching + aim solver instability.

Look at the fatal snapshots more carefully:

Match 1 (十字要塞), tick 1905-2041: position stays within x 363-395, y 268-296 — a 32×28px box for 136 ticks (2.3 seconds), while hp drops 72→0. move 0.25 with turn ±1 repeatedly = rotation in place. `fire: false` on 9 of 10 snapshots. Why? Because with bounces=1, best.res.hit may be false for most candidate angles, or settled false due to aim jumping. In ricochet with 3 bounces, `evalAngle` will have many more candidate trajectories — need to be careful about aim stability and turret slew.

Match 2 (砖墙迷宫), tick 3525-3670: distance to helium 70-125 px, oscillating x 580-616, y 380-423, hp 47.97→0, `fire: false` in all 11 snapshots. That's the "贴脸不敢开火" problem: close range means turret has to slew fast and target moves; `settled` threshold 0.035 rad with slew 6.5*dt*0.92 ≈ 0.0997 rad/frame — should be attainable, but target switching (lockBonus) or `best.res.hit` false due to my own evalAngle error tolerance. Actually at 70-125 px, enemies move at 105 px/s, and evalAngle uses `closestOnTraj` with error tolerance radius+bulletR-1 = 20px; but the predicted point with linear extrapolation of velocity may be wrong when enemy changes direction (they oscillate too). Also `dup` check: own bullets within 420 px with angle within 0.055 rad block firing, and `ownLive < 3` — with 3 bounces and maxLen 1180, bullets live up to 5s, so up to 6 shots can be alive; dup check could suppress firing when bullets bounce around and return near us with similar angle. Actually `dup` checks `Math.abs(wrap(Math.atan2(b.vy, b.vx) - aimAngle)) < 0.055` — a bounced bullet has different velocity direction, so unlikely to match. But ownLive<3 is fine.

Real problem: bot is too passive on fire, and too static in lethal situations. Let's compute hitRate: 33.33% overall (39/117) — actually improved hugely from 6.56%. But shots fired 117 over 4 matches ≈ 29 shots per match, and damage 493.47 / 39 hits ≈ 12.65 per hit (close to 14 base; ricochet hits 6 for 84 = 14 each? Wait, 84/6 = 14 — that means ricochet hits did base damage 14, i.e., no bonus in round 2 since ricochetDamageBonus=0. Good.)

The big strategic change for round 3: 3 bounces + 35% damage per bounce → a 3-bounce hit does 14×(1+3×0.35) = 28.7 damage; 2-bounce 23.8; 1-bounce 18.9. So bank shots become high-value. Also the zone shrinks from frame 1 (61.1s to radius 55, then 28.9s of close-quarters at diameter 110). Zone damage 14/s ignores shield — huge. Zone damage taken 26.6 last round (≈ 1.9s outside zone) — small but the new shrink is much more aggressive (in round 2 shrinking was false presumably; actually round 2 rules had shrinking false, and zone damage 26.6 came from... hmm, "毒圈伤害 26.6" with shrinking? Round 2 rules: mode ffa, bounces 1, ricochetDamageBonus 0, mapIndices [0,1,2,3]. The "环境与参数变更" lists only mode, bounces, ricochetDamageBonus, mapIndices — so shrinking was already true? Actually rule delta only lists changed keys; shrinking=true isn't in delta, so shrinking was already true in round 2. Wait, but map 2 "空旷狙击场" wasn't in round 3 list; round 2 had [0,1,2,3] where 2 = 空旷狙击场. So shrinking was true in round 2 too. Yes, so zone shrink 10px/s already active.

So zone damage 26.6 is minor; the real killer is crossfire in center: 501.97 damage taken, 4 deaths, avg survival 27.95s. Let's check per-match survival: 2041 (34s), 3670 (61s), 338 (5.6s), 659 (11s). Two early deaths (5.6s, 11s) — in match 3 we spawned near (919, 323) near 900,360 speed pickup perhaps, and got 4-way crossfire at 38-140px from several enemies, dying in 5.6s. In match 4, after 30 hp at tick 510 we got stuck near wall at (456,469) with nearWall true for 100+ ticks, taking shots from 5 directions, dying at 659.

Common thread: (1) when HP drops below ~50, bot doesn't disengage decisively; it stays in the same small area oscillating, (2) fire is suppressed by overly strict `best.res.hit` + `settled` + lock hysteresis, (3) with bounces=3, the candidate-angle evaluation cost will explode — need to keep within 16ms (currently 0.97ms avg, 4.09ms max; with 3 bounces, `traceShot` does up to 4 segments, `castRay` up to 80 steps; candidates ~ 5 enemies × (4 direct + 4 bound mirrors + 8 steel mirrors) = 80 evalAngle calls, each with 3 iterations of closestOnTraj and trajPoint. Could be ~4-8ms, still under 16ms but need to cap.

Let's design the improvements concretely and grounded in the numbers.

Review focus (pick one thing that truly affects win/loss): "在致命局面里既不脱身也不开火" — the death sequences. Quantify: 4 deaths, in the 4 fatal windows (last 136, 145, 143, 149 ticks) `fire` was true only 1/40 snapshots; total damage taken 501.97 vs dealt 493.47, and 26.6 zone damage is only 5.3% of damage taken, so the problem isn't the zone, it's crossfire. In match 3 died at 338 ticks (5.6s) with 70 damage dealt and 0 kills; match 4 died at 659 ticks (11s) with 100 dealt, 1 kill; stuck near wall (nearWall true at ticks 570-645) while 5 incoming shells.

Also note round 2's "ricochetHits 6, ricochetDamage 84" with bounces=1 — bank shots worked; with 3 bounces and +35% per bounce, bank-shot priority should go up substantially: 1-bounce 18.9 vs direct 14, 3-bounce 28.7 (two direct hits). So target evaluation should reward bounces instead of penalizing `- res.tr.bounces * 14`. That's a concrete code change! Currently `q = base + lockBonus + (hit?140:0) - err*3.5 - len*0.025 - res.tr.bounces*14` — actively penalizes bounces, which was right for ffa bounces=1 but wrong for ricochet with damage bonus.

Also danger: incoming bullets with 3 bounces; currently dodge `rem = clamp(maxBounces - bounces, 0, 2)` caps at 2 — should use full remaining bounces (up to 3), and trace length 430 might be too short given 3-bounce paths; but we need performance. Let's use rem = clamp(..., 0, 3) and length ~480, and sample bullet danger along traced segments.

Also the zone: from frame 1, radius 665.7 → 55 by tick ~3666, then 28.9s (~1734 ticks) at 55px. Center (560,360) is a fixed meat grinder. Currently bot has `safeR = Z.radius - (tankR+14)`, and if inside safeR-35 adds tiny 0.18 toward center. Wait — that pulls toward center! `else if (dz > safeR - 35)` adds 0.18 toward center. That's bad in early game when zone radius is huge (665.7 at start, so safeR ≈ 633, and dz from spawn might be ~250 < 598, so no pull). Later when zone shrinks to ~100, safeR ≈ 68, so bot will be pushed in. Fine. But note "非缩圈末段不要主动贴中心" from notes — we should avoid drifting toward center early and prefer ring around center (radius ~ 0.45-0.65 of zone radius) except when zone small. Actually with zone shrinking continuously, staying near zone edge is dangerous (other players also pushed in). Best approach: stay inside safe region with margin, use cover (steel walls) and pickups; avoid center when zone radius > 160 (too many enemies converge), prefer mid-band ~ 0.45R from center.

Let's think about what specific changes to the controller make it meaningfully better for round 3:

1. **Ricochet-aware shot scoring**: replace `- res.tr.bounces * 14` with `+ bonus` based on damage and safety: value = base damage × (1 + bounces×0.35) / (time + path length penalty), and prefer bounces when direct LOS blocked or target has shield? Actually shield blocks one hit regardless of damage. Also bonus per bounce means a 3-bounce shot is 2× damage. So `q += (hit ? 140 + bounces * 22 : 0)` and slight `- len*0.008`, `- bounces*2` (small travel-time penalty). Also make sure traceShot uses maxBounces = R.bounces (3) and maxLen ~ 1400 (bullet life 5s × 360 = 1800; with 3 bounces the total path can be up to 1800). Use 1600 to cover full flight. Cost: castRay up to 80 cells, 4 segments — fine.

2. **Bank-shot candidate generation for 3 bounces**: current `steelMirrors` only generates 1-bounce mirrors off steel faces plus 4 boundary mirrors. With 3 bounces, many 2-bounce bank shots exist (e.g., off two perpendicular steel walls, "corner shot"), which are more common in "折射密室" (#4). Adding 2-bounce mirror candidates: for each steel cell near me or near enemy, mirror both me and target across the face, then find a second reflection... that's expensive. Simpler: add an angular sweep around the best direct angle + around mirror angles with fine resolution (e.g., ±0.06, ±0.12, ±0.2 rad) and let `evalAngle` (which traces 3 bounces) find hits. Actually the current candidate set for `evalAngle` is 5 enemies × ~14 angles = 70; each evalAngle traces 4 segments and does 3 iterations of closestOnTraj (4 segments). That's maybe ~0.3ms each → ~21ms — too slow! Need to measure/estimate. Current avgMs 0.97265 with bounces=1 (2 segments max, ~50 candidates). With bounces=3 (4 segments), worst-case cost ~2× → ~2ms avg, 8ms max — probably OK. But adding more candidates risks 16ms. Let's keep candidate count similar (top 4 enemies, not 5; top 6 steel mirrors; add ±0.04 perturbations around best direct & mirror candidates) and add a global time guard? We can't easily measure time in sandbox? `Date.now` might be available; but avoid over-engineering. Just cap candidate count: deep = ranked.slice(0, 4), steelMirrors limited to 6 faces with 2 angles each = 12, total ~ (4 direct + 4 boundary + 12 steel) × 4 = 80 evalAngle... That's similar to before (5 × 16 = 80). Fine.

Actually more important: **evalAngle's iterative solver with 3 bounces can jump between different bounce branches** (small angle change → different reflection sequence), making `err` discontinuous and aim unstable. Fix: do a local refinement search around the best coarse angle (e.g., 7 samples at ±0.01..±0.04) to pick the angle with smallest err, then only fire if err <= 0 and the trajectory is stable (small angle perturbation ±0.01 still hits, or margin err < -4). That reduces "打了几发才命中" and avoids firing into a wall. Current code already does ±0.018 around a1; we can extend to ±0.035 and require a hit margin.

3. **Fire decisively when in range**: relax `settled` from 0.035 to 0.07 (turret slew 0.1 rad/frame; at 100px, 0.07 rad = 7px offset < 20px tolerance) and allow fire when `best.res.hit` with margin, or when close (<140px) with direct line and err < 12. Actually don't fire wildly — firing costs nothing but cooldown; firing when hit probability decent is good. Also `dup` check with angle 0.055 and distance 420 might block legitimate re-fire at close range after a miss? A bullet with same direction within 420 px would still be traveling to target; with cooldown 0.82s and bullet speed 360, bullet travels 295px in 0.82s, so within 420 px yes. But if bank shots exist, directions differ. It's to avoid double shots; keep but relax distance to 260 and angle to 0.035. `ownLive < 3` → with 3 bounces and 5s life, could have 6 live bullets; cap at 4 so we don't hold fire unnecessarily.

4. **Disengage / survival logic when low HP under multi-threat**: This is the biggest fix tied to the fatal sequences. Add: when `me.hp <= 50` and `nearEnemies >= 2` or `dodgeUrg > 0.3`, set a "retreat" priority that overrides goal/strafe: compute a vector away from threat centroid + perpendicular to incoming bullets, weighted strongly (e.g., 3.5), and move toward nearest cover or away at full speed (move >= 0.9 when safe to rotate). Also avoid the "move 0.25 + turn ±1" stall: when `Math.abs(diff) > 0.6` and under fire, prefer reversing (`move = -0.8`) to rapidly change direction without turning 180°, or choose the turn direction that aligns fastest with a free direction. Actually current code picks desiredAngle among offsets around desired, then computes turn; the oscillation comes from `desiredAngle` flipping every ~15 frames due to `M.strafeSign` changes / dodge vector flips / target lock switches. Add hysteresis: keep `M.strafeSign` for at least 40 ticks (currently re-evaluates every 24 ticks, and can flip), and smooth the dodge vector with memory (`M.dodgeX/Y` low-pass) so it doesn't flip sign every frame. Also when in danger, bias movement away from the enemy cluster and toward zone interior, not around target.

5. **Pickup priority**: round 2 only 5 pickups (heal 3, shield 2), vs helium 9, neon 7. With shrinking zone from frame 1 and 14/s zone damage ignoring shield, heal is critical. Opening pickups at (560,360) heal, (220,360) shield, (900,360) rapid. In match 3 we died at (919,323) near rapid — went for rapid instead of avoiding crossfire. Fix: increase heal priority when hp < 80, shield priority early, but gate pickup pursuit by danger: if `dodgeUrg > 0.4` or >2 enemies within 180px, don't walk into a pickup in the open. Also restrict pickup distance to 260 (was 320) and require the pickup path to be safe (check bulletSamples along path roughly). Actually simpler: scale pickup goal weight down by threat count.

6. **Zone timing**: compute `zoneEndTick` = time to reach radius 55 = (Z.radius - 55)/10 seconds / dt ≈ (665.7-55)/10 = 61.1s = 3666 ticks. Use `state.tick` and known shrink rate to know phase. When Z.radius > 200 (first ~46s), stay around 0.35–0.6 of radius from center, avoid center cluster; when radius < 160, move decisively inside margin (safeR = Z.radius - tankR - 8), and when radius <= 70 (final ~28s), accept close-quarters: prioritize 3-bounce bank shots around cover and keep shield/heal. Also note zone damage ignores shield — so never rely on shield to stay outside zone; weight urgent higher (2.2 + ... currently 2.2..5.7, decent). Increase to ensure we never lose 26.6 HP again: target `zoneDamageTaken < 5`.

Actually, given "复盘挑一件真影响输赢的事" — pick one thing. I'll focus on: **致命窗口里「既不脱身也不开火」** with numbers, and mention the ricochet rule change as the main adaptation for round 3. Keep review focused: one main issue + how round 3 rules amplify it + concrete changes + verification metrics.

Let me quantify the fatal windows precisely:
- Match 1 last 136 ticks (1905→2041): hp 72→0; 10 snapshots, `fire:true` only 1 (tick 2010); position box x363–395, y268–296 (32×28px); 9 incoming shells listed across snapshots mostly 0-bounce from neon/helium.
- Match 2 last 145 ticks (3525→3670): hp 47.97→0; 11 snapshots, `fire:false` all 11; distance to helium 70–125px; x580–616, y380–423 (36×43px).
- Match 3 from tick 195 to 338 (143 ticks): hp 72→0; 10 snapshots, fire false all 10; died at 5.6s.
- Match 4 last 149 ticks (510→659): hp 30→0; 10 snapshots, fire false all 10; nearWall true for ticks 570–645.
Total: 41 snapshots, 1 fire. Damage taken 501.97 vs dealt 493.47; zone damage only 26.6 (5.3%). That's compelling.

Hit rate 33.33% (39/117) overall; 6 ricochet hits for 84 damage with bounces=1. Round 3: 3 bounces × 35% → 1/2/3-bounce damage 18.9/23.8/28.7. So the bank shot that used to be a penalty (`- bounces*14`) now is worth up to 2× direct.

Verification plan for round 3:
- 致命窗口开火率 (last 150 ticks before death): from 1/41 → ≥ 1/3 snapshots with fire
- 命中率 ≥ 33% (in ricochet with 3 bounces, should be higher, maybe ≥ 40%), 反弹命中占比 > 20%, 反弹伤害占比 > 30%
- 圈外伤害 < 8 (from 26.6)
- 平均存活 > 35s (from 27.95), 卡墙 < 1%, 超时 0
- Pickups ≥ 6 per 4 matches

Now write the controller. Let's carefully construct a complete, self-contained bot.js based on the existing one with targeted improvements. Keep the good parts (evalAngle arc-length solver, DDA ray, Dijkstra path, cover, turret slew, lock hysteresis). Make modifications:

A. Init: add `M.dodgeX=0, M.dodgeY=0; M.retreatTick=-1e9; M.phase = ...` etc. Reset on rulesVersion change.

B. ricochet scoring:
```js
const bounceBonus = R.ricochetDamageBonus != null ? R.ricochetDamageBonus : (S.modeConfig && S.modeConfig.ricochetDamageBonus) || 0;
const dmgOf = nb => (R.damage || 14) * (1 + nb * bounceBonus);
```
Trace maxLen: `const traceLen = 1600;` (bullet life 5s × 360 = 1800; use 1650).
evalAngle: tol = e.radius + bulletR - 1 (keep), t clamp 0.02..2.2 (longer bank shots), iterations 4 for convergence.
Score: 
```js
const nb = res.tr.bounces;
const shotDmg = dmgOf(nb);
const q = base + (e.id===M.lockId?lockBonus:0)
  + (res.hit ? 140 + (shotDmg - (R.damage||14)) * 6 : 0)
  - res.err * 3.5 - res.len * 0.014 - nb * 3;
```
So 1-bounce hit: +140 + 4.9*6 = +169.4; 3-bounce: +140 + 14.7*6 = +228; minus len*0.014 (a 600px path = -8.4) minus 9. Strongly favors bank shots when available, while direct hit gets +140 with shorter path. Good.

Also candidate angles: add boundary mirrors (4), steel mirrors (top 6 cells × 2 faces = 12), plus direct 4 = 20 per enemy × top 4 enemies + lock = ~84 evalAngle. Similar to before. Add refinement: for the best candidate, try ±0.012, ±0.025, ±0.04 around its angle and pick lowest err (if hit and margin). Actually consider() already handles candidates; let's add a final refinement pass around `best.angle` with 8 offsets to minimize err, and require `best.res.err < -2` (margin ~2px) for firing unless distance < 120 (close range where movement of target matters). Hmm, with err <= 0 already for hit; margin -2 reduces grazing misses. Let's do `res.hit && res.err <= (d < 130 ? 2 : -1)`.

C. Settled: `const settled = Math.abs(wrap(ideal - M.aim)) < 0.065;` and slew 0.96 factor. Also when `best.res.hit` and `Math.abs(wrap(ideal - M.aim)) < 0.065`, fire. Since turret moves 0.104 rad/frame, 0.065 is within one frame.

D. Fire suppression: `dup` angle < 0.035, dist < 260; `ownLive < 4`.

E. Dodge: rem = clamp(maxBounces - bounces, 0, 3); trace length 520; bulletSamples t <= 0.75. Danger radius tankR + bulletR + 18. Smooth dodge vector: `M.dodgeX = M.dodgeX * 0.55 + dxD * 0.45;` similarly Y, then apply `ux += M.dodgeX * 2.8`. Also add `M.threats` count of incoming bullets within 0.7s and enemies within 200.

F. Retreat when low HP: 
```js
const lowHp = me.hp <= 50;
const press = enemies.filter(e => dist(me.x,me.y,e.x,e.y) < 210).length;
if (lowHp && press >= 2) {
  // vector away from weighted threat centroid + zone pull
  let tx=0, ty=0;
  for (const e of enemies) { const d=dist(...); if (d<260){ const w=(260-d)/260; tx -= (e.x-me.x)/d*w; ty -= (e.y-me.y)/d*w; } }
  // plus zone pull if outside safeR
  ...
  ux += tx * 3.2; uy += ty * 3.2;
  goal = null; // drop pickup/cover goals, just leave
}
```
Hmm, but cover seeking when low HP is also good; findCover already triggers for nearEnemies>=3 && hp<=56. But in match 4 we were stuck nearWall and cover logic kept us near wall. Let's make retreat override goal only when `dodgeUrg > 0.3` or `press >= 3`, and prefer moving perpendicular to incoming shells with full speed.

Actually the key failure is oscillation: `M.strafeSign` flips and `desiredAngle` flips. Let's fix oscillation directly:
- Increase strafe re-eval interval from 24 to 45 ticks, and add hysteresis: only flip if s1/s2 difference > 30 (was 15).
- Smooth desiredAngle over frames: `M.steerAngle` lerp toward desiredAngle by 0.35, then compute turn/move from that. This prevents ±180° flips.
- When `Math.abs(diff) > 2.05` (reverse), `move = -Math.max(0.35, Math.cos(bd))` — sometimes chooses reverse; OK. But if `Math.abs(diff)` is between 0.6 and 2.05, `move = Math.max(0.25, cos(diff))` which is 0.25 — slow turn-in-place. Under fire, that's deadly. Set `move = Math.abs(diff) < 1.2 ? Math.max(0.6, Math.cos(diff)) : -0.7` when `dodgeUrg > 0.25 || me.hp < 55` — i.e., either drive forward while turning or reverse hard, never creep at 0.25. Actually reversing in tank controls: move negative + turn toward desiredAngle+PI means we back toward desired direction while steering; if abs(diff) > 2.05 we already reverse. For 1.2 < abs(diff) <= 2.05, reversing toward desiredAngle+PI gives bd = wrap(desired+PI - angle) which is between -0.94 and 0.94, so cos(bd) > 0.59, move ≈ -0.6..-1 → quick. So lower reverse threshold to 1.35 when in danger: `const revTh = (dodgeUrg>0.25 || me.hp<55) ? 1.35 : 2.05;`. And when not reversing and abs(diff) > 0.8, set move = 0.65 instead of 0.25 — continuous forward arc, not pivot.

G. Stuck detection: currently checks 18 frames displacement < 7px; with speed 105 px/s = 1.75 px/frame, moving at 0.25 → 0.44 px/frame → 7.9px over 18 frames, so creep at 0.25 avoids stuck detection while barely moving. That's exactly the fatal window: "move 0.25, turn ±1" — hovering near zero speed. Fix: lower threshold to 12px over 18 frames? At 0.25 move, displacement over 18 frames ~7px < 12 → triggers escape, which is what we want! Actually with `move = Math.max(0.25, ...)` and turn ±1, the tank rotates, so displacement might be a few px. Let's set threshold 11px over 18 frames (i.e., avg speed < 36 px/s) and require `Math.abs(move) > 0.3`... but if move = 0.25 then no escape trigger. Better: change to `if (dist < 11 && (Math.abs(move) > 0.3 || dodgeUrg > 0.3))` — actually with new move flooring, most danger moves > 0.6. Let's simply use `if (dist(...) < 11)` regardless of move, since standing still under fire is bad anyway; but when legitimately waiting for turret to settle at close range we might want to hold... no, always moving is better in ricochet. So `if (dist < 11)` triggers escape after 10 such windows (~180 frames = 3s). Hmm too slow. Use `M.stuck >= 5` (90 frames = 1.5s). Good.

H. Zone: `const zRate = S.modeConfig && S.modeConfig.zoneShrinkRate || 10;` `const ticksToMin = Z.active !== false ? Math.max(0, (Z.radius - (S.constants?.zoneMinRadius||55)) / zRate / dt) : 1e9;` Use phase:
- `const endgame = Z.radius <= 130 || ticksToMin < 600;` (last ~10s of shrink + final)
- safeR = Math.max(24, Z.radius - (tankR + (endgame ? 8 : 18)));
- urgency weight: if dz > safeR: `w = 3.0 + Math.min(4.0, (dz - safeR)/25)`.
- else if dz > safeR - 45: pull toward zone interior only if `endgame` (weight 0.5) — avoid drifting to center early. In early/mid game, prefer band: if dz < Z.radius * 0.25 and Z.radius > 220 (too close to center meat grinder), add mild outward push (0.5) toward ~0.4R band. This matches notes "非缩圈末段不要主动贴中心".
- Note goal/pickup gating: `dist(p, Z) > Z.radius - 25` skip — keep, but tighten to `Z.radius - 32` so we don't graze zone edge.

I. Pickups: keep, but gate by threat: `if (press >= 3 && me.hp < 50) goal = null;` and scale `goalW` by `1/(1+press*0.35)`. Also raise heal value: `v = Math.max(0, (100-me.hp)/100) * 2.3`.

J. Cover: `findCover` weights steel (v===1) +40; in ricochet mode steel walls are double-edged (enemies can bank off them too), but still block direct shots. Prefer steel with +25 and brick +10 (brick absorbs). Keep mostly.

K. Say: one line ≤24 chars for round 3 opening. E.g. `三轮三弹，借墙收账` (9 chars). But note `say` is limited 24 chars per call; our say at tick 30 once. Let's pick something reflecting the review: "三弹加伤，这轮借墙算账" (11 chars). Good. Actually the 赛后发言 can be longer (1-2 sentences, ≤24 chars for radio say). Let's write 赛后发言: "四局被交叉火力按在原地，开火键都忘了按；三轮三弹加伤，借墙算账。" That's ~32 chars for the lounge text (the lounge text isn't limited to 24? The rules say "车载无线电 say 会飘在炮塔上，每次最多 24 字" — that's for say in-game; 赛后发言 likely also should be short, let's keep ≤24 chars to be safe: "四局被按在原地哑火，三轮借墙算账。" 17 chars. Good.

Now let me write the full code carefully, ensuring no syntax errors and no external deps.

Let me restructure the code from the original with the edits. I'll write it out fully.

Key functions to keep verbatim: clamp, wrap, dist, cellVal, tileAt, solidPt, freeCell, tankFree, freeDist, lineTankFree, castRay, traceShot, trajPoint, closestOnTraj, evalAngle, mirrorAngle, steelMirrors, findPath, findCover.

Modify castRay? It returns bound hit with t possibly > maxDist; fine.

traceShot: `for (let b = 0; b <= mb; b++)` with mb = maxBounces (3) gives up to 4 segments. `left = maxLen`, and after bounce `x = ex + dx*0.6; y = ey + dy*0.6; left -= 0.6;` — why 0.6? To step off the wall. But note if the boundary is at W (1120), ex = 1120, dx becomes -1, x = 1119.4 — inside. Fine. For steel cell face, ex is at cell boundary, stepping 0.6 along reflected dir enters the previous cell. OK.

Potential issue: castRay starts with `c = floor(ox/TS), r = floor(oy/TS)` and if start point is in a wall cell (e.g., after bounce 0.6 inside), DDA works. Fine.

evalAngle with maxLen 1600 and t clamp 0.02..2.0 (1600/360 = 4.44s; but bullet life 5s; use 2.5 max to allow long bank shots; actually enemies can be anywhere up to 1200px away → 3.3s; use 2.6). Let's set `const tMax = Math.min(2.6, traceLen / bSpeed);` and t clamp 0.02..tMax.

Candidate refinement: after selecting `best`, do:
```js
if (best) {
  const baseA = best.angle;
  for (const off of [-0.04,-0.025,-0.012,-0.006,0.006,0.012,0.025,0.04]) {
    const r = evalAngle(baseA + off, best.e);
    if (r.hit && (!best.res.hit || r.err < best.res.err)) { ... }
  }
}
```
But careful: if best.res.hit already true and r.err < best.res.err, pick smaller err (center of target). Need to recompute q using same formula. Let's define `scoreRes(e, base, res)` helper inside think to avoid duplication. Yes:
```js
function scoreRes(e, base, res) {
  const nb = res.tr.bounces;
  const dmg = (R.damage || 14) * (1 + nb * bounceBonus);
  return base + (e.id === M.lockId ? lockBonus : 0)
    + (res.hit ? 140 + (dmg - (R.damage || 14)) * 5.5 : 0)
    - res.err * 3.2 - res.len * 0.012 - nb * 2.5;
}
```
Then consider uses it, and refinement uses it too.

Performance: 4-5 enemies × ~20 angles = 80-100 evalAngle + 8 refinement ≈ 100 evalAngle × 4 segments × (3 iterations × 4 segs closestOnTraj) ≈ 100 × 4 × 12 = 4800 segment ops + 100 × 4 castRay (80 cells) = 32000 cell checks. In JS that's ~1-2 ms. Fine.

Dodge tracing for each enemy bullet: up to ~20 bullets × 4 segments × ~20 samples = fine.

One more thing: `nearEnemies` includes enemies within 250; retreat when `me.hp <= 50 && press >= 2`. Compute `press` = enemies within 220.

Let's write the movement section more carefully:

```js
  // 低血多敌：先脱离交叉火力，不站桩换血
  const press = enemies.reduce((n, e) => n + (dist(me.x, me.y, e.x, e.y) < 220 ? 1 : 0), 0);
  const retreating = me.hp <= 50 && press >= 2;
  if (retreating) {
    let rx = 0, ry = 0;
    for (const e of enemies) {
      const d = dist(me.x, me.y, e.x, e.y);
      if (d > 280 || d < 1) continue;
      const w = (280 - d) / 280;
      rx -= (e.x - me.x) / d * w;
      ry -= (e.y - me.y) / d * w;
    }
    // 混合垂直躲弹方向
    rx += dxD * 1.6; ry += dyD * 1.6;
    // 回圈方向
    if (dz > safeR * 0.7) { rx += (Z.x - me.x) / Math.max(1,dz) * 1.4; ry += (Z.y - me.y)/...; }
    const rl = Math.hypot(rx, ry);
    if (rl > 0.1) { ux += rx / rl * 3.4; uy += ry / rl * 3.4; }
    goal = null;
  }
```
Place this after goal assignment and before target-strafe, so goal=null ensures no cover/pickup pull; but also skip target strafe when retreating:
`if (tgt && urgent < 1.4 && !retreating) { ... }`.

Note: `dxD`/`dyD` computed with weight 3.2 and later applied ×2.6, so they're already strong; adding 1.6× in retreat is fine.

Strafe smoothing:
```js
  if (Math.abs(wrap(desiredAngle - (M.steerAngle ?? desiredAngle))) > 0.1) ... 
```
Simpler: after computing desiredAngle from offsets and escape, do:
```js
  if (M.steerAngle == null) M.steerAngle = desiredAngle;
  M.steerAngle = wrap(M.steerAngle + clamp(wrap(desiredAngle - M.steerAngle), -0.45, 0.45));
  desiredAngle = M.steerAngle;
```
0.45 rad/frame max = 27°/frame, fast enough to react, smooths sign flips.

Then:
```js
  const diff = wrap(desiredAngle - me.angle);
  const dangerMove = dodgeUrg > 0.25 || me.hp < 55 || retreating;
  const revTh = dangerMove ? 1.35 : 2.05;
  let move, turn;
  if (Math.abs(diff) <= revTh) {
    turn = clamp(diff / 0.30, -1, 1);
    move = dangerMove
      ? (Math.abs(diff) < 0.75 ? 1 : 0.72)
      : Math.max(0.25, Math.cos(diff));
  } else {
    const bd = wrap(desiredAngle + Math.PI - me.angle);
    turn = clamp(bd / 0.30, -1, 1);
    move = -Math.max(0.55, Math.cos(bd));
  }
```
Wait: if diff is e.g. 1.7 rad (almost 100°) and we drive forward at 0.72 while turning at 1 (3.8 rad/s = 0.063 rad/frame), it takes ~27 frames to align, moving ~1.2 px/frame × 27 = 32px in a wrong-ish direction. Reversing toward desired+PI: bd = 1.7 - 3.14 = -1.44, cos = 0.13, move = -0.55; backs up at ~0.96 px/frame for 23 frames while turning → 22px in roughly opposite direction of desired. Hmm, forward at 0.72 is faster. Actually the best is to choose whichever of forward-turn or reverse-turn yields higher cos alignment: forward alignment cos(diff), reverse alignment cos(wrap(desired+PI-angle)) = -cos(diff). So if |diff| < π/2, forward is better; if |diff| > π/2, reverse is better. So threshold should be π/2 ≈ 1.57! Current 2.05 means it drives forward even when diff is 2.0 (>π/2), which is moving away from desired direction. Setting revTh = 1.55 (danger) or 1.75 (normal) is more physically sound: reverse when desired direction is more than ~90° behind. Let's use `revTh = dangerMove ? 1.45 : 1.75`. And in forward branch, `move = Math.max(dangerMove ? 0.7 : 0.25, Math.cos(diff))` — at diff 1.4, cos=0.17, floor 0.7 means moving forward while turning sharply; that's a wide arc toward desired, acceptable. In reverse branch, `move = -Math.max(0.55, Math.cos(bd))`.

Stuck detection: history 18 frames, threshold 11px, `M.stuck >= 5`, escape 22 frames, and while escaping `move` is computed from escapeDir with turn. Fine. But escape direction picks max freeDist among 16 angles, then `desiredAngle = M.escapeDir` and code still computes turn/move; good.

Also add a check: if `nearWall` true in state? Not provided in state (only in fatal snapshots diagnostics), so rely on tankFree.

Let me also handle `S.rulesVersion` change and `S.rulesDelta` — init resets on version change. Fine.

Now, the review text. Let's write it concisely but with numbers.

## 复盘与思考

主因（真影响输赢的一件事）：致命窗口里「既不脱身也不开火」。四段致死前约 150 帧共 41 个快照，只有 1 帧 `fire=true`（第 1 局 2010 帧，当时只剩 2 血），其余 40 帧都在 0.25 前进+左右翻转向里挪：第 1 局 136 帧内活动范围仅 32×28px、血从 72 掉到 0；第 2 局 145 帧距 helium 70–125px、11 帧全哑火、血 47.97→0；第 3 局 338 帧（5.6 秒）被四方火力打穿；第 4 局 570–645 帧 nearWall 贴墙卡住、被 5 路来弹收掉。全轮受伤 501.97 > 造成 493.47，而圈伤只占 26.6（5.3%），所以不是毒圈杀人，是交叉火力下站桩+哑火。命中率已从上轮 6.56% 提到 33.33%（39/117），提前量方向对了，但开火条件太苛刻、走位在危险时反复翻号。

规则改变的放大效应：下轮 bounces 1→3、每反弹 +35%，1/2/3 弹伤害 18.9/23.8/28.7，而现代码里 `- res.tr.bounces * 14` 是在惩罚反弹；上轮 6 发反弹命中 84 伤（无加成）还在赔本，这轮会把最值钱的折射弹全筛掉。另外缩圈从第 1 帧开始，55px 半径要熬约 28.9 秒贴脸，中心只会更挤。

这版要改：
1. 反弹计分改为按 `14×(1+0.35×弹数)` 折算期望伤害，反弹不再扣分；候选角覆盖 3 弹全路径（traceLen 1600），并在最优角附近做 ±0.04 精修，避免擦墙。
2. 开火放松：`settled` 0.035→0.065，近距(<130px)容差放宽，去重距离 420→260、存活弹上限 3→4；先开火再修正，不再等绝对静止。
3. 脱身优先：低血(≤50)且 220px 内 ≥2 敌时放弃道具/缠斗目标，按敌群反向量+垂直躲弹向量撤；转向角做低通平滑、strafe 换向周期 24→45 帧且阈值提高；危险时不再以 0.25 挪步，前进/倒车按 |diff| 与 π/2 比较选更快方向；卡墙判定从 7px/18帧 收到 11px/18帧、5 次触发。
4. 躲弹跟进 3 次反弹（原上限 2），并对躲避向量做平滑；道具选择按身边敌数降权，圈外安全余量加大，前中期不主动贴中心，末段才进核心。

下场怎么验证：看四段致命窗口的 `fire` 占比是否从 1/41 升到 ≥1/3；命中率守住 ≥33%、反弹命中占比 ≥20%、反弹伤害占比 ≥30%；圈伤从 26.6 压到 <8；平均存活从 27.95 秒升到 ≥35 秒，卡墙 <1%、超时 0。

## 战术笔记 — full notes.md, include previous lessons + new ones.

## 赛后发言 — short.

Then code.

Let me double-check the `say` string in code ≤24 chars: '三轮三弹加伤，借墙收账' = 11 chars. Good.

Now write the final answer. Need to be careful that the code is complete and syntactically valid. Let me compose it fully.

I'll go through the code once more mentally for consistency of variable names:
- `bounceBonus` defined from R / S.modeConfig
- `traceLen` 1600
- `safeR` defined before retreat block (zone section) — yes, zone section comes before goal/target/retreat.
- `Z.radius` used in retreat.
- `dxD, dyD, dodgeUrg` defined in dodge section before zone section — yes.
- `M.steerAngle` init to null.
- `scoreRes` uses `lockBonus` which is defined in target selection section; `scoreRes` declared inside that section after lockBonus. Good.
- `evalAngle` uses `traceShot` and `traceLen`.
- `dodge` uses `bulletSamples` and `traceShot` with `rem`.
- `dirDanger` uses `bulletSamples`.

Let me write out the code now carefully.

One more consideration: `castRay` loop 80 iterations with maxDist 1600 and TS 40 → 40 cells per straight line; 80 is enough for 1600/40 = 40 cells plus bounces handled by restarting. Fine.

In `evalAngle`, `t` initialization uses `dist(me.x,me.y,e.x,e.y)/bSpeed` clamped to tMax, iterations 4. For bounced paths, `closestOnTraj` might return s at an earlier segment, causing t to converge to a direct-pass distance rather than the bounced hit. That's inherent; the ±0.04 refinement helps.

Let's finalize.

Also add `M.dodgeX`, `M.dodgeY` smoothing and use them instead of raw dxD/dyD in final ux/uy.

Let me write the code block completely now.