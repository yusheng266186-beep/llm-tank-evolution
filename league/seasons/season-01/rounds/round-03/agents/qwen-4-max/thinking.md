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