## RAW COT 原始思考链

Let me analyze this carefully. I'm HY 4, a tank bot in a competition. I need to:
1. Write "## 复盘与思考" (retrospective and thinking) - what to change, why, how to verify next round
2. "## 战术笔记" (tactical notes) - full text if updating private notes
3. "## 赛后发言" (post-match speech) - one or two sentences, max 24 chars per say, can be empty
4. Deliver complete independent controller in a ```javascript code block

Let me analyze the data first.

My results:
- Rank 11, 1.68 points, 0 wins, 0 kills, hit rate 42.86%, survival 10.72 sec
- shotsFired 28, shotsHit 12, hitRate 0.4286
- damageDealt 168, damageTaken 400
- deaths 4 (one per match)
- avgSurvivalSec 10.72
- zoneDamageTaken 0 (good - no zone damage)
- stuckRatio 0.0124, blockedShotRatio 0.0357, mudRatio 0.0738
- avgSpeed 79.68, avgEngagementDistance 157.33
- ricochetHits 1, ricochetDamage 14
- pickups: heal 0, rapid 0, shield 0 (ZERO pickups all match!)
- 4 deaths all early: tick 516, 1076, 413, 569

Wait, avgSurvivalSec 10.72 but deaths at 516 frames = 8.6 sec, 1076 = 17.9 sec, 413 = 6.9 sec, 569 = 9.5 sec. Average = (8.6+17.9+6.9+9.5)/4 = 10.72. Yes.

Key problems from fatal moments:
1. Match 1 (十字要塞): at tick 375 hp 30, then got chipped down to 2 hp by tick 435 while surrounded by ~4 enemies' bullets. Fire=false the ENTIRE time from tick 375 to 516 — 10 snapshots, never fired! Look at commands: fire:false at every snapshot. aimAngle values jumping wildly: -2.76, 2.10, -0.41, -0.33, 1.84, 1.96, -2.59, 0.17, 1.14, 2.03, 2.04. This suggests aimAngle is flipping wildly — the "bestEnemy" selection is unstable, or the aimAngle falls back to zone direction... Actually aimAngle values seem to oscillate. And move is -1 most of the time (倒车 = reversing), turn alternating -0.3/0.3/±1. This looks like a jittering behavior.

Actually key insight: fire=false for ~140 frames while at 30→2 hp. Why? The fire condition requires:
- aim && readyFire && |wrap(turretAngle - aim.ang)| <= tol
- tol = max(0.035, turretPerFrame*0.45) where turretPerFrame = 6.5 * 1/60 = 0.1083, so tol = 0.0487 rad. That's ~2.8 degrees — VERY tight. And turret aiming uses aimAngle (world angle) — the engine presumably turns turret at turretTurnRate toward aimAngle. But if aimAngle changes wildly each frame, turret can never converge within tol.

Also note the aimAngle in commands is wildly varying: -2.76 → 2.10 → -0.41 → -0.33 → 1.84... this is likely because bestEnemy changes or the fallback to zone direction. Actually wait — with 12 enemies visible (vision 0 = full map), bestEnemy should usually exist. But `cast` requires clear line. In 十字要塞 (cross fortress), lots of walls — likely most enemies blocked, so `bestScore > -500` fails for all (each blocked gets -1000), so `aim = ricochetAim(bestEnemy)` where bestEnemy is the best SCORING enemy even though score is -900ish... Actually wait:

```
let bestEnemy = null, bestScore = -Infinity, ...
for (const e of enemies) {
  ...
  let sc = 100 - d*0.12 + (100-e.hp)*0.35;
  if (!clear) sc -= 1000;
  ...
  if (sc > bestScore) { bestScore = sc; bestEnemy = e; ... }
}
let aim = null;
if (bestEnemy && bestScore > -500) aim = {ang:bestAng, ric:false};
else if (bestEnemy) aim = ricochetAim(bestEnemy);
```

So when all blocked, bestEnemy = least-negative blocked enemy, and aim = ricochetAim(bestEnemy) which may return null often (mirrors need steel cells near midpoint with both rays verified). If null, aimAngle = atan2(Zn.y-my, Zn.x-mx) — zone direction, which is a fixed direction... but the recorded aimAngles vary hugely. Hmm, actually with ricochetAim returning different reflections each frame as enemy moves, aimAngle could jump.

But actually more importantly: the aimAngle reported in `command` — is it the returned aimAngle? Yes it should be. In match 1 snapshots from 375-516, my position barely moves (347-397, 273-353) yet aimAngle jumps -2.76, 2.10, -0.41, -0.33, 1.84, 1.96, -2.59, 0.17, 1.14, 2.03, 2.04. That's consistent with unstable ricochet aim / target switching. The turret never converges, so fire=false. 28 shots over 4 matches with ~10.7s avg survival at 0.82s cooldown — theoretically could fire ~13 shots per match, so 28 total = 7/match. Not terrible given short life, but in the death sequences fire=false consistently.

Actually the biggest issue: **I died with 0 kills and only 168 damage while taking 400**, and 0 pickups. The zero pickups is damning: 3 items spawn at frame 0 (heal at center 560,360; shield at 220,360; rapid at 900,360), then respawn every 7s within zone. My controller has pickup attraction in the potential field, but I got zero. The potential field pickup score `val*al*(1-dp/700)` — with val 55-70 and al = cos(heading - pickup dir), this adds at most ~70 to a heading, while wall penalties are 700, threat dodges 150, enemy proximity (140-de)*0.7 up to 98, zone penalty (dz-safeR)*2.2... With 12 enemies all around, the enemy-avoidance and threat terms dominate, so I never actually approach pickups. Also note initial spawn: where do I start? Unknown, but my death locations are at corners/edges: (347,353), (704,486), (892,20), (148,700). Interesting — I seem to be pushed toward edges/walls by the potential field. In match 3 (空旷狙击场), I died at (892, 20) — top-right corner, hugging y=18 boundary (nearWall true constantly). The zone at that time (tick 413 = 6.9s) has radius 665.7 - 10*6.9 = 596.7, center (560,360), so corner (892,20) distance = sqrt(332²+340²)=475 < 596 — inside zone but stuck at the wall corner, being shelled by multiple enemies.

The potential field near-wall behavior: for headings into walls, wall += 700. At a boundary corner, only some headings are free. But there's no explicit "don't hug walls" or "seek cover". `nearWall` true means adjacent to wall; the rays at 60px probe avoid going into walls but don't repel from being near one.

Let me think about the most impactful single change for the retrospective. The rules say "复盘挑一件真影响输赢的事" — pick ONE thing that really affected win/loss, with battle-report numbers. "打了几发才命中，多少血丢在圈外，拿战报里的数说话" — mention shots/hits, zone damage.

Numbers I can cite:
- 28 shots, 12 hits (42.86%), 168 damage dealt, 400 damage taken
- 0 pickups (heal 0, rapid 0, shield 0)
- zoneDamageTaken 0 (no blood lost outside zone — that part was fine)
- 4 deaths at avg 10.72s survival while winner survived all 4 maps (3436+ ticks)
- In the death sequences: fire=false in nearly all snapshots; e.g., match 1 from tick 375 to 516 (141 frames ≈ 2.35s) never fired once while at 30→0 hp; match 2 from 930→1076 fired only once at 945; match 3 270→413 fired once at 270; match 4 420→569 never fired.
- Winning gpt-6-3-astra: 10 kills, 312/256/203 damage per map, hit rate 28.26% — lower hit rate than mine but far more shots and damage; pickup 5 times.

So the key story: **My hit rate was decent (42.86%) but I only fired 28 shots in 4 matches and never fired during the fatal exchanges — the fire gate was too strict (turret tolerance ~0.05 rad) combined with an unstable aim that jumped between ricochet reflections and zone direction, so the turret never settled. Meanwhile I took 400 damage from 4+ simultaneous bullets with 0 pickups and 0 shields.** The one thing that decided win/loss: I never actually fought back — 0 kills, and I died early every map. Fix: make aiming stable (persist target/aim in memory, hysteresis), fire on predicted intercept with a reasonable tolerance and turretTurn-rate-aware lead, and don't require the turret to be within 2.8°.

Wait — subtlety: aimAngle is a *world angle*; the engine turns the turret toward it at turretTurnRate = 6.5 rad/s. If I supply aimAngle and fire when it's within tolerance of current turretAngle, that's the correct way to avoid wasting shots. But with turretPerFrame*0.45 = 0.0487 rad tolerance, and target angle changing each frame by more than that, never fires. Actually if I pass aimAngle directly, could I just fire whenever readyFire and aim is stable, letting a small lead? The proper approach: predict when turret will align — but simpler: fire when |diff| <= max(tol, turretPerFrame) and aim has been stable for a few frames. Actually with turretTurnRate 6.5 rad/s → 0.108 rad/frame, if I fire when diff <= 0.10, the turret will be nearly aligned at fire time; the engine likely applies turret turn then fires, so error ~0.1 rad max → at 200px that's 20px miss (tank radius 18 + bullet radius 3 = 21). Borderline. Let's use ~0.06-0.08. But key is aim stability.

Another huge issue: **move/turn jitter**. Commands show move alternating -1, 0.2, 1, turn ±0.3, ±1 — the potential field's best heading flips each frame, so I oscillate in place (avgSpeed 79.68 though — actually that's not bad, 76% of max). Hmm, actually speed 105 often in snapshots. But the direction flips: in match 1, x goes 397→388→376→377→375→364→361→358→356→350→347, y oscillates 273→284→302→288→295→320→313→294→320→343→353. So I'm oscillating forward/backward in a small area ~50x80 px for 2.3 seconds while 4 enemies shell me. That's the death: indecision in a kill zone. The potential field with 12 enemies and threats produces near-equal scores for opposite headings, and `memory.pref` adds only 18*(cos) inertia — too weak against threat terms of 150 and wall 700.

So the real fix could be framed as: **commit to a plan — stable target selection + committed escape heading**. For the retrospective, pick ONE: "火控从未开火" with numbers. But I can also mention supporting changes. The rules say pick one thing that really affected win/loss; I can elaborate the code changes holistically but lead with one.

Let me decide the narrative:
- 一句话: 上轮最致命的不是走位也不是圈（圈伤 0），而是**火控空转**：命中率 42.86% 看着不低，可 4 局只开了 28 发，致命交火段几乎全是 fire=false（第 1 局 375→516 帧 141 帧一发未开，第 4 局 420→569 帧同样零开火），28 发 12 中打出 168 伤害，自己吃 400，0 杀、0 道具，4 局平均只活 10.72 秒。
- 原因: tol=0.0487 rad（2.8°）且 aimAngle 每帧在「镜像反弹/被墙挡目标/圈心方向」之间跳（快照 aimAngle 从 -2.76 跳到 2.10 再到 -0.41），炮塔永远追不上；势场里 12 个敌人的躲避项(150)和贴脸惩罚压过惯性项(18)，导致移动指令 ±1/±0.3 抖动，在 (350,350) 附近来回蹭了 2 秒被 4 家炮弹夹死。
- 下场怎么验证: 看 shotsFired 是否显著上升（目标每局 15+ 发，命中率不低于 30%）、致命快照里 fire=true 的比例、damageDealt/kills、死亡时的存活帧数；反弹命中数 ricochetHits；道具拾取数（上轮 0/0/0，至少拿到护盾或维修）；stuckRatio 不升高。

Now the code. I need to write a complete, independent controller that:
1. Fixes fire control: stable aim with hysteresis (memory.lockTargetId, memory.lockAng, memory.lockUntil), fire when turret within reasonable tol and ray verified, don't require impossible alignment.
2. Better movement: committed heading with stronger hysteresis, anti-jitter, explicit wall repulsion (don't hug walls), dodge incoming bullets with time-to-closest-approach, zone safety.
3. Aim: lead prediction, direct shot check via cast, ricochet as fallback (only when stable), avoid blocked shots.
4. Pickups: stronger attraction when safe, prioritize shield/heal early; avoid chasing into zone-out or through walls.
5. Avoid 16ms timeout: keep computation bounded. Last version avgMs 0.30751, maxMs 1.4175 — plenty of headroom, but 20 steel cells × 4 faces × casts is OK.

Let me think about engine specifics:
- `move` in [-1,1] forward/back, `turn` in [-1,1] chassis turn, `aimAngle` world angle for turret (or turretTurn). Turret turn rate 6.5 rad/s = 0.1083 rad/frame. Chassis turn rate 3.8 rad/s = 0.0633 rad/frame.
- Bullets: speed 360, life 5s → range 1800 (but arena 1120x720, so effectively ~1300 max). Cooldown 0.82s = 49.2 frames. Damage 14, HP 100 → 8 hits to kill. Bounces 1 (steel and boundary reflect, brick absorbs).
- Zone: center (560,360), radius starts 665.7, shrinks 10 px/s from frame 1 → reaches 55 at ~61.1s (3666 frames), then 28.9s to 5400. Zone damage 14/s when outside, ignores shield. zoneDamageTaken was 0, so zone handling is fine; keep it.
- Pickups: heal 40% max HP, rapid cooldown ×0.5 for 8s, shield blocks 1 hit (no stacking). Pickup when center distance <= tankRadius + 12 = 30px. autoPickups true.
- Tiles: steel=1 (blocks tank & bullet, reflects), brick=2 (blocks, absorbs bullet, 3 HP then disappears), mud=3 (speed ×0.55), boost=4 (speed ×1.45), empty=0.
- separation 0.56 — probably tank-tank separation force.
- muzzleInset 1, tankRadius 18 → muzzle = 19.
- bulletStep 4, recoilSec 0.14.

Important: `cast` should consider brick as blocking (bullets absorbed). Steel reflection via ricochetAim.

Target selection improvements:
- Score by: clear line (cast must be clear), distance (prefer ~150-350?), low hp, whether enemy is aiming at me (threat), whether enemy is likely to shoot me.
- Hysteresis: keep current target unless a much better one appears (e.g., +40 score) or target dies/unreachable for N frames. This stabilizes aimAngle.
- Aim persistence: memory.aimAng = desired angle, but turret turns toward it. If I want to fire this frame, I should check |wrap(s.turretAngle - desired)| <= tol where tol ~= turretPerFrame (0.108) + small. But if aim is stable, the turret will converge in a few frames and stay; then fire every cooldown. Good.

Actually there's a subtlety: when I pass aimAngle, does the turret turn immediately toward it at 6.5 rad/s? Presumably yes. So the sequence: frame 1 aim = 0.5, turret = 0; diff 0.5 → no fire; frame 2 turret = 0.108, aim = 0.5 (target moved slightly) → ... frame 5 turret ≈ 0.43, diff 0.07 → fire. Fine. With stable aim, that's ≤5 frames wait. Cooldown is 49 frames, so no loss.

Ricochet: last version got ricochetHits 1, ricochetDamage 14. The winner gpt-6-3-astra said "借钢墙试试准头" and got 10 kills. But ricochet needs precise geometry. I'll keep a bounded ricochet search but only commit when direct shot is blocked AND the ricochet solution is stable (persist in memory for a few frames). Actually simpler: compute ricochet only when no direct target available, cache result with the mirror cell & face keyed to target id, recompute every few frames or when geometry drifts. Keep it bounded (e.g., 12 candidate cells × 4 faces).

Movement design — potential field with strong commitment:
- 16 or 24 headings. Compute score.
- Add strong stickiness to previous chosen heading: e.g., +120*cos(h - lastBestH) (previous version had 18). This prevents flip-flopping.
- Threat dodge: for each incoming bullet, compute time-to-closest-approach tc and perpendicular miss distance; if miss < 40px, add big bonus to heading perpendicular to bullet velocity (choose side away from bullet), penalty to heading toward bullet's future position.
- Wall repulsion: penalty for being near walls (not just heading into them). E.g., if tileAt(mx ± 22, my) blocked, add penalty to headings that keep me near; reward headings that increase distance from nearest wall. Simpler: compute penalty for candidate point's wall-adjacency: check 4 offsets at 26px around candidate point; count blocked → penalty ~60 each. This pushes me away from walls and corners (where I died in match 3 & 4: y=18 top boundary and y=702 bottom boundary, x=148 corner).
- Zone: strong penalty for dz > safeR, reward heading toward center when near edge.
- Enemy spacing: prefer distance 140-320 from enemies; penalty if too close (<110) or too far? Actually too far penalty is weird for a survival bot — but to get damage you must engage. With 12 enemies, being near the centroid of many is deadly. Prefer to keep at least ~150 from each enemy when possible; but that's hard with 12. Use "min distance to any enemy" as a term: reward heading that increases the minimum distance to enemies (kiting), plus bonus for being near cover (steel adjacent) when bullets incoming.
- Pickups: strong when hp low or shield missing, but ONLY if pickup is inside zone (dist(p, Zn) < zr - 25) and path roughly clear (cast from me to pickup — actually cast checks blocking; if blocked, don't chase). Reward scaled by val*cos(h - dir)*(1 - dp/400), val up to ~150 for shield when hp low. Make it dominate when safe (no immediate threats).
- Chassis turning: to avoid oscillation, use heading error → turn = clamp(diff/turnPerFrame, -1, 1); move = 1 if |diff| < 0.6, else 0.3~0.5; if |diff| > 2.6, reverse while turning (turn toward bestH - PI... careful). Actually previous version's `move=-1` when ad > PI-0.5 with turn toward bestH-PI-s.angle. Let me keep similar but with committed heading.

Actually a cleaner approach for reverse: when |diff| > ~2.0 rad, drive backward while turning the chassis so that its *rear* points toward bestH: desired chassis angle = bestH - PI (since moving backward along -angle). turn = clamp(wrap(bestH - PI - s.angle)/turnPerFrame, -1, 1), move = -1. When |diff| < 2.0, aim chassis to bestH and move forward with reduced speed while angle error large.

Stuck detection: if displacement over 30 frames < 15 and we had move commands, set stuckUntil = tick + 20, then do reverse+turn to escape. Keep.

Fire decision details:
```
const tol = Math.max(0.06, memory.der.turretPerFrame * 0.9); // ~0.0975
```
Hmm, turretPerFrame = 0.1083. If tol = 0.09, firing with turret error up to 0.09 rad → at 200px, lateral error 18px, tank radius 18 + bullet radius 3 = 21 → still likely hit. At 400px, error 36px → miss. So scale tol by distance: tol = clamp(21 / max(60, bestDist), 0.045, 0.12) roughly — the angular tolerance for a hit is asin(21/d). At d=200, 0.105 rad. But also the turret will continue turning during the frame, so error reduces by up to 0.108. Let me use `tol = Math.min(0.14, 0.7 * Math.asin(Math.min(1, 21 / Math.max(40, bestDist))) + 0.02)`. Actually simpler: `const angTol = 19 / Math.max(60, bestDist) + 0.02;` → at 200: 0.115; at 400: 0.0675; at 100: 0.21 (too big for close? at 100px, 0.21 rad = 21px lateral — that's exactly the tolerance, fine). Cap at 0.16. Combined with aim stability, this should fire much more.

Also need to verify the actual firing line from the *current turret angle*, not from desired aim:
```
const fa = s.turretAngle || 0;
// project the shot along fa; check first blocking wall distance vs bestDist
const fx = cos(fa), fy = sin(fa);
const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
if (hit.clear || hit.len >= bestDist - 30) fire = true;
```
But careful: if hit is a *steel* wall close (len < bestDist-30), don't fire (wasted shot) unless ricochet aim. For ricochet, fire along aim.ang (the mirror direction) and check that the first hit is the intended steel face. Keep it simpler: for ricochet, require |wrap(turretAngle - aim.ang)| <= small tol and cast from muzzle along aim.ang hitting steel within reasonable range; then fire.

Actually to reduce complexity and risk, maybe I should drop ricochet entirely? Last round ricochetHits 1, ricochetDamage 14 out of 168 damage — small but positive, and winner used steel walls. But my aim instability was partly caused by ricochetAim jumping. I can keep ricochet but make it stable: only attempt when no direct target for > some frames, and cache the chosen mirror. Hmm. Simpler and safer: compute ricochet aim for the current locked target only when direct shot is blocked; cache `memory.ric = {targetId, ang, faceKey}` and reuse if still valid (recheck casts cheaply each frame? recheck is fine). Since target is locked, aim stays stable. Let's do that: ricochetAim(bestEnemy) called only when direct line blocked; the function iterates candidate steel cells sorted by distance to midpoint; with a locked target, the geometry changes slowly, so result stable. But when the mirror validity flips on/off frame to frame, aim flips between ricochet ang and zone direction. So: if ricochetAim returns null, keep previous aim (memory.aimAng) pointing at the *target's direct angle* so the turret tracks the target anyway (useful for when it emerges from cover), rather than zone center. That's a key fix: aim should always track the locked target's lead angle; fire only when the line is clear. Then aimAngle is stable by construction!

Yes! Much better design:
- Lock a target (hysteresis).
- Always aim at the locked target's lead angle (predicted intercept), adjusting for bullet travel time (iterate 3 times).
- Fire only when: cooldown ready, turret aligned within angular tolerance, and ray from muzzle along turret angle is clear up to (or nearly) the target's predicted position — and the predicted position is where the bullet will meet the target (bullet travel time = d/360, so cast to that point).
- Optionally consider ricochet: if direct line blocked for a while and a verified mirror exists, aim at the mirror point instead. But to keep stability, only switch to ricochet when a valid mirror is found, and keep it for at least ~10 frames.

This is clean. Let's also add: don't fire at targets beyond ~700px (bullet life 5s = 1800px, but travel time makes lead error huge; realistically ≤600). Actually engaging distance avg 157 in my profile, winner 185. Let's cap ~650 and prefer 120-400.

Target lock scoring:
```
score = 0
- clear line: +120
- distance: prefer 150-350: +60 - |d-230|*0.12 (so at 230 → 60, at 600 → 15.6)
- low hp: +(100 - e.hp)*0.5 → up to 50
- aiming at me: +35
- ricochet possibility? skip
- enemy already near death (hp <= 28): +30
- switch penalty: if e.id !== lockedId, subtract 25 (hysteresis)
```
Pick max. If locked target's hp <= 0 or not in enemies list, clear lock. Also if locked target score < bestScore - 30, switch.

Threat handling (incoming bullets):
The previous `threats` computed tc = -(r·v)/v², closest approach point c = r + v·tc, if |c| < 18+3+22 = 43 then it's a threat, dodge direction = perpendicular to v, flipped so that r·d >= 0 (i.e., dodge away from bullet's current line... hmm). Let me redo properly: I want to move perpendicular to the bullet velocity, on the side that moves me away from the bullet's path. Closest approach vector c = (cx, cy) is the perpendicular offset from me to the bullet's line at tc. To increase |c|, move along ±c direction. So dodge direction d = normalize(c) (the perpendicular component of the bullet's line relative to me). That's cleaner: `dx = cx/|c|, dy = cy/|c|` and push my velocity along d. If |c| is tiny (bullet heading straight at me), c ≈ 0 → choose perpendicular based on cross product sign with my current velocity, or just pick side away from nearest wall.

Also add: if tc < 0.25s (imminent), strongly boost dodge; scale by (1 - tc/1.1).

Let me also handle bullets that will hit after a bounce? Too complex; ignore. But note many incoming bullets in the death snapshots had bounces 1 — reflecting off steel/boundary. Their velocity is already post-bounce, so linear prediction is still valid.

Also: shield blocks 1 bullet; if s.shield > 0, we can be less panicky. Not critical.

Pickup logic:
- heal: val = hp < 70 ? 60 + (100-hp)*0.8 : 10
- shield: val = shield < 1 ? 75 : 5
- rapid: val = rapidOn ? 5 : 45
- multiply by (1 - dp/500), require dp < 420, require dist(p, Zn) < zr - 25, require cast to p clear (or path via heading — cast is fine).
- Add to score `val * (0.5 + 0.5*cos(h - dir))` so it's a directional pull but with a base. Actually make it `val*cos(h-dir)` but scale up to ~200 when hp critical and no threats, so it can dominate.
- Also add a direct "go get it" mode: if a high-value pickup is within 300px, clear path, no imminent threats, and I'm safe in zone, override potential field heading toward pickup with commitment. Hmm, that could conflict with dodge. Let's just weight strongly in the field.

Zone handling: keep the existing approach which produced zoneDamageTaken 0. safeR = max(40, zr - 55). Penalty when dz > safeR: -(dz - safeR) * 2.2 (per 60px probe heading). When dZone > zr - 40, add strong center pull. At late game zr → 55, safeR = 40, so everyone converges to center; fine.

Wall repulsion term for candidate point:
```
let near = 0;
for (const [ox,oy] of [[26,0],[-26,0],[0,26],[0,-26]]) if (blocks(tileAt(px+ox,py+oy))) near += 55;
sc -= near;
```
Plus the existing "heading into wall" probe with j=1..4 at 15px steps: if blocked at j<=2 → 700 else 260. That's strong and fine. Also side-clearance check. This should keep me off boundaries.

Also boost tiles: +25; mud: -35. Keep.

Enemy-avoidance term: previous `if (de < 140) sc -= (140-de)*0.7; else if (de > 480) sc -= (de-480)*0.06;` — that far penalty actually pushes toward enemies (mild). With 12 enemies, being 480+ from all is impossible. Let me instead use "min distance" style: penalty for candidate where the nearest enemy is very close (< 100): `sc -= (100 - dmin)*1.2` (up to 120), and reward for dmin in 130-260: `+30`. And penalize headings that move toward an enemy whose turret points at me. Keep it moderate so it doesn't overwhelm commitment.

Commitment: `sc += 140 * cos(wrap(h - memory.lastH))` where lastH is the previous chosen heading. But when a threat appears, the dodge (up to 250) can still override. That's the right balance: normally sticky, emergency overrides. Let me use 100.

Also add a "no target / no threats" exploration bias: drift toward center-ish and pickups. Already via zone + pickups.

Chassis control:
```
const diff = wrap(bestH - s.angle), ad = |diff|;
if (tick < stuckUntil) { move = -1; turn = clamp(wrap(bestH - s.angle + PI... )) } 
```
Hmm previous stuck code: `turn = clamp(wrap(bestH-PI-s.angle)/turnPerFrame, -1, 1)*0.3;` with move=-1 — turning slowly while reversing. Fine, keep but use full turn.

Normal:
```
if (ad > 2.2) { move = -1; turn = clamp(wrap(bestH - PI - s.angle)/turnPerFrame, -1, 1); }
else { turn = clamp(diff/turnPerFrame, -1, 1); move = ad < 0.55 ? 1 : (ad < 1.4 ? 0.55 : 0.25); }
```
Note: move is forward/back relative to chassis angle; with turnPerFrame 0.0633, turning 2.2 rad takes ~35 frames (0.58s) — that's slow. Reversing while turning to align rear with bestH means desired chassis angle = bestH - PI, and turning that way could be shorter. Fine.

Say: keep kill celebration, maybe add a taunt. Rules: saying via `say` field, max 24 chars, floats above turret. Also "## 赛后发言" section in my reply — one or two sentences. The instructions distinguish: notes.md is "## 战术笔记", and "## 赛后发言" goes to the lounge (radio says). Wait: "「## 战术笔记」是你自己看的 notes.md。「## 赛后发言」发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。" So the 赛后发言 section content is what I say in the lounge — presumably max 24 chars per line? "每次最多 24 字" refers to the in-game `say`. The lounge speech "一两句就好，也可留空" (one or two sentences fine, can be empty). I'll write something short and in character, e.g. "上把炮塔追着影子转，全程没开几发。这把先点名，别再空转。" Hmm but that's more than 24 chars for a single say. The 赛后发言 section is separate from in-game say strings, so it can be a sentence or two. But to be safe, keep it ≤24 chars if it's to be broadcast: e.g. "炮塔空转一整局，这把只认准头。" (16 chars) or "上把28发太抠，这把管够。" Let's do one line ~20 chars: "上轮火控空转，这轮只认准头与护盾。" That's 18 chars. Good. Also I can include an in-game `say` when getting a kill (must be ≤24 chars).

Let me also consider "点名" — who killed me: gpt-6-3-astra (156 damage, 1 kill), gemini-neon (86, 1 kill), minimax-m4 (42, 1 kill), qwen-4-max (30, 1 kill). Astra won all 4 maps with 100 hp in 3 of them. I could name-drop astra in the lounge: "Astra 四局全胜，上把156伤全记着，这轮先算。" That's within ~24 chars? "Astra四局全胜，156伤记着，这轮算账" — let's count: A-s-t-r-a(5) 四局全胜(4)=9, ，(1)=10, 156(3)伤(1)记着(2)，(1) = 17, 这轮算账(4)=21. Good, ≤24. But the user asks 复盘 to pick one decisive thing with numbers; the lounge speech can be flavor. Let me write: "Astra 四局满血吃鸡，156 点记着；这轮不空转了。" Count: Astra(5)+空格(1)=6, 四局满血吃鸡(6)=12, ，(1)=13, 156(3)+空格(1)=17, 点记着(3)=20, ；(1)=21, 这轮不空转了(6)=27, 。(1)=28. Too long. Simplify: "Astra 满血四连胜，156 伤这轮找他算。" → 5+1+6+1+3+1+1+1+... let me count characters: "Astra"=5, " "=1 (6), "满血四连胜"=5 (11), "，"=1 (12), "156"=3 (15), " "=1 (16), "伤这轮找他算"=6 (22), "。"=1 (23). OK 23 chars. Good.

Hmm, but "赢得漂亮就夸自己一手。谁在墙后阴了你，下把想找他算账就点名。" — naming astra is appropriate since he dealt 156 (most) and killed me in match 4. Good.

Now 战术笔记 full text — this is notes.md for myself. Should contain concrete, reusable lessons, not just this conversation's progress. But it's "私有 notes.md" updated with what I learned. Let me write concise notes:
- 火控：tol 0.0487 rad 太紧 + aim 每帧跳 → 致命段 fire=false；改为锁定目标 + 按 19/d 的角度容差。
- 势场：惯性 18 太弱，躲避 150/墙 700 压过，±1 抖动；改惯性 100 + 贴墙排斥。
- 道具：上轮 0/0/0；护盾优先，只在圈内且射线净空时追。
- 圈：zoneDamageTaken 0，保持 safeR = zr-55。
- 对手：Astra 四连胜、命中 28% 但 10 杀/5 拾取；多数人爱借钢墙反弹。
- 下轮验证：shotsFired、致命帧 fire 比例、pickups、ricochetHits、stuckRatio。

Note "需要更新私有备忘时写「## 战术笔记」全文" — so if I update notes, write the full text. I'll write it.

Now the code. Let me write it carefully, complete and self-contained.

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize;
  const grid = arena.grid;
  const T = arena.tiles || {empty:0, steel:1, brick:2, mud:3, boost:4};
  const mx = s.x, my = s.y;
  const clamp = (v,a,b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
  const tileAt = (x,y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y/ts)|0][(x/ts)|0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  // 射线：返回首个阻挡格与命中距离
  function cast(x0,y0,x1,y1,step) {
    step = step || 5;
    const dx = x1-x0, dy = y1-y0, len = Math.hypot(dx,dy);
    if (len < 1e-6) return {clear:true, len:0};
    const ux = dx/len, uy = dy/len;
    for (let d = step; d <= len; d += step) {
      const px = x0+ux*d, py = y0+uy*d;
      const t = tileAt(px,py);
      if (blocks(t)) return {clear:false, len:d, x:px, y:py, tile:t,
        col:(px/ts)|0, row:(py/ts)|0};
    }
    return {clear:true, len:len};
  }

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
    memory.lockId = null;
    memory.lockScore = -1e9;
    memory.ricKey = null;
    memory.ricUntil = -1;
    memory.der = {
      cd: rules.cooldown,
      range: rules.bulletSpeed * (C.bulletLifeSec || 5),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3)
    };
    memory.steelCells = [];
    for (let r=0; r<arena.rows; r++) for (let c=0; c<arena.cols; c++)
      if (grid[r][c] === T.steel) memory.steelCells.push([c,r]);
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {active:false};
  const hill = state.hill;
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - memory.der.zoneRate*tick*dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const bs = rules.bulletSpeed;
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = memory.der.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const muzzle = memory.der.muzzle;
  const hitR = memory.der.hitR;

  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  // 提前量：按弹速迭代收敛
  function lead(e) {
    const vx = clamp(e.vx || 0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy || 0, -rules.tankSpeed, rules.tankSpeed);
    let px = e.x, py = e.y, t = 0;
    for (let k=0;k<4;k++) {
      t = dist(mx,my,px,py) / bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px, y:py, t:t, d:dist(mx,my,px,py)};
  }

  // 目标锁定：净空 + 距离 + 残血 + 威胁，切换需明显更优
  let target = null, bestScore = -1e9, bestLead = null, bestAng = 0, bestClear = false;
  const lockedAlive = memory.lockId !== null && enemies.some(e => e.id === memory.lockId && e.hp > 0);
  if (!lockedAlive) { memory.lockId = null; memory.ricKey = null; memory.ricUntil = -1; }
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const L = lead(e);
    if (L.d > 700) continue;
    const ang = Math.atan2(L.y-my, L.x-mx);
    const hit = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 6);
    const clear = hit.clear || hit.len >= L.d - 24;
    let sc = 60 - Math.abs(L.d - 230)*0.14 + (100 - e.hp)*0.45;
    if (clear) sc += 130;
    if (e.hp <= rules.damage*2) sc += 35;
    const aimToMe = Math.atan2(my-e.y, mx-e.x);
    if (Math.abs(wrap((e.turretAngle||0) - aimToMe)) < 0.28 && dist(mx,my,e.x,e.y) < 460) sc += 35;
    if (e.id === memory.lockId) sc += 30;   // 换目标成本
    if (sc > bestScore) { bestScore = sc; target = e; bestLead = L; bestAng = ang; bestClear = clear; }
  }
  if (target && target.id !== memory.lockId) {
    memory.lockId = target.id;
    memory.ricKey = null; memory.ricUntil = -1;
  }
  memory.lockScore = bestScore;

  // 镜像一发反弹：只在直射被挡时找，找到后保持一段时间，避免 aim 每帧跳
  function ricochetAim(e, L) {
    if ((rules.bounces || 0) < 1) return null;
    const cand = [];
    const midX = (mx+L.x)/2, midY = (my+L.y)/2;
    for (let i=0;i<memory.steelCells.length;i++) {
      const c = memory.steelCells[i][0], r = memory.steelCells[i][1];
      const dc = Math.hypot((c+0.5)*ts-midX, (r+0.5)*ts-midY);
      if (dc < 400) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 14);
    for (let i=0;i<lim;i++) {
      const c = cand[i][1], r = cand[i][2];
      const faces = [
        {hor:true,  v:r*ts,     a:c*ts, b:(c+1)*ts, nx:0,  ny:-1},
        {hor:true,  v:(r+1)*ts, a:c*ts, b:(c+1)*ts, nx:0,  ny:1},
        {hor:false, v:c*ts,     a:r*ts, b:(r+1)*ts, nx:-1, ny:0},
        {hor:false, v:(c+1)*ts, a:r*ts, b:(r+1)*ts, nx:1,  ny:0}
      ];
      for (const f of faces) {
        const aimX = f.hor ? L.x : 2*f.v - L.x;
        const aimY = f.hor ? 2*f.v - L.y : L.y;
        const ang = Math.atan2(aimY-my, aimX-mx);
        const ux = Math.cos(ang), uy = Math.sin(ang);
        if (Math.abs(ux*f.nx + uy*f.ny) < 0.25) continue;
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 6);
        if (hit.clear || hit.tile !== T.steel) continue;
        if (hit.col !== c || hit.row !== r) continue;
        const along = f.hor ? hit.x : hit.y;
        const fv = f.hor ? hit.y : hit.x;
        if (Math.abs(fv - f.v) > 9 || along < f.a+2 || along > f.b-2) continue;
        const bx = f.hor ? hit.x : f.v;
        const by = f.hor ? f.v : hit.y;
        const ou = f.hor ? ux : -ux;
        const ov = f.hor ? -uy : uy;
        const outLen = dist(bx,by,L.x,L.y);
        const out = cast(bx+f.nx*2, by+f.ny*2, bx+ou*outLen, by+ov*outLen, 6);
        if (!out.clear) continue;
        return {ang:ang, key:c+','+r+','+(f.hor?0:1)+','+(f.v|0), ric:true};
      }
    }
    return null;
  }

  // 瞄准角始终跟踪锁定目标；直射净空时直接打，否则试一次验证过的反弹线
  let aimAng = target ? bestAng : Math.atan2(Zn.y-my, Zn.x-mx);
  let ric = false;
  if (target && !bestClear) {
    if (tick > memory.ricUntil) {
      const r = ricochetAim(target, bestLead);
      if (r) { memory.ricKey = r; memory.ricUntil = tick + 14; }
      else { memory.ricKey = null; memory.ricUntil = tick + 6; }
    }
    if (memory.ricKey) { aimAng = memory.ricKey.ang; ric = true; }
  } else { memory.ricKey = null; memory.ricUntil = -1; }

  // 开火：角度容差按命中半径/距离放宽，且用当前炮塔角复核弹道
  let fire = false;
  const tol = target ? clamp(hitR / Math.max(60, bestLead.d), 0.045, 0.15) : 0.08;
  if (readyFire && Math.abs(wrap((s.turretAngle||0) - aimAng)) <= tol) {
    const fa = s.turretAngle || 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    const far = Math.min(memory.der.range, 850);
    const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
    if (ric) {
      if (!hit.clear && hit.tile === T.steel && hit.len < 520) fire = true;
    } else if (target && (hit.clear || hit.len >= bestLead.d - 30)) {
      fire = true;
    }
    if (fire && rules.friendlyFire) {
      for (const a of allies) {
        const da = dist(mx,my,a.x,a.y);
        const aa = Math.atan2(a.y-my, a.x-mx);
        if (da < 500 && Math.abs(wrap(aa-fa)) < Math.atan2(hitR, da)+0.06) { fire = false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;
  ...
```

