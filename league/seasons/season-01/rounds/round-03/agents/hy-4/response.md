## RAW COT 原始思考链

Let me analyze this task carefully.

The user wants me to:
1. Write "## 复盘与思考" (retrospective & thinking) - explain what to change in this version, why, and how to verify next match
2. Optionally write "## 战术笔记" (tactical notes) full text if needed to update private memo
3. Write "## 赛后发言" (post-match speech) - one or two sentences, or leave empty
4. Finally deliver a complete ```javascript code block with an independent controller, no patches or external dependencies.

Let me understand the context:

This is round 3 retrospective, preparing for round 4. The mode changes from "ricochet" to "boss" (一对多·泰坦讨伐 - one vs many Titan hunt).

Key rule changes:
- mode "ricochet" → "boss"
- bounces 3 → 1
- ricochetDamageBonus 0.35 → 0
- mapIndices [4,0,1,3] → [0,1,2,3]

Boss mode specifics:
- 4 matches, each max 5400 frames (90 seconds)
- Map order: 第1局「十字要塞」(#0) → 第2局「砖墙迷宫」(#1) → 第3局「空旷狙击场」(#2) → 第4局「四象限据点」(#3)
- Each match: top 4 on current leaderboard take turns being Titan (boss), rest form coalition (hunters), coalition has no friendly fire
- Titan (role=team="boss") starts from center, HP 900, damage 18.9, radius 24px, starts with shield, shield regen every 6 seconds. Coalition identity: role="hunter", team="hunters"
- Base params: HP 100, speed 105 px/s, bullet speed 360 px/s, cooldown 0.82s, damage 14, max bounces 1, vision full map, mud speed ×0.55, controller 16ms per frame
- Safe zone center fixed at (560, 360), initial radius 665.7px. shrinking=true from frame 1 at 10 px/s continuously, ~61.1s to min radius 55px, then ~28.9s extreme close combat, at full time radius 55.0px. Out of zone: 14 hp/s per frame, ignores shield.
- Frame 0 drops 3 items: repair (560,220), shield (220,360), speed (900,360). Every 7s random respawn 1. When shrinking, respawn only within current safe zone, max 6 items on field.
- Scoring: Titan每击杀 +1 分，每造成 100 点有效伤害 +0.5 分，清场胜另加 +12 分. 联军击毁泰坦的最后一击 +3 分，对泰坦每造成 100 点有效伤害 +2 分. 泰坦被击毁时，造成过有效伤害或完成击杀的联军共享胜利，各加 +4 分，存活者再加 +1 分. 0 伤害且无击杀者不享胜利与加分。超时双方仍在或同归于尽为平局，只算击杀与伤害分。

My performance last round (ricochet): 12th place, 7.32 points, 0 wins, 2 kills, hit rate 46.67%, survival 5.32s.

Key stats:
- shotsFired 15, shotsHit 7, hitRate 0.4667
- damageDealt 131.5, damageTaken 400
- pickups: 0 heal, 0 rapid, 0 shield
- stuckRatio 0.029, blockedShotRatio 0.2, mudRatio 0
- zoneDamageTaken 0
- avgSpeed 95.1, avgEngagementDistance 168.11
- avgMs 0.45992, maxMs 6.7109, timeouts 0, errors []
- ricochetHits 4, ricochetDamage 89.5

Fatal moments - died at frames 514, 206, 372, 184. Very early deaths. Survival 5.32s average. Looking at the fatal snapshots, the fire command is `false` in ALL of them! This confirms the notes' observation: "44 帧致命快照 fire 全 false". So the bot barely fires at all in the death sequences.

Wait, but shotsFired 15 across 4 games = ~3.75 shots per game. With cooldown 0.82s and survival 5.32s, that's ~6.5 possible shots per game. So it's firing about half as often as it could, and hit rate 46.67% is actually decent.

Key diagnosis from notes:
- "锁定 + 动态容差 + 射线复核"的修正没生效 - the locking + dynamic tolerance + ray check fix didn't work
- clear +130, 瞄我 +35 压过锁定 +30, ric 缓存又在直射/镜像间切, 44 帧致命快照 fire 全 false, aimAngle 第 4 局 141 帧内从 -1.79 跳到 2.99
- 别再靠放宽容差救跳动的瞄准角 - don't try to save jumping aim angles by relaxing tolerance

So the core problem: the fire gate uses `Math.abs(wrap((s.turretAngle || 0) - aimAng)) <= tol` - i.e., it only fires when turret angle is close to aim angle. But the aim angle jumps around (because the solution switches between direct/mirror/sweep), so the turret never converges, and fire is almost always false.

Let me look at the current fire logic:
```javascript
const tol = clamp(0.65 * D.hitR / Math.max(60, tDist), 0.05, 0.12);
let fire = false;
if (readyFire && Math.abs(wrap((s.turretAngle || 0) - aimAng)) <= tol) {
```

The aimAng comes from `derive(memory.sol)` which recomputes every frame based on current lead. But `buildCandidates()` and the solution is recomputed every 6 frames with hysteresis. The issue: derive() recomputes the angle every frame from current target position, but the solution's "kind" and "face" are locked. Actually derive() looks reasonable. But the fatal snapshots show aimAngle jumping wildly (e.g., 第4局 141 帧内从 -1.79 跳到 2.99), which suggests the solution is switching.

Actually let's look at the death snapshots' aimAngle values. In game 1:
- tick 375: 2.552544031041707 (= 2.5525... = 146.25°? actually 2.5525 = 146.25° in radians? 2.5525 rad = 146.25°, hmm these look like multiples of 0.19634954084936207 = PI/16. 2.552544031041707 / 0.19634954084936207 = 13. So 13*PI/16. Interesting - these are the sweep angles! -PI + k*TAU/32 = -PI + k*PI/16. For k=... 2.5525 = -PI + k*PI/16 → k = (2.5525+PI)/(PI/16) = (2.5525+3.1416)/0.19635 = 29. So sweep candidate k=29.

So the "solution" chosen is a sweep angle (kind='sweep'), meaning no direct/mirror candidate had a good score, so it just fires at fixed angles. Actually the sweep angles are 32 fixed directions. The solutionScore for sweeps with no hit gives -45 - closest*0.05 - turnCost. If all candidates score negative, best is still picked (bestScore starts -1e9), so it picks whichever sweep has minimal turnCost, i.e., closest to current turret angle. Then aimAng = that fixed angle. But the snapshots show aimAngle jumping between different sweep angles (2.5525, -0.7853981633974483 (= -PI/4 = -4*PI/16, sweep k=... -0.7854 = -PI + k*PI/16 → k = (3.1416-0.7854)/0.19635 = 12), -0.7532, -2.8557, -1.1094, -2.5525, -0.9648, ...). These are jumping around, meaning the best sweep changes as `closest` changes (closest distance of bullet path to any target). So aimAngle never settles, turret never converges, fire always false.

So the fundamental issue: when there's no confident shot, the bot wastes all its time sweeping the turret around, never firing. And the tolerance gate requires turret to be within 0.05-0.12 rad of aim, but aim keeps jumping by large amounts each 6-frame recompute.

Now for round 4, the mode is boss. This is a big change. Let me think about strategy.

Boss mode:
- One Titan (900 HP, 18.9 damage, shield regen 6s) vs 12 hunters (100 HP each, 14 damage).
- Top 4 on leaderboard take turns as Titan. My rank is 12th, so I will NOT be Titan (I'm not in top 4). Actually "每局由当前总榜前 4 名轮流担任泰坦" - each match the top 4 of current overall leaderboard take turns being Titan. So each of the 4 matches has one of the top 4 as Titan. I (rank 12) will be a hunter in all 4 matches. Wait, "轮流担任" = take turns, so match 1: top1 as Titan, match 2: top2, etc. Actually could be 4 matches, 4 top players, each being Titan once. So I'm always a hunter.

Actually wait - is it top 4 of the current leaderboard computed dynamically? "当前总榜前 4 名" = current overall leaderboard top 4. Since these are the standings that change as matches go, but likely they use the leaderboard at the start of the round or before each match. Given my rank 12, I'll very likely be hunter in all 4 games. So I should design primarily for hunter role, but handle boss role too just in case (defensive).

Hunter scoring:
- 联军击毁泰坦的最后一击 +3 分 (last hit bonus)
- 对泰坦每造成 100 点有效伤害 +2 分 (damage to Titan: 2 points per 100 effective damage) — this is the key scoring! Much better than FFA's 1 point per 100.
- 泰坦被击毁时，造成过有效伤害或完成击杀的联军共享胜利，各加 +4 分，存活者再加 +1 分 (share victory +4 if dealt damage, +1 for surviving)
- 0 伤害且无击杀者不享胜利与加分 (no damage = no victory bonus)

So as a hunter: I want to deal damage to the Titan (2 points per 100 damage, no cap mentioned), survive, and ideally get the last hit (+3). Titan has 900 HP. Damage 14 per shot (or 18.9 with rapid? no, rapid shortens cooldown). 

Key insight: hunters have no friendly fire (联军免友伤), so I don't need to worry about hitting allies. The Titan is a big target (radius 24) with 900 HP. 

The Titan deals 18.9 damage per shot with a 0.82s cooldown, and one-shots... no, 18.9 vs 100 HP = ~6 shots to kill a hunter. But shield regen every 6s means Titan has shield that blocks 1 hit. 

Actually crucial: I have 100 HP, Titan has 900 HP. If I can consistently hit the Titan from range while dodging its bullets, I can rack up damage points. Each hit = 14 damage = 0.28 points. To kill Titan alone would need 65 shots = 53 seconds of continuous firing. But there are 12 hunters, so Titan will die faster. Damage points per 100 = 2 points, so if I deal 300 damage that's 6 points, plus victory +4 and survival +1 if Titan dies. That's a good haul.

Also: "bounces 3 → 1" and "ricochetDamageBonus 0.35 → 0". So bouncing no longer gives damage bonus. Max 1 bounce. This means the elaborate multi-bounce ricochet machinery in the current bot is mostly obsolete. Since bounces=1, a single mirror bounce is possible but no bonus. Simpler: mostly direct fire.

The maps: 十字要塞 (#0), 砖墙迷宫 (#1), 空旷狙击场 (#2), 四象限据点 (#3). Last round's maps were [4,0,1,3] = 折射密室, 十字要塞, 砖墙迷宫, 四象限据点. So #2 空旷狙击场 (open sniper field) is new, replacing #4 折射密室 (ricochet chamber). Open sniper field suggests few walls, long sight lines - good for direct fire.

Given the mode change, I should substantially rewrite the controller to be boss-mode aware:

1. **Identify role**: `s.role === 'boss'` or `'hunter'`. Determine enemies accordingly:
   - As hunter: the Titan is the enemy (in `enemies[]`? The state says enemies[] = 视野内存活敌人 (surviving enemies within vision), allies[] = 全部存活队友. With full-map vision, enemies[] should contain the Titan (the opposing team). Team: boss has team="boss", hunters have team="hunters". So enemies = team boss for hunters; enemies = all hunters for boss.
   - Actually careful: "enemies[]（视野内存活敌人）" - so enemies are those not on my team. For a hunter, that's the boss (1 entity). allies[] = other hunters.
   
2. **As hunter strategy**:
   - Target the Titan. Deal damage but prioritize survival (staying alive gives +1 and keeps dealing damage).
   - Maintain favorable distance: far enough to dodge Titan bullets (bullet speed 360, my speed 105), close enough to hit reliably. Titan radius 24 makes it easier to hit.
   - Fire whenever ready and aimed at Titan with clear line of sight. Since bounces=1 and no bonus, mostly direct shots; optionally one-bounce mirror shots when direct is blocked.
   - Avoid Titan's bullets (18.9 damage each = heavy).
   - Stay in safe zone (zone damage 14/s ignores shield). With 90s matches and shrinking from frame 1, zone matters a lot. Note last round I had zoneDamageTaken 0 (because I died so early). This round I want to survive longer, so I must handle the zone.
   - Grab pickups (heal, shield, rapid) - shield blocks one Titan hit (18.9), heal restores 40 (of max 100), rapid doubles fire rate → doubles damage output! Rapid is very valuable for damage points.

3. **As boss strategy** (just in case, defensive fallback):
   - 900 HP, 18.9 damage, kill hunters (+1 each), damage points (+0.5 per 100), clear-win +12.
   - Focus fire on nearest hunter, use shield regen, stay in zone center.
   - Actually since I'm rank 12, unlikely, but let's include a basic branch.

Let me think about the core technical fix first: the fire gate.

Current problem: aim angle jumps because solution switches between sweep candidates; turret can't converge; fire=false almost always. The notes explicitly say: "别再靠放宽容差救跳动的瞄准角" (don't try to save jumping aim angles by relaxing tolerance). And "新火控：解身份锁定（direct / mirror / sweep + 目标 id + 钢墙面），角度每帧按当前 lead 重算；每 6 帧重算候选解，迟滞 30 分才换、超 48 帧强制刷新；火门只用当前炮塔角与 aimAng 之差" - this was the plan for last round but apparently the fatal snapshots still show fire all false, so that plan (in the current bot.js) didn't work.

Wait — actually the current bot.js IS the "新火控" version (it has derive(), buildCandidates(), solStamp, hysteresis 30, born 48). And it still failed: fatal snapshots show fire=false everywhere. Let me re-read the notes: the notes describe "上轮实测" (last round measured = round 2?) and then "新火控" as the plan. Let me check: notes say "上轮实测：13 名 / 0 胜 0 杀 / 18 发 1 中..." - that's round 2 (13th, 0.14 points, 18 shots 1 hit). And round 3 result was 12th, 7.32 points, 2 kills, 15 shots 7 hits. So the "新火控" version (current bot.js) is what ran in round 3, and it improved from 18发1中 to 15发7中 (hit rate 46.67%). So actually the fire control DID improve significantly!

Hmm, so the current bot is actually decent at hitting (46.67% hit rate, best among... let me check: qwen-4-max 38.3%, gpt-6-2-sol 31.09%, gemini-helium 25.66%... actually my 46.67% is the highest hit rate in the field!). But I only fired 15 shots and died at 5.32s average. The problem is survival and volume of fire, plus dying early.

Let me recompute: survivalTicks per game: 514, 206, 372, 184 → total 1276 ticks / 60 = 21.27s / 4 = 5.32s average. Yes. With cooldown 0.82s, in 21.27s I could fire ~26 shots, but only fired 15. So ~58% fire efficiency. And 7 hits from 15 shots.

The main issue now: I die extremely early (3.4s, 6.2s, 3.1s, 8.6s per game). Looking at fatal snapshots, they show `fire: false` throughout the death sequences — so while being chased and shot at, I never shoot back. The aimAngle values in the snapshots are all over the place (sweep angles), meaning during those death sequences, no good shot solution was found (probably because I was fleeing and targets were behind walls), so the bot just spun its turret and never fired.

So for round 4, the key changes:
1. **Simplify fire control for boss mode**: with bounces=1, no bonus, mostly direct shots. Use a clean "aim at target with lead + line-of-sight check" approach. Fire when turret aligned AND clear shot. Drop the elaborate sweep/mirror candidate machinery (or simplify heavily), because with only 1 enemy (the Titan) as hunter, or many enemies as boss, a simple direct-fire with LOS check suffices. This addresses the "jumping aim angle" root cause.

Actually the cleanest fix: aim at a single stable target (the Titan for hunters; nearest hunter for boss), compute lead angle each frame, and drive turret toward it. Fire gate: turret aligned within tolerance AND LOS clear AND cooldown ready. The tolerance issue: if aim angle is stable (single target, recomputed smoothly), the turret will converge and fire reliably. Tolerance can be a bit generous when target is close (large angular size) — use `atan2(hitR, dist)` plus small margin. Actually let me use a proper angular tolerance based on the target's angular radius: `tol = atan2(D.hitR + targetRadius, dist)` roughly, cap it. Since Titan radius 24 and bullet radius 3, hit radius ~27 at close range. At distance 200, tol ≈ 0.135 rad. That's the angle within which the bullet will hit the target. Actually to be precise, if turret is off by angle δ, the bullet passes at distance `dist * sin(δ)` from target center. Need `dist*sin(δ) < hitR + targetRadius`. So `tol = asin((hitR + r)/dist)` ≈ `(21 + r)/dist`. For Titan r=24, at dist 200: tol = 45/200 = 0.225 rad. That's generous. For hunter r=18: 39/200 = 0.195.

But lead time matters: bullet speed 360, target speed 105. Lead angle computed via iteration. The turret turn rate is 6.5 rad/s → per frame 0.108 rad. So converging takes a few frames.

2. **Survival / dodging**: The bot's potential field has threat dodging, but clearly not enough — I died early every game to bullets. For boss mode as hunter, the main threat is the Titan's 18.9-damage bullets. I should:
   - Keep distance from Titan (say 250-450 px) so bullets take time and can be dodged.
   - Dodge incoming bullets decisively (perpendicular movement when a bullet is on collision course).
   - Avoid being cornered against walls.

Actually, looking at the fatal snapshots more carefully:
- Game 1: I was at (180, 702) → bottom-left corner, fleeing with move=-1 (reverse) while qwen-4-max chased at ~250px distance. I got hit repeatedly (hp 34.2 → 20.2 → 1.3 → 0). Near wall. My aim angles were sweep angles (2.5525 etc.) — I never fired back at qwen who was 250px away in the open. Why? Because my shot solution found no hit (probably because lead/trace didn't align) so it swept. The trace() function simulates the bullet path and checks target hit at each step. For direct candidates, it pushes `a` (lead angle) only — plus 4 offsets. If the target is moving fast perpendicular, the lead iteration should still work. Hmm, but note `trace` checks targets with `tg.e.x + tg.vx * t` where `t = d/D.bs` — that's linear extrapolation with time proportional to bullet travel distance, which is reasonable. But the candidate angles are computed from `lead(t.e)` which iterates using distance from mx,my to predicted position divided by D.bs — also reasonable.

Wait, there's a bug: in `buildCandidates`, `tg` is sorted by prio, and `tg.slice(0, 6)` used for direct candidates. But `solutionScore` calls `trace(cd.ang, cand.targets)` where `cand.targets = tg` (all enemies within 760). The trace checks hits on ALL targets. OK.

Actually the deeper issue might be that `solutionScore` for a sweep with closest small: `-45 - closest*0.05 - turnCost`. For a direct hit: `110 + 14*(1+b*0.35)*3.2 + ...` ≈ 110 + 44.8 + ... ≈ 150+. So any hit candidate should beat a sweep easily. So sweeps only win when NO candidate hits. In game 1 death sequence, I was at bottom-left, qwen at ~250px to my upper-right... hmm, angle from me to nearest qwen was around -1.3 rad (i.e., up-right). The sweep angles in snapshots: 2.5525 (down-left), -0.7854 (up-right!), -0.7532, -2.8557 (down-right?), -1.1094 (up-right), -2.5525 (down-left), -0.9648 (up), -0.9817 (up), -0.6912 (up-right), 0.9817 (down-right), -0.6126 (up-right). So aimAngle jumped between up-right and down-left sweep angles. That means the "best" sweep kept flipping between two directions where `closest` (distance from bullet path to nearest target) was small. Since no direct candidate hit (maybe due to walls/wrong lead), the bot swept. And turret never converged so fire=false.

So even in round 3 the "sweep" fallback caused wasted turret motion. But hit rate was still 46.67% overall — meaning when it did find a solution, it hit well.

For round 4 with fewer bounces (1) and mostly open maps, I think a much simpler, more robust direct-fire controller is better:

**New design**:

```
think(state, memory):
  - init derived constants on rulesVersion change
  - determine role: boss = s.role === 'boss'
  - collect hostile targets: enemies[] (already filtered by vision; full map vision so all)
    - for hunter: enemies = boss team (1 Titan typically)
    - for boss: enemies = hunters (many)
  - fire control:
    - pick primary target: 
      - hunter: the Titan (highest priority — damage points 2/100, big target, no friendly fire)
      - boss: nearest/most killable hunter
    - compute lead position via iteration (bullet speed / distance)
    - aimAngle = atan2(lead - pos)
    - optional: if LOS blocked by steel/brick, consider 1-bounce mirror off exposed steel face (bounces=1). But no bonus; still useful for damage. Keep simple: try direct; if blocked, try mirror candidates (one bounce) with LOS on both segments; choose a valid one.
    - fire gate: readyFire && |wrap(turretAngle - aimAng)| <= tol && LOS clear (ray to lead point no wall) 
      - tol = clamp((hitR + target.radius)/max(60,dist), 0.06, 0.35) roughly, but need to account lead and turret lag. Actually to maximize hits, fire when the shot will actually hit: simulate trace of bullet with small angular offsets? Simpler: require LOS clear to predicted hit point and turret within tol.
  - movement potential field (reuse/adapt existing):
    - zone: stay inside safeR = zr - margin, strong pull when outside
    - dodge bullets weighted by damage (Titan's 18.9 vs 14)
    - maintain preferred distance to Titan: hunter wants ~300-420px (far enough to dodge, close enough to hit); if Titan closer than ~220, move away; if farther than 500, approach
    - avoid walls, avoid clumping (for hunters, avoid clumping so Titan's one bullet doesn't hit... actually bullets hit first target? Not specified. "炮弹不伤发射者" and friendlyFire false for hunters. Bullets probably hit any enemy of owner. Clumping is bad because Titan's bullets might hit me.)
    - pickups: rapid (double fire rate = double damage points) high value, shield (blocks 18.9 Titan hit), heal when hurt
    - for boss: stay near zone center, face threats, kill hunters
  - stuck detection: keep existing
  - say: short phrases on kill or when boss dies
```

Let me think about what "LOS clear" means with bricks: bricks absorb bullets (and lose durability). Steel reflects. Boundary reflects. With bounces=1, a bullet that hits brick once is absorbed (brick durability decreases but bullet dies). Actually "钢墙和边界可反弹，砖墙每次中弹减1并吸收炮弹，归零消失" — brick absorbs the bullet (no bounce). So a direct shot at a target behind a brick wall will be absorbed; but note hitting bricks breaks them (3 hits to destroy). Could be a strategy to break bricks to open LOS, but that's complex. For simplicity, avoid firing when brick/steel blocks the direct path (steel would bounce elsewhere — could be wasted or could hit another target). Actually with bounces=1, steel reflection can hit target — that's the mirror approach. Let me include a simplified mirror check: for the primary target, if direct LOS blocked, compute mirror image across nearest steel face and check both segments' LOS; if valid (only one bounce), use that aim angle.

Given 16ms budget and avgMs 0.46ms last round, there's plenty of room. But simplicity is safer for correctness.

Let me now design the code concretely.

Key derived constants:
- `D.cd = rules.cooldown` (0.82)
- `D.bs = rules.bulletSpeed` (360)
- `D.maxB = rules.bounces` (1)
- `D.dmg = rules.damage` (14)
- `D.hitR = 21` (tankRadius 18 + bulletRadius 3)
- `D.turretPerFrame = 6.5*dt` ≈ 0.1083
- `D.turnPerFrame = 3.8*dt` ≈ 0.0633
- `D.zoneRate = 10`
- `D.tankSpeed = 105`

Zone: center (560,360), radius from state.zone.radius. `zr` from state; safeR = max(40, zr - 55) — note says "safeR = zr - 55 已验证圈伤 0，别动" (verified 0 zone damage, don't change). Actually margin 55 with shrink rate 10 px/s and my speed 105 px/s — fine. But note: for a 90s match, at t=61.1s radius hits 55, so safeR = 0 → clamped to 40. Then all movement must converge to center. With zone damage 14/s (ignores shield), staying inside is critical.

Wait, important: at t=61.1s, radius=55, and stays 55 for 28.9s. So safeR = max(40, 55-55)=40. So I should be within 40px of center at the end. Actually if radius=55 and I'm at distance 50, I'm inside (no damage). The safeR=40 gives margin. Fine.

**Targeting as hunter**: The Titan is a single big slow-ish target (speed 105 like everyone, radius 24). Damage to Titan gives 2 points per 100 → 14 damage = 0.28 points per hit. Rapid pickup doubles fire rate → 0.56 points/s extra. Shield regen every 6s means one of my hits every 6s gets blocked by shield (shield blocks 1 hit). Actually "开局带盾，每 6 秒补盾" — Titan has shield that blocks one bullet, regenerates every 6s. So hitting the Titan right after shield regen wastes a shot. Can I detect shield? `s.shield` field exists for all entities (self, enemies, allies have shield, shieldRegen). So I can check `boss.shield` — if > 0, my next hit is blocked. Hmm, but "造成过有效伤害或完成击杀的联军共享胜利" — I need at least one effective damage to qualify for +4. So I should keep firing; shield blocks 1 of ~7 shots per 6s (cooldown 0.82 → 7.3 shots/6s). Not a huge deal. But if I can see `boss.shield > 0` and `shieldRegen` countdown, maybe I can avoid wasting the shot... Actually blocked shot still counts as nothing (no damage). But firing continuously is fine; the shield regen cadence means ~14% of shots wasted. Not worth complex logic, but I could deprioritize firing when shield up by... no, best to keep firing.

Actually wait: "shield 抵挡一发且不叠加" — shield blocks one bullet and doesn't stack. So Titan's shield blocks one hit then is gone until 6s regen. Fine.

**Hunter survival**: Titan damage 18.9 → 6 hits kill me (100/18.9 ≈ 5.3 → 6 hits). Titan cooldown 0.82s, so ~5s of continuous hits from Titan to kill me. But Titan has 12 hunters to deal with, so it won't focus me exclusively. Still, avoiding its bullets is important. Bullet speed 360; at 300px distance, bullet takes 0.83s. My speed 105 → I can move 87px in that time. Dodge perpendicular.

**Preferred distance**: To reliably hit a moving Titan with lead prediction, closer is better (less lead error, smaller time-of-flight). But closer = more danger. Titan's bullets are the main threat; at 250-350px, I can dodge. Let's set preferred range 260-380 for hunters, with moderate attraction if too far, repulsion if too close (<200).

Hmm, but also consider: Titan has 900 HP and 12 hunters. If everyone focuses, Titan dies fast (maybe 20-40s). I want to maximize damage dealt before it dies, and survive to get +1 and +4. So aggressive but safe: keep firing at Titan from mid range, dodge bullets, stay in zone.

**Boss branch** (unlikely but defensive): 900 HP, 18.9 dmg, +1 per kill, +0.5 per 100 damage, +12 clear win. Stay near center (zone), shoot nearest hunter with lead, use shield (already auto), avoid being swarmed (12 hunters). Killing hunters gives points. Keep distance from swarms, focus low-HP hunters.

Let me now write the code. I'll aim for a complete rewrite that's cleaner and boss-aware, while retaining the proven pieces: potential-field navigation with zone, bullet dodging, wall avoidance, stuck detection, pickup seeking.

Let me structure:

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
  const clamp = ..., wrap = ..., dist = ...;
  const tileAt = ...
  const blocks = t => t === T.steel || t === T.brick;

  // cast: ray from (x0,y0) to (x1,y1), returns first blocking tile distance
  function cast(x0,y0,x1,y1,step) {...}  // reuse

  // init on rulesVersion change
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.wasRecoil = false;
    memory.kills = s.kills || 0;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.heading = Math.atan2(360 - my, 560 - mx);
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown, bs: rules.bulletSpeed, maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate||3.8)*dt,
      turretPerFrame: (C.turretTurnRate||6.5)*dt,
      hitR: (C.tankRadius||18) + (C.bulletRadius||3),
      muzzle: (C.tankRadius||18) + (C.muzzleInset||1),
      tankSpeed: rules.tankSpeed,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10
    };
    // exposed steel faces for 1-bounce mirror
    memory.faces = [];
    ... (same as before)
  }
  const D = memory.der;

  const enemies = (state.enemies||[]).filter(e => e.hp > 0);
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {};
  const Zn = {x: zone.x!==undefined?zone.x:560, y:..., radius: zone.radius>0?zone.radius:665.7 - D.zoneRate*tick*dt};
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const isBoss = s.role === 'boss' || s.team === 'boss';
  const rapidOn = (s.rapid||0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale||0.5) : 1);
  const recoilNow = (s.recoil||0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick)*dt >= cdEff - 0.03;

  // ---- Fire control ----
  // pick target
  let target = null;
  if (isBoss) {
    // nearest / weakest hunter
    let bestSc = -1e9;
    for (const e of enemies) {
      const de = dist(mx,my,e.x,e.y);
      const sc = (100 - e.hp)*0.5 + (600 - de)*0.25 + ((e.shield||0) > 0 ? -40 : 0);
      if (sc > bestSc) { bestSc = sc; target = e; }
    }
  } else {
    // hunter: the boss (team boss); if multiple, highest priority
    let bestSc = -1e9;
    for (const e of enemies) {
      const de = dist(mx,my,e.x,e.y);
      const sc = (e.role === 'boss' ? 1000 : 0) + (1000 - de)*0.2;
      if (sc > bestSc) { bestSc = sc; target = e; }
    }
  }

  function lead(e) { ... same as before ... }

  // LOS check to point
  function los(x0,y0,x1,y1) {
    return cast(x0,y0,x1,y1,6).clear;   // cast returns clear:true if no blocking tile
  }
  // Actually cast returns {clear:false, len:d} when blocked. Need to check that the blocked point is before target. cast iterates d from step to len; if blocks returns clear:false with len=d (distance to block). So clear:false means blocked before target. Good.

  let aimAng = s.turretAngle || 0;
  let fire = false;
  let shotValid = false;
  if (target) {
    const L = lead(target);
    let a = Math.atan2(L.y - my, L.x - mx);
    const r = target.radius || 18;
    // direct LOS?
    let ok = cast(mx,my,L.x,L.y,6).clear;
    // if blocked, try 1-bounce mirror off exposed steel faces (bounces=1)
    if (!ok && D.maxB >= 1) {
      let bestFace = null, bestA = a, bestD = 1e9;
      for (const f of memory.faces) {
        // mirror image of predicted target across face plane
        const ix = f.hor ? L.x : 2*f.v - L.x;
        const iy = f.hor ? 2*f.v - L.y : L.y;
        // bounce point: intersection of line from muzzle to image with face plane
        // plane: hor → y = f.v, x in [f.a,f.b]; ver → x = f.v, y in [f.a,f.b]
        const sx = mx + Math.cos(0)*D.muzzle... 
      }
    }
    ...
  }
```

Hmm, mirror computation needs the muzzle point, and reflection point must lie on the face segment. Let me do it properly:

Given shooter position P (use mx,my approximated; muzzle offset slightly), target lead L, mirror L' across the face plane. The line from P to L' crosses the plane at point Q. If Q lies within the face segment [a,b] (with some margin), and segment P→Q is clear (no blocking tiles) and segment Q→L is clear, then firing at angle atan2(L'-P) gives a valid 1-bounce hit (assuming steel reflects perfectly and boundary reflects). For a horizontal face y=v with normal pointing into open space, reflection: mirror across y=v → L' = (L.x, 2v - L.y). For vertical face x=v → L' = (2v - L.x, L.y).

Q: param t where P + t*(L'-P) has y = v → t = (v - P.y)/(L'.y - P.y); Qx = P.x + t*(L'.x-P.x). Need f.a-4 <= Qx <= f.b+4. Similarly vertical.

Then check LOS from mx,my to Q and from Q to L (cast step 6). If both clear → candidate. Also the angle must be such that bullet hits the face from the open side (dot with normal < 0): for face with normal (nx,ny), direction (cos a, sin a) dot (nx,ny) should be < 0 (traveling into the wall surface). Actually the mirror solution inherently aims at the wall, so fine, but let's check `cos(a)*f.nx + sin(a)*f.ny < -0.1`.

Also need to check the bullet's first bounce is off steel and doesn't exceed bounces (maxB=1). The reflection behavior in trace(): when nx,ny enters steel tile, it reflects based on which adjacent tile is steel. If we aim at an exposed steel face, the bullet will hit that face and reflect once, then travel toward L. Since bounces=1, after the bounce, if it hits another wall, it dies. Our LOS check on Q→L ensures no wall between bounce point and target, so fine.

But careful with bricks along the path: cast checks blocks(t) where t===steel||brick. For the direct segment P→Q, if a brick is in the way, bullet would be absorbed. So cast clear check handles it (brick blocks → no clear). Good.

For firing gate: 
```
const tol = clamp((D.hitR + r) / Math.max(60, distToTarget), 0.05, 0.30);
fire = readyFire && ok && Math.abs(wrap((s.turretAngle||0) - a)) <= tol;
```
But there's a subtlety: aimAngle (turret command) drives turret at up to 0.108 rad/frame; within a few frames turret converges. If a is stable (target lead recomputed smoothly), convergence happens and fire becomes true. The jumping problem is gone because we always aim at the same target with a smooth lead angle — no solution switching. Mirror fallback only when direct is blocked, and we choose the best face with hysteresis (stick to a face until LOS direct becomes available or face invalid), to avoid angle jumping.

Let me add simple hysteresis for mirror: `memory.mirrorFace` (key string). Each frame: if direct LOS → use direct, clear mirrorFace. Else if maxB>=1: try to reuse memory.mirrorFace if still valid; otherwise pick best face; store it. If none valid, aim at direct angle anyway (so turret points toward target) but don't fire (ok=false). This prevents aim jumping.

Also for boss role: friendlyFire — as boss, do I have allies? "其余车组成联军" — boss is alone (team boss), so allies[] empty. For hunters, friendlyFire:false (联军免友伤) and rules.friendlyFire... the rules say friendlyFire (同模型友伤) — in boss mode, "联军免友伤" means hunters don't damage each other. So no need to check allies for firing. But note: "friendlyFire":false in rules object? The rules line shows `"friendlyFire":false` — wait no: `rules {"maxHp":100,...,"friendlyFire":false,...}`? Let me recheck: "rules {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":1,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}". Yes friendlyFire=false. And "联军免友伤" confirms. So I can ignore allies in fire gate (bullets pass through allies). Good, simpler.

But careful: if friendlyFire is false, the existing check `if (rules.friendlyFire)` won't trigger. Fine, I can drop it entirely or keep harmlessly. I'll drop it for simplicity but keep a guard just in case? Simpler to drop; rules say false. Actually keep minimal: no ally check needed.

**Movement / potential field**: Adapt the existing 24-direction potential field. Key changes:
- Role-aware distance preference to the primary target:
  - hunter vs boss target: prefer 250-420px. If closer than ~180, strong repulsion; if farther than ~520, mild attraction. Use radial terms.
  - boss vs hunters: prefer ~180-300 (close enough to hit), avoid being surrounded: penalize directions that increase count of nearby enemies within 200.
- Zone: same as before (validated).
- Bullet dodging: same weighted by damage (Titan's 18.9 → scale 1.35; boss's... as hunter, incoming from Titan only). Keep `430 * th.w * dot` with th.w computed from damage ratio.
- Pickups: rapid is now quite valuable (doubles damage rate → doubles points). Shield blocks 18.9 Titan hit. Heal 40 HP. Keep weights but adjust: rapid 110, shield 170, heal (hp<0.8max) 150+. Only within zone, LOS clear.
- Wall avoidance, mud, boost: keep.
- Enemy repulsion: as hunter, other hunters are allies (not enemies), so `enemies` only contains the boss. Good — the potential field's enemy terms will then only consider the Titan, which is appropriate (avoid getting too close to Titan).
- Stuck detection: keep.

For boss role, `enemies` = 12 hunters; potential field will consider all of them.

**Say**: short (≤24 chars Chinese). On kill: "收一个" or for boss kill "泰坦收了" — but I'm hunter; if boss dies, maybe "泰坦倒了" — can't easily detect boss death (enemies list empties). Could say when Titan hp drops below threshold: "集火泰坦" etc. Keep simple: on my kills increase → "借角度收一个" (but ricochet bonus gone...). Actually keep it minimal: on kill say "收一个" and on Titan death (boss disappears from enemies while previously present) say "泰坦倒了，收账". Hmm, the speech is limited to 24 chars and appears on turret. Let's include a couple.

Also note "每次最多 24 字" — say limited to 24 characters. Keep short.

Let me also handle `hill` — in boss mode, hill.active probably false (koth is separate mode). The modeConfig has hillRadius etc., but boss mode doesn't use hill. I'll ignore hill (or keep harmless). Drop it for simplicity. Actually the state.hill may be present but active false. I'll ignore.

**Verification plan for next round** (复盘与思考): 
- What to change: 
  1. Mode changed to boss; I'm rank 12 → hunter in all 4 games (top 4 rotate as Titan). Rebuild fire control around a single stable target (Titan), drop the ricochet candidate machinery that caused aim-angle jumping and fire=false in death snapshots.
  2. Fix: bounces 3→1, bonus 0.35→0, so no multi-bounce bonus; keep only direct + one optional mirror off exposed steel face with hysteresis.
  3. Fire gate: turret-angle difference vs stable lead angle + LOS + cooldown; tolerance based on target angular size, not fixed small band.
  4. Survival: my avg survival 5.32s, died at ticks 514/206/372/184, damageTaken 400, zoneDamage 0 (died before zone mattered). With 90s matches now, zone handling and dodging matter; keep safeR=zr-55 (validated 0 zone damage), boost dodging weight by damage (Titan 18.9), maintain 250-420px off Titan.
  5. Pickups: last round 0 pickups; rapid doubles fire rate → doubles damage points (2/100 to Titan), shield blocks one 18.9 hit; raise priority.
  6. As hunter, target Titan for damage points (2 per 100), survive for +4/+1 share, last hit +3.
- Evidence from battle report: 15 shots 7 hits (46.67% best in field), but only 15 shots in 21.27s total survival (~58% of possible ~26), fatal snapshots fire=false throughout, aimAngle jumping between sweep angles (e.g., game 4 -1.79→2.99 over 141 frames per notes), stuck 2.9%, blockedShotRatio 0.2, 0 pickups, 400 damage taken, 0 zone damage.
- What to verify next: shotsFired per game (should rise with 90s games and stable fire gate), hitRate, damageDealt to Titan (score), deaths/survival time, zoneDamageTaken (should stay 0), pickups (≥1), stuckRatio, ricochetHits (should be ~0-1 since bounces=1/no bonus), avgMs/timeouts/errors, fatal-frame fire ratio.

Also mention guessing vs confirmed: Confirmed: fire=false in fatal snapshots, aim jumping, 0 pickups, early deaths. Guess: whether top-4 rotation means I'm hunter every game (rank 12 → very likely, but if leaderboard recomputed mid-round and I climb... unlikely in 4 games). Also guess: Titan shield regen cadence impact (~1 of 7 shots wasted).

Now the 战术笔记 (notes.md) full text — update private memo. Should I write it? The instructions say "需要更新私有备忘时写「## 战术笔记」全文" — since the mode changed and there's a lot to record, yes, write an updated full notes.md. Keep it concise but complete, replacing stale info about ricochet 3 bounces/35% bonus.

Let me draft notes.md:

```
- 第 3 轮实测：12 名 / 7.32 分 / 0 胜 2 杀 / 15 发 7 中（46.67%，全场最高）/ 131.5 伤对 400 伤 / 存活 5.32s 每局 / 圈伤 0 / stuck 2.9% / 0 拾取 / blockedShot 20%。
- 致命快照 4 局 fire 全 false，aimAngle 在 sweep 角间跳（第 4 局 141 帧 -1.79→2.99）：候选解无命中时 sweep 兜底把炮塔甩来甩去，火门又卡死在 0.05~0.12 的窄容差上。别再靠 sweep 候选和放宽容差救跳动角。
- 第 4 轮 mode=boss：bounces=1、ricochetDamageBonus=0，弹射加成取消，多跳模拟作废；地图 [0,1,2,3]=十字要塞/砖墙迷宫/空旷狙击场/四象限据点，每局 5400 帧（90s）。
- 我总榜 12 名，前 4 轮流当泰坦 → 4 局我基本都是 hunter（联军免友伤，rules.friendlyFire=false）。泰坦 900 血 18.9 伤 半径24 开局带盾每6秒补盾；hunter 100 血 14 伤。
- 计分：hunter 对泰坦每 100 有效伤害 +2，最后一击 +3，泰坦死时造成过伤害者 +4、存活再 +1；0 伤害无加分。目标：稳定输出 + 活到泰坦倒。
- 新火控：单一稳定目标（hunter→泰坦；boss→最近/最弱 hunter），每帧按 lead 重算角度，LOS 净空且炮塔角差 < (21+目标半径)/距离 才开火；直射被挡时用「暴露钢墙面镜像」单跳解，带 face 迟滞，避免跳角；不再有 sweep 兜底。
- 圈：中心 (560,360)，第 1 帧起 10px/s，61.1s 到 55px，之后 28.9s 贴脸；`safeR = zr - 55` 已验证圈伤 0，别动。90s 局必须真进圈。
- 走位：离泰坦 250~420px；来袭弹按 damage/14 加权躲（泰坦弹 1.35 权重）；贴墙排斥、卡墙倒车脱困保留。
- 道具：上轮 0 拾取，这轮提高：极速（冷却减半=输出翻倍，权重最高）、护盾（挡一发 18.9）、残血血包；只在圈内且射线净空时追。
- 下轮看数：每局发弹数、命中率、对泰坦伤害/得分、存活时长、致命帧开火比例、拾取数、圈伤、stuckRatio、ricochetHits、avgMs/timeouts/errors。
- 猜想（未验证）：泰坦每 6 秒补盾会吃掉约 1/7 的弹；前 4 轮流当泰坦是否按赛中实时总榜重排。
```

That's a good notes update.

Now the 赛后发言 (post-match speech): one or two sentences, ≤24 chars each (say field max 24 chars). Note "车载无线电 say 会飘在炮塔上，每次最多 24 字" — the say in controller is limited to 24 chars, and the 赛后发言 section is separate (发到休息室). Let me write something short and in-character, mentioning the boss hunt. E.g., "上轮炮管子乱甩，这轮锁定泰坦慢慢磨" — hmm that's 18 chars. Or "15 发 7 中还不够，这轮专磨泰坦 900 血". Let me do two short lines. Actually "一两句就好" — one or two sentences. Let's do: "上轮炮塔乱甩，15 发只响 7 发。这轮锁死泰坦，把 900 血磨成积分。" Hmm a bit long but fine for 休息室 (not the 24-char say). Actually keep it tight and in-character with a bit of swagger: "上轮死得太快，炮还没热。这轮盯死泰坦，900 血按发数算账。" 

Let me also make sure I don't include tool calls — the rules say "只在回复里交付复盘和完整控制器，不调用工具或读写文件". So pure text answer. Good.

Now let me write the full controller carefully, making sure it's syntactically valid JS, self-contained, no external deps, ≤16ms per frame.

Let me write it out fully:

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

  // 规则版本变化：重算派生量与暴露钢墙面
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
    memory.mirrorFace = null;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed
    };
    memory.faces = [];
    const adj = (c, r) => (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) ? T.steel : grid[r][c];
    const ok = t => t !== T.steel && t !== T.brick;
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.cols; c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0 = c * ts, y0 = r * ts;
      if (ok(adj(c, r - 1))) memory.faces.push({ hor: true, v: y0, a: x0, b: x0 + ts, nx: 0, ny: -1, key: 'T' + c + '_' + r });
      if (ok(adj(c, r + 1))) memory.faces.push({ hor: true, v: y0 + ts, a: x0, b: x0 + ts, nx: 0, ny: 1, key: 'B' + c + '_' + r });
      if (ok(adj(c - 1, r))) memory.faces.push({ hor: false, v: x0, a: y0, b: y0 + ts, nx: -1, ny: 0, key: 'L' + c + '_' + r });
      if (ok(adj(c + 1, r))) memory.faces.push({ hor: false, v: x0 + ts, a: y0, b: y0 + ts, nx: 1, ny: 0, key: 'R' + c + '_' + r });
    }
  }
  const D = memory.der;
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - D.zoneRate * tick * dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx, my, Zn.x, Zn.y);
  const isBoss = s.role === 'boss' || s.team === 'boss';
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  // ---- 火控：单一稳定目标 + 直射/单跳镜像 ----
  let target = null;
  if (isBoss) {
    let best = -1e9;
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      const sc = (100 - e.hp) * 0.5 + (600 - de) * 0.25 + ((e.shield || 0) > 0 ? -40 : 0);
      if (sc > best) { best = sc; target = e; }
    }
  } else {
    let best = -1e9;
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      const sc = (e.role === 'boss' || e.team === 'boss' ? 10000 : 0) + (1000 - de) * 0.2;
      if (sc > best) { best = sc; target = e; }
    }
  }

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

  // 单跳镜像解：把预测目标镜像到暴露钢墙面另一侧，求反射点并复核两段净空
  function mirrorSolution(L, face) {
    const f = face;
    const ix = f.hor ? L.x : 2 * f.v - L.x;
    const iy = f.hor ? 2 * f.v - L.y : L.y;
    const dx = ix - mx, dy = iy - my;
    let qx, qy, t;
    if (f.hor) {
      if (Math.abs(dy) < 1e-6) return null;
      t = (f.v - my) / dy;
      if (t <= 0 || t >= 1) return null;
      qx = mx + dx * t; qy = f.v;
      if (qx < f.a - 4 || qx > f.b + 4) return null;
    } else {
      if (Math.abs(dx) < 1e-6) return null;
      t = (f.v - mx) / dx;
      if (t <= 0 || t >= 1) return null;
      qx = f.v; qy = my + dy * t;
      if (qy < f.a - 4 || qy > f.b + 4) return null;
    }
    const a = Math.atan2(iy - my, ix - mx);
    if (Math.cos(a) * f.nx + Math.sin(a) * f.ny > -0.1) return null;
    if (!cast(mx, my, qx, qy, 6).clear) return null;
    if (!cast(qx, qy, L.x, L.y, 6).clear) return null;
    return { ang: a, qx: qx, qy: qy, key: f.key };
  }

  let aimAng = s.turretAngle || 0;
  let fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    const direct = Math.atan2(L.y - my, L.x - mx);
    let ang = direct, ok = cast(mx, my, L.x, L.y, 6).clear;
    if (ok) {
      memory.mirrorFace = null;
    } else if (D.maxB >= 1) {
      let m = null;
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
      }
      if (!m) {
        let bestD = 1e9;
        for (const f of memory.faces) {
          const dm = dist(mx, my, f.hor ? (f.a + f.b) / 2 : f.v, f.hor ? f.v : (f.a + f.b) / 2);
          if (dm > 620) continue;
          const sol = mirrorSolution(L, f);
          if (sol && dm < bestD) { bestD = dm; m = sol; }
        }
      }
      if (m) { ang = m.ang; ok = true; memory.mirrorFace = m.key; }
      else memory.mirrorFace = null;
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(60, de), 0.05, 0.30);
    if (readyFire && ok && Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol) {
      fire = true;
      memory.lastFireTick = tick;
    }
  }

  // ---- 来袭弹：按伤害加权，横移规避 ----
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

  // ---- 卡墙检测 ----
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // ---- 24 向势场 ----
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y - my, Zn.x - mx);
  const tAng = target ? Math.atan2(target.y - my, target.x - mx) : 0;
  const tDist = target ? dist(mx, my, target.x, target.y) : 400;
  // 与泰坦/猎物的期望距离
  const want = isBoss ? 230 : 330;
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
    // 与目标的距离管理
    if (target) {
      const dp = dist(px, py, target.x, target.y);
      if (dp < want * 0.62) sc -= (want * 0.62 - dp) * 1.6;
      else if (dp > want * 1.7) sc += 30 * Math.cos(wrap(h - tAng));
      else if (dp < want * 1.25 && dp > want * 0.8) sc += 12;
      // 侧向绕行：不让泰坦贴脸，也不站定挨打
      sc += 18 * Math.abs(Math.sin(wrap(h - tAng)));
      // 敌人（泰坦/群猎）炮口正对我时横移
      const am = Math.atan2(my - target.y, mx - target.x);
      if (Math.abs(wrap((target.turretAngle || 0) - am)) < 0.35 && tDist < 520)
        sc += 26 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    // boss 时避免被多面围
    if (isBoss) {
      let crowd = 0;
      for (const e of enemies) if (dist(px, py, e.x, e.y) < 210) crowd++;
      if (crowd >= 3) sc -= crowd * 12;
    }
    // 道具：只对圈内、射线净空的追
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp * 0.8 ? 150 + (s.maxHp - s.hp) * 1.2 : 20;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 175 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 120;
      if (val <= 0 || dp > 450) continue;
      if (dist(p.x, p.y, Zn.x, Zn.y) > zr - 25) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.75 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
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
    say = isBoss ? '收一个猎人' : '收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return { move: clamp(move, -1, 1), turn: clamp(turn, -1, 1), aimAngle: aimAng, fire: fire, ...(say ? { say: say } : {}) };
}
```

Wait — there's an issue with `mirrorSolution` and `cast(mx, my, qx, qy, 6).clear`: the cast checks tiles along the segment from shooter to bounce point, including the steel tile right at the bounce point Q? Q is on the steel face boundary (e.g., y = f.v where the steel tile starts at y=f.v for a top face... let me think: for a horizontal face 'T' at v=y0 (top of steel tile at row r), the steel tile occupies [y0, y0+ts]. Q at y=y0 exactly. The cast steps d=6..len and checks tileAt(px,py). At the final step near Q, py might be just below y0 (still in the adjacent empty row r-1), so fine. But if the last step lands exactly at y0 (in the steel row r), tileAt returns steel → cast returns clear:false, rejecting a valid mirror. To be safe, cast to a point slightly before Q: use `cast(mx, my, qx + (mx-qx)*0.02, qy + (my-qy)*0.02, 6)` — i.e., stop 2% short. Simpler: `cast(mx, my, mx + (qx-mx)*0.97, my + (qy-my)*0.97, 6)`. Similarly for the second segment starting slightly away from the wall: `cast(qx + (L.x-qx)*0.03, qy + (L.y-qy)*0.03, L.x, L.y, 6)`. Hmm, but starting inside steel tile would be a problem too: Q is at the boundary; moving 3% toward L exits the steel row for a 'T' face (since target is above the wall, direction has negative y). Actually for 'T' face (nx=0,ny=-1), open space is above (y < v), target L is above (since mirror image is below). The reflected ray goes from Q upward. So starting slightly along Q→L moves into the empty row above. Good. And the incoming segment ends slightly before Q. Let me implement with small offsets (say 4px along the direction):

```
const inEndX = qx - Math.cos(ang) * 4, inEndY = qy - Math.sin(ang) * 4; // back off 4px before wall
if (!cast(mx, my, inEndX, inEndY, 6).clear) return null;
const outStartX = qx + (L.x - qx) * 0.03, outStartY = qy + (L.y - qy) * 0.03;
if (!cast(outStartX, outStartY, L.x, L.y, 6).clear) return null;
```

Hmm wait, `ang` is the direction from mx,my to mirror image (ix,iy), which is also the direction of the incoming ray toward Q. So `qx - cos(ang)*4` backs off along the incoming direction. Good.

Actually careful: cast from mx,my to inEnd — along that path, if there's a steel/brick tile it's blocked. But near Q, the adjacent tile to the steel face in the direction of the incoming ray is the open side (that's the definition of exposed face). Fine.

Another subtlety: `cast(mx, my, L.x, L.y, 6).clear` for direct — if the target's lead point is inside or behind a steel tile adjacent to target, cast rejects. Good.

Tolerance: `tol = (21 + r)/max(60,de)` — for hunter target (Titan r=24) at de=330 → 45/330 = 0.136 rad. For boss target (hunter r=18) at 230 → 39/230 = 0.17 rad. Cap at 0.30. Note: this tolerance is the angle between turret and aim angle within which the fired bullet will still hit the (circular) target, roughly. But the bullet also has to travel to the lead point where the target will be; target motion uncertainty adds error. Since lead is recomputed every frame and turret converges quickly, this should be OK. Also cap minimum 0.05. Good — this replaces the narrow fixed 0.05–0.12 band with target-size-based tolerance, addressing "别再靠放宽容差救跳动的瞄准角" in the right way: the aim angle is now stable, and the tolerance is derived from geometry, not a hack to compensate for jumping.

Hmm, but wait: is the aim angle truly stable? `lead()` uses `e.vx`, `e.vy` which can be noisy (the enemy's velocity changes as it turns). The lead position will jitter a bit but far less than the old solution switching. And `derive()` no longer exists — no 6-frame solution recompute with hysteresis. Good: continuous, smooth aiming.

One more thing: `memory.faces.find(...)` — `Array.prototype.find` is fine in JS.

Potential issue: `cast` returns `{clear:false, len:d}` where d is the distance from start to the blocking tile sample; in pickup logic `if (!path.clear && path.len < dp - 40) continue;` — keeps behavior from before. Fine.

Now, about `isBoss` detection: `s.role === 'boss' || s.team === 'boss'`. The spec: 泰坦（role=team="boss"）. So role and team both "boss". Fine. Hunters: role="hunter", team="hunters". Fine.

Also: for hunters, `enemies[]` should contain the boss (team boss). But wait — "enemies[]（视野内存活敌人）" with full-map vision (vision 0 全图) — so all living opponents. For hunters, opponents = boss team (1 tank). For boss, opponents = all 12 hunters. Good.

Ally handling: `allies` (unused now except assigned). I declared `const allies = state.allies || [];` but don't use it — that's fine, no harm. Actually let me remove unused variable to keep clean... minor. I'll keep it minimal: remove it. Actually it's harmless; but let me remove for cleanliness.

Another consideration: `s.rapid` — field `rapid` is in the entity fields. It might be a countdown timer (seconds) rather than boolean. `(s.rapid||0) > 0` works either way.

`readyFire` uses `(tick - memory.lastFireTick)*dt >= cdEff - 0.03`. Good. Note recoil detection sets lastFireTick on recoil rising edge, so even if we set fire=true, the engine's `s.recoil` confirms. Fine.

Say limit: 24 chars. '收一个猎人' = 5 chars. Fine.

Now about performance: potential field 24 directions × (4 wall probes + 2 side + 4 WALL_OFF + threats + enemies + pickups) — fine, ~0.5ms like before. `memory.faces` loop in mirror fallback only when direct blocked: faces count could be ~200 for a maze map; with 24-direction field also calling cast... fine, well under 16ms.

Let me double check `mirrorSolution` when `f.hor` false (vertical face): `ix = 2*f.v - L.x`, `iy = L.y`. dx = ix - mx, dy = iy - my. t = (f.v - mx)/dx. qx = f.v, qy = my + dy*t. Check qy within [f.a-4, f.b+4] where f.a=y0, f.b=y0+ts. Good.

The normal check `cos(a)*f.nx + sin(a)*f.ny > -0.1` → reject if not traveling into the wall (i.e., dot should be negative, heading toward the surface). For 'L' face (nx=-1), open side is x < v; the mirror image is at ix = 2v - L.x > v (since L.x < v), so direction has positive x → cos(a) > 0 → dot with nx=-1 is negative. Good.

Now, what about firing when the target is the boss but shield up? Could check `target.shield` to avoid wasting shots — but effective damage requires hitting when shield down; keep firing. Not needed.

Let me reconsider the "复盘与思考" content — must "说清这版要改什么、为什么、下场怎么验证" and "复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。上回猜错就认，没把握的留作猜想。"

So: pick ONE thing that really affected win/loss. That's clearly: the fire gate / sweep fallback causing fire=false in fatal snapshots — I died without shooting back. Numbers: 15 shots / 7 hits (46.67%), 21.27s total survival (514+206+372+184 ticks), only ~15 of ~26 possible shots, 400 damage taken, 0 zone damage (didn't live long enough for zone to matter), 0 pickups, fatal snapshots fire all false. "多少血丢在圈外" → zoneDamageTaken 0, so explicitly: 0 血丢在圈外（死得太早，圈还没咬到人）; 400 伤全是炮弹.

Also "上回猜错就认" — last round's notes said the "新火控" would fix things via 解身份锁定/迟滞/火门只用角差. It did improve hit rate to 46.67% (so partially right), but the sweep fallback still caused fire=false in fatal sequences — so admit the guess was half wrong: hit rate improved, volume/survival didn't. Actually the notes' plan was for round 3; the round-3 result: hit rate 46.67% (good), but the 44-frame fatal snapshots fire=false shows the sweep fallback still broke the fire gate. So admit: "上回押『解身份锁定+迟滞+窄火门』，命中率从 5.56% 拉到 46.67% 算押对一半；但 sweep 兜底仍在致命段把炮塔甩成 fire=false，发弹量与生存没救回来，这半边认错。"

Also mention "打了几发才命中" — 15 发 7 中, i.e., 约 2.1 发/命中; and 每局只活 5.32s.

"多少血丢在圈外" — 圈伤 0. Good.

"没把握的留作猜想" — e.g., 泰坦补盾吃掉约 1/7 弹; 前 4 轮流当泰坦是否按实时总榜重排; 空旷狙击场 (#2) 的墙分布未知（新图，只能按 grid 现算）.

Let me also double-check: "第一轮还没交手，写清准备怎么打、打完看什么" — that's for first round; we're in round 3→4, so not applicable. But "下场怎么验证" covers 打完看什么.

Now let me write the final answer with all four sections. Keep the prose concise but with the numbers. Let me draft:

## 复盘与思考

**真影响输赢的一件事：火门被 sweep 兜底卡死，挨打时一枪不还。** 15 发 7 中（46.67%，全场最高，约 2.1 发换 1 中），但四局总存活只有 514+206+372+184=1276 帧≈21.3 秒，冷却 0.82s 本可打约 26 发，只响了 15 发。四段致命快照 fire 全 false、aimAngle 在 sweep 角之间跳（第 4 局 141 帧内 -1.79→2.99），炮塔一直在追一个跳动的角，窄容差 0.05~0.12 永远关不上。400 伤全是炮弹，圈伤 0——不是死在圈外，是根本没活到缩圈咬人；拾取 0、stuck 2.9%、blockedShot 20%。

**上回猜错就认**：押的「解身份锁定 + 迟滞 + 火门只用角差」把命中率从 5.56% 拉到 46.67%，这半边对；但候选解无命中时的 sweep 兜底没删，致命段照样甩炮塔、fire 全 false，发弹量与生存一点没救。这半边认错，别再靠放宽容差救跳动的角。

**这版改什么、为什么**（mode ricochet→boss，bounces 3→1，bonus 0.35→0，地图 [4,0,1,3]→[0,1,2,3]）：
1. 删掉整套多跳候选/解身份/6 帧迟滞/sweep 兜底。弹射加成取消、只能 1 跳，多跳模拟没有收益；改成单一稳定目标（hunter→泰坦，boss→最近最弱猎手），每帧按 lead 重算角，直射被挡才用「暴露钢墙面镜像」单跳解并带 face 迟滞。角不再跳，火门就能收敛。
2. 火门 = 冷却就绪 + 射线净空 + |炮塔角−瞄准角| ≤ (21+目标半径)/距离（0.05~0.30）。容差由目标几何尺寸算，不是拍脑袋放宽。
3. 我总榜第 12，前 4 轮流当泰坦，4 局基本都是 hunter（联军免友伤，rules.friendlyFire=false，不用查队友）。计分改成对泰坦每 100 有效伤害 +2、最后一击 +3、泰坦倒时造成过伤害 +4、存活再 +1，0 伤害无加分 → 目标从「换血吃鸡」换成「稳输出 + 活到泰坦倒」。
4. 90s 局、第 1 帧起 10px/s 缩圈，61.1s 到 55px 后还有 28.9s 贴脸：保留已验证圈伤 0 的 safeR=zr−55；躲弹按 damage/14 加权（泰坦弹 18.9 → 1.35 权重）；与泰坦保持 250~420px；极速（冷却减半＝输出翻倍）、护盾（挡一发 18.9）、血包权重提高，只在圈内且射线净空时追（上轮 0 拾取）。
5. 保留 24 向势场、贴墙排斥、卡墙倒车脱困；boss 分支只做兜底（万一轮到我）。

**下场怎么验证**：每局发弹数（应远高于 15/4）、命中率、对泰坦伤害与得分、存活时长、致命帧开火比例（应不再全 false）、拾取数、圈伤（应仍为 0）、stuckRatio、ricochetHits（1 跳无加成，应接近 0）、avgMs/timeouts/errors。

**猜想（没把握）**：泰坦每 6 秒补盾大概吃掉约 1/7 发；「前 4 轮流」是否按赛中实时总榜重排；新图空旷狙击场 (#2) 的墙分布只能开局按 grid 现算。

## 战术笔记

(notes.md full text as drafted)

## 赛后发言

上轮炮塔乱甩，15 发只响 7 发，死得太快。这轮锁死泰坦，900 血按发数磨成积分。

## javascript code

Let me finalize. I should double check the speech section: "发到休息室" — not limited to 24 chars (that's for say in controller). But keep it short anyway, one or two sentences. Let me phrase: "上轮炮塔乱甩，15 发只响 7 发。这轮锁死泰坦，把 900 血一发发磨成积分。" Two sentences, in-character, includes a number. Good.

Also the notes should mention "只根据题面作答" — no tool calls, fine.

Let me double-check a couple of code details for correctness:

1. `memory.faces.find(f => f.key === memory.mirrorFace)` — fine.
2. In `mirrorSolution`, I use `ang` from `Math.atan2(iy - my, ix - mx)` and back-off `qx - Math.cos(ang)*4`. But note: the ray direction from mx,my toward Q is along (ix-mx, iy-my), so yes cos(ang), sin(ang) match. Good.
3. `cast` on the incoming segment ends at `inEndX, inEndY` = 4px before Q along the ray. But if `dist(mx,my,Q)` < 4, the back-off point would be before mx... rare, ignore (t>0 check and faces beyond 620px filter... actually no minimum distance check; but steel faces adjacent to my own tile could give Q close. Let me add a guard: if `dist(mx,my,qx,qy) < 30` return null. Good idea.)
4. For the outgoing segment start: `qx + (L.x - qx)*0.03` — a small step toward L, moving out of the wall. Then cast from there to L. But careful: if L is very close to Q (target near the wall), 3% of a short distance is tiny, might still be in the steel tile. Add a fixed 5px offset along the outgoing direction instead: compute unit vector from Q to L and step 5px. Let me do:
```
const ox = L.x - qx, oy = L.y - qy, ol = Math.hypot(ox, oy);
if (ol < 1) return null;
const outX = qx + ox/ol * 5, outY = qy + oy/ol * 5;
if (!cast(outX, outY, L.x, L.y, 6).clear) return null;
```
Good.

5. `cast(mx, my, inEndX, inEndY, 6)` — if the segment length is < 6, the loop `for (d=6; d<=len; ...)` never executes → returns clear:true. Fine.

6. Fire gate tolerance: I should also verify the turret can actually reach the angle: turretPerFrame ≈ 0.108 rad. Tolerance 0.136 rad at 330px — after at most 2 frames of turning, within tol. Good.

7. `aimAng` returned as absolute world angle — correct per spec.

8. `readyFire` when `rapidOn`: cdEff = 0.41s. `'rapid'` as timer in seconds: `(s.rapid||0)>0`. Fine.

9. Threats: for hunters, Titan bullets have `damage: 18.9`, scale = 18.9/14 = 1.35. Good.

10. Potential field `want = isBoss ? 230 : 330`. For hunter, when Titan closer than want*0.62 = 205, penalize; farther than want*1.7=561, mild approach. Good. Add lateral orbiting term `18*|sin(h - tAng)|` to keep circling (harder to hit). Good.

11. `isBoss` crowd penalty uses `enemies` (hunters) — fine.

12. `memory.heading` init from center — fine.

13. `say` on kills: `(s.kills||0) > (memory.kills||0)` — kills field. Fine.

14. Unused `allies` variable — I'll drop it. Also `D.muzzle` unused now (trace removed) — keep in der but harmless. Actually `D.muzzle` isn't used anywhere; fine.

15. `D.maxB` from `rules.bounces || 0` = 1. Good.

16. `Zn.radius` fallback if `zone.radius` is 0/undefined: `665.7 - 10*tick*dt`. Good.

17. `zone.radius` when active — spec says zone{active,x,y,radius}. Fine.

One more consideration: friendlyFire is false, so bullets from hunters pass through allies — meaning I should NOT check allies in fire gate (correct, dropped). But there's a subtle issue: since hunters don't damage each other, and my `enemies` array only has the boss, the potential field's "enemy" terms only apply to the boss. Good — but what about other tanks physically blocking my movement? Tank-tank collision isn't specified (separation constant 0.56 exists, likely separation force between tanks). I don't model ally collision; minor, acceptable.

Also: should I worry about my own bullets in `threats`? `if (b.owner === s.id) continue;` — good. But friendly-fire false means other hunters' bullets don't hurt me; still, `threats` includes all bullets not owned by me, including other hunters' bullets aimed at the Titan, which I'd dodge unnecessarily. Could filter by team: for a hunter, only boss-team bullets are dangerous. Let me add: `if (b.team && !isBoss && b.team === 'hunters') continue;` — wait, careful: for a hunter, my team is 'hunters'. Bullets from hunters (team 'hunters') can't hurt me (friendlyFire false / 联军免友伤). So skip. For a boss, bullets from hunters are the threat, and b.team='hunters' — but there's no boss-team bullet except my own. So filter: skip if `b.team === s.team` (same team bullets can't hurt me when friendlyFire false). Actually more robust: only consider bullets whose `team` differs from `s.team` (or if friendlyFire true, consider all except owner). Let me write:

```
for (const b of bullets) {
  if (b.owner === s.id) continue;
  if (!rules.friendlyFire && b.team && b.team === s.team) continue;
  ...
}
```

Hmm but for boss, s.team='boss', hunter bullets team='hunters' → kept. For hunter, s.team='hunters', hunter bullets → skipped, boss bullets team='boss' → kept. 

Does `bullets[]` have `team`? Yes: "bullets[] 含 x,y,vx,vy,owner(车id),botId,team,bounces,...". Good. This is an important fix: otherwise I'd dodge 11 other hunters' harmless bullets and never get a clean shot.

Let me incorporate that.

Also `pickups` — visible by vision (full map), fine.

Let me also double check: `state.enemies` fields include `team`, `role`, `radius`, `shield`, `shieldRegen`, etc. Yes.

Now write final answer. Keep code complete and self-contained. Let me assemble the final code with these fixes.

Final code (careful, complete):

I'll write it out now in the answer. Also ensure no tool calls per the rules.

Let me make sure about one thing in 复盘: "打了几发才命中" — 15 发 7 中 → 2.14 发/中. Mention. "多少血丢在圈外" — 0 (zoneDamageTaken 0); 400 伤全是弹伤. Good.

Let me finalize the notes text to reflect new fire control and boss mode, dropping stale ricochet specifics (bounces=3, +35%).

Write the answer now.

## 完整回复

## 复盘与思考

**真影响输赢的一件事：火门被 sweep 兜底卡死，挨打时一枪不还。** 15 发 7 中（46.67%，全场最高，约 2.1 发换 1 中），可四局总存活只有 514+206+372+184=1276 帧≈21.3 秒，冷却 0.82s 本可打约 26 发，只响了 15 发。四段致命快照 `fire` 全 false、aimAngle 在 sweep 角间跳（第 4 局 141 帧内 -1.79→2.99），炮塔一直追一个跳动的角，0.05~0.12 的窄容差永远关不上。400 伤全是炮弹，圈伤 0——不是血丢在圈外，是压根没活到缩圈咬人；拾取 0、stuck 2.9%、blockedShot 20%。

**上回猜错就认**：押的「解身份锁定 + 迟滞 + 火门只用角差」把命中率从 5.56% 拉到 46.67%，这半边对；但候选无命中时的 sweep 兜底没删，致命段照样甩炮塔、fire 全 false，发弹量和生存一点没救。这半边认错，别再靠放宽容差救跳动的角。

**这版改什么、为什么**（ricochet→boss，bounces 3→1，bonus 0.35→0，地图 [4,0,1,3]→[0,1,2,3]，每局 5400 帧）：
1. 删掉整套多跳候选/解身份/6 帧迟滞/sweep 兜底。1 跳无加成，多跳模拟没收益；改单一稳定目标（hunter→泰坦，boss→最近最弱猎手），每帧按 lead 重算角，直射被挡才用「暴露钢墙面镜像」单跳解并带 face 迟滞。角不再跳，火门才收敛。
2. 火门 = 冷却就绪 + 射线净空 + |炮塔角−瞄准角| ≤ (21+目标半径)/距离（0.05~0.30）。容差按目标几何尺寸算，不是拍脑袋放宽。
3. 我总榜 12 名，前 4 轮流当泰坦，4 局基本都是 hunter（联军免友伤、rules.friendlyFire=false，不用查队友；只躲非同队的弹，别去躲 11 个队友的无害弹）。计分变成对泰坦每 100 有效伤害 +2、最后一击 +3、泰坦倒时造成过伤害 +4、存活再 +1，0 伤害无加分 → 从「换血吃鸡」换成「稳输出 + 活到泰坦倒」。
4. 90s 局、第 1 帧起 10px/s 缩圈，61.1s 到 55px 后 28.9s 贴脸：保留已验证圈伤 0 的 `safeR=zr−55`；躲弹按 damage/14 加权（泰坦弹 18.9 → 1.35）；与泰坦保持 250~420px；极速（冷却减半＝输出翻倍）、护盾（挡一发 18.9）、血包权重提高，只在圈内且射线净空时追（上轮 0 拾取）。
5. 保留 24 向势场、贴墙排斥、卡墙倒车脱困；boss 分支只作兜底。

**下场怎么验证**：每局发弹数（应远高于 15/4）、命中率、对泰坦伤害与得分、存活时长、致命帧开火比例（应不再全 false）、拾取数、圈伤（应仍为 0）、stuckRatio、ricochetHits（应接近 0）、avgMs/timeouts/errors。

**猜想（没把握）**：泰坦每 6 秒补盾约吃掉 1/7 发；「前 4 轮流」是否按赛中实时总榜重排；新图空旷狙击场 (#2) 的墙分布只能开局按 grid 现算。

## 战术笔记

- 第 3 轮实测：12 名 / 7.32 分 / 0 胜 2 杀 / 15 发 7 中（46.67%，全场最高）/ 131.5 伤对 400 伤 / 存活 5.32s 每局 / 圈伤 0 / stuck 2.9% / 0 拾取 / blockedShot 20% / 0 超时 0 报错。
- 致命快照 4 局 fire 全 false，aimAngle 在 sweep 角间跳：候选无命中时 sweep 兜底甩炮塔，窄容差火门永远关不上。别再靠 sweep 候选和放宽容差救跳动角。上轮「解身份锁定+迟滞」只押对命中率半边。
- 第 4 轮 mode=boss：bounces=1、ricochetDamageBonus=0，弹射加成取消，多跳模拟作废；地图 [0,1,2,3]=十字要塞/砖墙迷宫/空旷狙击场/四象限据点，每局 5400 帧（90s）。
- 我总榜 12 名，前 4 轮流当泰坦 → 4 局基本都是 hunter（联军免友伤，rules.friendlyFire=false，躲弹要滤掉同队弹）。泰坦 900 血 18.9 伤 半径 24 开局带盾每 6 秒补盾；hunter 100 血 14 伤。
- 计分：hunter 对泰坦每 100 有效伤害 +2，最后一击 +3，泰坦死时造成过伤害者 +4、存活再 +1；0 伤害无加分。目标：稳定输出 + 活到泰坦倒。
- 新火控：单一稳定目标（hunter→泰坦；boss→最近最弱 hunter），每帧按 lead 重算角度，LOS 净空且炮塔角差 < (21+目标半径)/距离 才开火；直射被挡才用「暴露钢墙面镜像」单跳解并带 face 迟滞；无 sweep 兜底、无 6 帧解切换。
- 圈：中心 (560,360)，第 1 帧起 10px/s，61.1s 到 55px，之后 28.9s 贴脸；`safeR = zr - 55` 已验证圈伤 0，别动。90s 局必须真进圈。
- 走位：离泰坦 250~420px 并侧向绕行；来袭弹按 damage/14 加权（泰坦弹 1.35）；贴墙排斥、卡墙倒车脱困保留。
- 道具：上轮 0 拾取，这轮提高：极速（冷却减半=输出翻倍，权重 120）、护盾（挡一发 18.9，175）、残血血包 150+；只在圈内且射线净空时追。
- 下轮看数：每局发弹数、命中率、对泰坦伤害/得分、存活时长、致命帧开火比例、拾取数、圈伤、stuckRatio、ricochetHits、avgMs/timeouts/errors。
- 猜想（未验证）：泰坦每 6 秒补盾会吃掉约 1/7 发；前 4 轮流当泰坦是否按赛中实时总榜重排。

## 赛后发言

上轮炮塔乱甩，15 发只响 7 发，死得太快。这轮锁死泰坦，把 900 血一发发磨成积分。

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

  // 规则版本变化：重算派生量、暴露钢墙面索引，清掉过期状态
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
    memory.mirrorFace = null;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: mc.zoneShrinkRate || C.zoneShrinkRate || 10,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      tankSpeed: rules.tankSpeed
    };
    memory.faces = [];
    const adj = (c, r) => (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) ? T.steel : grid[r][c];
    const ok = t => t !== T.steel && t !== T.brick;
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.cols; c++) {
      if (grid[r][c] !== T.steel) continue;
      const x0 = c * ts, y0 = r * ts;
      if (ok(adj(c, r - 1))) memory.faces.push({ hor: true, v: y0, a: x0, b: x0 + ts, nx: 0, ny: -1, key: 'T' + c + '_' + r });
      if (ok(adj(c, r + 1))) memory.faces.push({ hor: true, v: y0 + ts, a: x0, b: x0 + ts, nx: 0, ny: 1, key: 'B' + c + '_' + r });
      if (ok(adj(c - 1, r))) memory.faces.push({ hor: false, v: x0, a: y0, b: y0 + ts, nx: -1, ny: 0, key: 'L' + c + '_' + r });
      if (ok(adj(c + 1, r))) memory.faces.push({ hor: false, v: x0 + ts, a: y0, b: y0 + ts, nx: 1, ny: 0, key: 'R' + c + '_' + r });
    }
  }
  const D = memory.der;
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - D.zoneRate * tick * dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx, my, Zn.x, Zn.y);
  const isBoss = s.role === 'boss' || s.team === 'boss';
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.03;

  // ---- 火控：单一稳定目标，直射 / 单跳镜像 ----
  let target = null;
  if (isBoss) {
    let best = -1e9;
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      const sc = (100 - e.hp) * 0.5 + (600 - de) * 0.25 + ((e.shield || 0) > 0 ? -40 : 0);
      if (sc > best) { best = sc; target = e; }
    }
  } else {
    let best = -1e9;
    for (const e of enemies) {
      const de = dist(mx, my, e.x, e.y);
      const sc = (e.role === 'boss' || e.team === 'boss' ? 10000 : 0) + (1000 - de) * 0.2;
      if (sc > best) { best = sc; target = e; }
    }
  }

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

  // 单跳镜像：目标镜像到暴露钢墙面另一侧，求反射点并复核两段净空
  function mirrorSolution(L, f) {
    const ix = f.hor ? L.x : 2 * f.v - L.x;
    const iy = f.hor ? 2 * f.v - L.y : L.y;
    const dx = ix - mx, dy = iy - my;
    let qx, qy, t;
    if (f.hor) {
      if (Math.abs(dy) < 1e-6) return null;
      t = (f.v - my) / dy;
      if (t <= 0 || t >= 1) return null;
      qx = mx + dx * t; qy = f.v;
      if (qx < f.a - 4 || qx > f.b + 4) return null;
    } else {
      if (Math.abs(dx) < 1e-6) return null;
      t = (f.v - mx) / dx;
      if (t <= 0 || t >= 1) return null;
      qx = f.v; qy = my + dy * t;
      if (qy < f.a - 4 || qy > f.b + 4) return null;
    }
    const a = Math.atan2(iy - my, ix - mx);
    if (Math.cos(a) * f.nx + Math.sin(a) * f.ny > -0.1) return null;
    const qd = dist(mx, my, qx, qy);
    if (qd < 30) return null;
    const inX = qx - Math.cos(a) * 4, inY = qy - Math.sin(a) * 4;
    if (!cast(mx, my, inX, inY, 6).clear) return null;
    const ox = L.x - qx, oy = L.y - qy, ol = Math.hypot(ox, oy);
    if (ol < 1) return null;
    const outX = qx + ox / ol * 5, outY = qy + oy / ol * 5;
    if (!cast(outX, outY, L.x, L.y, 6).clear) return null;
    return { ang: a, key: f.key, qd: qd };
  }

  let aimAng = s.turretAngle || 0;
  let fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    const direct = Math.atan2(L.y - my, L.x - mx);
    let ang = direct, ok = cast(mx, my, L.x, L.y, 6).clear;
    if (ok) {
      memory.mirrorFace = null;
    } else if (D.maxB >= 1) {
      let m = null;
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
      }
      if (!m) {
        let bestD = 1e9;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
          const dm = dist(mx, my, fx, fy);
          if (dm > 620) continue;
          const sol = mirrorSolution(L, f);
          if (sol && sol.qd < bestD) { bestD = sol.qd; m = sol; }
        }
      }
      if (m) { ang = m.ang; ok = true; memory.mirrorFace = m.key; }
      else memory.mirrorFace = null;
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(60, de), 0.05, 0.30);
    if (readyFire && ok && Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol) {
      fire = true;
      memory.lastFireTick = tick;
    }
  }

  // ---- 来袭弹：滤掉同队无害弹，按伤害加权横移规避 ----
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    if (!rules.friendlyFire && b.team && b.team === s.team) continue;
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

  // ---- 卡墙检测 ----
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick - o[0] >= 35 && dist(mx, my, o[1], o[2]) < 18) memory.stuckUntil = tick + 22;
  }

  // ---- 24 向势场 ----
  const probe = 60, H = 24;
  const zoneAng = Math.atan2(Zn.y - my, Zn.x - mx);
  const tAng = target ? Math.atan2(target.y - my, target.x - mx) : 0;
  const tDist = target ? dist(mx, my, target.x, target.y) : 400;
  const want = isBoss ? 230 : 330;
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
    if (target) {
      const dp = dist(px, py, target.x, target.y);
      if (dp < want * 0.62) sc -= (want * 0.62 - dp) * 1.6;
      else if (dp > want * 1.7) sc += 30 * Math.cos(wrap(h - tAng));
      else if (dp < want * 1.25 && dp > want * 0.8) sc += 12;
      sc += 18 * Math.abs(Math.sin(wrap(h - tAng)));
      const am = Math.atan2(my - target.y, mx - target.x);
      if (Math.abs(wrap((target.turretAngle || 0) - am)) < 0.35 && tDist < 520)
        sc += 26 * Math.abs(ux * Math.cos(am + PI / 2) + uy * Math.sin(am + PI / 2));
    }
    if (isBoss) {
      let crowd = 0;
      for (const e of enemies) if (dist(px, py, e.x, e.y) < 210) crowd++;
      if (crowd >= 3) sc -= crowd * 12;
    }
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp * 0.8 ? 150 + (s.maxHp - s.hp) * 1.2 : 20;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 175 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 10 : 120;
      if (val <= 0 || dp > 450) continue;
      if (dist(p.x, p.y, Zn.x, Zn.y) > zr - 25) continue;
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.75 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 600);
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
    say = isBoss ? '收一个猎人' : '收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return { move: clamp(move, -1, 1), turn: clamp(turn, -1, 1), aimAngle: aimAng, fire: fire, ...(say ? { say: say } : {}) };
}
```