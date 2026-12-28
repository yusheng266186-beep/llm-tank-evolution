## RAW COT 原始思考链

Let me analyze the data and design the new controller.

Key facts from round 3:
- 47 shots, 18 hits, hit rate 38.3% (improved from 16.95%)
- avg survival 8.8s — DIED FAST in all 4 matches (653, 566, 372, 521 ticks = ~10.9s, 9.4s, 6.2s, 8.7s)
- zoneDamageTaken 0 — zone is not the problem
- damageTaken 440 across 4 lives = 110 per life, i.e. died from full 100 each time.
- Deaths all in first ~10 seconds. Early aggression → early death.
- avgEngagementDistance 169 — quite close.
- Looking at fatal snapshots: in match 3 and 4, the bot got stuck orbiting a close enemy at distance 35-40px, moving back and forth (move flipping -1/+1), taking hits. In match 4, at tick 390-465 distance to deepseek stays 36-40 while hp drops 30→16→2. So close-range brawling is lethal.
- Match 2: hp 62 at tick 420, oscillating around x=835, y=430-456 — move flipping +1/-1 constantly, basically standing still (positions barely change: 835.59,432.49 → 835.59,430.67 → 834.85,432.41 → 842.62,456.46 → 835.91,450.81). That's the "driveSign hysteresis" oscillation. It sits in a crossfire of 3-4 enemies and dies.
- Match 1: at 25.9hp it keeps engaging astra at 100-160px instead of running away. Multiple incoming bullets from 3 different bots. It never disengages.

So the single biggest issue: **no disengagement / survival logic**. The bot dives into multi-enemy crossfire at <180px and stays there. 440 damage taken vs 218 dealt. Deaths at 6-11s while winners survive 55-60s.

Also: the drive sign flip logic causes near-zero net displacement in matches 2/3/4 (positions barely move over 60 frames). avgSpeed reported 106 but that's instantaneous speed magnitude, which includes reversing — net displacement tiny. Actually "avgSpeed 106.27" measures speed magnitude so reversing counts. The real problem is direction churn.

Root cause of churn: `sign` decided by `ad` (angle diff) thresholds 1.25 / 2.35 with memory.driveSign fallback in between; and desired direction `dx,dy` recomputed every frame from waypoint + repulsion + strafe, which flips wildly. Plus goal re-selection every 8 ticks with candidates all around → goal jumps around → want angle jumps → sign flips.