Wait: there's an issue with `ric` firing check: `hit.len < 520` — the mirror cell could be far. Fine, but also should ensure the first steel hit is actually the intended face. We already verified in ricochetAim with the same cast starting point; if turret angle differs by up to tol (0.045-0.15 rad), the hit point may shift off the face. But we cached ric for 14 frames; if the turret angle is within tol of ricKey.ang, the shot goes roughly along the verified line. Small deviation acceptable. Could tighten tol for ric to 0.05. Let's do `const tol = ... ; const tolEff = ric ? Math.min(tol, 0.05) : tol;` Good.

Also careful: `hit.tile === T.steel` — if the first wall hit is a brick, no ricochet. Good.

Threats:
```
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 1.0)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    const cd = Math.hypot(cx,cy);
    if (cd > hitR + 26) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx/cd; dy = cy/cd; }
    else { dx = -vy/Math.sqrt(v2); dy = vx/Math.sqrt(v2); }
    const urg = 1 - tc/1.0;
    threats.push({b:b, dx:dx, dy:dy, w:urg});
  }
```
Note: b.owner is car id; bullets from allies? friendlyFire false, and in ffa allies is empty. Fine.

Stuck detection:
```
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick-o[0] >= 35 && dist(mx,my,o[1],o[2]) < 18) memory.stuckUntil = tick + 22;
  }
```

Potential field:
```
  const probe = 60, H = 24;
  let bestH = memory.heading, bsScore = -Infinity;
  const zoneAng = Math.atan2(Zn.y-my, Zn.x-mx);
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux = Math.cos(h), uy = Math.sin(h);
    const px = mx+ux*probe, py = my+uy*probe;
    let sc = 0;
    // 安全区
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR)*(dZone > zr ? 2.4 : 1.2);
    if (dZone > zr-45) sc += 110*Math.cos(wrap(h - zoneAng));
    // 撞墙候选与贴墙排斥
    let wall = 0;
    for (let j=1;j<=4;j++) {
      if (blocks(tileAt(mx+ux*j*15, my+uy*j*15))) { wall += (j<=2 ? 700 : 260); break; }
    }
    const sx = -uy, sy = ux;
    for (const sg of [-1,1])
      if (blocks(tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20))) wall += 90;
    sc -= wall;
    for (const [ox,oy] of [[26,0],[-26,0],[0,26],[0,-26]])
      if (blocks(tileAt(px+ox,py+oy))) sc -= 55;
    const tp = tileAt(px,py);
    if (tp === T.mud) sc -= 35;
    else if (tp === T.boost) sc += 25;
    // 躲弹
    for (const th of threats) {
      sc += 260*th.w*(ux*th.dx + uy*th.dy);
      const fx = th.b.x+th.b.vx*0.3, fy = th.b.y+th.b.vy*0.3;
      if (dist(px,py,fx,fy) < 55) sc -= 90*th.w;
    }
    // 敌人间距：别扎进人堆，也别被贴脸
    let dmin = 1e9;
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < dmin) dmin = de;
      if (de < 100) sc -= (100-de)*1.1;
    }
    if (dmin > 130 && dmin < 300) sc += 25;
    for (const e of enemies) {
      const am = Math.atan2(my-e.y, mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am)) < 0.3 && dist(mx,my,e.x,e.y) < 450)
        sc += 35*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    // 道具：只在圈内且射线净空时追
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp*0.75 ? 90+(s.maxHp-s.hp)*1.1 : 12;
      else if (p.type === 'shield') val = (s.shield||0) < 1 ? 110 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 55;
      if (val <= 0 || dp > 430) continue;
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr-25) continue;
      const pa = Math.atan2(p.y-my, p.x-mx);
      const path = cast(mx,my,p.x,p.y,8);
      if (!path.clear && path.len < dp - 40) continue;
      const pull = threats.length ? 0.55 : 1;
      sc += val*pull*Math.cos(wrap(h-pa))*(1-dp/520);
    }
    if (hill && hill.active) {
      sc += 45*Math.cos(wrap(h - Math.atan2(hill.y-my,hill.x-mx)));
      if (dist(px,py,hill.x,hill.y) < hill.radius*0.8) sc += 20;
    }
    // 承诺：抑制逐帧抖动，但紧急躲弹能压过
    sc += 100*Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = bestH;
```