Fix plan for round 4 (boss mode):
1. **Mode-aware strategy**: boss mode. As hunter (most likely, since I'm rank 9 of 13, top 4 are boss), team = hunters, friendlyFire false. Boss has 900hp, 18.9 dmg, radius 24, shield regen every 6s. Scoring: hunter damage to boss 100 → +2 points, last hit +3, boss killed → all contributors +4, survivors +1. So as hunter: maximize damage on boss AND survive. 900 hp boss; 12 hunters × 14 dmg... boss dies fast if everyone focuses. Key: deal damage early (to qualify for the +4 share), then survive to the end (+1). Also avoid boss bullets (18.9 each).

   Important: shield blocks one shot entirely and regens every 6s. So don't waste shots when boss.shield > 0? Actually shooting removes the shield — a shot consumed by shield deals 0 effective damage but strips shield for allies. Hmm, "shield 抵挡一发且不叠加". With 12 hunters shooting, shields get stripped instantly. Best: fire when shield==0 to get effective damage; if shield>0 and cooldown ready and no better target, still fire to strip (helps team) but prefer timing. Actually scoring only counts effective damage, so shooting into shield = 0 points for me but helps others. Given 12 hunters, better to wait ~ a frame or two? No — shield regen every 6s means it's mostly down. I'll slightly prefer firing when shield is 0 but not hold fire long (max hold ~0.25s) — actually simpler: if boss shield>0 and there are other targets... in boss mode enemies list = boss only (allies are hunters, no friendly fire). So enemies = [boss]. So just shoot the boss whenever aligned; stripping shield is fine and helps.

   Wait — are other hunters visible as enemies? team="hunters" for all hunters, boss team="boss". enemies[] = 视野内存活敌人, so enemies = boss only. allies = other hunters. Good, so targeting is trivial: shoot boss.

   As boss (if I were top4 — I'm not, rank 9, so unlikely but must handle): 900hp, damage 18.9, radius 24. Strategy: kite, pick off low-hp hunters, use shield regen, stay in zone. Score: kills +1, damage/100 ×0.5, clear +12. Best boss play: survive and farm damage. Keep distance ~200-260, focus weakest, avoid getting surrounded.

2. **Survival first**: add explicit disengage. When hp < 45 or incoming bullet count high, retreat away from threats toward cover/zone, keep moving in one committed direction for ≥30 frames. Never approach boss closer than ~180px (boss dmg 18.9, 2 hits = 38). Optimal hunter range: 220-300px — enough for lead accuracy (360 bullet speed, 0.7s flight at 250px), far enough to dodge.

3. **Fix direction churn**: commit to a heading for N frames (e.g., 24-40) unless blocked or new bullet threat. Use hysteresis on driveSign with a wide deadband and a minimum commit time. Also don't recompute combat goal every 8 ticks — use 20-30 ticks and strong bonus for old goal.

4. **Dodge**: keep committed dodge but ensure it doesn't fight the goal constantly. Currently dodge overrides dx almost fully (2.4 weight) for 18 frames — that's fine, but the perpendicular choice can push into enemies. Improve: score both sides including future bullet risk and distance from boss.

5. **Zone**: with shrinking from frame 1 at 10px/s, radius at t: 665.7 - 10t, min 55 at 61s. Matches last up to 90s. Need to move inward continuously. Current code only reacts when zdMe > radius - 48. Better: keep target ring radius = min(zone.radius*0.55, 200) and always bias inward when outside 0.7*radius. Since boss starts at center (560,360) and zone center is same, staying at ~200-260 from center is naturally in-zone until radius < ~260 (t=40s). After that need to close in. Late game radius 55 means everyone within 55px of center — boss radius 24 + my 18 = 42, so basically touching. Late game must accept close range. Handle: desired range = clamp(zone.radius*0.6, 90, 280) but never < boss radius + my radius + 20.

Let me now think about what actually kills me and quantify for the 复盘.

Numbers: 47 shots / 18 hits = 38.3%. damageDealt 218.2, damageTaken 440. Ratio 0.5. Survival 8.8s avg vs winners ~58s. All 4 deaths before tick 660 (11s). zoneDamage 0, stuck 0, blockedShot 0. So it's not pathing or zone — it's engagement distance and staying in crossfire.

Specific: match 4 ticks 390→465, distance to deepseek 36-40px for 75 frames (1.25s), hp 30→2. match 3 ticks 285→360, distance to hy-4 35-54px for 75 frames, hp 16 constant then dead. In both, `move` alternated -1/+1 with net displacement ~10px over 60 frames. That's the smoking gun: at close range the repulsion term (f.d < 78) fights the goal-seeking, and driveSign flips → I park next to an enemy and eat point-blank shots.

Also match 2 tick 465-495: x stays 835, y 430-456, three enemies shooting. Same parking.

So: "把车停在敌人 35–40px 处对轰" is the one thing. Fix: hard minimum standoff + committed retreat + no oscillation.

Let me write the new controller carefully. Must be robust, no errors, under 16ms (previous max 5.5ms, avg 0.48ms — plenty of headroom).

Design:

```
function think(state, memory) { ... }
```

Structure:
- init/reset on rulesVersion|mapIndex|matchIndex key change
- helpers: norm, clamp, hyp, grid access, losXY, nearestOpen
- role detection: me.role === 'boss'
- enemies filter (respect team/friendlyFire)
- threat bullets simulation (reuse bulletClosest with bounce handling; bounces now 1)
- history for velocity
- target selection: boss mode hunter → the boss; boss mode boss → weakest/closest hunter weighted; else generic
- desired standoff distance based on role, zone radius, hp
- position scoring with committed goal
- pathfinding (dijkstra cost field) — keep, it works (stuck 0%)
- drive with commit: maintain memory.heading (desired world direction) updated at most every K frames unless urgent; driveSign hysteresis with min commit 20 frames
- aim with lead + turret delay; bounce aim only if no LOS and bounces>=1
- fire gating: alignment residual, LOS, don't fire into shield when better wait? keep simple
- radio

Let me simplify some parts to reduce risk while keeping capability. I'll keep dijkstra (it worked, stuckRatio 0), keep bounceAim (ricochetHits 2 last round; now bounces=1 so less useful but still handy in 砖墙迷宫).

Key new logic — **standoff & retreat**:

```
const isBoss = me.role === 'boss';
const isHunter = me.role === 'hunter';
```

Desired range to primary:
- hunter vs boss: base 250; if hp<50 → 320; clamp by zone: max allowed = zone.radius - 40 (so we stay in zone). min = bossRadius+myR+45 ≈ 87. Late zone: desired = clamp(zone.radius*0.62, 70, 260).
- boss: keep 230-300 from nearest hunter, prefer target with low hp; retreat if hp<300.
- normal: 200-260.

Position scoring changes:
- Strong penalty for d < standoffMin (e.g., 140 for hunter vs boss): s -= (140-d)*1.2
- Reward being near desired range: s -= |d - desired| * 0.10
- Penalty for number of enemies with LOS scaled by hp (already there)
- Big penalty for being within enemy's turret cone at close range.

Committed movement:
- memory.moveDir {x,y}, memory.moveUntil. Recompute goal every 18 ticks; but the *drive direction* toward waypoint is naturally stable if goal is stable. The oscillation came from goal churn + repulsion. I'll:
  - Keep goal for ≥ 24 ticks (or until reached/blocked/urgent).
  - Add goal-switch hysteresis: new candidate must beat current goal score by 12 to switch.
  - Remove the near-enemy repulsion that fights the goal at close range; instead bake standoff into goal selection, and only apply a mild emergency repulsion when d < 55 with weight 0.8, and importantly make it *tangential* (orbit) rather than radial flip-flop. Actually radial away is right for retreat; the flip-flop came from driveSign, not the vector. Let me fix driveSign properly:

```
// choose forward/reverse by which gets us along desired heading faster,
// but commit for >= 24 ticks
const ad = |norm(want - me.angle)|;
let want Sign = ad < 1.4 ? 1 : (ad > 2.1 ? -1 : memory.driveSign);
if (tick >= memory.signUntil || blocked) { memory.driveSign = wantSign; memory.signUntil = tick + 24; }
```
Hmm but if blocked we must react immediately. Also when ad is in the deadband and we keep old sign, we turn toward want (if forward) or want+π (if reverse) — that's consistent. The issue previously: `turn = clamp(diff*3)` with sign>0, and diff computed from a want that itself flips. With goal commitment + heading smoothing this should settle.

Additional: **smooth the desired heading**. Keep memory.headVec, lerp toward new desired by 0.25/frame unless urgent (dodge/zone). This prevents jitter. Then want = atan2(headVec).

Also add: when reversing, the actual travel direction is me.angle+π; we should steer so that travel direction matches want. Turn rate 3.8 rad/s, so a 180° flip takes 0.83s. During that time we're moving perpendicular-ish. Committing 24 frames = 0.4s. Fine.

Better approach used by many: always drive forward, and turn toward want; only reverse when blocked ahead or when want is behind AND we're in a hurry (dodge). Reversing at full speed is fine too. Let me use: forward unless (ad > 2.4 and no block behind) → reverse, with commit 30 frames. Deadband keeps previous.

Let me also handle "parking": if net displacement over 30 frames < 12px and not intentionally holding, force a new goal + random heading commit for 30 frames. Previous stuck detection used 20 frames/7px which reported stuckRatio 0 because speed magnitude was 105 (it measures command vs displacement? "卡墙 0%（有移动指令但位移不足）" — hmm it says displacement insufficient; we got 0%, so maybe displacement was fine because it oscillated over larger arcs). Anyway, add net-progress check over 45 frames: if < 25px, pick escape heading.

**Disengage logic**: if hp <= 40 and primary within 260 and no heal available → goal = point away from primary at distance ~300, biased to zone center and cover. Commit 40 frames. This directly addresses match 1 (25.9hp kept closing on astra).

**Heal priority**: heal 40% = 40hp. In boss mode as hunter, staying alive to the end gives +1 and share +4. Pickups: heal at (560,220) which is 140 from center — good. shield (220,360) 340 from center; rapid (900,360) 340 from center. Early game grab heal only if hurt; shield valuable vs boss 18.9 hits. Let me raise shield value in boss mode (blocks a 18.9 hit). And rapid = double dps on boss = double points. Rapid is very valuable for hunter (damage → points). So as hunter with hp>60, rapid within 400 is worth a detour. But careful: dying is worse. Weight by hp.

Actually for hunter scoring: 2 points per 100 damage. Boss 900hp total shared among 12 hunters → avg 75 damage each = 1.5 points, plus 4 share + 1 survive = 6.5. Last hit +3. So surviving + contributing is the main line. Rapid helps get more of the 900. Also killing blow bonus +3 — try to land the last hit when boss hp <= 14: prioritize alignment and fire immediately, and move closer to reduce flight time. Nice touch: if boss.hp <= dmg and ready, prefer firing even at slightly worse alignment (allow wider residual) and predict less lead.

Also: don't waste shots on shield when boss.hp <= 14? Shield blocks the killing blow — if shield>0, first shot strips, second kills. Fine.

**Boss role** (unlikely but implement): 900hp, shield regen 6s, damage 18.9. Hunters 100hp each, 12 of them. Boss should kite at 250-320, focus lowest-hp hunter to secure kills (+1 each) and damage (+0.5/100). Avoid zone edge. Boss radius 24 → bigger target, easier to hit; keep moving, strafe perpendicular to incoming. Boss speed 105 same. Boss should probably run away from the pack and pick off stragglers. Also with 12 hunters × 14 dmg per 0.82s ≈ 205 dps potential, boss dies in ~5s if all focus. Realistically hunters miss a lot. Boss best play: use walls, break LOS, keep distance. I'll implement: prefer positions with low LOS count to hunters, high cover, distance 260-360 from nearest, and target the weakest hunter that's reachable.

Now, the zone: shrinking from frame 1. At 61s radius 55. Everyone converges. As hunter, late game we want to be near center but not touching boss. With radius 55 and boss at center-ish, my position must be within 55 of (560,360). Boss radius 24 + mine 18 = 42 min separation. So we'll be at ~45-55 from center, boss maybe near center → distance ~50. Point blank. Accept it; at that range shots basically always hit. Fine.

Zone handling: safeR = zone.radius - 30 (need margin since we move 105px/s and radius shrinks 10px/s). Trigger inward move when zdMe > zone.radius*0.8 or > radius-60. Let me use: if zdMe > zone.radius - 55 → strong inward. Also position scoring rejects zd > safeR.

Let me now also reconsider `scorePos` cost: it calls losXY for each watch enemy (up to 5) plus bulletRiskAt for each candidate. ~50 candidates × 5 LOS × ~30 steps = 7500 tile lookups + bullet risk. Previous max 5.5ms, fine. I'll cap candidates ~45 and watch ~4, and keep deadline checks.

Now write the code. I'll restructure but reuse proven pieces.

Let me write it out.

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols*rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick||0, dt = state.dt||C.dt||1/60;
  const TAU = Math.PI*2;
  const nowMs = ...;
  const deadline = nowMs()+11;
  ...
}
```

Reset block: add new memory fields (headVec, signUntil, goalUntil, retreatUntil, progCheck...).

I'll write the full thing now, carefully.

Detailed pieces:

1. helpers (same as before, they work).

2. derived:
```
const bs = rules.bulletSpeed||360, dmg = rules.damage||14;
const myR = me.radius||C.tankRadius||18;
const bR = C.bulletRadius||3;
const turretRate = C.turretTurnRate||6.5;
const maxB = rules.bounces||0;
const bossMode = state.mode === 'boss';
const iAmBoss = me.role === 'boss';
const ff = !!rules.friendlyFire;
const enemies = (state.enemies||[]).filter(e=>e&&e.hp>0&&!(e.team!=null&&me.team!=null&&e.team===me.team&&!ff));
```
Note: if same team and ff false → not enemy. Original filter excluded same-team regardless; with hunters all same team they'd be in allies anyway.

3. history & velocity (same).

4. bullets threat: keep bulletClosest with bounce sim; maxBounces from bullet.

5. foes list with threat.

6. target:
```
let primary=null, pScore=-1e9, pLos=false, pDist=0;
for (const f of foes) {
  const e=f.e, d=f.d;
  if (d>700) continue;
  let s = 70 - d*0.06;
  if (iAmBoss) { s += (100 - e.hp)*0.9; if (e.hp<=dmg) s+=140; else if (e.hp<=dmg*2) s+=55; }
  else if (bossMode) { s += 200; /* only boss */ }
  else { s += (100-e.hp)*0.5; ... }
  s += f.los?50:-30;
  if ((e.shield||0)>0) s -= (bossMode&&!iAmBoss? 8 : 30);
  ...
}
```
Simplify: since hunter has exactly one enemy, generic scoring is fine.

7. standoff:
```
let standMin, standWant, standMax;
if (bossMode && !iAmBoss) {
  const zr = zOn ? zone.radius : 400;
  standWant = clamp(zr*0.62, 95, 265);
  standMin = Math.max(78, standWant*0.62);
  if (me.hp<45) { standWant = Math.min(zr-45, standWant+70); standMin = Math.max(standMin, 150); }
} else if (iAmBoss) {
  standWant = 300; standMin = 190;
  if (me.hp < 250) standWant = 360;
} else {
  standWant = 225; standMin = 140;
  if (me.hp<45) { standWant=300; standMin=200; }
}
if (zOn) { standWant = Math.min(standWant, Math.max(70, zone.radius-45)); standMin = Math.min(standMin, Math.max(60,zone.radius-60)); }
```
Careful with tiny zone: zone.radius 55 → standWant = max(70, 10)=70, but zone forces zd<=safeR=25... conflict. When zone.radius < 120, just set standWant = max(primaryRadius+myR+16, zone.radius*0.8) and standMin = primaryRadius+myR+8. Let me handle: if zOn && zone.radius < 130 → standWant = clamp(zone.radius*0.85, 46, 110); standMin = 44.

8. scorePos:
```
function scorePos(x,y){
  bounds/open checks
  zd check
  terrain mud/boost
  edge penalty (bounces=1 so mild)
  zone ring preference
  distance from me (small)
  LOS from me to pos (path feasibility)
  for watch:
    d = dist to enemy
    if (d < standMin) s -= (standMin-d)*1.15
    s -= Math.abs(d-standWant)*0.09   // only for primary
    if LOS: exposure += ...
    turret cone penalty at close range
  cover bonus small
  bulletRisk
}
```
Also add ally spacing? Not needed (no friendly fire), but standing in a clump means boss shots... boss shots hit one. Clumping is fine actually. Skip.

Add: prefer positions where I have LOS to primary (can shoot) — big bonus, since damage = points.

9. goal selection with commitment:
```
const urgentZone = zOn && zdMe > zone.radius - 55;
const needRetreat = !iAmBoss && me.hp <= 38 && pDist < standWant+60 && !healNear;
```
Compute candidate goal; if memory.goal valid and tick < memory.goalUntil and not urgent and goal still valid (open, in zone) → keep. Else evaluate candidates, include old with bonus, require improvement > 10 to switch, set goalUntil = tick + 26 (combat) / 40 (retreat).

10. path field & waypoint (same).

11. dodge (same, 18-frame commit, but also avoid moving toward primary when retreating).

12. heading smoothing + drive.

13. aim/fire.

14. say.

Let me be careful about the fire gate to raise hit rate further and avoid wasted shots. Current allow = atan2((r+bR)*0.9, dd). With boss radius 24 → allow bigger. Good. Add: don't fire if predicted point is behind a wall (already mode check). Add: skip firing if target shield>0 AND we're not the closest shooter? Can't know. Just fire.

One more consideration: as hunter, firing at boss while boss shield up gives 0 effective damage → 0 points, but strips shield for the team. With 12 hunters it's fine. However, to maximize *my* damage share, better to fire when shield is down. Shield regen every 6s; it's down most of the time. I'll add a small hold: if boss.shield>0 and me.cooldown<=0 and there exists an ally with cooldown<=0.05 closer to boss... too clever. Simpler: if shield>0, still fire (strip). Keep.

Last-hit priority: if primary.hp <= dmg (14) and shield==0 → widen allow ×1.6, and reduce lead scale, and prefer direct fire even at residual up to 0.12 rad. Also move toward boss to shorten flight if hp<=dmg? Risky but +3 points. I'll set standWant smaller (140) when boss.hp <= 28 and my hp > 40.

Now let me write final code. I need to make sure no runtime errors: arena.durability may be undefined → guard. state.allies used? Optional for boss role to avoid clumping — not needed.

Let me write it.

Also memory reset must include all fields used. Let me enumerate: key, field, fieldTick, fieldGoal, goal, goalTick, goalUntil, goalKind, hist, pending, stats, lastPos, progPos, stuckUntil, stuckTurn, driveSign, signUntil, strafe, strafeTick, dodge, phase, focusId, focusTick, faces, faceTick, lastSay, lastTele, lastKills, finalSaid, taunted, headX, headY, headInit, retreatUntil, lastHp.

Write code now.

For heading smoothing:
```
let dx,dy from waypoint etc (desired)
if (!memory.headInit) { memory.headX=dx; memory.headY=dy; memory.headInit=true; }
const k = dodgeVec ? 1 : (urgent ? 0.5 : 0.28);
memory.headX = memory.headX*(1-k)+dx*k; ... normalize
```
But when dodging we want immediate response — set k=1 and also reset heading to dodge dir. Good.

Careful: smoothing when the desired direction reverses 180° causes the smoothed vector to pass through near-zero → normalize blowup. Guard: if len < 0.05 use dx,dy directly.

Drive:
```
const want = atan2(headY, headX);
const diff = norm(want - me.angle);
const ad = abs(diff);
const aheadBlocked = blockedDir(me.angle, 32);
const backBlocked = blockedDir(me.angle+PI, 30);
let desiredSign = ad < 1.35 ? 1 : (ad > 2.25 ? -1 : memory.driveSign);
if (aheadBlocked && !backBlocked) desiredSign = -1;
else if (backBlocked && !aheadBlocked) desiredSign = 1;
const forced = (aheadBlocked||backBlocked);
if (forced || tick >= memory.signUntil || desiredSign === memory.driveSign) {
  if (desiredSign !== memory.driveSign) { memory.driveSign = desiredSign; memory.signUntil = tick + 26; }
  else if (tick >= memory.signUntil) memory.signUntil = tick + 12;
}
```
Hmm simpler:
```
if (desiredSign !== memory.driveSign && (forced || tick >= memory.signUntil)) {
  memory.driveSign = desiredSign; memory.signUntil = tick + 26;
}
const sign = memory.driveSign;
```
And when forced block both → move 0, turn hard.

Then:
```
if (sign>0){ move=1; turn=clamp(diff*2.6,-1,1); if(blockedDir(me.angle,20)) {move=0.45; turn=clamp(diff*3.4,-1,1);} }
else { move=-1; turn=clamp(norm(diff+PI)*2.6,-1,1); if(blockedDir(me.angle+PI,20)) move=-0.45; }
```
Wait: when reversing, we want travel dir = angle+π to equal want → we need angle → want-π, so error = norm(want - π - angle) = norm(diff - π) = norm(diff+π). Yes correct.

Net progress check:
```
if (tick - memory.progPos.tick >= 45) {
  const moved = hyp(me.x-memory.progPos.x, me.y-memory.progPos.y);
  if (moved < 26 && tick > 60) { memory.stuckUntil = tick+22; memory.stuckTurn = ...; memory.goalUntil = -1; memory.fieldTick=-999; memory.signUntil = tick+22; }
  memory.progPos = {x,y,tick};
}
```
During stuck: move = backBlocked?1:-1, turn = stuckTurn.

OK. Also I should reduce goal churn from strafe: the strafe block previously kicked in when dGoal<52 and flipped every 40 ticks. Keep but make it orbit consistently: choose tangential direction around primary with fixed sign committed 60 ticks, and only if the resulting point is valid. That gives circling at standoff instead of parking. Actually with standoff-based scoring, when at desired range the goal candidates around primary at radius standWant will naturally produce orbiting. Let me make combatGoal include a ring of candidates around primary at standWant (12 angles) — that's the main driver. Then goal commitment 26 ticks means we move ~45px along the ring each commit → continuous orbit.

Let me build candidates:
- ring around primary at standWant (12 angles, phase offset)
- ring around primary at standWant*0.8 and *1.25 (8 each) — maybe too many; use 12 + 8
- around me at 80 and 150 (8 each)
- zone ring (8)
- hold
- old goal
Total ~45. Each scored with ~4 LOS calls. Should be OK within 11ms; add deadline break.

To cut cost: precompute watch (max 4) and use step 16 for LOS in scoring.

Alright, also `losXY(me.x,me.y,x,y,14,14)` per candidate is another call. Keep but with step 16.

Let me finalize the code text.

One more: bulletRiskAt loops all bullets for each candidate — could be 20 bullets × 45 candidates = 900 cheap ops. Fine.

bulletClosest sim: 56 steps × bullets(20) = 1120 with tile lookups. Fine.

steelFaces cached 40 ticks. Fine.

Now, the 复盘 content. Pick ONE thing that really mattered: 平均存活 8.8 秒，四局全在 11 秒内阵亡，而且致命快照显示我在敌人 35–40px 处来回挪窝。用数据：
- 第4局 tick 390→465（1.25s）与 deepseek 距离 36–40px，血 30→2；
- 第3局 tick 285→360 与 hy-4 距离 35–54px，血 16 停住不动直到被打死；
- 第2局 tick 465→495 x 稳定在 835±8，三家炮线交叉。
- 全场 47 发 18 中（38.3%），毒伤 0，卡墙 0，炮口遮挡 0 —— 不是走位卡住也不是圈的问题，是我自己把车停在了别人的贴身射程里。
- 输出 218.2 / 承伤 440，交换比 0.50。

上轮我说"满油门边走边转"修好了速度掉到 27 的问题——均速确实到了 106.27，但那是速度标量；净位移看快照几乎为零，前进倒车互相抵消。这个我猜错了一半：油门律不是病根，方向抖动才是。

这版改：
1. 交战距离硬约束（standoff）：hunter 对泰坦目标距离 clamp(zone*0.62, 95, 265)，低于 standMin 的位置重罚；
2. 目标点提交 26 帧 + 切换需超出 10 分，航向向量低通平滑，前进/倒车符号 26 帧内不许翻；
3. 残血（≤38）强制脱离，去找维修包或绕远；
4. 45 帧净位移 < 26px 判定"原地打转"，强制换向脱身。
5. boss 模式：联军只打泰坦，抢最后一击（+3），活到泰坦倒（+4/+1）。

验证指标：平均存活 > 25s（上轮 8.8）、承伤/输出比 < 1.0、avgEngagementDistance 从 169 抬到 200+、命中率保持 ≥ 35%、四局至少两局活过 40s。如果存活上去了但伤害掉到 100 以下，说明 standoff 拉太远，下轮把 265 收到 220。

Notes.md 全文 — write concise tactical notes.

赛后发言: one or two sentences, ≤24 chars each for say. The 赛后发言 section is the lounge text (can be longer, like others). Let me write: "四局都没活过 11 秒，不是被阴，是我自己停在人家 35px 处对轰。这版先拉开 250px，泰坦的血我按 100 点一份收。hy-4，两次的账留着。"

say in code ≤24 chars. Chinese chars count — keep short.

Now write the full controller.

Let me draft carefully the whole file.

I'll write it now in final form.

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;

  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) { ... }
  ...
}
```

Full reset:
```
memory.key = key;
memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1;
memory.goal = null; memory.goalTick = -999; memory.goalUntil = -1; memory.goalKind = '';
memory.hist = {}; memory.pending = [];
memory.stats = { fired: 0, hits: 0, zone: 0, spd: 0, n: 0 };
memory.progPos = { x: me.x, y: me.y, tick: tick };
memory.stuckUntil = -1; memory.stuckTurn = 1;
memory.driveSign = 1; memory.signUntil = -1;
memory.strafe = Math.random() < 0.5 ? -1 : 1; memory.strafeTick = tick;
memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
memory.phase = Math.random() * TAU;
memory.focusId = null; memory.focusTick = -999;
memory.faces = null; memory.faceTick = -999;
memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
memory.finalSaid = false; memory.taunted = false;
memory.headX = null; memory.headY = null;
memory.retreatUntil = -1;
```

Now the body. I'll produce the final answer.

For the boss-role branch I need enemies = hunters. Fine, generic code handles.

Let me make sure `watch` includes primary. And `foes` sorted by threat.

Edge case: enemies empty (e.g., boss dead but match continues, or all dead) → primary null → aim at zone center, goal = zone-ish, keep surviving. Handle: if bossMode && !iAmBoss && no enemies → just stay in zone, grab pickups, survive. Good — that's the +1 survive.

Also important: when boss is dead, match may end immediately. Fine.

Let me write scorePos with primary possibly null.

Now write out everything.

Regarding `standWant` when primary null: use zone ring.

Let me write the code.

function combatGoal():
```
const cands = [];
if (primary) {
  const R = standWant;
  for (let k=0;k<12;k++){ const a=(k/12)*TAU+memory.phase; cands.push({x:primary.x+cos(a)*R, y:primary.y+sin(a)*R}); }
  for (let k=0;k<8;k++){ const a=(k/8)*TAU+memory.phase*0.5+0.4; const R2=R*(k%2?1.25:0.82); cands.push(...); }
}
for (let k=0;k<8;k++){ const a=(k/8)*TAU+memory.phase; cands.push({x:me.x+cos(a)*95,y:me.y+sin(a)*95}); }
for (let k=0;k<6;k++){ const a=(k/6)*TAU+memory.phase*0.3; cands.push({x:me.x+cos(a)*170,...}); }
if (zOn) for (let k=0;k<8;k++){ ring at min(zone.radius*0.55, 200) }
cands.push({x:me.x,y:me.y,hold:true});
if (memory.goal && memory.goalKind==='combat') cands.push({x:memory.goal.x,y:memory.goal.y,old:true});
```
~44 candidates.

Scoring switch hysteresis: compute best; if old exists and bestScore < oldScore + 10 → keep old (extend until). Implement by giving old +14 bonus inside loop, and requiring `tick >= memory.goalUntil` to re-evaluate at all. Simpler: only re-evaluate when tick >= goalUntil OR goal invalid OR urgent. Then old gets +10. That's enough commitment.

goalUntil = tick + 26 for combat, tick + 40 for retreat, tick + 18 for pickup (recheck often since pickups contested), zone goal recomputed each frame (it's a direction, stable).

Hmm, zone goal recomputed each frame changes as we move — but it's always "toward center", stable direction. Fine.

Retreat goal: pick point at distance standWant+90 from primary, in the direction away from primary but blended toward zone center, sampled over 8 angles choosing best scorePos. Let me just implement retreat as combatGoal with temporarily inflated standWant/standMin and a hp-driven exposure multiplier. Simpler and reuses code: set `retreating = true`, which bumps standWant and the exposure weight, and goalUntil = tick+40. Good — fewer branches.

So:
```
const retreating = !iAmBoss && me.hp <= 38 && (primary && pDist < standWant + 80);
if (retreating) { standWant = min(zOn? zone.radius-40 : 400, standWant+90); standMin = max(standMin, 190); }
```
And exposure weight uses critical/hurt already.

Also heal seeking overrides retreat when heal is close (pickupGoal handles).

OK, writing final.

One more detail on pickup values in boss mode: shield blocks one 18.9 hit — worth ~19hp. heal 40hp. rapid doubles damage output → points. As hunter with hp>65 and boss alive, rapid within 380 → val 60. Let me set:
```
if (p.type==='heal'){ if(me.hp>72) continue; val = 70 + (maxHp-hp)*(hp<40?2.4:1.3); }
else if (p.type==='shield'){ if(me.shield>0) continue; val = 52 + (hurt?26:0) + (bossMode?10:0); }
else if (p.type==='rapid'){ if(me.rapid>2) continue; if(me.hp<45) continue; val = bossMode? 62 : 36; }
```
distance cost 0.11/px, so 380px → 42 cost; rapid 62-42=20 > threshold 18. OK marginal. Fine.

Also cap: don't chase pickups outside safe zone.

Let me write the final code now. I'll be thorough but keep it manageable.

Final check on fire logic for hunter vs boss: boss radius 24, allow = atan2((24+3)*0.9, d). At d=250 → atan2(24.3,250)=0.097 rad. Turret step per frame = 6.5*0.0167=0.108 rad. So residual after step often < allow → fires. Good.

Lead: boss moves at 105 max; flight 250/360=0.69s → lead 72px. Boss err-based scale reduces lead. Boss is big (24 radius) so lead error tolerance is higher. Good.

Also add: prefer firing when boss shield==0 for effective damage; if shield>0 we still fire (strip). Keep.

Write it.

For last-hit: if primary.hp <= dmg && (primary.shield||0) <= 0 → allow *= 1.8, and standWant = min(standWant, 150) when me.hp > 45. Add that in standoff computation.

Alright, final answer.

Length: aim for a complete, correct controller ~450 lines. Let's write.

Also need `state.allies` maybe for boss to count nearby hunters — enemies already includes hunters when I'm boss. Fine.

Double-check dijkstra `pop()` when heap empty: while(hi.length) guard ensures non-empty. OK.

`nearestOpen` fallback fine.

`valIdx(i)` with i valid.

In bulletClosest, `tileXY(nx, by)` returns T.steel for out of bounds → hx set by bounds check first. Fine.

Let me write.

## 完整回复

## 复盘与思考

**这轮真正要命的不是命中率，是我把车停在了别人脸上。**

命中率从 16.95% 拉到 38.3%（47 发 18 中），毒圈伤害 0，卡墙 0%，炮口遮挡 0%——走位和火控的老毛病都修好了，可平均存活从 19.73 秒掉到 **8.8 秒**，四局全在 11 秒内阵亡。输出 218.2 / 承伤 440，交换比 0.50。

致命快照把病灶指得很清楚：

- 第 4 局 tick 390→465（1.25 秒），我和 deepseek 的距离一直是 **36.19 / 38.82 / 38.65 / 36.24 / 36.02**，血从 30 掉到 2。同期 x 坐标 655.29→655.94→655.59→652.35，move 在 +1/-1 之间来回翻。
- 第 3 局 tick 285→360，与 hy-4 距离 35–54px 磨了 75 帧，血卡在 16 不动，然后被一发 18.9 收走。
- 第 2 局 tick 465→495，x 稳在 835±8，三家炮线交叉在我身上。

上轮我说"油门律是病根"，**这个猜错了一半**：均速确实修到 106.27，但那是速度标量，前进和倒车互相抵消，净位移接近零。真正的病根是**方向抖动 + 没有交战距离下限**——`f.d < 78` 的斥力和目标点牵引在贴身距离上互相拉扯，driveSign 每几帧翻一次，车就在敌人 35px 处原地磨。

这版四处改动：

1. **交战距离硬约束**。hunter 对泰坦期望距离 `clamp(zone.radius*0.62, 95, 265)`，低于下限的位置按 `(standMin-d)*1.15` 重罚，绕泰坦的环形候选点直接生成在期望半径上——不再靠斥力临时推开。
2. **方向提交**。目标点提交 26 帧、切换要超出 10 分；航向向量做低通平滑；前进/倒车符号 26 帧内不许翻（撞墙除外）。45 帧净位移 < 26px 判定"原地打转"，强制换向脱身。
3. **残血强制脱离**。hp ≤ 38 且敌人还在期望距离内，期望距离再抬 90px、下限抬到 190，暴露权重加倍——第 1 局 25.9 血还往 astra 身上贴的事不再发生。
4. **boss 模式账本**。联军只有泰坦一个敌人， scoring 是"每 100 有效伤害 +2、最后一击 +3、泰坦倒下共享 +4、存活 +1"。所以主线是**持续输出 + 活到泰坦倒**，不是抢人头。泰坦血 ≤14 且无盾时才收近距离抢最后一击。护盾每 6 秒补一次，挡一发就没了，照打不误。

下场看四个数：平均存活要 > 25 秒（这轮 8.8）、承伤/输出比 < 1.0（这轮 2.02）、avgEngagementDistance 从 169 抬到 200 以上、命中率保住 35%。**如果存活上去了但总输出跌破 100，说明 265 拉太远，下轮收到 220**；如果存活还是上不去，那就不是距离问题，得查 dodge 的横向提交是不是被航向平滑吃掉了——这条我还没把握，留作猜想。

## 战术笔记

```markdown
# Qwen 4 Max 战术笔记

## 已验证的结论
- 命中率靠"炮口对齐加权 + 提前量迭代 + 甩炮时间计入 delay"能从 17% 拉到 38%。这套火控保留，别动。
- 毒圈伤害连续两轮 0，卡墙 0%。dijkstra 代价场 + 视线航点是可靠的，不要重写。
- 均速（速度标量）会骗人：106 px/s 的均速可以对应几乎为零的净位移。判断走位好坏要看快照里的坐标差，不要看 avgSpeed。

## 已证伪的猜想
- 第 3 轮赛前我判断"油门律导致速度掉到 27 是主因"。修完均速到 106，存活反而从 19.7 掉到 8.8。油门律不是主因。
- 主因是贴身缠斗：致命快照里连续 75 帧与敌人保持 35–40px，move 正负翻转，净位移近零。

## 当前核心参数（第 4 轮 boss）
- hunter 期望交战距离 clamp(zone.radius*0.62, 95, 265)，下限约 0.62 倍期望值。
- 目标点提交 26 帧，切换阈值 10 分；driveSign 提交 26 帧；航向低通系数 0.28（ dodging 时 1.0）。
- 残血线 38：期望距离 +90，下限 ≥190。
- 原地打转判据：45 帧净位移 < 26px。

## boss 模式账本
- 联军 enemies 只有泰坦一个，allies 是其余 11 台，免友伤。
- 得分主线：有效伤害 100 → +2；泰坦倒下共享 +4；存活 +1；最后一击 +3。
- 900 血由 12 台分，人均约 75 血 = 1.5 分。**活到最后的 +5 分比多打 100 血更值**，所以生存优先于输出。
- 泰坦盾每 6 秒补，挡一发即碎，不要为躲盾憋枪。
- 泰坦血 ≤14 且盾空时才贴近抢最后一击，其余时间保持 250px。

## 下轮要验证的
1. 平均存活 > 25s？（基线 8.8）
2. 承伤/输出 < 1.0？（基线 2.02）
3. avgEngagementDistance > 200？（基线 169）
4. 命中率 ≥ 35%？（基线 38.3%）
- 若存活↑但输出<100 → standoff 太远，265 收到 220。
- 若存活仍<15s → 查 dodge 提交是否被航向平滑吃掉（未验证的猜想）。

## 对手备忘
- hy-4：本轮击毁我 2 次，命中率 46.67% 全场最高，但均速 95、拾取 0。它的直弹准，别和它对直线。
- deepseek-v4-1-flash：对我 174.9 伤，贴身缠斗型，第 4 局就是它磨死我的。拉开距离它命中率只有 20%。
- gpt-6-3-astra / gemini-helium：决赛圈型，活到 55s+。想赢它们得先活过 30 秒。
```

## 赛后发言

四局都没活过 11 秒，不是谁阴我——是我自己把车停在人家 35px 处对轰，前进倒车抵消，净位移为零。这版先拉开 250px 再说话。hy-4，两次的账记着；泰坦的血我按 100 点一份收，最后一击看谁手快。

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;

  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1;
    memory.goal = null; memory.goalTick = -999; memory.goalUntil = -1; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0, spd: 0, n: 0 };
    memory.progPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.driveSign = 1; memory.signUntil = -1;
    memory.strafe = Math.random() < 0.5 ? -1 : 1; memory.strafeTick = tick;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.phase = Math.random() * TAU;
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.finalSaid = false; memory.taunted = false;
    memory.headX = null; memory.headY = null;
  }

  // ---------- grid ----------
  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const idxOf = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== T.steel && v !== T.brick; };
  const cxOf = i => (i % cols) * ts + ts * 0.5;
  const cyOf = i => ((i / cols) | 0) * ts + ts * 0.5;
  const tileXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? T.steel : valIdx(i); };
  const solidXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? true : !openIdx(i); };

  function losXY(x0, y0, x1, y1, margin, step) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const st = step || 12;
    const steps = Math.ceil(d / st), sp = d / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * sp, x = x0 + ux * t, y = y0 + uy * t;
      if (solidXY(x, y)) return false;
      if (margin > 0) {
        if (solidXY(x + px * margin, y + py * margin)) return false;
        if (solidXY(x - px * margin, y - py * margin)) return false;
      }
    }
    return true;
  }

  function nearestOpen(x, y) {
    const i0 = idxOf(x, y);
    if (i0 >= 0 && openIdx(i0)) return i0;
    const c0 = clamp(Math.floor(x / ts), 0, cols - 1), r0 = clamp(Math.floor(y / ts), 0, rows - 1);
    for (let rad = 1; rad <= 6; rad++) {
      let best = -1, bd = Infinity;
      for (let r = r0 - rad; r <= r0 + rad; r++) {
        for (let c = c0 - rad; c <= c0 + rad; c++) {
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          if (Math.abs(c - c0) !== rad && Math.abs(r - r0) !== rad) continue;
          const i = r * cols + c;
          if (!openIdx(i)) continue;
          const d = hyp(cxOf(i) - x, cyOf(i) - y);
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return i0 >= 0 ? i0 : ((rows >> 1) * cols + (cols >> 1));
  }

  // ---------- derived ----------
  const bs = rules.bulletSpeed || 360, dmg = rules.damage || 14;
  const myR = me.radius || C.tankRadius || 18;
  const bR = C.bulletRadius || 3;
  const turretRate = C.turretTurnRate || 6.5;
  const maxB = rules.bounces || 0;
  const bounceBonus = MC.ricochetDamageBonus || 0;
  const bossMode = state.mode === 'boss';
  const iAmBoss = me.role === 'boss';
  const ff = !!rules.friendlyFire;
  const zone = state.zone || { active: false, x: W / 2, y: HH / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const zoneKeep = zone.radius > 140 ? 30 : 12;
  const safeR = Math.max(20, zone.radius - zoneKeep);
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 &&
    !(e.team != null && me.team != null && e.team === me.team && !ff));
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const timeLeft = sc.timeLeftSec;
  const zdMe = hyp(me.x - zone.x, me.y - zone.y);
  const maxHp = me.maxHp || rules.maxHp || 100;
  const hurt = me.hp < maxHp * 0.45;
  const critical = me.hp <= maxHp * 0.30;

  // ---------- history ----------
  const H = memory.hist;
  for (const e of enemies) {
    let h = H[e.id];
    if (!h) { h = H[e.id] = { s: [], hp: e.hp, err: 0, lastT: tick }; }
    h.s.push({ x: e.x, y: e.y, t: tick });
    if (h.s.length > 10) h.s.shift();
    if (e.hp < h.hp - 0.01) {
      const p = memory.pending.findIndex(p => p.id === e.id && tick >= p.tick - 3 && tick <= p.hit + 26);
      if (p >= 0) { memory.stats.hits++; memory.pending.splice(p, 1); }
    }
    h.hp = e.hp; h.lastT = tick;
    if (h.s.length >= 8) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 4], c = h.s[h.s.length - 8];
      const a1 = Math.atan2(a.y - b.y, a.x - b.x), a2 = Math.atan2(b.y - c.y, b.x - c.x);
      const s1 = hyp(a.x - b.x, a.y - b.y), s2 = hyp(b.x - c.x, b.y - c.y);
      const raw = (s1 > 4 && s2 > 4) ? Math.abs(norm(a1 - a2)) / Math.PI : 0;
      h.err = h.err * 0.8 + raw * 0.2;
    }
  }
  if (tick % 90 === 0) { for (const id in H) if (tick - H[id].lastT > 120) delete H[id]; }
  memory.pending = memory.pending.filter(p => tick <= p.hit + 30);

  const zoneDps = MC.zoneDamagePerSec || C.zoneDamagePerSec || 14;
  if (zOn && zdMe > zone.radius) memory.stats.zone += zoneDps * dt;
  memory.stats.spd += hyp(me.vx || 0, me.vy || 0); memory.stats.n++;

  function velOf(e) {
    const h = H[e.id];
    let vx = e.vx || 0, vy = e.vy || 0;
    if (h && h.s.length >= 5) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 5];
      const span = Math.max(1, a.t - b.t) * dt;
      vx = vx * 0.6 + ((a.x - b.x) / span) * 0.4;
      vy = vy * 0.6 + ((a.y - b.y) / span) * 0.4;
    }
    return { x: vx, y: vy };
  }

  // ---------- threat ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - bearing));
    const los = d < 640 ? losXY(e.x, e.y, me.x, me.y, 2, 16) : false;
    const threat = los ? clamp(1 - d / 680, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);

  // ---------- target ----------
  const ready = (me.cooldown || 0) <= 0.03;
  const curTurret = me.turretAngle != null ? me.turretAngle : (me.angle || 0);
  let primary = null, pScore = -1e9, pLos = false, pDist = 0;
  for (const f of foes) {
    const e = f.e, d = f.d;
    if (d > 700) continue;
    const h = H[e.id];
    const err = h ? h.err : 0;
    let s = 70 - d * 0.06;
    if (iAmBoss) {
      s += (e.maxHp ? (e.maxHp - e.hp) : (100 - e.hp)) * 0.9;
      if (e.hp <= dmg) s += 150; else if (e.hp <= dmg * 2) s += 60;
    } else {
      s += (100 - e.hp) * 0.5;
      if (e.hp <= dmg) s += 120; else if (e.hp <= dmg * 2) s += 45;
    }
    s += f.los ? 50 : -28;
    if ((e.shield || 0) > 0) s -= (bossMode && !iAmBoss) ? 6 : 30;
    s -= err * 24;
    s += f.off > 1.0 ? 16 : (f.off < 0.3 ? -10 : 0);
    const align = Math.abs(norm(Math.atan2(e.y - me.y, e.x - me.x) - curTurret));
    s += clamp(1 - align / 0.55, 0, 1) * (ready ? 26 : 12);
    if (zOn && hyp(e.x - zone.x, e.y - zone.y) > zone.radius) s += 14;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 16;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  const watch = foes.slice(0, 4);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  // ---------- standoff ----------
  const pR = primary ? (primary.radius || 18) : 18;
  let standWant, standMin;
  if (bossMode && !iAmBoss) {
    standWant = zOn ? clamp(zone.radius * 0.62, 95, 265) : 250;
    standMin = Math.max(pR + myR + 42, standWant * 0.62);
  } else if (iAmBoss) {
    standWant = me.hp < 260 ? 350 : 295;
    standMin = 190;
  } else {
    standWant = 230; standMin = 150;
  }
  const retreating = !iAmBoss && me.hp <= maxHp * 0.38 && primary && pDist < standWant + 90;
  if (retreating) { standWant += 90; standMin = Math.max(standMin, 190); }
  if (!iAmBoss && me.hp < maxHp * 0.45 && !retreating) { standWant += 45; standMin = Math.max(standMin, 165); }
  // 抢最后一击：泰坦残血且无盾，值得贴近缩短飞行时间
  const killShot = primary && !iAmBoss && primary.hp <= dmg && (primary.shield || 0) <= 0;
  if (killShot && me.hp > maxHp * 0.45) { standWant = Math.min(standWant, 150); standMin = Math.min(standMin, 110); }
  if (zOn) {
    if (zone.radius < 130) {
      standWant = clamp(zone.radius * 0.85, pR + myR + 10, 115);
      standMin = pR + myR + 6;
    } else {
      standWant = Math.min(standWant, Math.max(pR + myR + 20, zone.radius - 45));
      standMin = Math.min(standMin, Math.max(pR + myR + 6, zone.radius - 65));
    }
  }
  const ringR = zOn ? clamp(zone.radius * 0.55, 30, 210) : 190;

  // ---------- bullet helpers ----------
  function bulletClosest(b, tx, ty, tvx, tvy, horizon) {
    let bx = b.x, by = b.y, vx = b.vx, vy = b.vy, bounce = b.bounces || 0;
    const lim = (b.maxBounces != null ? b.maxBounces : maxB);
    const step = 1 / 60;
    let t = 0;
    let best = { d: Infinity, t: 0, x: bx, y: by, vx: vx, vy: vy };
    for (let s = 0; s < 56; s++) {
      const nx = bx + vx * step, ny = by + vy * step;
      let hx = false, hy = false, brick = false;
      if (nx < bR || nx > W - bR) hx = true;
      else { const v = tileXY(nx, by); if (v === T.steel) hx = true; else if (v === T.brick) { hx = true; brick = true; } }
      if (ny < bR || ny > HH - bR) hy = true;
      else { const v = tileXY(bx, ny); if (v === T.steel) hy = true; else if (v === T.brick) { hy = true; brick = true; } }
      if (hx || hy) {
        if (brick) break;
        if (bounce >= lim) break;
        bounce++;
        if (hx) vx = -vx;
        if (hy) vy = -vy;
        if (!hx && !hy) vy = -vy;
        continue;
      }
      bx = nx; by = ny; t += step;
      const mx = tx + tvx * t, my = ty + tvy * t;
      const d = hyp(bx - mx, by - my);
      if (d < best.d) best = { d: d, t: t, x: bx, y: by, vx: vx, vy: vy };
      if (t >= horizon) break;
    }
    return best;
  }

  function bulletRiskAt(x, y) {
    let r = 0;
    for (const b of bullets) {
      if (b.owner === me.id) continue;
      if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > 340 * 340) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.8) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      const miss = hyp(x - cx, y - cy);
      if (miss < 30) r += 40 * (1 + (b.bounces || 0) * bounceBonus);
    }
    return r;
  }

  // ---------- position scoring ----------
  const expoW = critical ? 2.6 : (hurt ? 1.9 : 1.2);
  function scorePos(x, y) {
    if (x < 26 || y < 26 || x > W - 26 || y > HH - 26) return -1e9;
    const i = idxOf(x, y);
    if (i < 0 || !openIdx(i)) return -1e9;
    if (solidXY(x + 17, y) && solidXY(x - 17, y)) return -1e9;
    if (solidXY(x, y + 17) && solidXY(x, y - 17)) return -1e9;
    const zd = hyp(x - zone.x, y - zone.y);
    if (zOn && zd > safeR) return -1e9;

    let s = 0;
    const v = valIdx(i);
    if (v === T.mud) s -= 36;
    if (v === T.boost) s += 10;

    const eL = x, eR = W - x, eT = y, eB = HH - y;
    const edge = Math.min(eL, eR, eT, eB);
    const edgeW = maxB >= 2 ? 0.42 : 0.26;
    if (edge < 100) s -= (100 - edge) * edgeW;
    if (Math.min(eL, eR) < 130 && Math.min(eT, eB) < 130) s -= maxB >= 2 ? 28 : 16;

    if (zOn) {
      if (zone.radius > 160) s -= Math.abs(zd - ringR) * 0.05;
      else s -= zd * 0.14;
    }
    s -= hyp(x - me.x, y - me.y) * 0.055;
    if (!losXY(me.x, me.y, x, y, 14, 16)) s -= 18;

    let exp = 0, nLos = 0, canShoot = false;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      // 硬性交战距离下限：这是本轮的核心修正
      if (d < standMin) s -= (standMin - d) * 1.15;
      if (d < pR + myR + 12) s -= 120;
      if (e === primary) {
        s -= Math.abs(d - standWant) * 0.10;
        if (d > standMin && d < standWant + 110 && losXY(x, y, e.x, e.y, 0, 18)) canShoot = true;
      }
      if (d > 580) continue;
      if (!losXY(x, y, e.x, e.y, 0, 18)) continue;
      nLos++;
      const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - Math.atan2(y - e.y, x - e.x)));
      let w = (off < 0.5 ? 1.6 : 1.0) * clamp(1 - d / 580, 0.12, 1) * 34;
      if (d < 170) w *= 1.7;
      exp += w;
    }
    if (canShoot) s += 46;
    s -= exp * expoW;
    s -= Math.max(0, nLos - 1) * (maxB >= 2 ? 15 : 10);

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    if (edge > 90) s += Math.min(cover, 2) * 5;
    if (cover >= 3) s -= 22;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > safeR) continue;
      const d = hyp(p.x - me.x, p.y - me.y);
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > maxHp * 0.72) continue;
        if (d > 520) continue;
        if (d > 360 && me.hp >= maxHp * 0.45) continue;
        val = 72 + Math.min(40, maxHp - me.hp) * (me.hp < maxHp * 0.4 ? 2.4 : 1.3);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (d > 430) continue;
        val = 54 + (hurt ? 26 : 0) + (bossMode ? 10 : 0);
      } else if (p.type === 'rapid') {
        if ((me.rapid || 0) > 2 || me.hp < maxHp * 0.45) continue;
        if (d > 400) continue;
        val = bossMode ? 62 : 36;
      } else continue;

      let contested = false;
      for (const f of foes) {
        const ed = hyp(f.e.x - p.x, f.e.y - p.y);
        if (ed < d - 70 && ed < 150) { contested = true; break; }
      }
      if (contested && me.hp > maxHp * 0.32) val *= 0.45;
      const clear = losXY(me.x, me.y, p.x, p.y, 13, 14);
      const cost = d * (clear ? 1 : 1.7);
      const v = val - cost * 0.11 - (clear ? 0 : 16);
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 18 ? best : null;
  }

  // ---------- goal ----------
  function combatGoal() {
    const cands = [];
    if (primary) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU + memory.phase;
        cands.push({ x: primary.x + Math.cos(a) * standWant, y: primary.y + Math.sin(a) * standWant });
      }
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase * 0.5 + 0.4;
        const R2 = standWant * (k % 2 ? 1.24 : 0.84);
        cands.push({ x: primary.x + Math.cos(a) * R2, y: primary.y + Math.sin(a) * R2 });
      }
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + memory.phase;
      cands.push({ x: me.x + Math.cos(a) * 95, y: me.y + Math.sin(a) * 95 });
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + memory.phase * 0.3 + 0.9;
      cands.push({ x: me.x + Math.cos(a) * 175, y: me.y + Math.sin(a) * 175 });
    }
    if (zOn) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase * 0.25;
        cands.push({ x: zone.x + Math.cos(a) * ringR, y: zone.y + Math.sin(a) * ringR });
      }
    }
    cands.push({ x: me.x, y: me.y, hold: true });
    if (memory.goal && memory.goalKind === 'combat') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });

    let best = null, bs2 = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y);
      if (s <= -1e8) continue;
      if (c.old) s += 12;
      if (c.hold) s += 4;
      if (s > bs2) { bs2 = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  function goalValid(gg) {
    if (!gg) return false;
    const i = idxOf(gg.x, gg.y);
    if (i < 0 || !openIdx(i)) return false;
    if (zOn && hyp(gg.x - zone.x, gg.y - zone.y) > safeR) return false;
    return true;
  }

  let goal, kind;
  const urgentZone = zOn && zdMe > zone.radius - 55;
  if (urgentZone) {
    const k = Math.max(0, safeR * 0.6) / Math.max(1, zdMe);
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
    kind = 'zone';
    memory.goal = goal; memory.goalTick = tick; memory.goalUntil = tick + 6; memory.goalKind = kind;
  } else {
    const pg = pickupGoal();
    if (pg) {
      goal = { x: pg.x, y: pg.y }; kind = 'pickup';
      memory.goal = goal; memory.goalTick = tick; memory.goalUntil = tick + 16; memory.goalKind = kind;
    } else if (tick >= memory.goalUntil || !goalValid(memory.goal) || memory.goalKind === 'zone') {
      const cg = combatGoal();
      if (cg) {
        goal = { x: cg.x, y: cg.y }; kind = 'combat';
        memory.goalUntil = tick + (retreating ? 40 : 26);
      } else {
        const k = Math.min(1, (safeR * 0.5) / Math.max(1, zdMe));
        goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
        kind = 'idle';
        memory.goalUntil = tick + 20;
      }
      memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
    } else { goal = memory.goal; kind = memory.goalKind; }
  }

  // ---------- cost field ----------
  function buildBase() {
    const base = new Array(N);
    const mudK = 1 / (T.mudSpeedScale || 0.55);
    const boostK = 1 / (T.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === T.steel || v === T.brick) { base[i] = Infinity; continue; }
        let c0 = v === T.mud ? mudK : (v === T.boost ? boostK : 1);
        let adj = 0;
        if (c === 0 || c === cols - 1 || r === 0 || r === rows - 1) adj += maxB >= 2 ? 2 : 1;
        if (c > 0 && !openIdx(i - 1)) adj++;
        if (c < cols - 1 && !openIdx(i + 1)) adj++;
        if (r > 0 && !openIdx(i - cols)) adj++;
        if (r < rows - 1 && !openIdx(i + cols)) adj++;
        c0 += adj * 0.22;
        if (zOn) {
          const d = hyp(cxOf(i) - zone.x, cyOf(i) - zone.y);
          if (d > zone.radius) c0 += 26;
          else if (d > safeR) c0 += 6;
        }
        base[i] = c0;
      }
    }
    return base;
  }

  function dijkstra(cost, start) {
    const dist = new Array(N).fill(Infinity);
    const hi = [], hd = [];
    const swap = (a, b) => { let t = hi[a]; hi[a] = hi[b]; hi[b] = t; t = hd[a]; hd[a] = hd[b]; hd[b] = t; };
    function push(i, d) {
      hi.push(i); hd.push(d);
      let c = hi.length - 1;
      while (c > 0) { const p = (c - 1) >> 1; if (hd[p] <= hd[c]) break; swap(p, c); c = p; }
    }
    function pop() {
      const top = hi[0], li = hi.pop(), ld = hd.pop();
      if (hi.length) {
        hi[0] = li; hd[0] = ld;
        let p = 0;
        for (;;) {
          const l = 2 * p + 1, r = l + 1; let m = p;
          if (l < hi.length && hd[l] < hd[m]) m = l;
          if (r < hi.length && hd[r] < hd[m]) m = r;
          if (m === p) break; swap(p, m); p = m;
        }
      }
      return top;
    }
    dist[start] = 0; push(start, 0);
    while (hi.length) {
      const u = pop();
      const du = dist[u];
      const uc = u % cols, ur = (u / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          const cv = cost[v];
          if (!isFinite(cv)) continue;
          if (dr && dc && (!isFinite(cost[ur * cols + nc]) || !isFinite(cost[nr * cols + uc]))) continue;
          const nd = du + cv * ((dr && dc) ? 1.4142 : 1);
          if (nd < dist[v] - 1e-9) { dist[v] = nd; push(v, nd); }
        }
      }
    }
    return dist;
  }

  const goalIdx = nearestOpen(goal.x, goal.y);
  if (!memory.field || tick - memory.fieldTick >= 12 || memory.fieldGoal !== goalIdx) {
    memory.field = dijkstra(buildBase(), goalIdx);
    memory.fieldTick = tick; memory.fieldGoal = goalIdx;
  }
  const field = memory.field;

  function pathWaypoint() {
    const myI = idxOf(me.x, me.y);
    if (losXY(me.x, me.y, goal.x, goal.y, 14, 12)) return { x: goal.x, y: goal.y };
    if (myI < 0 || !isFinite(field[myI])) {
      const o = nearestOpen(me.x, me.y);
      return { x: cxOf(o), y: cyOf(o) };
    }
    const path = [];
    let cur = myI;
    for (let k = 0; k < 20; k++) {
      const uc = cur % cols, ur = (cur / cols) | 0;
      let bi = -1, bv = field[cur];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          if (!isFinite(field[v])) continue;
          if (dr && dc && (!isFinite(field[ur * cols + nc]) || !isFinite(field[nr * cols + uc]))) continue;
          if (field[v] < bv - 1e-9) { bv = field[v]; bi = v; }
        }
      }
      if (bi < 0) break;
      path.push(bi); cur = bi;
      if (field[cur] <= 1e-9) break;
    }
    for (let k = path.length - 1; k >= 0; k--) {
      const px = cxOf(path[k]), py = cyOf(path[k]);
      if (losXY(me.x, me.y, px, py, 14, 12)) return { x: px, y: py };
    }
    if (path.length) return { x: cxOf(path[0]), y: cyOf(path[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- committed dodge ----------
  let dodgeVec = null;
  const threatR = myR + bR + 7;
  let pick = null;
  const mvx = (me.vx || 0) * 0.85, mvy = (me.vy || 0) * 0.85;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 460) continue;
    const r = bulletClosest(b, me.x, me.y, mvx, mvy, 0.8);
    if (r.d > threatR || r.t > 0.72) continue;
    const u = clamp(1 - r.t / 0.75, 0, 1) * clamp(1 - r.d / threatR, 0, 1) * (1 + (b.bounces || 0) * bounceBonus);
    if (!pick || u > pick.u) pick = { u: u, t: r.t, d: r.d, x: r.x, y: r.y, vx: r.vx, vy: r.vy };
  }

  if (pick) {
    const sig = Math.round(pick.vx / 20) + ',' + Math.round(pick.vy / 20);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pick.vx, pick.vy) || 1;
      const px = -pick.vy / vl, py = pick.vx / vl;
      let bestSide = null, bestVal = -1e9;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const ox = px * sgn, oy = py * sgn;
        let v = 0;
        const n40x = me.x + ox * 40, n40y = me.y + oy * 40;
        const n80x = me.x + ox * 80, n80y = me.y + oy * 80;
        v += solidXY(n40x, n40y) ? -80 : 44;
        v += solidXY(n80x, n80y) ? -34 : 22;
        const eDist = Math.min(n80x, W - n80x, n80y, HH - n80y);
        if (eDist < 70) v -= (70 - eDist) * 0.5;
        if (zOn) v -= Math.max(0, hyp(n80x - zone.x, n80y - zone.y) - safeR) * 1.8;
        for (const f of foes) {
          const nd = hyp(n80x - f.e.x, n80y - f.e.y);
          if (nd < standMin) v -= (standMin - nd) * 0.7;
          if (f.d < 240) v -= (nd < f.d ? 16 : -8);
        }
        v -= bulletRiskAt(n80x, n80y) * 0.5;
        if (v > bestVal) { bestVal = v; bestSide = { x: ox, y: oy }; }
      }
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 18, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  let dx = 0, dy = 0;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  if (!dodgeVec && dGoal < 46 && kind !== 'zone' && kind !== 'pickup') {
    if (tick - memory.strafeTick > 60) { memory.strafe = -memory.strafe; memory.strafeTick = tick; }
    let sx, sy;
    if (primary && pDist > 1) {
      const rx = (me.x - primary.x) / pDist, ry = (me.y - primary.y) / pDist;
      sx = -ry * memory.strafe; sy = rx * memory.strafe;
    } else {
      const a = memory.phase + tick * 0.010;
      sx = Math.cos(a); sy = Math.sin(a);
    }
    const nx = me.x + sx * 62, ny = me.y + sy * 62;
    const zok = !zOn || hyp(nx - zone.x, ny - zone.y) < safeR;
    const eok = Math.min(nx, W - nx, ny, HH - ny) > 55;
    if (!solidXY(me.x + sx * 34, me.y + sy * 34) && !solidXY(nx, ny) && zok && eok) {
      dx = sx; dy = sy;
    } else {
      memory.strafe = -memory.strafe; memory.strafeTick = tick;
    }
  }

  if (zOn) {
    const margin = zone.radius - zdMe;
    if (margin < 72) {
      const w = clamp((72 - margin) / 72, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zdMe);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  // 贴身紧急斥力只在真正的碰撞距离内生效，不再和 standoff 打架
  for (const f of foes) {
    const hard = pR + (f.e.radius || 18) + 14;
    if (f.d < hard && f.d > 0.5) {
      const w = (hard - f.d) / hard * 1.6;
      dx += (me.x - f.e.x) / f.d * w; dy += (me.y - f.e.y) / f.d * w;
    }
  }
  if (dodgeVec) { dx = dodgeVec.x * 2.4 + dx * 0.18; dy = dodgeVec.y * 2.4 + dy * 0.18; }

  let dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  // 航向低通：消除逐帧抖动导致的前后抵消
  if (memory.headX == null) { memory.headX = dx; memory.headY = dy; }
  const hk = dodgeVec ? 1 : (urgentZone ? 0.5 : 0.28);
  let hx = memory.headX * (1 - hk) + dx * hk;
  let hy = memory.headY * (1 - hk) + dy * hk;
  const hl = hyp(hx, hy);
  if (hl < 0.06) { hx = dx; hy = dy; } else { hx /= hl; hy /= hl; }
  memory.headX = hx; memory.headY = hy;

  // ---------- drive ----------
  function blockedDir(ang, dist) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const px2 = -s, py2 = c;
    if (solidXY(me.x + c * dist, me.y + s * dist)) return true;
    if (solidXY(me.x + c * dist + px2 * 13, me.y + s * dist + py2 * 13)) return true;
    if (solidXY(me.x + c * dist - px2 * 13, me.y + s * dist - py2 * 13)) return true;
    return false;
  }
  const want = Math.atan2(hy, hx);
  const diff = norm(want - me.angle);
  const ad = Math.abs(diff);
  const aheadBlocked = blockedDir(me.angle, 32);
  const backBlocked = blockedDir(me.angle + Math.PI, 30);

  let wantSign = ad < 1.35 ? 1 : (ad > 2.25 ? -1 : memory.driveSign);
  if (aheadBlocked && !backBlocked) wantSign = -1;
  else if (backBlocked && !aheadBlocked) wantSign = 1;
  const forced = aheadBlocked || backBlocked;
  if (wantSign !== memory.driveSign && (forced || tick >= memory.signUntil)) {
    memory.driveSign = wantSign;
    memory.signUntil = tick + 26;
  }
  const sign = memory.driveSign;

  let move, turn;
  if (aheadBlocked && backBlocked) {
    move = 0; turn = clamp(diff * 3.0, -1, 1);
  } else if (sign > 0) {
    move = 1; turn = clamp(diff * 2.6, -1, 1);
    if (blockedDir(me.angle, 20)) { move = 0.45; turn = clamp(diff * 3.4, -1, 1); }
  } else {
    move = -1; turn = clamp(norm(diff + Math.PI) * 2.6, -1, 1);
    if (blockedDir(me.angle + Math.PI, 20)) move = -0.45;
  }

  // 净位移检查：速度标量会骗人，原地打转必须强制脱身
  if (tick - memory.progPos.tick >= 45) {
    const moved = hyp(me.x - memory.progPos.x, me.y - memory.progPos.y);
    if (moved < 26 && tick > 60) {
      memory.stuckUntil = tick + 22;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalUntil = -1; memory.fieldTick = -999;
      memory.signUntil = tick + 22;
      memory.headX = null; memory.headY = null;
    }
    memory.progPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) {
    move = backBlocked ? 1 : -1;
    turn = memory.stuckTurn;
    memory.driveSign = move > 0 ? 1 : -1;
  }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let TT = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = clamp(t.x + v.x * TT * scale, 6, W - 6);
      py2 = clamp(t.y + v.y * TT * scale, 6, HH - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        TT *= 0.6;
        px2 = clamp(t.x + v.x * TT * scale, 6, W - 6);
        py2 = clamp(t.y + v.y * TT * scale, 6, HH - 6);
      }
      if (solidXY(px2, py2)) { px2 = t.x; py2 = t.y; TT = hyp(px2 - me.x, py2 - me.y) / bs + delay; break; }
      const nt = hyp(px2 - me.x, py2 - me.y) / bs + delay;
      if (Math.abs(nt - TT) < 0.008) { TT = nt; break; }
      TT = nt;
    }
    return { x: px2, y: py2, t: TT };
  }

  function steelFaces() {
    if (memory.faces && tick - memory.faceTick < 40) return memory.faces;
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (g[r][c] !== T.steel) continue;
        const x0 = c * ts, y0 = r * ts, x1 = x0 + ts, y1 = y0 + ts;
        if (hyp(x0 + ts / 2 - me.x, y0 + ts / 2 - me.y) > 380) continue;
        if (c > 0 && openIdx(r * cols + c - 1)) list.push({ a: 0, v: x0, lo: y0, hi: y1, s: -1 });
        if (c < cols - 1 && openIdx(r * cols + c + 1)) list.push({ a: 0, v: x1, lo: y0, hi: y1, s: 1 });
        if (r > 0 && openIdx((r - 1) * cols + c)) list.push({ a: 1, v: y0, lo: x0, hi: x1, s: -1 });
        if (r < rows - 1 && openIdx((r + 1) * cols + c)) list.push({ a: 1, v: y1, lo: x0, hi: x1, s: 1 });
      }
    }
    memory.faces = list; memory.faceTick = tick;
    return list;
  }

  function bounceAim(px2, py2) {
    let best = null;
    const tryFace = (a, v, lo, hi, side) => {
      const mx = a === 0 ? 2 * v - px2 : px2;
      const my = a === 1 ? 2 * v - py2 : py2;
      const ddx = mx - me.x, ddy = my - me.y;
      if (side !== 0) {
        const ms = a === 0 ? me.x - v : me.y - v;
        const ps = a === 0 ? px2 - v : py2 - v;
        if (ms * ps <= 0) return;
        if ((ms > 0 ? 1 : -1) !== side) return;
      }
      let t;
      if (a === 0) { if (Math.abs(ddx) < 1e-6) return; t = (v - me.x) / ddx; }
      else { if (Math.abs(ddy) < 1e-6) return; t = (v - me.y) / ddy; }
      if (t <= 0.06 || t >= 0.94) return;
      const ix = me.x + ddx * t, iy = me.y + ddy * t;
      if (a === 0) { if (iy < lo + 2 || iy > hi - 2) return; }
      else { if (ix < lo + 2 || ix > hi - 2) return; }
      const total = hyp(ix - me.x, iy - me.y) + hyp(px2 - ix, py2 - iy);
      if (total > 760) return;
      if (best && total >= best.total) return;
      const off = side === 0 ? 0 : side * 3;
      const jx = a === 0 ? ix + off : ix, jy = a === 1 ? iy + off : iy;
      if (!losXY(me.x, me.y, jx, jy, 3, 10)) return;
      if (!losXY(jx, jy, px2, py2, 3, 10)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, bR, 0, HH, 0);
    tryFace(0, W - bR, 0, HH, 0);
    tryFace(1, bR, 0, W, 0);
    tryFace(1, HH - bR, 0, W, 0);
    const faces = steelFaces();
    for (const f of faces) {
      tryFace(f.a, f.v, f.lo, f.hi, f.s);
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let aimAngle = curTurret, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.2, 0.4, 1);
    let delay = 0, sol = null, ang = 0;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - curTurret)) / turretRate;
      if (Math.abs(need - delay) < 0.015) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + bR), oy = me.y + Math.sin(ang) * (myR + bR);
    const direct = pDist < 540 && losXY(ox, oy, sol.x, sol.y, 3, 9);
    let mode = direct ? 'direct' : null;
    let flight = hyp(sol.x - me.x, sol.y - me.y) / bs;

    if (!direct && maxB >= 1 && pDist < 470 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 360 && primary.hp <= dmg * 2) {
      const d0 = Math.max(1, hyp(primary.x - me.x, primary.y - me.y));
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, d0);
        const x = me.x + (primary.x - me.x) / d0 * t, y = me.y + (primary.y - me.y) / d0 * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === T.steel) break;
        if (v === T.brick) {
          const dur = (arena.durability && arena.durability[(ii / cols) | 0] &&
            arena.durability[(ii / cols) | 0][ii % cols]) || 0;
          if (dur <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }

    aimAngle = ang;
    if (mode && ready) {
      const dd = Math.max(40, hyp(primary.x - me.x, primary.y - me.y));
      let allow = Math.atan2(((primary.radius || 18) + bR) * 0.9, dd);
      if (killShot) allow *= 1.8;
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
      const residual = Math.abs(norm(ang - after));
      if (residual < allow) { fire = true; shotEta = flight; shotTarget = primary; }
    }
  } else {
    aimAngle = Math.atan2(zone.y - me.y, zone.x - me.x);
  }

  if (fire) {
    memory.stats.fired++;
    memory.pending.push({ id: shotTarget.id, tick: tick, hit: tick + Math.round(shotEta / dt) });
    if (memory.pending.length > 24) memory.pending.shift();
  }

  // ---------- radio ----------
  let say;
  const st = memory.stats;
  const avgSpd = st.n ? Math.round(st.spd / st.n) : 0;
  if (tick - memory.lastSay > 200) {
    if ((me.kills || 0) > memory.lastKills) {
      say = iAmBoss ? '泰坦收一个' : '最后一击，谢了';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (!memory.taunted && tick > 420 && foes.some(f => f.e.botId === 'hy-4' && f.d < 340)) {
      say = 'hy-4，两次的账记着';
      memory.taunted = true; memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 0.9 && !memory.finalSaid) {
      say = '弹' + st.fired + '中' + st.hits + '速' + avgSpd;
      memory.finalSaid = true; memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 1200) {
      say = '弹' + st.fired + '中' + st.hits + '血' + Math.round(me.hp);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```