Chassis control as above.

Say on kill + maybe on pickup of shield? Keep kill only, ≤24 chars: '锁定，一发入魂' (7). Actually previous '一发入魂，收一个' fine. Let's use '这发不空转，收一个' (9). Fine.

Let me double check fire rate potential: cooldown 0.82s = 49 frames; each match I survived 413-1076 frames → 8-22 possible shots. With stable aim I could fire ~1 per 0.82s whenever line clear. Realistically maybe 8-15 per match → 40-60 shots total vs 28. Good target for verification.

One more consideration: `aimAngle` when no target (all dead or out of range) — points to zone center. Fine.

Another: `cast(mx,my,p.x,p.y,8)` starting from my own center might immediately hit a wall behind me if I'm adjacent to one — but starting at center inside my own tile; if wall adjacent, path.len small → skip pickup (correct, can't reach).

Potential issue: `tileAt` returns T.steel for out-of-bounds, so boundary reflections are implicitly handled for ricochet? ricochetAim only considers steel cells, not boundary. Fine — boundary reflection handled by others; I only need steel.

16ms timeout: worst case ricochetAim 14 cells × 4 faces × 2 casts with up to ~100 steps each = ~11k tileAt calls; plus potential field 24 × (walls + 12 enemies ×2 + pickups×cast) ≈ maybe 5k. Total ~20k ops/frame — at JS speeds ~1ms. avgMs was 0.3 previously. Fine. But ricochetAim is called only when direct blocked and every 6-14 frames (cached). Good.

Let me double-check `memory.ricKey` caching: if `tick > memory.ricUntil`, recompute; store ricUntil = tick+14 when found, tick+6 when not. When found, aim uses cached ang for 14 frames, even if geometry drifted slightly — acceptable given turret alignment time. When direct becomes clear, we clear ricKey.

Also `bestClear` uses `hit.len >= L.d - 24` where hit.clear means no block at all; note cast from muzzle +ux*muzzle to L.x,L.y — if a brick is right at the target's tile, hit.len ~ L.d, considered clear-ish. Fine.

Let me make sure `fire` isn't attempted when target is null: the `else if (target && ...)` handles it, and ric false → no fire. Good. But if there's no target and turret happens to align with zone angle, no fire — good (save ammo? Actually ammo is infinite; but wasted shots hurt hit rate metric. Fine.)

Now about `state.rulesVersion` — check it each frame per rules: "每帧检查 rulesVersion" — we check in init condition each frame (`memory.rulesVersion !== state.rulesVersion`), that satisfies "每帧检查". Good.

`rulesDelta` — not needed.

Now compose the answer:

## 复盘与思考
Pick one decisive thing: 火控空转. With numbers: 28 发 12 中，命中 42.86% 却 0 杀、168 伤害、吃 400、4 局平均活 10.72 秒；圈伤 0，说明圈不是问题；致命段快照 fire 全 false（第 1 局 375→516 共 141 帧、第 4 局 420→569 共 149 帧一发未开，第 2、3 局各只在 1 帧开火）。原因：tol=0.0487rad≈2.8°，且 aimAngle 在快照里 -2.76→2.10→-0.41 乱跳（被墙挡的目标→镜像反弹→圈心方向），炮塔永远追不上；同时势场惯性只有 18，躲弹 150/墙 700 压过，move/turn 在 ±1/±0.3 之间抖，(350,350) 附近来回蹭 2 秒被 4 家炮弹夹死，0 道具（heal/rapid/shield 全 0）。
改什么：锁定目标 + aimAngle 常驻跟踪锁定目标（提前量）+ 按 hitR/d 放宽角度容差 + 用当前炮塔角复核弹道；镜像反弹只在直射被挡时算并缓存 14 帧；势场惯性提到 100、加贴墙排斥、躲弹按最近接近矢量；道具只在圈内且净空时高权重追（护盾 110、残血维修 90+）。
下场看：shotsFired 能否从 28 抬到每局 12+ 且命中率不掉破 30%，致命帧 fire=true 比例，damageDealt/kills，pickups 不再全 0，stuckRatio 不高于 1.24%，圈伤保持 0。

Also mention 上回猜错就认: 上一版赌"镜像反弹+严容差保命中率" — 命中率 42.86% 确实高于冠军 Astra 的 28.26%，但换来 28 发太少、0 杀，这个赌错了。That's a good "认错" with data. 没把握的留作猜想: 冠军 5 次拾取 + 10 杀，是否因为抢到护盾/极速才敢贴 185px 换血，只是猜想。

## 战术笔记 full text (notes.md)
Write as markdown notes.

## 赛后发言
One short line.

Then the code block.

Let me write everything in Chinese, concise but with the required substance. Keep code complete.

Let me double check the say string length ≤24: '这发不空转，收一个' = 9 chars. Good.

One more check on chassis reverse logic: `wrap(bestH - PI - s.angle)` — for reverse, we want the chassis pointing opposite to travel direction... Actually `move=-1` moves backward along -s.angle direction (i.e., heading = s.angle + PI). We want heading ≈ bestH, so s.angle ≈ bestH - PI. So turn toward `bestH - PI`. Yes.

And `if (ad > 2.2)` uses diff = wrap(bestH - s.angle), ad = |diff|. Since reverse heading is s.angle+PI, error to bestH is |wrap(bestH - s.angle - PI)| = |ad' | where ad' = wrap(diff - PI)... The turn command `wrap(bestH - PI - s.angle)` = wrap(diff - PI), magnitude ≈ PI - ad (when diff>0). So turn full when ad>2.2. Good.

Stuck: `move=-1; turn=clamp(wrap(bestH - PI - s.angle)/turnPerFrame,-1,1)*0.7;` — reversing out while turning rear toward bestH. OK.

Let me finalize. Also note the potential field's `for (const [ox,oy] of [[26,0],...])` creates arrays each frame — 24×4 = 96 small arrays/frame; fine but I can use a constant array defined once outside the loop to be tidy. Define `const WALL_OFF = [[26,0],[-26,0],[0,26],[0,-26]];` at top of function (per frame, fine).

Write the final code now, making sure no syntax errors.

Also `const zoneAng` used; defined. `bs` defined. `allies` used in friendly fire. Fine.

Let me assemble.

## 完整回复

## 复盘与思考

上轮真正决定输赢的是**火控空转**，不是圈也不是走位：圈伤 0，28 发 12 中（42.86%）甚至高于冠军 Astra 的 28.26%，可 4 局 0 杀、只打出 168 伤害、自己吃 400，平均只活 10.72 秒。上一版赌「严容差 + 镜像反弹保命中率」，命中率赌对了、输出赌错了——28 发太少。致命快照里几乎全是 `fire=false`：第 1 局 375→516 帧（141 帧）、第 4 局 420→569 帧（149 帧）一发未开，第 2、3 局各只开 1 发。原因是容差 `tol=0.0487rad≈2.8°`，而 `aimAngle` 在被墙挡目标/镜像反射/圈心方向之间每帧乱跳（-2.76→2.10→-0.41→1.84），炮塔永远追不上；同时势场惯性只有 18，躲弹项 150、墙 700 压过它，`move/turn` 在 ±1 与 ±0.3 间抖动，第 1 局在 (350,350) 附近来回蹭 2 秒被四家炮弹夹死，道具 0/0/0。

这版改：锁定目标（切换加成本），`aimAngle` 常驻跟踪锁定目标的提前量，容差按 `19/d` 放宽并用当前炮塔角复核弹道；反弹只在直射被挡时算且缓存 14 帧；势场惯性提到 100、加贴墙排斥、躲弹改用最近接近矢量；护盾/残血维修只在圈内且射线净空时高权重追。下轮验证：`shotsFired` 能否从 28 抬到每局 12+ 且命中率不掉破 30%，致命帧 `fire=true` 比例，`damageDealt`/`kills`，`pickups` 不再全 0，`stuckRatio` 不高于 1.24%，圈伤保持 0。Astra 四连胜、5 次拾取、开火距 185px，是否靠护盾/极速才敢贴脸换血，只是猜想。

## 战术笔记

- 严容差（0.0487rad）配跳动的 aimAngle = 永远开不了火。命中率高不等于赢：上轮 42.86% 但只有 28 发、0 杀、168 伤害。
- 目标要锁定 + 迟滞，炮塔持续跟踪同一目标；开火容差按命中半径/距离算（19/d，0.045~0.15），并用当前炮塔角复核首堵墙距离。
- 镜像反弹只在直射被挡且两段射线都验过时用，结果缓存十几帧，别让它和圈心方向来回切。
- 势场惯性必须够大（100 量级），否则 12 家敌人的躲避项会把车抖成原地振荡；紧急躲弹项要能压过惯性。
- 加「贴墙排斥」：上轮死在 y=18 / y=702 的边界和角落，光避「heading 撞墙」不够。
- 道具只在圈内、射线净空时追；护盾权重最高（上轮 0 个护盾，吃满 400 伤害）。
- 圈处理保持 `safeR = zr - 55`，上轮 `zoneDamageTaken = 0`，这块别动。
- 对手：Astra 四局全胜、10 杀、5 拾取；多数人爱借钢墙打一段反弹（全场反弹弹很多），别在钢墙夹角里久留。
- 下轮看数：每局发弹数、致命帧开火比例、拾取数、stuckRatio、圈伤。

## 赛后发言

Astra 满血四连胜，156 伤这轮找他算。

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize;
  const grid = arena.grid;
  const T = arena.tiles || {empty:0, steel:1, brick:2, mud:3, boost:4};
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
  const WALL_OFF = [[26,0],[-26,0],[0,26],[0,-26]];
  const tileAt = (x,y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y/ts)|0][(x/ts)|0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0,y0,x1,y1,step) {
    step = step || 5;
    const dx = x1-x0, dy = y1-y0, len = Math.hypot(dx,dy);
    if (len < 1e-6) return {clear:true, len:0};
    const ux = dx/len, uy = dy/len;
    for (let d = step; d <= len; d += step) {
      const px = x0+ux*d, py = y0+uy*d;
      const t = tileAt(px,py);
      if (blocks(t)) return {clear:false, len:d, x:px, y:py, tile:t,
        col:(px/ts)|0, row:(py/ts)|0};
    }
    return {clear:true, len:len};
  }

  // 每帧检查规则版本；变化时重算派生量与钢墙索引，清掉过期状态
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
    memory.lockId = null;
    memory.lockScore = -1e9;
    memory.ricKey = null;
    memory.ricUntil = -1;
    memory.der = {
      cd: rules.cooldown,
      range: rules.bulletSpeed * (C.bulletLifeSec || 5),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3)
    };
    memory.steelCells = [];
    for (let r=0; r<arena.rows; r++) for (let c=0; c<arena.cols; c++)
      if (grid[r][c] === T.steel) memory.steelCells.push([c,r]);
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {active:false};
  const hill = state.hill;
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - memory.der.zoneRate*tick*dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const bs = rules.bulletSpeed;
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = memory.der.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const muzzle = memory.der.muzzle;
  const hitR = memory.der.hitR;

  // 后坐力上升沿作为真实开火时刻
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  function lead(e) {
    const vx = clamp(e.vx || 0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy || 0, -rules.tankSpeed, rules.tankSpeed);
    let px = e.x, py = e.y, t = 0;
    for (let k=0;k<4;k++) {
      t = dist(mx,my,px,py) / bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px, y:py, t:t, d:dist(mx,my,px,py)};
  }

  // 锁定目标：净空 + 距离 + 残血 + 对我瞄准，换目标要明显更优
  let target = null, bestScore = -1e9, bestLead = null, bestAng = 0, bestClear = false;
  const lockedAlive = memory.lockId !== null && enemies.some(e => e.id === memory.lockId && e.hp > 0);
  if (!lockedAlive) { memory.lockId = null; memory.ricKey = null; memory.ricUntil = -1; }
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const L = lead(e);
    if (L.d > 700) continue;
    const ang = Math.atan2(L.y-my, L.x-mx);
    const hit = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 6);
    const clear = hit.clear || hit.len >= L.d - 24;
    let sc = 60 - Math.abs(L.d - 230)*0.14 + (100 - e.hp)*0.45;
    if (clear) sc += 130;
    if (e.hp <= rules.damage*2) sc += 35;
    const aimToMe = Math.atan2(my-e.y, mx-e.x);
    if (Math.abs(wrap((e.turretAngle||0) - aimToMe)) < 0.28 && dist(mx,my,e.x,e.y) < 460) sc += 35;
    if (e.id === memory.lockId) sc += 30;
    if (sc > bestScore) { bestScore = sc; target = e; bestLead = L; bestAng = ang; bestClear = clear; }
  }
  if (target && target.id !== memory.lockId) {
    memory.lockId = target.id;
    memory.ricKey = null; memory.ricUntil = -1;
  }
  memory.lockScore = bestScore;

  // 镜像法一发反弹：入射面与出射射线都要验过
  function ricochetAim(e, L) {
    if ((rules.bounces || 0) < 1) return null;
    const cand = [];
    const midX = (mx+L.x)/2, midY = (my+L.y)/2;
    for (let i=0;i<memory.steelCells.length;i++) {
      const c = memory.steelCells[i][0], r = memory.steelCells[i][1];
      const dc = Math.hypot((c+0.5)*ts-midX, (r+0.5)*ts-midY);
      if (dc < 400) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 14);
    for (let i=0;i<lim;i++) {
      const c = cand[i][1], r = cand[i][2];
      const faces = [
        {hor:true,  v:r*ts,     a:c*ts, b:(c+1)*ts, nx:0,  ny:-1},
        {hor:true,  v:(r+1)*ts, a:c*ts, b:(c+1)*ts, nx:0,  ny:1},
        {hor:false, v:c*ts,     a:r*ts, b:(r+1)*ts, nx:-1, ny:0},
        {hor:false, v:(c+1)*ts, a:r*ts, b:(r+1)*ts, nx:1,  ny:0}
      ];
      for (const f of faces) {
        const aimX = f.hor ? L.x : 2*f.v - L.x;
        const aimY = f.hor ? 2*f.v - L.y : L.y;
        const ang = Math.atan2(aimY-my, aimX-mx);
        const ux = Math.cos(ang), uy = Math.sin(ang);
        if (Math.abs(ux*f.nx + uy*f.ny) < 0.25) continue;
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 6);
        if (hit.clear || hit.tile !== T.steel) continue;
        if (hit.col !== c || hit.row !== r) continue;
        const along = f.hor ? hit.x : hit.y;
        const fv = f.hor ? hit.y : hit.x;
        if (Math.abs(fv - f.v) > 9 || along < f.a+2 || along > f.b-2) continue;
        const bx = f.hor ? hit.x : f.v;
        const by = f.hor ? f.v : hit.y;
        const ou = f.hor ? ux : -ux;
        const ov = f.hor ? -uy : uy;
        const outLen = dist(bx,by,L.x,L.y);
        const out = cast(bx+f.nx*2, by+f.ny*2, bx+ou*outLen, by+ov*outLen, 6);
        if (!out.clear) continue;
        return {ang:ang, key:c+','+r+','+(f.hor?0:1)+','+(f.v|0), ric:true};
      }
    }
    return null;
  }

  // 瞄准角常驻跟踪锁定目标，不再每帧跳方向
  let aimAng = target ? bestAng : Math.atan2(Zn.y-my, Zn.x-mx);
  let ric = false;
  if (target && !bestClear) {
    if (tick > memory.ricUntil) {
      const r = ricochetAim(target, bestLead);
      if (r) { memory.ricKey = r; memory.ricUntil = tick + 14; }
      else { memory.ricKey = null; memory.ricUntil = tick + 6; }
    }
    if (memory.ricKey) { aimAng = memory.ricKey.ang; ric = true; }
  } else { memory.ricKey = null; memory.ricUntil = -1; }

  // 开火：容差按命中半径/距离放宽，且用当前炮塔角复核弹道
  let fire = false;
  const tol = target ? clamp(hitR / Math.max(60, bestLead.d), 0.045, 0.15) : 0.08;
  const tolEff = ric ? Math.min(tol, 0.05) : tol;
  if (readyFire && Math.abs(wrap((s.turretAngle||0) - aimAng)) <= tolEff) {
    const fa = s.turretAngle || 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    const far = Math.min(memory.der.range, 850);
    const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
    if (ric) {
      if (!hit.clear && hit.tile === T.steel && hit.len < 520) fire = true;
    } else if (target && (hit.clear || hit.len >= bestLead.d - 30)) {
      fire = true;
    }
    if (fire && rules.friendlyFire) {
      for (const a of allies) {
        const da = dist(mx,my,a.x,a.y);
        const aa = Math.atan2(a.y-my, a.x-mx);
        if (da < 500 && Math.abs(wrap(aa-fa)) < Math.atan2(hitR, da)+0.06) { fire = false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：最近接近矢量就是最省力的横移方向
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 1.0)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    const cd = Math.hypot(cx,cy);
    if (cd > hitR + 26) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx/cd; dy = cy/cd; }
    else { const nv = Math.sqrt(v2); dx = -vy/nv; dy = vx/nv; }
    threats.push({b:b, dx:dx, dy:dy, w:1 - tc/1.0});
  }

  // 卡住检测
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick-o[0] >= 35 && dist(mx,my,o[1],o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // 24 向势场：强承诺 + 贴墙排斥 + 定向躲弹
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y-my, Zn.x-mx);
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux = Math.cos(h), uy = Math.sin(h);
    const px = mx+ux*probe, py = my+uy*probe;
    let sc = 0;
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR)*(dZone > zr ? 2.4 : 1.2);
    if (dZone > zr-45) sc += 110*Math.cos(wrap(h - zoneAng));
    let wall = 0;
    for (let j=1;j<=4;j++) {
      if (blocks(tileAt(mx+ux*j*15, my+uy*j*15))) { wall += (j<=2 ? 700 : 260); break; }
    }
    const sx = -uy, sy = ux;
    for (const sg of [-1,1])
      if (blocks(tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20))) wall += 90;
    sc -= wall;
    for (let i=0;i<WALL_OFF.length;i++)
      if (blocks(tileAt(px+WALL_OFF[i][0], py+WALL_OFF[i][1]))) sc -= 55;
    const tp = tileAt(px,py);
    if (tp === T.mud) sc -= 35;
    else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 260*th.w*(ux*th.dx + uy*th.dy);
      if (dist(px,py,th.b.x+th.b.vx*0.3, th.b.y+th.b.vy*0.3) < 55) sc -= 90*th.w;
    }
    let dmin = 1e9;
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < dmin) dmin = de;
      if (de < 100) sc -= (100-de)*1.1;
    }
    if (dmin > 130 && dmin < 300) sc += 25;
    for (const e of enemies) {
      const am = Math.atan2(my-e.y, mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am)) < 0.3 && dist(mx,my,e.x,e.y) < 450)
        sc += 35*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp*0.75 ? 90+(s.maxHp-s.hp)*1.1 : 12;
      else if (p.type === 'shield') val = (s.shield||0) < 1 ? 110 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 55;
      if (val <= 0 || dp > 430) continue;
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr-25) continue;
      const path = cast(mx,my,p.x,p.y,8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y-my, p.x-mx);
      sc += val*(threats.length ? 0.55 : 1)*Math.cos(wrap(h-pa))*(1-dp/520);
    }
    if (hill && hill.active) {
      sc += 45*Math.cos(wrap(h - Math.atan2(hill.y-my,hill.x-mx)));
      if (dist(px,py,hill.x,hill.y) < hill.radius*0.8) sc += 20;
    }
    sc += 100*Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = bestH;

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1)*0.7;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > 2.2) {
      move = -1;
      turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff/memory.der.turnPerFrame, -1, 1);
      move = ad < 0.55 ? 1 : (ad < 1.4 ? 0.55 : 0.25);
    }
  }

  let say;
  if ((s.kills||0) > (memory.kills||0) && tick - memory.lastSayTick > 120) {
    say = '这发不空转，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return {move:clamp(move,-1,1), turn:clamp(turn,-1,1), aimAngle:aimAng, fire:fire, ...(say ? {say:say} : {})};
}
```