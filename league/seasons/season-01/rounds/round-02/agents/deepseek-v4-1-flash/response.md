## RAW COT 原始思考链

The user wants a round-2 tactical review for a tank battle bot competition. Next round: ricochet mode, 4 matches, maps #4, #0, #1, #3. Rules: bounces=3, ricochetDamageBonus=0.35, shrinking zone (from frame 1, 10px/s, min radius 55), zone damage 14/s, max 5400 ticks (90s), etc.

I need to write:
1. `## 复盘与思考` — what to change this version, why, how to verify next match.
2. `## 战术笔记` — full notes.md update.
3. `## 赛后发言` — 1-2 sentences, ≤24 chars per say message (actually the say field limit is 24 chars per transmission).
4. Full controller code in ```javascript block.

Let me analyze the previous stats:
- 4 matches, no wins, 1 kill, 4 deaths, avg survival 54.35s, hit rate 13.14%, damage dealt 408, damage taken 440, zone damage 6.77, stuck 0.57%, blocked shot 1.69%.
- Deaths: tick 3007 (round 1, caught by neon), 3045 (round 2, hy-4-flash), 3562 (round 3, helium), 3431 (round 4, neon).
- All 4 deaths were in the center area, during the final collapse. In every death, several bullets were incoming simultaneously; HP dropped rapidly.
- The prior notes: baseline ffa had 45 shots 13 hits. Current: 236 shots, 31 hits. Lots of shots missing.
- Key observations: In death snapshots, the bot is moving around x~550-600, y~310-370 — right in the center, near the safe zone center (560,360). In round 3, it was at hp 30 with helium at distance 39-79 px — very close, and got hit twice, dying. In round 4, HP 86 → died, took lots of hits from neon/astra around center.
- So the main issue: the bot enters the center early and gets focused/exposed; when zone shrinks to 55px radius, everyone is packed, and it dies. Also low hit rate (13%) means wasting ammo; shots 236, hit 31. And in the last rounds, it was firing rarely? The death snapshots show `fire:false` almost always — it's not firing when near enemies! In round 3, at ticks 3540 it fired once; otherwise fire false. In round 4, never fires in the last 150 ticks. Hmm, because `ready` requires cooldown <= 0.025; cooldown=0.82s, so ready ~0.82s intervals. But in snapshots every 15 ticks (0.25s), many frames should have cooldown ready. Yet fire=false. Why? Because aim tolerance or directOk failing. The bounces: with bounces=3 previously bounces=1. Wait, previous round was ffa with bounces=1. The next round is ricochet with bounces=3 and 35% damage bonus per bounce. So the next controller should exploit ricochet much more: bank shots via steel walls, and bounce damage 14 * (1 + 0.35*bounces): 1 bounce = 18.9, 2 = 23.8, 3 = 28.7. That's double damage at 3 bounces. Actually for max bounces 3, damage after 3 bounces = 14*2.05 = 28.7. Big.

But wait — in the previous round (ffa) rules had bounces=1, so the notes were calibrated for 1 bounce. Next round: bounces=3. The controller uses `maxBounces` from rules, and traceBullet simulates bounces. But aim/fire logic only uses direct shots and a single bank shot (findBankShot) and brick attack. Should extend to multi-bounce? Multi-bounce aiming is complex. But at least we should improve fire gating and survival.

Key issues to address for next round:

1. **Survival in final circle**: All 4 deaths in the last ~10-20 seconds, near center, from multiple opponents. Zone shrinks to 55px radius at ~61s, then final 29s. The bot mostly died at ticks ~3000-3560 (50-59s), right as the circle tightens to minimum. Average survival 54.35s.

Need to: avoid being the center of attention, use shield/heal pickups, use ricochet walls to hide, keep moving, and prioritize evasion when multiple bullets in flight.

Looking at death snapshots: In round 1 at tick 2865, hp 42, at (511,368), incoming 3 bullets from astra, helium; moves toward 595, 345, ends at 590,340 with hp 0 at tick 3007 — lasted 142 ticks (2.4s) while taking 3 hits (42 → 0 needs 3 hits at 14). Actually hp 42 → 28 → 14 → 0? Snapshots show 42 at 2865, 28 at 2910, 28 until 3007? Actually at 2970 hp 28, at 3000 hp 28, then 3007 hp 0. Hmm one hit of 14 at 2910 (42→28) and at 3007 hp 0? That's 28 damage in one frame? Wait, 28 at 2985, at 3000 hp 28, 3007 hp 0 — death by bullet at 3007 with 28 damage? Incoming at 3000: neon bullet 14, helium bullet 14... maybe both hit in same tick. Actually a bounced bullet does more? damage 14 listed. Hmm, but hp 28 → 0 means two hits.

The evade system: it checks threats within 155px and simulations over 34 steps × 0.025s = 0.85s. But bullets move 360 px/s; in 0.85s they move 306px. threatRange = 360*34*0.025 + 105*34*0.025 + 80 = 306+89+80 = 475. Fine. But bullets only have `life` up to 5s, and traceBullet uses `b.maxBounces - b.bounces`; OK.

Why did evasion fail? Looking at the snapshots, the bot is surrounded with multiple bullets coming from different directions, and in final circle radius 55 means the bot can't move far. Also the evade only activates when base clear < 42 and score improvement > 3.5. With multiple threats from multiple angles, the best candidate may still be hit.

Also crucially: `evalTrajectory` treats a threat's bullet with fixed trajectory ignoring future wall collisions? traceBullet does trace bounces. OK.

2. **Hit rate 13%**: Many shots are fired at long range (avg engagement distance 188px, but shots 236 vs hits 31). The aim tolerance may be too tight/loose; the target's velocity is capped at 170 but enemies speed 105; fine. The bullet hit radius: tank radius 18 + bullet radius 3 = 21 px. Hit tolerance: atan2(15, dist) ~ 0.08 at 190px, i.e., lateral 15px — within 21. Hmm.

But a big issue: **enemy movement during bullet flight and prediction**. interceptTime solves for constant velocity, but bots change direction. Also firing at long distance with 0.82s cooldown means the target can dodge. Hit rate 13% suggests shots are wasted at far range. Also maybe firing when aim error small but the bullet gets blocked by brick/steel after target moves.

Let me look at the "fire" decisions in snapshots: almost always false. Shots fired 236 over 4 matches ~ 59 shots per 90s match; cooldown 0.82s → max 110 shots per match, so firing ~half the time when ready. Actually 236/4 = 59 per match; over 54s survival that's ~1.1 shots/sec, so nearly all ready frames fire? Wait max fire rate is 1/0.82 = 1.22/s. So the bot fires almost whenever ready. Hmm, 54.35s * 1.22 = 66 max shots, 59 actual. So it is firing constantly! Hit rate 13% — constantly firing at whatever target, even with bad odds.

Also blockedShotRatio 1.69% — shots blocked by wall right in front. Small.

So the fix: fire discipline — only fire when hit probability is decent, and exploit ricochet (ricochetHits 5, ricochetDamage 70, so 5 bounced hits did 70 damage, i.e. avg 14? That means bounces were 0? Wait ricochetDamage 70 for 5 hits implies 14 each — maybe those were direct shots labeled? Hmm, rules bounces=1 in ffa. Actually "ricochetHits": 5, "ricochetDamage": 70 → 14 each, so maybe bounce count 0 (no bonus?) or the stat counts hits that had bounced... but damage 14 means bounces=0. Or in ffa the mode wasn't ricochet so no bonus. Right — the previous round was ffa mode with bounces=1, but the "ricochet" stats probably count... whatever.

Next round is ricochet with 3 bounces and 35% bonus per bounce. So bounced shots deal: 14, 18.9, 23.8, 28.7. That's substantial — 2-bounce shot = 23.8, 3-bounce = 28.7.

Strategy for next round: since the arena walls are steel (reflective) and brick walls absorb, bouncing shots off steel walls is powerful. However aiming multi-bounce in a dynamic environment is hard. The current code has findBankShot for single bounce. We can extend to 2 bounces? Or improve the single bank shot and allow firing bank shots more readily. Also with bounces=3, bullets persist bouncing up to 3 times, so bullets can reach around corners — threat detection already simulates up to maxBounces.

Also important: **the map order changes**: match 1 is map #4 "折射密室" (new map we haven't seen!), then #0 十字要塞, #1 砖墙迷宫, #3 四象限据点. Map #4 is new. We don't know its layout, so the controller must be robust and parse the grid dynamically (it does). The notes should mention checking map #4 layout at first frame, and that zone is always centered (560,360) — fixed. Wait, "安全区中心固定在 (560, 360)" — fixed center. Good. The arena is 1120x720, center (560,360). So the maps all share center.

3. **Zone dynamics**: shrinking=true begins at frame 1 immediately, 10 px/s, reaching min radius 55 at ~61.1s, then ~28.9s of final battle. Zone damage 14/s outside. Previous zone damage taken 6.77 (tiny). But the crucial bit: the center is fixed, so the final circle is always at (560,360). The bot died near the center — meaning it was in the final circle fighting. Everyone converges. With 13 bots, final circle of radius 55 (diameter 110) fits only a few tanks (radius 18 each). So late game is a knife fight. Since the zone shrinks from frame 1, all bots are forced to center over time. Average survival 54s, deaths ~50-59s, so the bot reaches the endgame and then dies.

To win, need to be the last one standing in the center — survivability matters more than kills. Also note: score is given for rank; 6th place 24.08 points. Winning gives 12 points + kills/damage. Actually points breakdown: rank points + kills*3 + damage/100. Hmm, the standings show points like 19.62 for winner with 2 kills 161.97 damage: 12 + 6 + 1.62 = 19.62. Yes. So winning matters a lot (12 vs 8 for 2nd). Also kills +3 each. Getting high damage and kills also gives points.

For next round, the goal: (a) survive the final circle better; (b) increase hit rate and damage via better fire discipline and ricochet; (c) grab heals/shields.

Let me think about concrete controller changes.

### Problems identified from the death logs

**A. Evade doesn't avoid enough.** In the death snapshots, incoming bullets appear from many enemies at once. Many are 1-bounce ricochets in the ffa round (bounces=1). With bounces=3 next round, ricochet bullets will be far more common, so threat detection must handle up to 3 bounces (already does via `b.maxBounces - b.bounces`, and traceBullet simulates max 3 with the `blocked` map). Need to verify `traceBullet` handles bounces correctly: yes it mirrors on hitX/hitY. But it may have a bug when hitting a brick and absorbing. Also it ignores enemy tanks (fine).

**B. The evasion candidate grid is 16 directions + direct straight full-speed arcs for 0.85s, but the final zone is radius 55** — candidate trajectories can go far out of the zone and get penalized by zone exit (`-maxZoneEx*5 - 14`), which is right. But within a 55 radius circle, "tank radius 18" means the tank center must stay within ~37 px of zone center? Actually zone radius 55, tank center must stay within 55 (out of zone means center distance > radius). So radius 55 gives 55px play area for the center. Candidate arcs 0.85s at 105 px/s travel ~89px — they all exit the zone! Every candidate gets the zone penalty, but the penalty is proportional to excess so still picks the least-exit. Hmm, but the radius shrinks to 55 at 61s, and the bot died at ~50-59s, when radius was 550-ish minus 10*(t)... Wait! Shrinking at 10 px/s from 665.7 at frame 0: at 50s radius = 665.7 - 500 = 165.7; at 59s radius = 75.7; at 61.1s radius = 55. So at death (tick 3007 = 50.1s) radius ≈ 164. The bot at (511,368) is 50px from center — well inside. Hmm.

Wait but deaths at 50-59s with radius 165 → 75. At radius 165, plenty of room. Yet 13 bots are all crammed near center. So it's a crowded brawl.

**C. Too many enemies near; score picks tactical position by distance & LOS, but with 12 bots around the center, everything is crowded.** The `tacticalScore` penalizes proximity to enemies and LOS to enemies. But the evader/positioning competes with path following. Also the bot fires every time ready at bestDirect target — even when it's not likely to hit, causing wasted cooldown and also drawing attention. Actually firing reveals position? Not really; but cooldown means when a real opportunity comes, it's unavailable.

**D. Hit rate**: Many shots at moving targets with constant-velocity prediction. With 0.82s cooldown, firing at a target far away or moving erratically misses. Could improve: only fire when time-to-hit < ~0.6s and target's predicted position is clear, or when a good bank shot exists. Also, enemies change direction often (bots). Better to fire at close range with tighter leads. The hit tolerance `atan2(15, dist)` may result in missing when the target is moving laterally fast: bullet takes time t=dist/360. At 200px, t=0.55s; enemy moves 105 px/s → 58px displacement; if intercepted perfectly, ok, but if enemy turns, misses by up to 58px >> 21px hit radius. So hit rate at 200px against erratic bots is low. Firing closer increases hit chance. Also, an enemy moving toward/away is easier.

**E. Stacking own movement with aim** — currently aimAngle is independent of chassis; turret turnRate 6.5 rad/s — can rotate fast. Fine.

**F. Critical: The bot in the final circle is getting shot by multiple enemies simultaneously; it only evades when base clear < 42 and improvement > 3.5.** In many snapshots, the bot kept moving forward with move=1 or 0.42, turn=1 — it was circling around the center continuously, and got hit. Its evade triggers only if simulation says improvement. Maybe the simulation's threat dedup misses bullets from bots whose bullet position is beyond threatRange... threatRange 475 is fine.

Hmm wait, there's a subtle bug: `threats` only includes bullets where min2 < 155*155. That's min distance across the whole 0.85s simulated trajectory to the **current** position of me. But the bot moves! A bullet could pass within 42 of the bot's predicted path but never within 155 of the current position? No—if it passes within 42 of the bot's future path, it's within 42+89=131 of current position at that time, and since bullet continues, its min distance to current pos could be up to 131. 155 covers it. OK.

But `traceBullet` uses SIM_DT 0.025 and doesn't account for bullet `life`; fine.

Another subtlety: bullets list includes bullets from teammates? ffa no teams. In ricochet ffa mode, same.

**G. Potential big issue: `simTank` uses SIM_DT=0.025 while engine is 60Hz (0.01667).** Notes say to verify. The 0.025 step approximates steering; may over/under-estimate trajectory. It's the "未知" from notes. Not fatal.

**H. Zone/mud**: zoneDamageTaken 6.77 total, negligible — fine.

**I. Pickups**: heal 1, rapid 2, shield 3 — decent. But frequent deaths while `hp` low: at tick 2895 hp 9.23 (round 2) — no heal picked. The bot had hp 9 for ~150 ticks (2.5s) and didn't find heal. Hard to say. Heal value: `heal` restores 40% of maxHp = 40, and `pickupValue` returns min(missing, 40) etc. Good.

**J. Aggression vs survival**: The bot's death is often preceded by it being at low hp and still moving toward the center where enemies are. Maybe better to preserve hp, pick heal early, and in the final circle use ricochet walls. Also "0 胜" — never won. To win you need to be last alive; with 13 bots, the endgame chaos means survival > damage.

Now, what concretely to change this version? Need a coherent, implementable plan, and deliver full code. Since I'm rewriting the controller in this response, I must be careful the code is correct and complete (no external deps).

Let me design changes:

1. **Fire discipline / accuracy**:
   - Tighten direct-shot conditions: require estimated t < ~0.75s (or dist < 270) for erratic targets; use a lead-quality metric: the target's velocity perpendicular to line decreases hit probability; also require the intercept point be clear of walls and that the predicted target position is reachable in time. Keep firing at close range.
   - Increase accuracy by aiming at intercept using current velocity but with a mild lead damping (e.g., blend 0.85× predicted displacement) since bots change heading. Actually constant-velocity intercept assumes target continues; bots turning at 3.8 rad/s can deviate a lot. Damping lead slightly could help. But careful: at close range full lead fine.
   - Add "line of fire" check not only to the target current pos but to the predicted point along the trajectory; already bulletClear to (tx,ty). Also check no *other* enemy in the path? No—friendly fire off. Hmm, other enemies blocking doesn't matter; it would hit them (fine).
   - For ricochet: exploit bank shots more. Extend `findBankShot` to search 2-bounce paths? Could be a lot of computation but the plan is 16ms/frame cap, avgMs 1.3, max 6.08 — plenty of headroom. But 2-bounce aiming is nontrivial; approximate: use mirrored method twice? For axis-aligned reflective walls, a 2-bounce path off a vertical and a horizontal wall equals a straight line to a double-mirrored image of the target. We could search over wall faces. However with bounces=3 and ricochet mode, steel walls are everywhere in some maps (#0 十字要塞, #1 砖墙迷宫, #3 四象限据点, #4 折射密室 — likely lots of steel). A 2-bounce shot approaching from behind cover could hit enemies that never see it. Risky complexity; maybe keep single-bounce but improve it (more faces, use only steel faces, validate the whole path with the current brick durability, check the bounce point is exposed to us and the last segment to target clear). Also add prediction of target over total flight time and iterate.

   Actually, for damage scoring, bounced hits are worth more: a 2-bounce = 23.8 (1.7×). With 3 bounces = 28.7. So even if accuracy is lower, expected damage might be higher. We can prioritize bank shots when direct is blocked, and use the bank shot when target has no LOS to us... The existing findBankShot only tries noLos targets. Maybe also try bank shots on LOS targets when direct is not confident? Probably not necessary.

2. **Survival in endgame**:
   - Improve evade: evaluate more candidates (e.g., 24 angles, 2 speeds, plus reverse), use 0.025 sim but maybe smaller SIM_DT 0.02 for better accuracy? 34 steps × 0.025 = 0.85s horizon. Bullet flight time up to 0.85s covers ~306px. Maybe extend to 1.0s (40 steps) since bullets can be 300-400px away and closing. But then candidates' movement 105px — out of safe zone radius 55 → huge penalty. In final circle radius 55, all movement penalized. Hmm.
   - Add explicit "shrink-aware": the zone is fixed center (560,360), radius 665.7 - 10*t until 55. The bot should account for the current and near-future circle: keep position such that we're on the side away from the biggest threat cluster? Maybe too fancy.
   - Add shield/dodge priority: when hp low (< 35), favor evasion and heal pickups, avoid firing (maybe still fire to defend).
   - **Critical idea: In final circle, don't just circle the center; make use of bounces and steel walls; also keep a shield.** The bot picks up shields 3 times.

   Actually let me look at the deaths more carefully: Each death involves 2-3 simultaneous incoming bullets from different enemies, and the bot took multiple hits over a period. In round 1, hp went 42→28 at 2910, remained 28 until 3000, then died at 3007 with two simultaneous bullets hitting (neon 14 and helium 14). So the bot survived 100 ticks at 28 hp under fire, then got hit by 2 at once. Its evade was unable to avoid both.

   With multiple enemies shooting from different angles, avoidance in an open area is possible only if there's cover. In the center there's usually no cover. The key: kill or avoid being targeted. Since the bot's aim/fire is weak (13%), it doesn't kill threats. Improving accuracy helps survive indirectly.

   Also `evalTrajectory` only considers bullets, not enemies' future shots (the danger grid does for pathing). Could add: penalize candidates that stay in line of sight of enemies who are ready to fire. That could help position behind steel/brick (and bounces make steel walls dangerous though — behind steel can be hit by ricochet!). Hmm, in ricochet mode hiding behind a steel wall is dangerous since enemies can bounce shots off it. But bricks absorb.

   Also dodging bullets in a ricochet world: our evasion simulation traces bounces, good.

3. **Movement/nav**:
   - `stuckRatio` 0.57% small. `blockedShotRatio` 1.69% small. Mud 0.11%.
   - Keep pathfinding. Maybe change tactical scoring: current prefers positions with LOS to exactly 1 enemy; in a 13-bot final circle that's impossible. Might prefer 0 LOS + near cover. Also `tacticalScore` includes `losCount === 0: +1.0` and no-LOS positions could be behind steel (vulnerable to ricochet). Could weight: behind brick better than behind steel? Since brick absorbs. Actually standing right against steel wall with enemies able to bounce... Eh.

   The bot `avgSpeed 88.34` — moving a lot (105 max, mud reduces). In final circle it's constantly moving.

Let me think about what *really* matters for scoring in this competition: Points = rank points + 3*kills + damage/100. The bot got 6th overall with 24.08 points (avg 6.02 per match), 1 kill, 408 damage, no wins. The top bots got 83, 68, 57, 30 points. So to climb, need more kills & wins.

In ricochet mode with 3 bounces and 35% bonus, damage per shot can be much higher. Kills require dealing 100 damage to a target; with 28.7 per 3-bounce hit, four hits kill. So ricochet accuracy is key. But aiming multi-bounce against moving targets in a dynamic map... The maps #4 "折射密室" (refraction chamber) likely has steel walls arranged to bounce. #0 十字要塞 (cross fortress '#0'), #1 砖墙迷宫 (brick maze), #3 四象限据点 (four-quadrant stronghold). Without the actual map layouts, I can't hardcode. So rely on generic single/double bank detection.

Let me improve bank shots:
- `buildFaces` generates all steel faces facing empty cells + boundaries. Boundaries: all 4 borders. Could be thousands of faces in a maze; bank loop over faces for each of 2 targets each time we need a bank shot (every 8 ticks plan? no, firing decisions each frame). findBankShot currently loops over faces for the top 2 noLos enemies every frame. Faces could be large (in a maze with steel). Need to keep performance okay; avgMs 1.3, max 6.08; budget 16ms.

- I could add a 2-bounce search restricted to "corner" reflections off one vertical and one horizontal face. The mirror trick: to hit target T after bouncing off vertical line x=a then horizontal line y=b: reflect T across the first wall then second... Order matters. The straight line from S to the doubly-reflected image T'' crosses the first wall at P1 and then after reflection crosses second wall at P2. With axis-aligned walls, image T after reflecting across horizontal line y=b, then vertical x=a: (2a - Tx, 2b - Ty) — reflection commutes for perpendicular axes. So T'' = (2a - Tx, 2b - Ty). The straight segment from S to T'' must cross the first mirror wall within its face segment, then the second wall within its face, and the two bounces must be valid (color/type) and the final segment must not cross bricks... And the bounce points must lie on steel faces of the actual grid. We'd need to enumerate pairs of faces (V×H) — could be expensive (faces count maybe ~100-500). But we can restrict to faces within some range and do it lazily/occasionally (e.g., every 8 frames when planning) and cache candidate bank angles. Hmm, complexity and risk.

Alternative simpler and robust: since correctness matters more than sophistication, keep 1-bounce bank but broaden: allow bank shots at *any* enemy (not just noLos ones) when direct is not available? The current fallback only uses noLos for bank. If a target is in LOS but direct shot got gated (not ready?), then... Actually `bestDirect` is chosen whenever directOk, regardless of how bad the hit chance. Bank only considered when no enemy has direct LOS at all (rare in open maps!). In map #3 four-quadrant, direct LOS to someone is almost always present, so bank shots never fire. Hmm, so the ricochet potential is underused. In ffa bounces=1 and there were 5 ricochet hits 70 damage — some bank shots in maze maps.

Maybe restructure fire control: compute candidate shots of types direct and bank for all enemies; score each by expected value = hit_probability × damage × (target value) × threat reduction. Choose best action; fire when aligned within tolerance and cooldown ready. This integrates ricochet better. But hit probability model is key.

Let me define expected value scoring:
- For direct: t = intercept time; p ≈ quality based on t and target motion; direct damage 14. Enemy hp consideration: if e.hp <= 14 → kill bonus. Distance: closer → higher p. Also target threat: if aiming at us → priority.
- For bank (1 bounce): total time t; damage 18.9; p lower (depends on path length and precision, and whether target moving).
- For 2-bounce: damage 23.8. Maybe skip or add.
- Fire only if best expected score exceeds threshold, and alignment tolerance. Don't fire at low probability. This reduces wasted shots and cooldown.

Wait, but firing has little downside besides cooldown (0.82s), and ammo isn't limited. If p=0.1 and damage 14, expected 1.4 damage; skipping means cooldown available for a better shot within 0.8s. If we fire constantly at 0.1 probability we got 13% hit rate; damage 408 over 4 matches (100 per match). The best players dealt 200-345 per match. So yes, better to wait for good shots. But also the "damage taken" is high; being fired at reveals? Probably not relevant.

Let me look at the firing data in the death snapshots: fire true rarely. Hmm wait, maybe because the bot's `fire` is only true when ready & aligned; the snapshots are every 15 ticks so ~1 in 3.3 could coincide with ready; but we see very few fires, so maybe it wasn't firing that much near death. Shots fired 236 over ~217s total survival = 1.09/s ≈ max rate 1.22/s. So it fires at nearly maximum rate across all matches. Yes it fires constantly.

Thus: tightening fire discipline could improve hit rate and effective damage. But will it improve total damage? If it fires only at p>0.5 opportunities, and opportunities are rare... In a 13-bot final circle, close targets at <150px have decent p. Let's think about expected damage: at 0.1 hit prob per shot with 1.22/s → 0.122 hits/s → 1.7 dmg/s. At 0.4 prob with firing 0.6/s (only some frames aligned) → 0.24 hits/s → 3.4 dmg/s. Could double damage. Also damage bonus via multi-bounce: a bounce hit gives 18.9-28.7.

Also consider: with 3 bounces, bullets ricochet around and may hit unintended enemies; firing randomly into crowded center may actually hit someone via bounces. Our simulation tracks bullet bounces for threat; direct aim doesn't account for bounces after missing. Fine.

Another important consideration: **ricochet mode means bullets can come from unexpected angles**; our death analysis shows the bot often hit by bounced shots (in ffa with bounces=1, several incoming had bounces=1). In next round 3 bounces, so threat detection needs to correctly handle bullets with up to 3 bounces remaining. `traceBullet` uses bouncesLeft from b.maxBounces - b.bounces; default maxBounces = rules.bounces. Good, but there's a subtle bug: when simulating a bounce off a wall at a corner or hitting two walls in one step, it flips both; okay. When hitting a brick, absorbs (correct: brick absorbs bullet and loses durability). When hitting steel, reflect. For boundary, reflect. `hitX` for boundary check uses `nx < 0 || nx >= W` — with bullet radius? BulletRadius 3; engine probably bounces at boundary minus radius. Minor.

Wait: `traceBullet` checks vertical motion: x movement bounces off vertical walls; y movement off horizontal. But it doesn't handle the case where the bullet starts inside a wall cell or moves diagonally into a corner; acceptable.

Another subtlety: the bullets' `maxBounces` field might be undefined; fallback maxBounces = rules.bounces = 3. Good. But if bullet has `bounces: 3` and `maxBounces: 3`, bouncesLeft 0 → no more bounce; alive false on wall hit. OK.

**Evasion improvement**: In the death snapshots, the bot is in a swarm; maybe add consideration of *future* enemy shots: penalize candidates in LOS of enemies with cooldown ready or nearly. Also weight threat bullets by their danger (damage, time to impact). Also treat bullets that will hit *at* the end of horizon.

Also note the current evade only activates if `baseEv.clear < 42` (i.e., current nav trajectory passes within 42 of some bullet). Given bullet hit radius = tankRadius(18) + bulletRadius(3) = 21, 42 gives margin 21. Could increase margin to 48-55 to account for simulation error (0.025s step, 4px error per step... relative speed up to 360+105=465 px/s → 11.6px per step; with point-checking the min distance at discrete steps could overestimate clearance by up to ~6px; plus tank radius approximations). So use margin ~50 and improve simulation resolution (SIM_DT 0.02, 45 steps → 0.9s; bullet travel 324px). Hmm cost: 16 candidates × ... let's estimate cost. threats up to maybe 10; 45 steps × 10 = 450 distance checks per candidate; candidates 33 (16 angles × 2 + straight) → ~15k ops per frame when evading. Fine.

Also the `evalTrajectory` uses `minD` vs each threat; scoring sums. The candidate selection uses `simTank(chassisTarget, sign, 'full')` where mag=1: note in actual control, when unstick... In control, evade sets `move = ±1`, `turn = clamp(diff*3.2)`. simTank with magMode 'full' uses mag 1 and turn diff*3.2 — matches actual. For the base "nav" sim, mag = f(ad): ad<0.25→1, <0.8→0.72, else 0.42 — matches actual control. Good.

**A flaw**: In actual control, `turn = _clamp(nd*3.2, -1, 1)` and mag is based on |nd|, but the engine applies turn rate 3.8 rad/s scaled: turn * turnRate * dt. In simTank, `trn = clamp(diff*3.2,-1,1)`, `th += trn * turnRate * SIM_DT`. Matches.

But the actual engine might clamp movement/slide along walls differently; sim uses circleBlocked(nx,ny,tankR-2) and stays put if blocked (no sliding). Actual engine presumably slides along walls? The game says mud etc; wall collision typically blocks movement or slides. In the death logs `speed` readings show 44.1, 75.6 — consistent with magnitudes 0.42, 0.72 × 105. So movement speed matches. Sliding? At tick 2895 HP 42, speed 44.1, turn=1, and it moves. OK.

Potential mismatch: sim uses tankR-2 for wall checks in movement, while actual tank radius 18; circle check with radius 16 allows getting closer to wall than actual → sim may predict movement that's blocked in reality. Should use tankR - 0.5 maybe. But being conservative (using radius 18) would make sims blocked more often, predicting less movement than actual. Hmm. For accurate prediction, use tankR (18) contraction; but tile collision in engine is likely AABB/circle vs tile with radius 18. Use tankR - 1 (17) as compromise. Actually in simTank, using a *smaller* radius predicts motion that the engine might block; using exact radius predicts correctly if engine uses circle radius 18. But the engine's actual collision may treat tank as point vs expanded tiles, or circle-circle. Unknown. Notes say verify. Let me use tankR - 0.8 to be near exact but not overly strict.

Also `terrainSpeedAt(x,y)` uses tile at tank center — matches "泥地和加速带按车心生效".

**Zone safe margin**: safeMargin = min(48, zr*0.36); safeR = zr - safeMargin. At zr=55, safeR = 55 - 19.8 = 35.2. Hmm, that forces the bot's goal within 35px of the center, while the zone allows up to 55. The bot's center can be at up to ~53 (with margin ~2). With tank radius 18, staying at 35 from center gives some safety. In the final circle, the enemy tanks (r=18) also must be within 55. The bot will be at ~35 from center. Could adjust safeMargin to min(30, zr*0.2) at late game so bot has more freedom: e.g., `safeMargin = Math.min(40, zr * 0.12 + 8)`. Hmm, careful: the goal is to avoid crossing the zone; center distance <= zr - small. Zone penalty functions apply. Maybe safeR = zr - min(46, max(10, zr*0.3)). Let's keep similar but reduce for small zones: `safeMargin = Math.min(46, Math.max(8, zr * 0.22))` → at zr=55: 12.1 → safeR 42.9. Reasonable.

Also the zone shrinks at 10 px/s; the bot's speed 105 so it can outrun. The path planner's hazard uses current zr; since planning every 8 frames (0.133s) → shrink 1.3px per plan; fine.

**Early game strategy**: Zone shrinks from frame 1, so early game is about picking up items and positioning. The maps have items spawn at (560,360) heal, (220,360) shield, (900,360) boost at frame 0, then random every 7s. Wait: "开局第 0 帧投放 3 个道具，维修包 (560, 360)、护盾 (220, 360)、极速 (900, 360)". The heal is at the center — where the final zone is. Shield at 220,360, boost at 900,360. With shrink starting immediately, going for pickups costs time; but pickups (especially shield & heal) are huge for final survival. The bot picked 6 items over 4 matches. Maybe should prioritize pickups more, especially early. Also after shrink starts, respawns only inside current safe zone.

Note: the pickup value currently uses values heal up to 40, shield 30, rapid 32. And score = val*2 - ed*0.075 - zonePenalty - danger*0.5. A shield at 340px gives 60 - 25.5 = 34.5, versus tactical position score maybe ~... In `plan()`, `bestScore` is initialized and pickups compete with tactical positions only via `sc > bestScore`. First pickups evaluated with bestScore=-1e9, so any pickup with sc > ... wins over tactical (tactical scores maybe 2-10?). Actually pickups set bestScore to their sc (e.g., 34), then tactical positions must exceed 34 to win — unlikely (tactical scores seem around -10 to +8). So pickups dominate until their sc goes negative. Hmm, so the bot always chases a pickup if sc > tactical (~?). If pickup is far (540 px), sc = 60 - 40.5 - danger... could be ~15, still beats tactical. So bot heavily prioritizes pickups. In practice, bot picked 1+2+3=6 over 4 matches, i.e. 1.5/match. Many pickups may be taken by others or too far. Hmm, there are up to 6 on field; bots contest them.

Could the value be improved? Shield blocks one hit (14 or less in next round... blocks one hit regardless), and shield doesn't stack. Heal 40. Rapid: halves cooldown 0.41s for 8s — doubles fire rate! With better fire discipline, rapid is strong (more shots = more kills/damage). Values seem reasonable.

Also, maybe the bot should go for the **heal at center** if hp is missing — that's at (560,360) which is the eventual final circle. Going into center early is dangerous though. But the heal spawn is at match start. If everyone rushes center, chaos. Hmm.

Given the previous avg survival 54s and deaths in final brawl, the main gains are: (1) better endgame survival (evade + positioning + shield/heal), (2) better hit rate and ricochet damage.

Let me also reconsider **enemy targeting priority**: score base = 42 - dist*0.075 + missingHp*0.35 + bonuses. At dist 200, base=27; missing hp 56 → +19.6. Fine. But low-hp enemies are more valuable to finish (kill +3, remove threat). Also "threat" if enemy turret points at us. Good.

**Aim tolerance for fire**: `tol = max(0.025, min(0.09, atan2(15, max(70,dist))))` → at 200px: atan2(15,200)=0.0749. The turret rotates at 6.5 rad/s; a tolerance of 0.075 rad corresponds to lateral error 15px at 200px. Target radius 18 + bullet 3 = 21. Ok tight-ish. But it should also account for target movement during the 1-frame delay — negligible. Yet the bullet aims from muzzle: bullet starts at muzzle (tank edge + 1?) — the bullet is created at hull edge maybe 19px ahead of center in turret direction. If the bot is moving, bullet initial position differs from me.x/y. The hit check to intercept point computed from me.x,y; the offset is at most 19px in aim direction, which doesn't change the line. Fine. Also bullet velocity is 360 with direction exactly aimAngle. OK.

But the actual engine bullet spawns at `muzzleInset 1` maybe at center + (r+?)... "muzzleInset:1" likely spawn distance = tankRadius + muzzleInset = 19px ahead. So time to hit is slightly shorter. Good.

**Recoil**: recoil 0.14s; probably visual. Hmm, "recoil(后坐强度)" — maybe the tank slides backward when firing? Not documented further. If recoil pushes the tank, that's a slight movement change. Ignore.

**Aiming**: aimAngle can be set directly! The engine allows aimAngle as absolute turret angle; "aimAngle 是炮塔世界角，也可省略它改用 turretTurn". Wait — if we set aimAngle directly, is the turret insta-snapped to that angle, ignoring turretTurnRate? Presumably the engine clamps the rotation rate toward aimAngle. The previous code always outputs aimAngle and the death logs show aimAngle values far from target sometimes (e.g., tick 2925 aimAngle -2.74 while nearest enemy at angle -2.46 — lagging). The engine likely rotates toward aimAngle at turretTurnRate 6.5 rad/s. The bot gated fire on actual turretAngle within tolerance. Good.

Hmm wait, actually if we output aimAngle each frame, does the engine snap or rate-limit? Also `turretTurn` in [-1,1] can be used instead. If aimAngle is absolute and applied instantly, the fire tolerance check would always pass. The logs show aimAngle set to -2.626 at tick 3007 while the target direction... nearest helium at angle 1.273; the bullet that killed was neon's. Hard to tell. In tick 2970, aimAngle -2.6; tick 2985 aimAngle 1.464; tick 3000 aimAngle 1.442... wait at 3000 aimAngle 1.4424 and nearest helium at angle 1.172. That's 0.27 off. Why would it aim 0.27 off? Because it's aiming with intercept lead at the predicted enemy position: helium at 82px moving; lead time 0.23s × 105 = 24 px lateral → 0.29 rad. Yes! So it was leading a fast-moving close target. And it wasn't firing (fire false) because turret hadn't reached 1.442 yet? Hmm, actually its aimAngle jumped around between snapshots (because between snapshots it aims at different enemies), and the turret lags. That suggests turret is rate-limited toward aimAngle. And the fire gating waits for alignment. At 3000 (tick 3000), fire false, then at 3007 died.

Notice at tick 3000 aimAngle 1.442 but turret may still be rotating from the previous -2.6? That's a big swing; 6.5 rad/s → ~1.25 rad in 0.1s. It might not align to fire for a while as target selection switches constantly! **Target switching causes turret to swing and miss opportunities.** The `memory.targetId` sticky bonus is only +7. Aim switching each frame between enemies on different sides causes the turret to dither. This could hurt hit rate. Fix: strong hysteresis/stickiness — when a valid target exists and is engaged, keep aiming at it for a minimum time (e.g., 0.25s) unless it dies or becomes untargetable (LOS broken) or a much better target appears (score difference big). Also when close to aligned, keep the current target.

Also cooldown ready check: `ready = me.cooldown <= 0.025`. Cooldown counts down; fine.

Another thing: **predictive aim should also adapt the aim point with target acceleration/turning**, but constant velocity is fine. Maybe use slight lag: aim at current position blended with lead (e.g., lead factor 0.8) to hedge turning. Data on hit rate: 13% overall. The high performers 24-42% with maybe closer engagement. Hard to know. I'd use lead with factor 0.9 for distant (>250) and 1.0 for close (<150). Hmm, but intercept time also changes: use t = solve; target point = e + v * t * k. If k<1 aim shorter and aim angle computed to that point; the bullet may arrive at the target's turn. Eh.

Actually, bots here often change direction every 8 ticks (0.133s) based on tactical plan. Predicting straight-line for 0.5s is bad. Damping lead might help for far targets. But for a target moving perpendicular at 105, aiming at current position leads to missing behind by 58px at 200px; aiming at 0.8 lead leaves 12px error — within 21 hit radius! Actually at 200px, flight 0.55s, full lead displacement 58px, lateral angle 0.29 rad, 0.8 lead → error 11.6px <21. So damping to 0.8 helps if target turns/circles. Hmm, wait the error if target maintains course: 0.8 lead leaves 11.6px lateral error? The bullet travels toward the 0.8-lead point; when it arrives, the target has advanced beyond the point by 11.6px; distance from path to target ~11.6px < 21 → still hits! Interesting. So aiming at 0.7-0.8 lead is robust to both straight and reversing? If target reverses, error at 0.7 lead = 0.7*58 = 40px missed if reversal at start... not great, but reversing instantly isn't possible (chassis turns). Most tanks move forward/back along heading; direction changes need turning. Hmm.

Let me consider that the typical enemy is moving at 105 and turning at 3.8 rad/s; trajectory curves. A short-horizon predictive sim (e.g., assuming it keeps current heading and speed, or slight turn) could be better. But enemy velocity vx,vy given; we don't know enemy's steering commands. Constant-velocity is the baseline. Let me apply lead factor: k = t < 0.35 ? 1.0 : (t < 0.8 ? 0.85 : 0.7). And slight adjustment. This affects aim angle and hit check.

I must be careful not to break the core. Since I can't test, I should keep the code structure but make targeted, safe improvements:
1. Turret target stickiness (hysteresis) — keep aim stable. Strong improvement.
2. Fire discipline: require good hit probability; but also keep firing when reasonable. Maybe define threshold on `t` and distance and aim alignment, plus require predicted target point clear. Instead of firing every ready frame, fire when aligned within tolerance AND (`t < 0.9` or dist < 320) AND target not moving wildly... Hmm. Actually firing at far targets with low probability wastes cooldown; but if no other target is near, wasted otherwise. Simple: fire if aligned AND (t <= ~0.95s) AND bullet path clear. That still fires often. To improve hit rate, maybe require lateral velocity component not too high relative to... The damping lead already handles. Let me think about expected p: p ~ min(1, 21 / (v_perp * t + 6)) roughly. If enemy moves perpendicular at 105, t=0.6 → spread 63 → p~0.33. If t=1.2, p~0.16; if t=0.3, p~0.57. So longer flight worse. Gate: only fire direct if t <= 0.95s (dist <= 340)? That reduces long-range futile shots (many targets are within 300 in final circle though). Hmm avg engagement distance 188 → t~0.52. Actually intercept time t is flight time. Hit rate 13% suggests p much lower than my model; maybe because firing requires alignment within tol which may only happen occasionally? Wait, if it fires nearly every cooldown, it means alignment was always satisfied when ready, meaning the turret pointed at some target accurately. Yet hits are 13%. With lead error: at t 0.52, v_perp 105 → spread 55px; model p ~0.38; actual 0.13. So either targets dodge wildly, or the lead is wrong, or bullets get blocked. Blocked shots only 1.69%. Hmm.

Consider: bots' tactical planner replans every 8 ticks = 0.133s! And frequently reverses direction. So the target's velocity at time of firing is not maintained: in 0.5s a target might turn by 0.5s*3.8 = 1.9 rad. So constant-velocity lead is quite wrong. Averaging lead (0.5-0.7 factor) might be better. With 0.5 lead: if target keeps straight, error 29px at 200px → miss; if target turns/reverses, error less. Hmm.

Alternatively aim at current position + 0.35*lead: for a target moving perpendicular at 105 for 0.55s (58px), 0.35 lead=20px, aiming... error 38px. Bad for straight runners.

Can't have both. Maybe shorter flight: firing at targets within 150px t=0.42s, spread 44px. Hmm still.

Wait, actually maybe the low hit rate is due to **own movement direction affecting bullet**? No, bullets spawn at muzzle with v along aim.

Or maybe the lead angle tolerance and turret rotation lag: engine's aimAngle might be applied... Let me reconsider the death logs to infer whether aimAngle is applied instantly or rate-limited. At tick 2895 (round 1): aimAngle = -1.7226. At tick 2910: aimAngle = -2.5765. At 2925: -2.7394. At 2940: -1.9708. At 2955: -2.5152. At 2970: -2.6000. At 2985: 1.4640. At 3000: 1.4424. At 3007: -2.6261. These jump wildly frame-to-frame (well, 15-frame apart). If aimAngle were applied instantly each frame, the turret would jump wildly too, and fire alignment within tol would be rare... no wait, if applied instantly, then aimAngle IS turretAngle and fire would be true whenever ready. Let's test consistency: at tick 2985, is there an enemy near angle 1.464? Nearest list only reports nearest enemy; helium at angle 1.195, distance 89.9 — yes, aiming slightly ahead of helium, plausible. At 3000, helium at angle 1.172, aimAngle 1.442 — lead of 0.27 rad? Helium 82px away; flight 0.23s; lateral velocity needed 0.27*82=22px over 0.23s = 96px/s perpendicular → plausible if helium moving tangentially. At 3007, aimAngle -2.626; helium at 1.273... that's opposite; maybe switching target to neon? Neon isn't nearest; unknown. So aimAngle could be applied with rate limit or instantly. At tick 2985 aim 1.464, 3000 aim 1.442, 3007 aim -2.626. Consecutive (2985→3000) close, then big jump; if rate-limited, in 7 frames (0.117s) turret could rotate 0.76 rad; the jump from 1.44 to -2.63 is 2.2 rad — impossible in 0.117s at 6.5 rad/s. So aimAngle is applied *instantly*? Then why fire false at 3000 with aim 1.442 (0.27 rad off the current direction but that's lead)? Because the bullet was not going to hit OR cooldown? Cooldown: fired? We see fire true at tick 2955 once (round 2). Death snapshots mostly fire false. Since fire true requires readiness (cooldown <= 0.025), and cooldown 0.82s = 49 ticks; snapshots every 15 ticks; 1/3.3 chance ready. So ~30% of snapshots should be fire true if it fires whenever ready. In round 1 snapshots: 10 snapshots, all fire false. Round 2: 10 snapshots, fire true at 2955, 3015 (2 of 10). Round 3: fire true at 3540 only. Round 4: none. So firing much rarer than every cooldown! But shotsFired=236 over 4 matches ≈ 59 per match. Survival avg 54s → 54/0.82 = 66 potential; 59 fired close to max. Contradiction? Unless `cooldown` field isn't the remaining time but something else... me.cooldown could be the *constant* cooldown duration (0.82) rather than remaining! Look at the code: `ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.025`. If me.cooldown is the remaining cooldown, fine. The engine description: fields include "rapid,cooldown" for self/enemies. Also "pickups rapid 缩短冷却至50%持续8秒". Hmm. `cooldown` might be remaining time or the current cooldown duration. If it were remaining, then after firing it decreases to 0. If it's the current cooldown *value* (e.g., 0.82 → 0.41 when rapid), the `ready` test would never pass and the bot would never fire! But it fired 236 shots, so ready must become true sometimes. Let's check: in snapshots, fire true happens; so me.cooldown does reach <=0.025. OK so it's remaining time.

Then why are snapshots all fire false? Because firing is gated by alignment: `Math.abs(_normAng(aimAngle - turretA)) <= tol` where turretA = me.turretAngle. If aimAngle is applied instantly by engine... wait, but aimAngle is the command output; the engine sets turretAngle toward aimAngle at rate 6.5 rad/s. The logs show command.aimAngle, not state.me.turretAngle. So the turret lags. Since command aimAngle switches targets wildly every frame, the turret never aligns within tol, so rarely fires; but 59 shots/match... Hmm, contradictory again. Unless the fire gating with `ready` are both true rarely, yet still 59 times? 54s match with 59 shots means 1.1/s; cooldown 0.82s allows 1.22/s, so nearly every ready moment must fire. That implies alignment is satisfied almost always when ready. So the turret does follow aimAngle quickly? Let me recompute: if aimAngle command is instant and turretAngle is applied instantly (or very fast), then alignment holds whenever aimAngle is directed at the lead point; so fire whenever ready → ~66 potential shots in 54s, 59 fired; snapshots every 15 ticks=0.25s, cooldown 0.82 → ready fraction... if firing every 0.82s, then ready is only true just 1 frame at the end of each cooldown; `ready = cooldown <= 0.025` — the engine likely resets cooldown to 0.82 when firing and decrements each frame by dt; cooldown <= 0.025 is true for only ~1-2 frames per cycle. So the chance a snapshot (every 15 frames) catches `ready` true is ~2/49 ≈ 4%. And `fire` true requires ready. That's why snapshots almost all show fire false! And shotsFired 236: 4 matches × ~59. Yes! So the bot fires nearly every cooldown when it has a target. Mystery solved: `ready` gating at 0.025 is only true ~1 frame per cooldown cycle. If `Me.cooldown` is decremented and firing resets it, then when ready true it fires (if aligned).

Important consequence: `ready` threshold 0.025 means at most one shot per cycle; fine. But if the engine's cooldown hits 0 and stays 0 until fired, then `cooldown <= 0.025` true for many frames; either way.

So the bot fires at nearly max rate with 13% hit rate. Tightening fire discipline: since firing doesn't cost anything except resetting cooldown, the opportunity cost is the next 0.82s. If a shot has p=0.13 → expected damage 1.8; waiting for a p=0.5 shot within 0.82s → 7 damage. So discipline matters. But wait: the top bots have hit rates 20-42% and fire many shots: helium 11 kills, 24% hit; how many shots? Not given for all; the per-match logs "弹4中0伤58" from qwen (4 shots 0 hits 58 dmg? weird). Anyway.

Let me estimate hits: our bot 236 shots, 31 hits (13.14%). 31 hits × 14 = 434 ≈ damageDealt 408 (some overkill or shield). Right. To raise damage, raise p.

How to raise p? Make each shot more likely to connect:
- Fire when target is close (flight time short) and/or when enemy's motion is predictable (moving straight toward/away from us, or stationary).
- Fire when the intercept angle is already near turret angle (alignment) — necessary.
- Avoid firing at small/far targets? Hmm, "small" all same.

The turret rotation lag aside, we can compute p estimate:
p ≈ clamp(L / (L + 0.5 * v_perp * t + |prediction uncertainty|), 0.05..0.95), where L = hit radius ~21. Prediction uncertainty from turning: ~0.5 * accel? Let's model enemy turn: worst case lateral deviation = 0.5 * a_lat * t^2 where a_lat ≈ v * turnRate? Full turn 3.8 rad/s at speed 105 → lateral acceleration = 105*3.8 = 400 px/s²; over t=0.5 → 0.5*400*0.25 = 50px. That's huge; real bots don't turn max constantly, but replan every 0.133s. Use effective a = 0.25 * v * turnRate ≈ 100 px/s² → deviation 0.5*100*t² = 12.5px at 0.5s, 50px at 1s. So p drops with t.

Alternatively use the enemy's *current* turret/chassis state? We know enemy's velocity but not steering. A reasonable heuristic: shoot when t < 0.55s (dist < ~200) or when target is moving roughly toward/away (v_perp small). That's basically "close range". In the final circle everyone is close (<150), so lots of good shots. Early game, enemies 300-500px away → p low → hold fire, reposition, pick pickups. This may reduce total shots but raise hit rate and damage. Also fewer stray shots ricocheting to accidentally hit... which could be good, but the damage accounting favors actual hits.

However, the evidence says damage dealt 408 over 4 matches (avg 102/match), taken 440. Top bots dealt 200-310 per match. Raising per-shot p from 13% to 25-30% with maybe 60% of shots → +damage.

Let me also make an "opportunistic shot": even at longer range, fire if enemy is nearly stationary (speed < 40) or moving along the line of fire (v_perp < 35). Those are high-p.

Implement p:
```
const flight = t; // from interceptTime
const distNow = dist;
const vperp = Math.abs((evx * (-dy) + evy * dx) / dist); // perpendicular velocity component
const aLat = 0.35 * tankSpeed * turnRate; // 140
const lateralUncertainty = vperp * t * 0.35 + 0.5 * aLat * t * t * 0.25 + 4;
const p = clamp(21 / (21 + lateralUncertainty), 0.05, 0.95);
```
Hmm let me simplify: p = clamp(20 / (20 + vperp*t + 45*t*t + 2), ...). At t=0.5, vperp=100: 20/(20+50+11+2)=0.24. At t=0.5, vperp=0: 20/(20+0+11+2)=0.606. At t=1.0, vperp=100: 20/(20+100+45+2)=0.12. At t=0.25, vperp=100: 20/(20+25+2.8+2)=0.40. This seems plausible vs observed 13% overall. Let's calibrate so that overall average matches 0.13: distances avg 188, t~0.52, vperp maybe 70: 20/(20+36+12+2)=0.286 — higher than 13%. Add a penalty for target maneuvering: our hit rate 13% with 21 radius. Maybe effective was 0.13. Use p = 14/(14 + vperp*t + 60*t*t + 3): at t=0.52, vperp=70: 14/(14+36+16+3)=0.20. Hmm.

We can't perfectly calibrate. Choose a conservative model, and fire when p*damage (with bonus for kill) × targetValue exceeds threshold in "expected value per second" terms: firing now costs cooldown 0.82s; alternative is waiting. A simple rule: fire if p >= 0.28, or if (target hp <= damage and p >= 0.15) for kill, or if enemy is threatening us and close. Also always allow bounce shots with p evaluated similarly? Bounce flight longer → lower p. But damage higher (18.9 for 1 bounce, 23.8 for 2). Also bank shots can hit enemies with no LOS (they're not aiming at us; unpredictable? They move but the bank path is longer...). 

Hmm, but I worry about being too conservative and never firing: bots' movement around the circle: many are moving at 105; in final circle distances 50-150 → t 0.14-0.42 → p higher: at t=0.3, vperp=80: 20/(20+24+4+2)=0.40. Good. Early game, we'd shoot rarely; that's okay if we're picking up items and positioning. Kill stealing (low hp target): allow lower p.

Alternatively, a slightly different frame: when cooldown ready and aligned, fire. "Aligned" depends on our command aimAngle; the engine rotates toward it. Since the aim point switches, maybe the lag hurts but in data it fires almost every cycle, so alignment must be fine most of the time. Because within 0.82s turret can rotate 5.3 rad, it'll align. And the command aimAngle is recalculated each frame toward the same target (lead point), so alignment happens.

Now, the target stickiness: I'll add memory.fireTargetId + targetLockUntil. When choosing, give strong bonus to current target (+20? or multiply) to avoid flipping. Also only switch if another target's score exceeds by margin (e.g., 12). This may help aiming stability. Also allow switching if the current target is dead/too far/lost LOS.

**Bank shots**: Add 1-bounce bank shots for any enemy, scoring with p and damage 18.9. Multi-bounce skip for now (keep risk low). But wait, in ricochet mode bullets bounce up to 3 times; even direct shots that miss a target might bounce off walls and hit someone else. Our threat model covers incoming. Our ballistics: direct and 1-bounce. Hmm, would be nice to also allow aiming at 2-bounce paths. Let me consider implementing a generic bounce-path finder: mirror images. For axis-aligned steel faces, with sequences of reflections V-H, H-V, V-V, H-H. Enumerating all face pairs is O(F²) too heavy per frame, but we can restrict to steel faces within a bounding region and compute only occasionally (e.g., when planning every 8 frames). Or precompute mirror images: generate mirrored target positions for all combinations of up to 2 walls and test the line from S to image; the crossing points identify walls. For axis-aligned walls, image = (2a ± Tx, ...). For two vertical bounces a1, a2: image x = 2a2 - (2a1 - Tx) etc. The combinatorial explosion if many faces.

Simplification: compute candidate bounce paths only for **perpendicular pairs** (V then H or H then V), which is the classic corner bank. Number of faces: in maze maps maybe ~200 steel faces. V faces × H faces = 10k pairs × test = too heavy per frame but maybe okay every 8 frames for 2-3 targets? 30k geometric tests per plan → ~1ms? Possibly. But risk.

Alternatively skip multi-bounce aiming; the mode gives bullets 3 bounces, so even direct misses can ricochet. Also enemy fire is more dangerous via multi-bounce, so our threat sim must handle. Keep code simpler and robust. I can still mention in notes that multi-bounce aiming is a future option.

Hmm, but the round is explicitly "ricochet · 弹射暗室·折射狙击" with map #4 "折射密室" (refraction chamber) — designed for ricochets. The winner in such mode will get damage often from bounces with 35% bonus. If we only shoot direct, we lose out. Let me implement 1-bounce well, and consider 2-bounce with a limited search.

Actually, maybe there's a smarter approach for 1-bounce: the existing `findBankShot` requires the bounce point to lie on a steel face and checks clear lines. It iterates faces for a target. We can reuse it for any enemy (not just noLos). For 2-bounce, let me think whether the current method could be adapted: try bounce off vertical face then horizontal face. We can enumerate candidate first-bounce faces F1 (steel, visible from S with a clear path) and then, from the bounce point, do a 1-bounce search to the target using F2 faces. That's F1×F2... heavy.

However, we can precompute from the current position a set of "reachable bounce faces" and for each face the path. Still heavy.

Alternative: maybe implement a **ray-tracing angle search**: sample angles (e.g., 72 directions) from our position and simulate bullet path with bounce physics for ~1.3s; see which enemy's predicted position (with lead matching the arrival time) is hit. That's a simulation-based firing solution finder, robust and generic for any number of bounces! Cost: 72 angles × path of 0.5-1.3s with 4px steps... 72 × 100 steps = 7200 collision checks per frame — maybe 0.2-0.5ms. Feasible, and can be limited to every N frames or when no direct shot. Actually we can precompute the set of "ricochet rays" and their bounce counts/time-of-flight; but targets move, so aim angle depends on target position at arrival time. Sampling angles: for each angle, trace path and record path length and endpoints per bounce-time; then check when the bullet passes near enemy predicted position. For hit, we need angular precision: enemy radius 21 at distance D → angular window ~ 21/D (at 200px 0.105 rad = 6°). Sampling 72 directions at 5° steps is too coarse. Need refinement: sample 144 (2.5°) then refine ±2.5° in 0.25° steps near candidate hits. Complexity grows.

Better: mirror-image method for each enemy: generate candidate image positions by reflecting the enemy position across steel faces (1 bounce) and across pairs (2 bounces) — but restriction: only faces near the line... hmm.

Let me reconsider: is 2-bounce worth the risk? The ricochet bonus is 35% per bounce; 1 bounce = 18.9 (+35%), 2 = 23.8 (+70%), 3 = 28.7 (+105%). Bank shots have longer flight and lower p. If p is, say, 0.25 vs direct 0.4, expected: 0.25×18.9=4.7 vs 0.4×14=5.6. Not obviously better. The bonus compensates partially. Main value: hitting enemies with no LOS (they don't dodge). Since our targets in the final circle are mostly in LOS, direct is fine. I'd keep 1-bounce, maybe also try 1-bounce against LOS targets when direct p is low (e.g., fast lateral target) — because bouncing off a wall and hitting a moving target still has lead issues. Hmm.

Actually, one more important detail: **space is small; steel walls reflect; the bot's evasion must treat bullets that are far but will bounce toward us.** `traceBullet` already does. But there's a nuance: our trace assumes a brick absorbs; if a brick has durability 1 and gets destroyed by a prior hit, stale grid? state.arena.durability is live each frame; our blocked array uses durability > 0. Good. But note autoPickups and dynamic bricks: the `grid` may still have tile=brick with durability 0? We check `drow[c] > 0`. Good.

Let me look for bugs in traceBullet:
```
if (nx < 0 || nx >= W) hitX
```
Bullet bounces off boundary; should reflect at boundary (x=0 or W). For a bullet moving left at x=2, nx=-4; reflect vx; but it sets xs[i] = x (pre-move) then next step goes +. Fine approx.
For wall hit: checks the cell at (nx, y) for vertical, (x, ny) for horizontal, and (nx,ny) combined. If hitX only (vertical wall), it flips vx. Good. If the cell at (nx, y) is steel (blocked, not brick) → absorb=false → bounce. Wait, in the vertical check code:
```
if (blocked[idx]) { hitX = true; hitAny = true; if (tileType[idx] === T_BRICK) absorb = true; }
```
Yes.
Then combined check: if (nx,ny) cell blocked: hitAny=true; if brick absorb; else hitX=hitY=true. OK.
Then `if (absorb) { alive=false; continue; }`, `if (hitAny) { if (bouncesLeft > 0) { flip; bouncesLeft--; xs[i]=x; ys[i]=y; al[i]=1; } else alive=false; }`. Hmm — when it bounces, it records the position at the pre-move location, not the wall contact. Slight underestimation of reach, fine. Also note when bullet hits a wall, it doesn't move onto the wall; next step continues from old pos. Fine.

But wait: for brick absorption, it doesn't decrement bounces; a brick always absorbs. Correct per spec.

Now **the threat detection uses `b.maxBounces - b.bounces`**. If state doesn't provide maxBounces, uses rules.bounces. Ok.

**Wall/cover safety**: The tactical scoring uses `fastLos` (point ray) to count enemies with LOS. But in ricochet mode, an enemy behind steel could bounce... The bot could get shot without LOS. Hard to model. Add: when enemies are numerous close, prefer positions next to brick walls? Hmm, bricks absorb, steel reflects — being near a brick wall provides true cover from that direction. But bricks get destroyed. Might be overkill.

Let me now think about the *state after shrink*: once the zone reaches 55 at t=61.1s, for the next 29s the circle is radius 55 centered (560,360). All surviving bots cram within a 110px circle. Our tank radius 18, plus enemies. In that final phase, positioning: stay near the boundary of the zone at some angle; move continuously to dodge; shoot only high-p targets. Our evade considers zone exit: candidates going beyond zr-4 penalized. With zone radius 55, movement in any direction quickly exits → high penalty for moving. The `simTank` steps 0.025s at 105px/s = 2.6px/step; 34 steps = 89px; from center 35px out, moving radially exits at step ~8. So evade candidates will be circle-ish strafes along the boundary; those are penalized partially too. And note safe margin: nav goals within safeR=35.2. Evasion overriding movement can push to boundary; the eval penalizes maxZoneEx (excess over zr-4) with -14 - 5*excess. But a bullet threat impact might outweigh: minGlobal clear matters. If all candidates have zone exit, the least-exit gets chosen. Yet being slightly out for a fraction of a second costs 14/s; small. Good.

Hmm, but there's a subtle issue with `evalTrajectory`: `sc = min(minGlobal,70)` then penalties. When no threats, evade isn't called. With threats, candidates that stay in zone but get hit have minGlobal small → sc low. OK.

**Another survival factor**: being targeted. `tacticalScore` already penalizes enemy LOS and aim. And with 13 bots, everyone shoots whoever. Perhaps focusing on killing one at a time (target stickiness) helps reduce incoming damage. Also shields.

Let me quantify what's achievable and be honest in the review. The user's format: 「## 复盘与思考」explain what to change, why, and how to verify next match. Then 「## 战术笔记」full notes. Then 「## 赛后发言」1-2 sentences (≤24 chars each). Then complete controller code.

Let me check the "自身指标" and the previous notes: the bot was rank 6 with 24.08 points. Round 1 rank 9, 7.7 points. The notes said baseline ffa: 45 shots 13 hits 28.9%, 170 damage; after round 1? Wait notes say "基线：ffa 4 局，45 发 13 中（28.9%），170 伤害 / 400 承伤，2 杀 4 死，均存活 8.97s" — that's round 1 (ffa) stats. Then round 2 ffa? The current metrics show avg survival 54.35s, shots 236, hits 31, kill 1, deaths 4, damage 408. So the previous notes were from round 1; the bot improved survival massively. Now the "两轮" summary: round 1 rank 9, 7.7 pts, 0 wins, 2 kills, 28.89% hit, survival 8.97s; round 2 rank 6, 24.08 pts, 0 wins, 1 kill, 13.14%, survival 54.35s. So the second round's controller traded accuracy for survival: survival 6x up but hit rate halved, kills 2→1.

So the review: survival improved hugely, but damage/hit rate dropped; deaths all in endgame around center; 0 wins. Next round: ricochet with 3 bounces & 35% bonus, fixed center zone, maps #4 new then #0/#1/#3.

Key things to keep: path planning, evade, pickup logic. Changes:
1. Fire discipline & aiming: stickiness, predicted-lead damping, p threshold, keep rapid/boost synergy.
2. Ricochet exploitation: consider bank shots against any enemy with scoring, account for 3-bounce threat; maybe add 1-bounce bank to the candidate list; possibly 2-bounce? Let me decide after more thought.
3. Endgame survival: widen evade margins to 48, longer horizon (0.9s), more candidates, more conservative zone margin, prioritize heal/shield when hp low, add enemy "about to fire" danger in evade? Maybe simpler: when hp <= 42, prefer kite/heal.
4. Target stickiness to avoid turret dithering.
5. Fix pickups: evaluate rapid properly given improved fire discipline (still valuable at 0.41s CD). Keep.
6. Fix bugs: `terrainSpeedAt` uses tank center tile — fine.

Let me also inspect round-2 death details for lessons:
- Round 1 (十字要塞), death tick 3007: hp 42→28→0 over 142 ticks; 3+ bullets incoming constantly; at tick 3007 two bullets hit same frame. Lesson: when hp 42 and under sustained fire from 3 enemies, should have healed or disengaged; no heal pickup available? The bot was near center 594,345. 
- Round 2 (砖墙迷宫), death tick 3045: hp 9.23 for 150 ticks; fired at 2955 and 3015 but no kills; got hit by hy-4-flash direct. Lesson: at 9.23 hp, it should have retreated/healed; 9.23 hp is one shot from death; the bot kept engaging at 118-160px. Its heal value logic: if hp < 45% → +18 value, so heal prioritized if present. Likely none around.
- Round 3 (空旷狙击场), death 3562 (59.4s, zone radius ~72): hp 30 at tick 3420, at 39px from helium! got hit at 3480 (hp 30→16) and 3510 (16→2) and 3562. Helium was 39px away and presumably shooting; our bot's aim failed to kill it: hits? The bot fired at 3540 once; nothing. At point-blank 39px with a moving enemy, it missed? It aimed 2.334 at tick 3525 and 2.494 at 3540 while helium at angle 0.965 (dist 56). Hmm, aimAngle 2.49 is nearly perpendicular to helium's direction 0.965! Wait — nearest listed is only the nearest; the aim could be at another enemy. At 3540, fire=true, aimAngle 2.494. Possibly shooting someone else. Then died at 3562 to helium direct bullet. So at point blank it was aiming elsewhere. Hmm, target selection should prioritize nearby threats. The score: base=42 - dist*0.075 → at 39px 39; at 200px 27; plus threat +12, +6 if cooldown <=0.12, low hp etc. Helium at 39px should score high, unless helium has shield/hp high and other target low hp... The target might be astra at 92px. Whatever.
- Round 4 (四象限据点), death 3431 (57.2s, zone radius ~95): hp 86 at 3285, then 72, 58, 30, 16, 2, 0. Took 6+ hits in 146 ticks while surrounded by helium/neon/astra at 72-108px. Damage taken huge; no heal used? hp 86 → 0 from ~14 hits? Actually 86→72 (1), →58 (1), →30? (2 hits) at 3375, →16, →2, →0 (1) — yes ~6 hits in 2.4s. The bot was probably not evading successfully in the chaos; or evading but multiple bullets from multiple angles.

This round-4 death shows a key weakness: in the chaotic final, multiple enemies converge and the bot takes many hits; it needs to either avoid the swarm or kill them. Also it was at (580, 356) near center while helium at 50px, neon/astra... The bot's evade only triggers if base trajectory clear < 42; in a swarm with 4+ bullets it should evade; but candidates moving 0.85s may not find safe spot; still got hit repeatedly. Maybe because evade only reruns when threats exist and triggers, but `take` conditions require best.eval.score > base + 3.5. Also candidates are only arcs with turn control toward 16 angle targets at full speed; the bot may need to change speed/direction quickly. 16 directions at 22.5° steps with steering 3.8 rad/s (takes 0.1s to turn 22.5°) — fine.

Hmm wait, there might be a problem with the evade scoring: `sc = Math.min(minGlobal, 70)`; if there are multiple threats, the score is determined by the *minimum* clearance only, not cumulative. A candidate that barely dodges bullet A (clear 30) but gets hit by bullet B (clear 10) → min 10. Fine. But two candidates both min 45 vs one min 50; only minimum matters. Acceptable.

But maybe the actual issue: `baseEv` only computed on the nav trajectory; if baseEv.clear >= 42 (bullet passes >42px from nav path) but bullets hit later? Hmm, the sim horizon 0.85s (34 steps × 0.025). Bullets at 360 px/s with life 5s. If a bullet is 350px away, arrives in ~1s; not simulated. Evade might not trigger in time, but it will trigger in the next frames as bullet approaches. But the trigger threshold `clear < 42`: at current nav path it could be <42 only in the next 0.85s horizon. So the bot starts evading ~0.85s before bullet hits. That's OK.

Wait, actually here's a thought: the horizon should be longer because the tank's response takes time; but fine.

What about **bullets that hit us while we're in evade because 0.025 sim ignores the actual bullet radius**? clear margin 42 vs hit radius 21; margin 21. Sim error ±5. Fine.

What about the **threat filter**: `Math.hypot(b.x - me.x, b.y - me.y) > threatRange` skip; threatRange = 360*0.85 + 105*0.85 + 80 = 475. fine. `if (vx*vx+vy*vy<400) continue` fine.

Bullets from `owner === me.id`? Bullet fields owner is car id; me.id. Good. `botId === me.botId` skip own bot. ffa teammates none.

Hmm, the **recoil** field? In round 1, ticks show speed 44.1 sometimes — that's when mag 0.42. Fine.

Now let me think about **early-game and new map #4**. The map order: #4 first (unseen), then #0, #1, #3. New map may have steel walls arranged for ricochets. Our controller reads grid dynamically so fine. One thing: on a new map, pathfinding's nearest walkable and face builder handle arbitrary grids.

Performance: In ricochet mode with 3 bounces, `traceBullet` cost same. buildFaces over all steel tiles; in a map with many steel cells, faces count could be large. findBankShot loops faces per target per frame (only when no direct shot). In maps where noLos occurs rarely... In maze, maybe up to ~500 faces × 34 steps; fine.

Let me now decide the concrete implementation for this version. I want to be judicious: modify aim/fire selection significantly, improve evade, keep navigation mostly intact, adjust zone margin, and maybe improve bank shots.

Let me re-derive the fire control structure:

For each enemy:
- compute dist, threat (enemy turret pointing at me), base score (target value).
- compute intercept time t via interceptTime with capped enemy speed (105? maybe 120).
- lead point = e.pos + v * t (damped lead).
- clearance check.
- if direct viable and t < some max (1.45), compute p_direct as model; item value = base + p*K_d*... Actually for choosing target, use score = baseWeight * p_something + kill potential. Since firing requires readiness & alignment, we need to select the target consistently.

Let me define `shotQuality(t, dist, vperp)`:
```
const spread = vperp * t + 0.5 * 90 * t * t + 6; // lateral uncertainty px
const p = 21 / (21 + spread); // ~0.6 at close stationary, 0.2 at medium moving
p = clamp(p, 0.04, 0.95);
```
At t=0.15 (dist 54), vperp 100: spread 15+1+6=22 → p=0.49. Hmm point blank moving laterally gives only 0.49; actual? Bullet flight 0.15s; enemy moves 16px; prediction error maybe 10px; hit radius 21 → most hits land. p should be ~0.7. Maybe use 30/(30+...)? Let me construct: p = 21/(21 + 0.5*vperp*t + 0.5*120*t*t)? at t=0.15, vperp=100: 21/(21+7.5+1.35)=0.70. At t=0.3, vperp=100: 21/(21+15+5.4)=0.51. At t=0.5: 21/(21+25+15)=0.34. At t=0.8, vperp=100: 21/(21+40+38)=0.21. At t=1.2: 21/(21+60+86)=0.126. Reasonable-ish but our observed overall 13% at avg t~0.5. My model gives 0.34 at t=0.5, too optimistic. Maybe lateral velocity isn't 100 but more, or bots dodge; or aim error. Whatever—relative ranking matters. For firing threshold maybe p >= 0.30 and t <= 0.9. That will fire at targets within ~250px with modest lateral velocity.

Hmm, but with fire rate 1.22/s max and each shot 14 dmg, to deal 200 damage need ~14 hits. 13% hit → 108 shots, ~88s; 25% → 57 shots, 47s. So hit rate is everything.

Alternatively, maybe the previous hit-rate problem is largely due to **turret lag/aim switching** (target flapping) and aiming at the wrong enemy (the aimAngle at tick 3540 pointed elsewhere while 39px away!). With stickiness and prioritizing close targets, hit rate may improve. Also, because fire triggers only when aligned to tolerance, shots actually happen mostly aligned... but the engine turret may lag behind a *moving* aim command continuously; the fire tolerance handles. Hmm.

Wait, if the turret is rate-limited toward aimAngle (6.5 rad/s), and our command aimAngle flips between enemies each frame, the actual turret wiggles; the bot would only fire when actual turretAngle is within tol of the current aimAngle, which may be rare... but shots fired 236 asserts it fires often. If the turret lags a moving lead target, the lag is compensated because the command is constant-rate toward a moving point; the turret chases the lead point and may never be within 0.025-0.09 if the target's angular motion is fast (e.g., at 100px distance, lateral 105 → angular 1.05 rad/s, turret 6.5 rad/s so it keeps up easily). So fine.

Given the uncertainty, I'll include both stickiness and probabilistic gating; and log-ish nothing.

Now, another idea to raise damage: **aim for bounced shots only when direct quality is low, including no-LOS enemies**. Also once we have bounces=3, missed direct shots may bounce; but that's luck.

**Enemy velocity cap 170**: enemies max speed 105 (boost 1.45 → 152.25). Cap 170 fine.

**Enemy rapid**: rapid cooldown 0.41s. Threat assessment could weight rapid enemies more (but they're shooting everyone).

Let me now also think about the **brick wall meta**: In ricochet mode, steel walls cause 35% bonus per bounce. Bricks stop bullets. If we're near bricks, we're safe from ricochets that hit bricks. Hiding behind bricks is good. Our tacticalScore penalizes LOS only via point ray; positions behind bricks get fewer LOS counts → bonus. Good.

The map #1 "砖墙迷宫" is bricks; previous round round 2 there, the bot died at 3045 at hp 9.23. ok.

Now let me design the new code more concretely. I'll rewrite `think` based on the existing code with the following modifications:

### A. Fire control rewrite

State memory fields: `aimTargetId` (sticky target), `aimSince` tick, `lastFireTick`, maybe `shotLog` no.

Per frame after movement:

```
const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.045;
const turretA = ...
```

For each enemy compute:
```
const e = ...
const dist ...
const ehp, emax, shield
const toMe angle
threat = |normAng(etA - toMe)| < 0.26
// predicted intercept with damped lead iterate
let t = interceptTime(e.x,e.y,evx,evy,me.x,me.y)
const leadK = t < 0.35 ? 1 : (t < 0.7 ? 0.85 : 0.7)
let px = e.x + evx * t * leadK, py = e.y + evy * t * leadK
// then check again? Keep t from intercept; the aim point with damped lead is off the true intercept for straight mover; bullet flight to that point slightly different. good enough.
```
For p, compute vperp = |(-dy*evx + dx*evy)| / dist... actually perpendicular component of velocity relative to line from me to enemy: cross = (evx*dy - evy*dx)/dist? Let's compute lateral speed = |evx*sin? | Use cross product magnitude / dist.

```
const lat = Math.abs(evx * dy - evy * dx) / Math.max(1,dist);
const spread = lat * t * 0.9 + 55 * t * t + 5;
let p = _clamp(21 / (21 + spread), 0.03, 0.93);
```
At t=0.5, lat=90: 40.5+13.75+5=59 → p=0.26. At t=0.3, lat=90: 24+5+5=34 → p=0.38. Seems okay.

Direct shot viability: bulletClear(me.x,me.y,px,py) and t<1.45. Also maybe check that the aim point isn't behind the enemy? Fine.
score for target:
```
let value = 38 - dist*0.06 + (emax-ehp)*0.22;
if (ehp <= 14) value += 26; else if (ehp <= 28) value += 13; else if (ehp<=42) value += 5;
if (shield>0) value -= 4;
if (threat) value += 10;
if (rapid) value += 2;
if (memory.aimTargetId === e.id) value += 15; // stickiness
if (dist < 140) value += 6;
```
Expected score = value * p maybe plus something. Firing decision: if the chosen target is within alignment tolerance and p >= threshold, fire. Threshold should depend: base threshold 0.26; for finishing a kill (ehp <= 14 and p >= 0.16) allow; if threatened (enemy aiming at us and close) allow p >= 0.2; else require 0.3? Hmm.

But be careful: if p is too low and we hold fire, we may never fire when the enemy is at 200px moving laterally—then we lose damage opportunities. Given the previous 13% avg, threshold around 0.25-0.3 would have fired maybe the better half. And note p our model is probably relative. Let me set: fire if p >= 0.30 OR (kill shot: ehp <= 14 && p >= 0.16) OR (enemy threatening & dist < 180 & p >= 0.18). Hmm.

Also, what about firing when no good damage target but suppressing? No.

However, there's a subtlety: we pick target by max score regardless of whether we'd fire; aim at that target every frame. If we don't fire due to low p, we just track it. Maybe we should pick the target with best expected immediate shot value (value × p) among those we would fire at; if none, aim at the best p target (to be ready). But stability: recompute each frame may flip. Use stickiness bonus.

Also alignment tolerance: we need the command aim to be close. Since our fire is gated by |aim - turret| <= tol where aim = atan2(py-me.y, px-me.x); the turret chases. Fine.

Bank shots: For enemies without direct LOS (or with low direct p?), compute findBankShot. Score: damage 18.9; p_bank: flight time t_b (bank.t). lateral vperp, spread similar plus bounce-point error: p = clamp(21/(21 + lat*t*0.9 + 70*t*t + 12), 0.03, 0.9). Choose bank if its value*p beats direct option or no direct. Bank aim tolerance similar to before. But bank geometry: findBankShot computes angle from me to bounce point, and the flight time based on current enemy pos; with enemy moving, it re-solves iteratively 4 times. Good. But a moving target while bullet is in flight: aim at bounce point based on predicted target pos; the reflection path is deterministic once we aim. p accounts for error.

Let me evaluate: the existing code calls findBankShot only when no direct target exists (noLos). I'll call it for noLos enemies and also for enemies where direct p low? Cost: each call loops faces. Let's limit bank evaluation to top 2-3 enemies lacking good direct, to keep perf. I'll collect "bankCandidates" = enemies with no directOk or p_direct < 0.2, sorted by value, top 2. Compute bank for them. Then compare best direct fire-able with bank fire-able. Hmm, this is getting complex. Simpler: build list of "options" with fields: kind, enemy, angle, p, t, damage, score. Direct options for all enemies with LOS. Bank options for the top 2 no-LOS/low-p enemies. Then select the best-fireable option (score) if p above threshold.

Wait: there's a problem with bank shots and turret alignment: while the turret rotates toward the bank angle, the target moves; we recompute angle each frame; it's fine as long as aligned eventually. Bank aim precision needs the bullet path to hit: angular tolerance should be smaller: atan2(~7, d1) as before.

Also for direct shots, the aim point is recomputed each frame; the turret chases; fire when within tolerance. Good.

Let me write the fire logic cleanly:

```
// 1) compute direct candidates
let bestDirect = null;
const directAll = [];
const losList = []; // for bank fallback
for each enemy:
  ... compute t, px, py, p, value, canShoot (clear)
  if (canShoot) { item = {kind:'direct', e, angle, p, t, dist, value, kill: ehp<=14, ...}; directAll.push(item); }
  else losList.push({e, value, dist, ...});

// choose best direct by score = value * (0.25 + p) maybe
```
Hmm. What is "value"? The target priority. Then expected utility = p * value + small bonus? Let's use score = p * value + (kill? 10*p:0)? p already multiplies.

Wait, value already includes kill bonuses; score = p * value. A close low-hp enemy has p high and value high. A far high-hp enemy p low → low score. Good. If no direct candidates, look at bank shots.

For bank: candidate enemies = those not in directAll or whose direct p < 0.22; take top 2 by value; compute findBankShot(e); each has p_bank computed with t=bank.t, lat from e velocity relative to line me→e? Use current line; compute; score = p_bank * value * damageBonus (18.9/14 = 1.35). So score = p_bank * value * 1.35.

If the best option is a direct or bank, set aimAngle; fire when ready and aligned within tol AND p >= pMin (with rules).

pMin: direct: default 0.28; if kill: 0.15; if (threat && dist<170) 0.18. Bank: 0.24? Since bank damage is higher and no-LOS enemies don't see us... require 0.22.

Hmm, but wait: if we don't fire because p below threshold, and we aim at it, alignment holds. Next frame p may change when close. Fine.

Also for "ready" check: previously 0.025; use 0.05 to be safe? If cooldown <= 0.025 true for one frame and we don't fire due to low p, we can still fire later... engine cooldown presumably hits 0 and stays 0 until fired. Let me use <= 0.03 like before but maybe `<= 0.05` to avoid missing the ready frame due to tick timing (e.g., cooldown hits 0.0167 at frame then 0). Using 0.05 risks firing 2 frames early? Fire likely only allowed when cooldown<=0; engine might ignore fire if not ready. Sending fire early is harmless (engine checks cooldown). Actually if engine ignores fire when not ready, then gating on 0.05 is safe and never misses the ready frame. Let me use ready = cooldown <= 0.06 and send fire=true when aligned; engine will fire at the first legal frame. Hmm, but if engine fires at cooldown 0.05 → not legal; ignores. Next frame 0.033 → ignored; 0.017 → ignored; 0 → fires. Good. Previous code used 0.025 → fires at cooldown 0.0167 or 0. That worked. Keep 0.06 for margin.

Stickiness: memory.aimTargetId set to chosen option's enemy id when we aim; memory.aimTick = tick. Add bonus to value if same target and (tick - memory.aimTick) < 30 ticks? Just always +14 for the previous target; this makes switching only when clearly better. But what if the previous target becomes unshootable? No candidate → drop.

Actually alignment: the turret lags; if we switch targets the turret swings; always keeping the same target until dead/blocked is good. But in a swarm, if the current target is 400px away and a new one at 80px appears, value difference: far target value maybe 38-24+... = 14+; p 0.15 → score 2; near target value ~38-5+30+... = 60; p 0.45 → 27; switching occurs despite +14 bonus? Need bonus applied to value not score: far value 14+14=28 × 0.15=4.2 < 27. Switch. Good. Hysteresis of ~14 value units ≈ switching if other is meaningfully better.

But careful: the stickiness bonus should only apply if the previous target is still a valid option in the same frame. I'll store memory.aimTargetId and apply +14 to value in the enemy loop, resetting when no option.

Also **turret alignment while moving**: aimAngle output independent of chassis angle; fine.

Now the **aim lead damping**. Let me implement intercept with damped lead and recompute t for the damped point? Simpler: keep intercept t (full lead) but aim point = e + v * t * k where k depends on t:
- if t <= 0.35: k = 1.0
- else if t <= 0.75: k = 0.85
- else k = 0.7
And p uses that point's t. This introduces an aim-angle error relative to full lead. For a constant velocity target at t=0.5, k=0.85 → residual lateral miss = 0.15 * vperp * t = 0.15*90*0.5 = 6.75px < 21 → still hits. At t=0.7, k=0.85 → 0.15*90*0.7=9.5px. At t=1.0, k=0.7 → 0.3*90=27px > 21 → would miss a straight mover, but such long shots are gated out by p anyway. Good. This damping hedges turning targets without sacrificing hits.

Also for bank shots, the iterative bouncePoint solve uses full lead; we can leave as is (short range).

### B. Evade improvements

- Increase SIM to 40 steps × 0.0225 = 0.9s? Cost. Current 34×0.025=0.85. Let me use SIM_DT = 0.0225, SIM_N = 40 → 0.9s; 360*0.9=324px + 105*0.9=94 → threatRange ~500. Hmm, note bullet life 5s; fine.
- threat detection radius: min2 < 160².
- trigger: baseEv.clear < 46 (up from 42) with take conditions scaled.
- Candidates: 16 headings × 2 signs + "current heading straight", maybe also 24 angles? 16 is 22.5° grid; with turn rate 3.8 rad/s, can reach any heading in 0.15-0.4s. Using 16 is okay. Could add 24 (15°)? More cost; keep 16 + maybe include nav heading and opposite? The candidate headings already include reverse. I'll keep 16.
- eval: use minGlobal; also penalize zone exit; and importantly add "being in enemy LOS while enemy ready" penalty? Maybe add a small penalty for ending near enemies? Not necessary.
- Also consider **brick cover**: not in evade.
- Also treat each threat's danger by damage? All 14-28.7; banked bullets do more. Could weight clearance requirement by damage: e.g., for heavy bullets (damage>20) require larger margin. Simple: in evalTrajectory, threshold margin = damage > 20 ? 56 : 46. Let me implement: for each threat bt, store damage (b.damage or 14), and compute minD; if minD < margin → penalty (margin - minD)*0.4; and minGlobal used. This prioritizes dodging 2-3 bounce heavy bullets.

- Zone: when the zone is small (< 120), candidates will exit; the penalty must be strong but not paralyze. Current -5 per px + 14. In final circle 55, exiting by 20px costs 114 → will prefer not exiting; but early circle radius 100, exiting maybe out of zone = 14 hp/s; okay.

- Also the evade only triggers based on base nav path; when unstickActive or navDist<2, baseTr = stand (no move) — if standing and threatened, evade candidates can move. Good.

- Add: don't evade into enemies? Could add penalty for moving toward an enemy within 60px? Might cause collisions; tanks collide? Physics separation 0.56 maybe. Skip.

### C. Navigation/tactical

- Adjust safeR margin: `safeMargin = Math.min(46, Math.max(10, zr * 0.2))`; safeR = zr - safeMargin. Wait original min(48, zr*0.36): at zr=665 → 48; at zr=100 → 36; at 55 → 19.8. New: at 665 → 46; at 100 → 20; at 55 → 11. Hmm, at zr=100 leaving 20px margin is less safe. Original was 36. Maybe keep original for large, but reduce for small: `safeMargin = Math.min(48, Math.max(9, zr * 0.22))`: at 100 → 22; at 55 → 12.1. I think giving more room in the final circle is useful for dodging; zone damage starts only when center > zr; safeR is just a target margin. The `zonePenalty` adds when dc > safeR but pathfinding hazard only penalizes beyond zr-10. So safeR affects candidate goals; candidates are sampled at radii 0.40, 0.70, 0.94 of safeR plus center, and addCand includes cells within safeR + 0.55 tile, rejecting > zr-8. So safeR at 43 (zr 55) gives candidates up to 43 → good.

- Tactical score: maybe tune: in ricochet mode, enemies' LOS doesn't mean we're safe; but cover still helps. Keep.

- Mud: avoid; boost: prefer. Keep.

- Pickup values: shield value maybe 34 if no shield; heal keep; rapid maybe when healthy; keep.

- Also **new**: if hp is very low and heal exists in zone, charge it. Already valued min(missing,40)+18 when hp<45%.

- Path replan every 8 ticks → keep.

### D. Bank shot geometry improvements

`findBankShot` currently uses `faces` built from steel tiles + boundaries. It only looks at faces with side conditions, computes bounce point from target predicted position, checks clear path from me to bounce point & bounce point to target, d1/d2, total<640, t<1.28. Potential bug: `if (!segClear(sx, sy, preX, preY, 2.5, 0)) continue;` — segClear with rad 2.5 checks circle around points against blocked; starting at me, near own position not blocked presumably. Fine. It checks clearance along the path to bounce point and post-bounce path to target. Good. Also face list includes steel faces even if another steel wall is between; segClear catches.

One improvement: `findBankShot` takes enemy at current pos and iterates 4 times with `evx/evy` from enemy; but the reflect point depends on predicted target pos at arrival; iteration handles. Fine.

Also allow evaluating faces only within range: existing |sx - f.pos| > 600 skip. d1+d2 <= 640 anyway. fine.

### E. Other details

- The **spec changes**: maxBounces=3, ricochetDamageBonus=0.35. Our fire logic should compute damage per bounce: `baseDamage * (1 + 0.35 * bounces)` from rules.damage and modeConfig.ricochetDamageBonus or rules.ricochetDamageBonus? The rules JSON includes "ricochetDamageBonus":0.35. Use `rules.ricochetDamageBonus || modeConfig.ricochetDamageBonus || 0`. For bank 1 bounce: 14*1.35=18.9. For our damage estimate in value (enemy hp thresholds) use 14 for direct; use bankDamage for bank kill potential.

- Also since there are 3 bounces, the `rules.bounces` read from state.rules is fine.

- `rulesVersion` check: reset memory when changes; code uses state.rulesVersion (maybe in state.rules.rulesVersion). Keep.

- On map change/memory reset: memory is per-round reset? "memory 每辆车独享，每局重置" — memory resets each match? It says memory is per-car, reset every match? "每辆车独享，每局重置" yes per match. But if not, memory includes goal from previous map; we should reset on tick small or mapIndex change. Add: if memory.mapIndex !== undefined && !== scenario.mapIndex reset; and set memory.mapIndex. Also if tick === 0 reset. Wait, memory may persist across matches? "memory 每辆车独享，每局重置" means it is reset each match, but just in case, key on mapIndex. Let me add reset at tick 0 or map change. Actually the previous code didn't reset memory at tick 0 except `tick === 0` triggers plan (memory.goal might be stale if memory persists; plan overwrites). memory.targetId carries over but harmless. memory.prevX/prevY could cause false stuck at first frame; prevX from previous match could be far → moved huge → no stuck. Fine. I'll add reset when scenario.mapIndex changes.

- `me.cooldown`: fine.

- Also `self.hit`/`flash`? Not needed.

Let me think again about the biggest lever: since hit rate was 13% and kills 1, while damage 408 over 4 matches. Top players got 200-345 damage per match (4 matches: 830, 427? let me sum: helium 200+225+270+158=853; neon 345+230+132+144=851; astra 162+112+128+310=712; hy-4-flash 88+235+70+100=493; sol 156+128+156+142=582; kimi-pro 128+114+114+100=456). Our 408. So our damage is comparable to mid-tier; the leaders deal ~2x. The leaders' hit rate 20-33%. Their damage per hit is higher due to bounces? In ffa bounces=1, so bonus 35% for bounced. helium damage/4 kills etc.

So doubling damage requires: more shots or higher hit rate or more bounces. The simplest big lever: raise hit rate and use bank shots.

Hmm, wait. Let me reconsider the fire gating: if `ready` true for only ~1 frame per cooldown and our bot fires ~59/match out of max 66, it's firing at almost every opportunity. If we now gate fire on p >= 0.28, how often would it fire? In the final circle distances are 50-200, p often 0.3-0.6 → fires. At medium 250-400 p 0.15-0.25 → holds. That seems right.

Another possible big lever: **keep rapid pickup** (already picked 2). With 0.41s cooldown and firing only good shots, rapid lets us take more good shots.

Also **kill stealing**: target selection includes hp; good.

Let me now also consider **not dying in endgame**: Maybe in final circle when many enemies (say >=4 within 200px), the bot should prioritize survival: keep moving (evade), avoid firing? Firing doesn't slow us. Movement tactical scoring should prefer... Hmm. The evade handles bullet dodging. What else can we do? Positioning: stay at zone edge farthest from nearest enemies? `tacticalScore` penalizes crowd and LOS. It replans every 8 ticks and picks candidate cells at 3 radii × 16 angles; includes prev position stickiness (+2.4 if within 70px of prev goal). Should be fine.

One thing to consider: the bot's "safe zone goal" only triggers when distC > zr - 14 (i.e., outside). Then it races back to inner radius. When the zone shrinks, bots get pushed; it's fine.

Let me add an endgame-specific behavior: when the zone is small (< 130) and enemies are close, prefer *cutting around the center*: maybe not needed.

Hmm, let me look at the round 3 death: the bot was at hp 30→16→2 over 2s, with helium at 39-79px, moving at ~47px/s (slow, half speed). Actually helium speed 47.25 = 0.45×105 → likely turning. Our bot got hit twice at 3480 and 3510 — took 28 damage. Meanwhile it fired once at 3540. Why so few shots? Cooldown ready only every 49 ticks; snapshots imply 3540 fire; prior shots maybe at ~3480? Not shown. Whatever.

I think an important additional survival heuristic: **when hp is low (≤ 28), avoid enemy LOS and prioritize heal; also evade even when bullets not immediately threatening?** Eh.

Let me also check whether `evalTrajectory` handles the case where the bot is ALREADY overlapping a bullet (minGlobal small at i=0) — candidates evaluated from me.x,me.y; the first step is the same for all; so unavoidable hits give same score. fine.

Now, the format: The user's instruction is in Chinese and requires specific sections. I should write in Chinese, concise but complete. Also "赛后发言" — say channel, each message ≤24 chars. The say field in controller return is optional; but the instruction says "## 赛后发言" is for the休息室 — it's the text I write in the response? Wait: "「## 战术笔记」是你自己看的 notes.md。「## 赛后发言」发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。" So the round review response includes a "## 赛后发言" section whose content is delivered to the lounge; each say message ≤24 chars. Also controller `say` field could be used as radio chatter; but keep simple. The prior 选手席 shows each player's post-round text, so my "## 赛后发言" content becomes that text. Keep it 1-2 sentences, ≤24 chars per transmission? The prior examples are longer than 24 chars in the round-1 post-match texts (they're like 40 chars). Hmm, the "每次最多 24 字" refers to the say field of controller outputs during the match. The 赛后发言 in the review response is probably not constrained to 24, but "一两句就好". I'll keep it short, maybe two short clauses. The prior ones were like "首杀拿了，命没保住；这轮先拐弯再点名。" (~19 chars). Good.

Also the "## 战术笔记" should include full notes including updated learnings for next round and things to verify.

Now, the controller code. Let me write it carefully and completely. I'll base it on the given code with the modifications. I need to be careful about JS syntax and variables. Let me draft the full code.

I'll write clean code with comments.

```javascript
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;
  ...
```

Wait: `_normAng` while loops: if a is like 1000, loops many times; fine.

Continue with rules:

```javascript
  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const bounceBonus = rules.ricochetDamageBonus !== undefined
      ? rules.ricochetDamageBonus
      : ((state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0);
  const baseDamage = rules.damage || 14;
```

Zone:

```javascript
  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(46, Math.max(9, zr * 0.22));
  const safeR = Math.max(0, zr - safeMargin);
```

Grid build same.

Memory reset on rules version/map change: add mapIndex check.

```javascript
  const scenario = state.scenario || {};
  const mapIndex = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) {
    memory.path = null; memory.goal = null; memory.pathIdx = 0; memory.planTick = -999;
    memory.forceReplan = true; memory.faces = null; memory.targetId = null;
    memory.aimTargetId = null; memory.evadeHeading = null; memory.evadeMode = undefined;
    memory.unstickUntil = 0; memory.unstickHeading = undefined; memory.unstickReverse = false;
    memory.stuckFrames = 0; memory.lastMove = 0; memory.prevX = undefined; memory.prevY = undefined;
  }
  memory.mapIndex = mapIndex;
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) {
    ... reset ...
  }
  memory.rulesVersion = rulesVersion;
```

I'll make a small helper to reset memory. Since inside think, I can define function resetMem() but need references to memory. Okay.

Now grid parse and function defs as before. SIM params: `const SIM_DT = 0.0225; const SIM_N = 40;` Wait: changing SIM_N changes loops; threatRange computed with SIM_N. Fine.

traceBullet: same but using SIM_DT/SIM_N, and record damage:
Need `b.damage` default baseDamage; enemy bullet damage from state maybe current damage (14 for 0 bounce; with bounce bonus rules? In ffa previous logs, bullet.damage listed 14 always in incoming arrays even with bounces=1... Hmm, incoming entries show "damage":14 even for bounces:1, maybe the field is base damage? Or state bullets damage is base? In the logs: {"botId":"gpt-6-3-astra","damage":14,"bounces":1,...}. So damage field is 14 even with 1 bounce. That suggests either the "damage" field is base or the bonus was not applied in ffa? Mode ffa: ricochetDamageBonus had been 0 in ffa? The env changes say "ricochetDamageBonus 0 → 0.35", so in ffa bonus was 0 → all 14. Right! So next round bounced bullets do more; the damage field should show actual. So use `b.damage || baseDamage`.

Now building threats:

```javascript
  const threats = [];
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 90;
  for (... bullets) {
    ... skip own ...
    const bdmg = (b.damage !== undefined && b.damage > 0) ? b.damage : baseDamage;
    ...
    if (min2 < 160 * 160) threats.push({ tr: tr, dmg: bdmg });
  }
```
Wait previous code pushed `tr` directly and evalTrajectory used `bt.al`, `bt.xs`. I'll push {xs, ys, al, dmg} — traceBullet returns {xs,ys,al}. Store plus dmg property: `tr.dmg = bdmg; threats.push(tr)`.

Danger grid: same; also maybe use damage-weighted bullet danger; keep.

Pickup value: same, maybe bump shield to 32 and rapid to 34. Also skip shield if we have shield. Fine.

tacticalScore: same with maybe small tweaks: I'll keep mostly the same. Maybe reduce enemy LOS penalty in ricochet mode? Hmm. Keep.

`buildFaces` same.

`findPath` same. `smoothPath` same.

`bouncePoint` same.

`findBankShot(e)` same but maybe return dmg and angle. Keep.

`findBrickAttack(e)` same.

`interceptTime` same.

Plan function: same with safeR already adjusted.

After plan: nav etc. same. Evade: update.

Let me now write evade section carefully:

```javascript
  function simTank(chassisTarget, sign, magMode) {
    let th = me.angle, x = me.x, y = me.y;
    const xs = new Array(SIM_N + 1), ys = new Array(SIM_N + 1);
    xs[0] = x; ys[0] = y;
    let wallAt = 0;
    for (let i = 1; i <= SIM_N; i++) {
      const diff = _normAng(chassisTarget - th);
      const trn = _clamp(diff * 3.2, -1, 1);
      th += trn * turnRate * SIM_DT;
      let mag = 1;
      if (magMode === 'stand') mag = 0;
      else if (magMode === 'nav') {
        const ad = Math.abs(diff);
        mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
      }
      if (mag === 0) { xs[i] = x; ys[i] = y; continue; }
      let ss = terrainSpeedAt(x, y);
      if (!(ss > 0)) ss = 0.7;
      const v = tankSpeed * ss * mag * sign;
      const nx = x + Math.cos(th) * v * SIM_DT;
      const ny = y + Math.sin(th) * v * SIM_DT;
      if (circleBlocked(nx, ny, tankR - 1.2)) {
        if (!wallAt) wallAt = i;
        xs[i] = x; ys[i] = y;
      } else {
        x = nx; y = ny; xs[i] = x; ys[i] = y;
      }
    }
    return { xs: xs, ys: ys, wallAt: wallAt };
  }
```

Hmm note when blocked, position stays; but actual engine may slide along walls. This makes sims conservative. Fine.

Wait, there is a subtlety: `circleBlocked(nx, ny, tankR - 1.2)` uses circle vs blocked tiles. In the actual engine, tank collision might allow sliding; our sim stops movement, so the simulated path deviates from actual when hugging walls. For evade this might cause choosing a path along a wall that actually slides differently. Acceptable.

evalTrajectory:

```javascript
  function evalTrajectory(tr) {
    let minGlobal = 76;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      const margin = bt.dmg > 19 ? 54 : 46;
      let minD = 76;
      for (let i = 0; i <= SIM_N; i++) {
        if (!bt.al[i]) continue;
        const dx = tr.xs[i] - bt.xs[i];
        const dy = tr.ys[i] - bt.ys[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) minD = Math.sqrt(d2);
      }
      if (minD < minGlobal) minGlobal = minD;
      if (minD < margin) expoPen += (margin - minD) * 0.45;
    }
    let maxZoneEx = 0;
    for (let i = 0; i <= SIM_N; i++) {
      const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ex = d - (zr - 4);
      if (ex > maxZoneEx) maxZoneEx = ex;
    }
    let sc = Math.min(minGlobal, 76);
    if (minGlobal < 44) sc -= (44 - minGlobal) * 1.7;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    return { score: sc, clear: minGlobal, zoneEx: maxZoneEx, wallAt: tr.wallAt };
  }
```

Hmm wait: minD starting at 76 means if bullet never comes within 76, minD=76. minGlobal=76. sc=76. Fine. But the "clear" for comparison: baseEv.clear < 46 triggers. Cand evaluation: if best candidate has clear better. The previous logic:

```javascript
  let evadeInfo = null;
  if (threats.length > 0) {
    let baseTr;
    if (unstickActive || navDist < 2) baseTr = simTank(me.angle, 0, 'stand');
    else baseTr = simTank(navDesired, 1, 'nav');
    const baseEv = evalTrajectory(baseTr);
    if (baseEv.clear < 46) {
      let best = null;
      const candAngles = [];
      for (let k = 0; k < 16; k++) candAngles.push(k * Math.PI / 8);
      candAngles.push(me.angle);
      for (let ci = 0; ci < candAngles.length; ci++) {
        const ang = candAngles[ci];
        for (let m = 0; m < 2; m++) {
          const rev = m === 1;
          const chassisTarget = _normAng(ang + (rev ? Math.PI : 0));
          const trj = simTank(chassisTarget, rev ? -1 : 1, 'full');
          const ev = evalTrajectory(trj);
          let sc = ev.score;
          if (memory.evadeHeading !== undefined &&
              Math.abs(_normAng(ang - memory.evadeHeading)) < 0.14 &&
              (memory.evadeMode === 1) === rev) {
            sc += 3.0;
          }
          if (!best || sc > best.score) best = { angle: ang, reverse: rev, score: sc, eval: ev };
        }
      }
      if (best) {
        const navClear = baseEv.clear;
        let take = false;
        if (navClear < 30 && best.eval.clear > navClear + 2) take = true;
        if (navClear < 40 && best.eval.score > baseEv.score + 4.0) take = true;
        if (best.eval.clear > navClear + 8) take = true;
        if (take) evadeInfo = best;
      }
    }
  }
```

Hmm the thresholds: previous: if navClear<38 & score+3.5 → take; if navClear<26 & clear+1 → take; if navClear<24 & clear+2.5 → take. I'll simplify to: take if best.eval.score > baseEv.score + 3.5 and navClear < 46; or if navClear < 26 and best.eval.clear > navClear + 1.5. Let me think: score includes the margin penalties. When navClear=45, baseEv score≈45 (no penalty since margin 46 → expo (1)*0.45, no clear<44 penalty → 44.5). Candidate clear 60: score 60 → diff 15.5 → take. Good. When navClear=44: base score=44+? min(44,76)=44, clear penalty none (44 not <44) → 44 - 0.9 = 43.1. Candidate clear 50 → 50 → diff 6.9 → take. Good. If candidate clear 44 also: similar score with penalties; stickiness decides. If no candidate better by 3.5, stay nav. OK.

Maybe also: if navClear < 30 (close call), take any candidate with clear > navClear+1 even if score diff small. Fine.

Now, firing code. Let me write:

```javascript
  if (!memory.faces) memory.faces = buildFaces();
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;

  const shotBase = baseDamage;
  const bankDmg = baseDamage * (1 + bounceBonus);
  const directOpts = [];
  const bankCands = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;

    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.26;
    const eShield = e.shield || 0;

    let value = 38 - dist * 0.06 + Math.max(0, emax - ehp) * 0.24;
    if (ehp <= 14) value += 24;
    else if (ehp <= 28) value += 12;
    else if (ehp <= 42) value += 5;
    if (eShield > 0) value -= 5;
    if (e.rapid) value += 3;
    if (threat) value += 11;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 140) value += 7;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 14;

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    const kLead = t <= 0.35 ? 1.0 : (t <= 0.75 ? 0.86 : 0.70);
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spread = lat * t * 0.9 + 55 * t * t + 5;
    const p = _clamp(21 / (21 + spread), 0.03, 0.93);

    let directOk = false;
    if (t > 0.02 && t < 1.45 && dist < 460) {
      if (bulletClear(me.x, me.y, tx, ty)) directOk = true;
    }
    if (directOk) {
      const dmg = shotBase;
      const kill = eShield <= 0 && ehp <= dmg;
      const ang = Math.atan2(ty - me.y, tx - me.x);
      let score = value * p;
      if (kill) score += 8 * p + 4;
      directOpts.push({ kind: 'direct', e: e, angle: ang, p: p, t: t, dist: dist, score: score, kill: kill, value: value, threat: threat });
    } else if (value > 8) {
      bankCands.push({ e: e, value: value, dist: dist, ex: e.x, ey: e.y, evx: evx, evy: evy, lat: lat, ehp: ehp, eShield: eShield });
    }
  }
```

Hmm, banking candidates should also include enemies with directOk but low p? Let's say after loop, sort bankCands by value desc, consider top 2. And also add to bankCands any directOpts with p < 0.16? Eh; skip for simplicity? The ricochet value mostly for no-LOS. Let me include those with low p too by pushing them in the same loop:

```
    if (!directOk || (p < 0.15 && dist > 160)) {
      bankCands.push(...);
    }
```
Wait, if directOk, we push both direct and bank candidate; then bank might win. OK.

Then sort bankCands by value desc (or by value maybe) and top 2.

Bank computation:

```javascript
  bankCands.sort(function (a, b) { return b.value - a.value; });
  const bankOpts = [];
  const bn = Math.min(2, bankCands.length);
  for (let i = 0; i < bn; i++) {
    const e = bankCands[i].e;
    const b = findBankShot(e);
    if (!b) continue;
    const t = b.t;
    if (!(t > 0.05) || t > 1.3) continue;
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    const evx = e.vx || 0, evy = e.vy || 0;
    const lat = Math.abs(evx * (e.y - me.y) - evy * (e.x - me.x)) / Math.max(1, d);
    const spread = lat * t * 0.9 + 70 * t * t + 12;
    const p = _clamp(21 / (21 + spread), 0.03, 0.9);
    const kill = bankCands[i].eShield <= 0 && bankCands[i].ehp <= bankDmg;
    let score = bankCands[i].value * p * (bankDmg / shotBase);
    if (kill) score += 8 * p + 4;
    bankOpts.push({ kind: 'bank', e: e, angle: b.angle, p: p, t: t, d1: b.d1, dist: d, score: score, kill: kill, value: bankCands[i].value, threat: false });
  }
```

Then select the best between directOpts and bankOpts by score:

```javascript
  let best = null;
  for (const o of directOpts) if (!best || o.score > best.score) best = o;
  for (const o of bankOpts) if (!best || o.score > best.score) best = o;
```
Note `for...of` with const in JS fine.

If best:
```javascript
  if (best) {
    aimAngle = best.angle;
    memory.aimTargetId = best.e.id;
    memory.aimTick = tick;
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.16 : 0.24;
    else if (best.kill) pMin = 0.15;
    else if (best.threat && best.dist < 180) pMin = 0.20;
    else pMin = 0.29;
    let tol;
    if (best.kind === 'bank') tol = Math.max(0.02, Math.min(0.055, Math.atan2(7, Math.max(60, best.d1))));
    else tol = Math.max(0.022, Math.min(0.08, Math.atan2(15, Math.max(70, best.dist))));
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
    memory.targetId = best.e.id;  // keep old field maybe
  } else {
    memory.aimTargetId = null; // or leave?
    memory.targetId = null;
    aimAngle = me.angle;
  }
```

Hmm, if no option, aim me.angle. Also maybe if attack brick? The original `findBrickAttack` shoots bricks to break them, revealing enemies or opening paths. I could keep brick attack as a fallback when no direct/bank option and some enemy is behind bricks within range. Brick breaking doesn't damage enemies though; consumes cooldown. It could help later. But with fire discipline maybe skip? The previous stats bricksBroken 12 — not a big deal. I'll keep brick attack as fallback with p-agnostic? Hmm, shooting bricks wastes cooldown that could be used for a player shot; but if no target has LOS and no bank, breaking bricks might create LOS. It's a minor play. I could keep it but only when the enemy behind is low hp or within 300px. Actually simplest: drop brick attack targeting to keep cooldown available and code simpler? Hmm, in maze maps, brick walls block all; breaking them is how you get to enemies. But the bot has no LOS → it can't shoot; firing at bricks opens paths. Since the maps include bricks and prior code had it, I'll keep it as a last resort with low priority: if no direct/bank option, evaluate brick attack on nearest few enemies and aim (no p gating beyond distance), fire when aligned. It might also accidentally hit enemies behind the brick if the brick has low durability? Actually bullet hitting brick is absorbed; only after brick destroyed. Eh.

I'll include it: find brick for top 2 no-LOS enemies; if found, aim & fire when aligned (tolerance as before). This keeps behavior.

But wait: the brick attack is only meaningful if the enemy is behind the brick. findBrickAttack returns the first blocked cell along the line; if a steel wall first, returns null. if brick → angle. Good.

Now, what about `memory.targetId`? Previous code sets it for score stickiness. I'll rename to aimTargetId and use. Remove old.

Now, stickiness value +14 applies to all options of that target. Also target selection within direct vs bank: fine.

One issue: if we don't fire due to pMin while aiming, the target is tracked; the aim angle corresponds to the target, turret aligned; when p rises above threshold we fire immediately. Good.

But if best.p < pMin consistently and a better target exists? best chosen by value*p score; if all low p, hold. If a second target has p=0.35 but lower score than a p=0.2 high-value target... held fire while aiming at the high-value; might continue holding. Hmm, value differences: low-hp target value +24; p 0.2 × value 70 = 14; other target value 45 × p 0.35 = 15.75 → other chosen. Fine. Generally p differences dominate via product.

Also **kill shot pMin low** may lead to firing at 0.15 p on a 14 hp enemy — expected value 2.1 damage worth + kill chance 3 points; worth it.

Hmm wait: if enemy has shield, a single shot is blocked (shieldBlocks 1) — no damage; `kill` check requires eShield <= 0. But value penalty -5. Should we avoid shooting shielded enemies? Shield blocks one hit; we need to break it anyway. Fine.

Also target `e.hit`/`flash`: if an enemy just got hit by someone, maybe finish. We have hp; fine.

Now `interceptTime`: uses capped evx,evy. fine.

Another consideration: **bank shot may hit a brick** (durability); segClear with blocked handles.

Now, is there any issue with `bounceBonus` when `rules.ricochetDamageBonus` is 0 in non-ricochet? Then bankDmg = 14; fine.

Let me now also reconsider **threat sim horizon** and speed: SIM_N=40, SIM_DT=0.0225 → 0.9s. Bullet 324px + tank 94 → threatRange ~510. Fine.

Now performance: 16 angles × 2 = 32 candidate sims × 40 steps; each step circleBlocked (3x3 tile scan) → 32*40*~9 = 11.5k checks; plus evalTrajectory 32 × threats(≤8) × 40 = 10k ops. ~ per frame when evading. Could be ~1ms. Acceptable (max 16ms, previous max 6ms). Plus bank find for 2 targets each frame: faces count maybe up to ~700; per face up to 4 iterations of geometry + segClear calls (2 × path length/6). Hmm, findBankShot calls segClear with step 6 over path length up to 640 → ~107 checks × 2 per face → 700 faces × 200 = 140k checks per target per frame if no early rejects. That's heavy! Did the previous version run this every frame? Only when no direct target existed (noLos). In open maps, direct always exists, so rarely invoked. In my version I invoke bank for top 2 candidates every frame! That could blow the 16ms budget (previous maxMs 6.08 with avg 1.3; adding this could push to 10-30ms in maze maps). Need to be careful.

Mitigations:
- Cache bank shot solutions: recompute bank aim only every N frames (e.g., every 4 ticks) and reuse angle; or compute only when cooldown is low/ready? Hmm, we need aim continuously. Could cache per enemy id: store bank solution angle + tick; reuse for up to e.g. 6 ticks with re-evaluation, or recompute the direction to the cached bounce point with updated predicted target pos? Actually the bounce face may change as target moves. Cache for 5 ticks and reuse angle; meanwhile if aligned and ready fire. That reduces cost by 5x, maybe still heavy in worst case.
- Restrict faces: only steel faces reachable from me. Precompute visible faces? Most faces are not visible from me. We can precompute "face reachable from me" each plan (every 8 ticks) — check segClear(me, face midpoint-ish, 2.5). Better: in findBankShot, first do a cheap reject: the bounce point lies on face; distance d1 must be <= 300 and d2 <= 400; compute bounce point first then check segClear. The segClear calls only after geometry passes (which requires the reflected line to hit face segment — most faces fail quickly). Actually the existing code does geometry first: it loops faces; for each, checks side and |sx - f.pos| > 600 skip; then iterates up to 4 times computing bouncePoint; many faces will fail `b` null quickly. Then it does segClear for candidates. So cost is mostly geometry per face (~cheap) plus segClear for the few passing. Let me estimate: faces maybe ~500; each with 4 bouncePoint calls + trig? bouncePoint is arithmetic; ~2000 ops; fine, ~0.05ms. Then maybe 10-30 faces pass geometry and get segClear (up to 100 checks each) → few thousand. So it's fine actually. The 600 filter: `Math.abs(sx - f.pos) > 600` skips faces far in x; vertical faces only; for horizontal similar. So cost is okay. But 2 targets × every frame with 3 bounces... fine.

Hmm, but `segClear` with rad 2.5 loops over points every 6px: length up to 640 → up to 107 steps, each circleBlocked scans 3x3? For rad 2.5, minC..maxC = 1-2 columns, so ~4 cells. Fine.

Actually, wait: the original threat `traceBullet` has a bug for bullets with bounces: `bouncesLeft = b.maxBounces - b.bounces`. If the bullet state has maxBounces undefined, fallback rules.bounces. Fine. But if `b.maxBounces` is present and equals e.g. 1 (ffa) then good.

Let me also double-check the **bank aim when target has LOS** is not weird: bouncing off a wall to hit a visible target — could be useful when target is behind cover? no LOS false. Whatever.

Now, about **aim damping** interacting with `bulletClear(me.x, me.y, tx, ty)`: tx,ty is damped lead point; check line clear to it. Good.

What about checking that our own bullet won't immediately hit a brick/steel before tx,ty? bulletClear covers.

Now, one more thing: the fire tolerance `atan2(15, dist)` maybe should be tighter for accuracy: turret aligned within 15px lateral at target. The bullet's actual flight may deviate due to target motion; damping already. Keep 15, but maybe 12 for far? Eh, keep.

Another important improvement for hit rate: **the aim point uses enemy velocity from state; but enemy may be in mud/slow etc. — velocity is actual, fine.**

Now let me think about the **tactical position and final circle** more. Is there anything else to improve survival? Let's examine round 4 death: took 6 hits in 2.4s. The evade should have found better paths. Wait: were those hits actually absorbed one per ~0.5s, with the bot at hp 86 and enemies at 50-108px? In a 3+ enemy brawl, our bot is a sitting duck because it's trying to aim/fire (not at these enemies?). Hmm, the log shows our bot's command move=1, turn=±1 constantly — it *was* moving at full speed, but in circles around center. Moving at full speed but predictable circles; enemies' bullets hit. Also with many bullets from many enemies, evading all is impossible. The best solution is to have more HP (shield/heal) and kill faster. So priorities: aim/hit improvements and pickup.

Should we favor staying near brick cover in final? Hard to generalize.

What about **aggressive rush on low-HP enemies to get kills**? Value already accounts. 

What about **not being the first to enter the center?** The zone shrinks from frame 1; the shrink is 10px/s, i.e., radius 665→55 in 61s. The bot has plenty of room to stay at the outer edge. With the fixed center, the edge of the circle is where the safe zone boundary is; staying near the boundary keeps distance from the crowd but risks being squeezed and having many enemies between it and center. The tactical scoring prefers distance from enemies and 1 LOS; the plan aims at radii 0.40/0.70/0.94 of safeR (+ center), i.e., candidates at various radii up to edge. So it can choose edge positions. In death logs the bot was at ~50px from center early? At tick 2865 in round 1, position (511,368) is 48px from center; zone radius at t=47.75s is 665-477=188 → the bot was deep inside, not at the edge. Hmm, why? Because pickups at center (heal at 560,360) or tactical scoring prefers close? Wait, the safe zone shrinks; at 47s the radius is 188; the bot was at 48px → center. The tactical candidate radii 0.94*safeR etc. would place at ~132px from center. Why was it at center? Maybe chasing heal at (560,360), or the sampled cells near center scored better due to... Actually `zonePenalty` in pickup; heal at center; or the bot's goal is a pickup. Or `tacticalScore` favors cells farther from enemies; crowd near edge? Unclear.

In round 4, at 3285 (54.75s), zone radius = 665.7-547.5=118.2; bot at (616,355) → 56px from center, 62px inside boundary. Hmm, half radius. Could stay at edge 100px. Maybe because tactical score penalizes enemies near and picks interior? Not sure.

Maybe the issue is the bot enters the center early to grab the heal pickup at (560,360) which respawns? The heal spawn at frame 0 at center; if not taken at start it stays? "开局第0帧投放3个道具... 此后每7秒尝试随机补刷1个" — pickups persist until taken. So the heal at center likely gets taken early by someone (or our bot?). Our bot had 1 heal pickup over 4 matches. Hmm.

Let me think: should we add an explicit endgame positioning rule: when zr < 200, avoid the center? Actually being at the boundary gives more escape room (can move tangentially/outward? outward exits). At center, you can move in any direction; at the boundary, less room. Hmm, for dodging, center is better (symmetric room). But you're also more exposed to all directions. With bullet dodging based on sim, center is fine. The deaths show the bot survived to ~50-59s consistently, so it is reaching late game. To win, need to outlast; maybe the last circle (radius<100) is where we need better micro. We could improve evade to also account for enemy "ready to fire" lines: in the final circle, enemies shoot frequently; our future-path prediction only sees bullets in flight. In a crowded circle, the biggest killer is bullets already in flight; our evade does handle. But maybe the evade margin 42 is too small vs bullet radius (3) + tank (18) = 21: margin 42 means we allow bullets to pass 42px from center; when multiple bullets, collision possible. Increasing to 46-54 helps.

Another micro improvement: **don't move at full speed when no threat; move tangentially in the final circle to remain a harder target**? It moves anyway via tactical goals.

Maybe also: in final circle, stay moving (never navDist<2 stop). If the bot reaches its goal cell and stops, it's a sitting duck. Which goal cells are near center? With safeR 43 at zr 55 (new margin), candidates exist around center; tactical might pick one; the bot goes there and stops → easy target. To prevent stopping, add a "keep moving" rule when enemies are within 260px or threats exist: choose tactical candidates not equal to current position; or when navDist<2 and enemies close, pick another candidate? Hmm, the plan replans every 8 ticks; if goal reached, forceReplan true → plan() runs; tactical scoring includes `if (prevTac && dprev < 70) s += 2.4` (stickiness to previous) and the candidate cells near me are in `seen`; the scoring `s -= dSelf * 0.006` biases near current position; candidate at me's cell gets no -6 for <50? Wait: `if (dSelf < 50) s -= 6; if (dSelf < 24) s -= 8;` This heavily penalizes staying! So tactical picks a cell >50px away from me. That's within the zone? At zr=55, safeR=43, candidates on circle 43; cells within 50px of me may be penalized; it will move. Good — the bot keeps moving. That's consistent with logs (speed 105 constantly). So it's not stopping.

Hmm, so why so many hits in round 4? Maybe because it's moving in circles (turn=±1 constantly changes; the candidate radii samplings lead to orbiting). Enemies with predictive aim could hit a circular mover. But bots likely use simple lead. Hit rate of neon 24%, astra 20%, helium 24%. Our bot 13%. The deaths are against these strong bots.

The bot's own profile: avg speed 88, moving 84% of max. Its movement is tactical: chooses positions with LOS to exactly one enemy (+2.0), distance>260 bonus, cover <3/8 open directions. In final circle, no cover and all close → tactical scores negative; candidate selection just picks least bad. Evade overrides when bullets close.

What about **not aiming/moving toward enemies that are already aiming at us**? Fine.

Let me focus on deliverable: notes, review, speech, updated code. I should be honest: the previous model's expectation in notes was to test 0.025 sim vs engine; the evidence this round: deaths at 4 different maps in the final brawl; no wins; stickiness/aim issue visible in logs (aim flipping, near-zero fire at point blank in round 3 while adjacent enemy). Actually wait, at round 3 tick 3540 it fired; but the point-blank helium at 56px was moving 47px/s; the bot aimed at 2.49 (elsewhere). That's target selection: helium at 56px would have value 38-3.4+?+7(dist<140)=41.6, p high (0.6). Another target perhaps lower hp with bigger bonus. Hmm, at 3540, the aim 2.49 vs helium angle 0.965: difference 1.5 rad. So aiming at someone behind? If a low-hp enemy at ~100px with hp≤14 gets +24 + maybe threat etc. Possible. Then at 3562 died to helium. With 2 hp, any shot kills; the bot at tick 3540 fired, cooldown 0.82s → next fire at ~3590, but died 3562. So it couldn't fire twice in time. It had 2 hp for ~52 ticks (0.87s) and didn't/couldn't kill. Whatever.

Let me also check **brics/shield pickup** choice: shield value 30; heal value up to 40 (+18 if low); rapid 32. Rapid boosts offense significantly under fire discipline: with cooldown 0.41s for 8s, could fire ~19 shots if p good. Keep 32.

Maybe make the bot prioritize **shield** when available because it blocks a full hit (and with ricochet, hits do 19-29; shield blocks one hit regardless of damage — it says "shield 抵挡一发且不叠加"). So shield is worth up to 28.7 late. Value 30 ok maybe → 34 for ricochet mode when bounceBonus > 0. Small tweak.

Now let me also consider **the recoil field** and "hit" etc. ignore.

Let me reconsider one potential issue in the previous code that could explain poor accuracy: the fire tolerance `Math.atan2(15, Math.max(70, dist))` uses the current distance, but the aim angle includes lead; the engine's turret angle may lag; the check uses actual turretAngle; ok.

Wait, there's something important: **the engine's turretAngle in state may be the turret's facing, and our command aimAngle may be applied instantly**? If aimAngle is applied instantly to the turret, then `Math.abs(aimAngle - turretA)` computed *before* the command takes effect compares the new aim with the old turret angle, so on frames where the aim changes (target moving), the tolerance check fails; but targets move smoothly so aim changes slowly; once aligned, stays aligned. Fine either way.

Another thing to verify: `interceptTime` when target moving directly toward/away: quadratic handles; if a<0 (target speed < bullet) there's a positive root; mn positive; good. If target faster... not. If target stationary: a=-bulletSpd², b=0, c=dist² → t = sqrt(c/spd²)=dist/spd. Good.

Now, let me also double check the **bulletClear step**: `segClear(x1,y1,x2,y2,rad,skipEnd)` uses step = 6 when rad>0; checks circleBlocked along path including endpoint. For bullets, radius 3 but obstacles tiles; using circle radius 3 for bullet clearance. Actually bullets have radius 3; using bulletR=3 good.

Now, about the **lead damping and bulletClear**: tx, ty could be slightly off target; clearance check to damped point fine.

Let me now also think whether to add **multi-bounce shot via mirror for 2 bounces**. Given time, maybe I can implement a reasonably efficient 2-bounce search using the existing face list combined with reflection... Hmm. Let me think if it's worth risk. The mode is ricochet; map #4 "折射密室" may have many steel walls; bank shots may be common. The extra 1 bounce gives 23.8 vs 18.9 (26% more). But path longer → lower p. Probably not huge. And risk of bugs (shooting a wall or mis-aiming) is moderate but not catastrophic (wasted cooldown). Complexity: we can implement "double bounce" by trying pairs of faces where the first is visible from me and the second visible from target... Mirrored image method:

Given target predicted position T (with lead), reflect T across face F2 (the second bounce wall) to get T2; then reflect T2 across F1 to get T1; the straight line from S to T1 crosses F1 at P1 and then the line from P1 (reflect back) to T2 crosses F2 at P2; the bullet goes S→P1→P2→T. We need P1 within F1 segment, P2 within F2 segment, and the order/visibility: S→P1 clear; P1→P2 clear; P2→T clear. For axis-aligned walls this works with reflection formulas. Enumerating all pairs (F1,F2) is O(F²). We could restrict F1 to faces "visible" from S (segment clear to face) — precompute each frame? That's expensive too. Alternatively restrict F1 to faces within 300px and F2 within 350px of target: still many.

Alternative: precompute the reflection points for all pairs only once per plan (every 8 frames) and cache? For 2 targets. F ~ 700 in worst map; F visible maybe 30; pairs 30 × 700 = 21k geometry tests; each cheap arithmetic; 21k × 8 per second... 170k/s → fine actually (per plan ~1-2ms). Hmm, but we need to filter F1 visible from S. Compute visibility for all faces: for each face midpoint segClear ~ 30px → 4-10 checks each; 700 × 10 = 7k; every plan (8 ticks) → fine. But the target position and lead change; we'd need the pair geometry recomputed anyway. This is significant engineering and untested code. Given the risk of subtle bugs and that I can't test, I'll skip 2-bounce aiming and note it as a future experiment. The 1-bounce bank with 3-bounce bullets still gives value; and the threat simulation covers enemy bounces.

Wait, actually there's a cheap way to get extra value from 3-bounce bullets without aiming: **direct shots that miss a moving target can bounce off steel behind it and hit others** — free. Our aim won't account, fine.

Now let me reconsider the **endgame role of the fixed center**: The zone center is fixed at (560,360) for all maps. The heal pickup spawns at the center at frame 0 and random respawns every 7s inside the safe zone. Since the zone shrinks, respawns are drawn near center later. Pickups will be contested in the center. Fine.

One more thought: **timeout / full clear**: 4 matches × up to 90s. If many bots survive to timeout, no winner. Our bot surviving is good for placement points. Average 54s survival already; rank 6 avg. If we survive to the end (90s), placement points increase (top ranks). In the round 2 logs, the top bots had survivalTicks 3691-3882 (matches ended at ~3691-3882 ticks, i.e., ~62-65s, because someone won by clearing). So matches ended around 61-65s, right when zone reaches minimum 55 at 61.1s. So the endgame at min radius is decisive; our bot died at 50-59s, just before/during the final collapse. The winner is the last surviving in the tiny circle. So surviving those last ~10-20s is exactly what wins. The bot needs to handle the radius<100 brawl.

At radius ~55, the tank (radius 18) center must be within 55. With 5+ tanks of radius 18 in a 110px circle, they physically overlap? Separation 0.56 allows crowding? The brawl is intense. The bot needs to dodge bullets; with everyone packed, bullets fired at anyone can hit others; shields matter; heals matter.

Wait — when two tanks collide, is there physics pushing? "separation 0.56" constant in constants — probably a soft separation factor. So tanks can overlap partially.

Hmm, maybe in the final circle the best strategy is to be **aggressive**? You can't hide; whoever kills others wins. Our hit rate 13% hurts. So fire control improvements are key.

Let me reconsider the fire p threshold: in final circle, distances ~30-120px. t ~0.1-0.35s. lat maybe 50-105. p model: t=0.2, lat=90: spread=16.2+2.2+5=23.4 → p=0.47. t=0.35, lat=90: 28+6.7+5=39.7 → p=0.35. So fires often. Good.

But wait: when an enemy is *very* close (<40px), a slight angular error matters more; tolerance atan2(15,70)=0.21 rad → lateral 8px at 40px? Actually tolerance = max(0.022, min(0.08, atan2(15, max(70,dist)))) → at dist 40: atan2(15,70)=0.211 → clamped 0.08 rad → 3.2px. Fine, tolerance clamped to 0.08 rad.

Aim error sources: turret lag and target lead. Fine.

Now, **one subtle issue with using `me.turretAngle` for alignment**: state.self.turretAngle might be undefined? It's in the fields list. Good.

Let me also keep `say` optional. The controller can set `say` in return; maybe not needed. The review's "赛后发言" is text. I could set say at first tick? The engine fields include `say` on self and speechTime. The previous bot returned no say. I'll keep no say in controller (or maybe a short one?). Not needed.

Now let me write the final code fully, carefully checking all variables exist and there are no typos.

I'm going to rewrite the entire think function with modifications. Let me write it and mentally test.

```javascript
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const bounceBonus = rules.ricochetDamageBonus !== undefined
    ? rules.ricochetDamageBonus
    : ((state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0);
  const baseDamage = rules.damage || 14;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(46, Math.max(9, zr * 0.22));
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;
```

Grid parse same.

Memory reset: let me write a helper:

```javascript
  const scenario = state.scenario || {};
  const mapIndex = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);

  function resetTransient() {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.aimTargetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.unstickHeading = undefined;
    memory.unstickReverse = false;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
  }

  let needReset = false;
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) needReset = true;
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) needReset = true;
  if (tick === 0 && memory.mapIndex === undefined) needReset = true;
  if (needReset) resetTransient();
  memory.mapIndex = mapIndex;
  memory.rulesVersion = rulesVersion;
```

Wait, if tick===0 but memory.mapIndex defined from previous match (memory persists), the first check handles map change only if map changes; if same map played twice? Not in this schedule (all maps distinct: 4,0,1,3). But memory "每局重置" anyway. To be safe: if tick === 0 always reset transient? But if memory persists and tick resets to 0 each match, resetting at tick 0 is correct. Let me just do `if (tick === 0) needReset = true;`. That handles all.

Then terrainSpeedAt, pointBlocked, circleBlocked, segClear, fastLos, bulletClear, nearestWalkableCell, zonePenalty same.

SIM constants and traceBullet:

```javascript
  const SIM_DT = 0.0225;
  const SIM_N = 40;

  function traceBullet(b) { ... same with SIM_N ... }
```

Make sure traceBullet uses maxBounces fallback; bouncesLeft computed as before.

Threats:

```javascript
  const threats = [];
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 90;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (me.team !== undefined && b.team !== undefined && b.team === me.team && !rules.friendlyFire) continue;
    const vx = b.vx || 0, vy = b.vy || 0;
    if (vx * vx + vy * vy < 400) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > threatRange) continue;
    const tr = traceBullet(b);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    if (min2 < 160 * 160) {
      tr.dmg = (b.damage !== undefined && b.damage > 0) ? b.damage : baseDamage;
      threats.push(tr);
    }
  }
```

Danger grid same as before (uses SIM_N etc.). In addDanger loop `1.25 * (1 - k / (SIM_N + 2))`. fine.

pickupValue same; maybe boost shield 34 when bounceBonus>0:

```javascript
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : (bounceBonus > 0 ? 34 : 30);
```

TacticalScore same.

buildFaces same.

smoothPath same.

findPath same.

bouncePoint same.

findBankShot same; return also t. Need to double check the code uses memory.faces; findBankShot defined before use; closure over memory. In the original, findBankShot references `memory.faces`. We'll keep setting memory.faces in plan and if absent. Fine.

findBrickAttack same.

interceptTime same.

plan() same.

Post-plan nav logic same (pathIdx, navDesired, navDist, pickup stop logic). Keep.

Unstick logic same.

simTank/evalTrajectory/evade updated as discussed.

Then aim/fire new logic.

Let me write the fire section fully and carefully:

```javascript
  if (!memory.faces) memory.faces = buildFaces();
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;

  const bankDmg = baseDamage * (1 + bounceBonus);
  const directOpts = [];
  const bankCands = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.26;

    let value = 38 - dist * 0.06 + Math.max(0, emax - ehp) * 0.24;
    if (ehp <= 14) value += 24;
    else if (ehp <= 28) value += 12;
    else if (ehp <= 42) value += 5;
    if (eShield > 0) value -= 5;
    if (e.rapid) value += 3;
    if (threat) value += 11;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 140) value += 7;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 14;

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 1.0;
    if (t > 0.75) kLead = 0.70;
    else if (t > 0.35) kLead = 0.86;
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spread = lat * t * 0.9 + 55 * t * t + 5;
    const p = _clamp(21 / (21 + spread), 0.03, 0.93);

    const clear = (t > 0.02 && t < 1.45 && dist < 468) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 8 * p + 4;
      directOpts.push({
        kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x),
        p: p, t: t, dist: dist, score: score, kill: kill, value: value, threat: threat
      });
    }
    if (!clear || (p < 0.16 && dist > 150)) {
      bankCands.push({
        e: e, value: value, ehp: ehp, eShield: eShield, dist: dist, lat: lat
      });
    }
  }
```

Hmm, one issue: value might be high but the enemy has no LOS and no bank; drop.

Bank candidates sort and compute.

```javascript
  bankCands.sort(function (a, b) { return b.value - a.value; });
  const bankOpts = [];
  const bn = Math.min(2, bankCands.length);
  for (let i = 0; i < bn; i++) {
    const bc = bankCands[i];
    const b = findBankShot(bc.e);
    if (!b) continue;
    const t = b.t;
    if (!(t > 0.05) || t > 1.3) continue;
    const spread = bc.lat * t * 0.9 + 70 * t * t + 12;
    const p = _clamp(21 / (21 + spread), 0.03, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 8 * p + 4;
    bankOpts.push({
      kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist,
      score: score, kill: kill, value: bc.value, threat: false, d1: b.d1
    });
  }
```

Wait: bankCands includes enemies that also have a direct option with p < 0.16; their value already includes stickiness etc. Fine.

Select:

```javascript
  let best = null;
  for (let i = 0; i < directOpts.length; i++) {
    const o = directOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  for (let i = 0; i < bankOpts.length; i++) {
    const o = bankOpts[i];
    if (!best || o.score > best.score) best = o;
  }

  if (best) {
    aimAngle = best.angle;
    memory.aimTargetId = best.e.id;
    let pMin = 0.29;
    if (best.kind === 'bank') pMin = best.kill ? 0.16 : 0.25;
    else if (best.kill) pMin = 0.15;
    else if (best.threat && best.dist < 190) pMin = 0.20;
    let tol;
    if (best.kind === 'bank') {
      tol = Math.max(0.02, Math.min(0.055, Math.atan2(7, Math.max(60, best.d1))));
    } else {
      tol = Math.max(0.022, Math.min(0.08, Math.atan2(15, Math.max(70, best.dist))));
    }
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) {
      fire = true;
    }
  } else {
    memory.aimTargetId = null;
    // fallback: break bricks when nothing else is possible
    let brickOpt = null;
    const cands = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d > 420) continue;
      cands.push({ e: e, d: d, hp: e.hp !== undefined ? e.hp : maxHp });
    }
    cands.sort(function (a, b) { return (a.hp - b.hp) || (a.d - b.d); });
    const cn = Math.min(2, cands.length);
    for (let i = 0; i < cn; i++) {
      const br = findBrickAttack(cands[i].e);
      if (br && (!brickOpt || br.dist < brickOpt.dist)) brickOpt = br;
    }
    if (brickOpt) {
      aimAngle = brickOpt.angle;
      const tol = Math.max(0.045, Math.min(0.11, Math.atan2(14, Math.max(50, brickOpt.dist))));
      if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
      memory.targetId = brickOpt.targetId;
      memory.aimTargetId = brickOpt.targetId;
    }
  }
```

Hmm: there's an ordering issue — `interceptTime` function defined before use? In JS function declarations hoist within think; they are declared as `function interceptTime(...)` so hoisted. findBankShot uses memory.faces; buildFaces called earlier? We call `if (!memory.faces) memory.faces = buildFaces();` just before fire section; but plan() sets memory.faces = buildFaces(). At tick 0 plan runs. Fine. If plan returns early? No. Good.

But careful: in the fire section, `memory.aimTargetId` might be set to brick target id; then next frame stickiness bonus for that enemy; okay. But if no option, we clear aimTargetId at top of else; then possibly set to brick target. Fine.

Also when `best` exists but not firing due to p, we still aim at it; fire false. Good.

Now: `memory.targetId` is no longer used except maybe in nothing; remove or keep harmless. I'll drop targetId entirely and use aimTargetId. But in resetTransient we set memory.targetId null; okay harmless.

Now let me double check the directions of value/threat check: `toMe = atan2(me.y - e.y, me.x - e.x)` is angle from enemy to me; enemy turret angle etA; if aligned → aiming at me. Good.

Another subtlety: enemy's `turretAngle` from state is current; enemy may be rotating toward us. Our detection uses current; fine.

Now the evade: I should also include **enemy proximity collision avoidance**? no.

Let me reconsider the base trajectory for evade when `unstickActive`: originally stand. If unstick active and threats... rare. Keep.

In the control section (before evade), the order in the original: compute nav move/turn from path; then unstick; then set move/turn; then compute simTank & evade and override. Note the evade override after unstick. Keep same structure.

Wait, actually the original has:

1. plan (if needed)
2. nav desired
3. unstick detection (sets memory.unstickUntil etc.)
4. `let move=0, turn=0; if (unstickActive) {...} else if (navDist < 2) {...} else {...}`
5. simTank/eval/evade; override move/turn
6. store prevX/prevY/lastMove/lastTurn
7. aim/fire
8. return

Keep.

One thing: in step 4, `const ad = Math.abs(nd); const mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);` matches sim nav mag. Good.

Now, let me reconsider **blocking bullets in `traceBullet` when bullet is inside a wall** (could happen at spawn? no). fine.

Now, about the **danger grid** for pathing: `addDanger` for bullets weights 1.25*(1 - k/(SIM_N+2)); not damage-weighted. Could weight by dmg/14. Minor; skip or add: `const w = (tr.dmg || baseDamage) / baseDamage * 1.25 * ...`. I'll add to make heavy ricochets avoided more. Actually `threats` now has dmg. In the danger loop:

```javascript
  for (let ti = 0; ti < threats.length; ti++) {
    const tr = threats[ti];
    const w0 = (tr.dmg || baseDamage) / baseDamage;
    for (let k = 1; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], w0 * 1.25 * (1 - k / (SIM_N + 2)));
    }
  }
```

Fine.

Also enemy turret line danger: keep.

Now let's think about **path planning with the shrinking zone**: candidate cells restricted to within safeR + tile*0.55 (i.e., near safeR). At zr=55, safeR=42.9; +22 = 64.9; then `if (dCz > zr - 8) return;` → 47. So candidates within 47. Good. Goals at radii 0.40*43=17.2, 0.70*43=30, 0.94*43=40.4. OK.

The `addCand` for radius uses `addCand(zx + cos*rad, zy + sin*rad)` → then it maps to cell centers (tile 40): cell centers are at 20+40k. Center (560,360) is at cell boundary (560/40=14 exactly). Cell centers near center: (540,340),(540,360)? Wait cell centers: (c+0.5)*40 → 540 or 580; y: 340 or 380. So the candidate grid is 40px cells! In a 55-radius zone, candidate cells within 47 of center: 540,340 (dist 28.3), 580,340 (28.3), 540,380, 580,380; also 540,360? cell center y=360 is at (r+0.5)*40=360 → r=8.5 not integer; so centers are 340/380 for rows 8,9 and 540/580 for cols 13,14. Wait (c+0.5)*40: c=13 → 540; c=14 → 580. Center (560,360) lies on the corner of the four cells. So tactical candidate cells are 4 cells around center, dist 28.3. radial candidates at 17-40 map into those four cells. So the bot's tactical positions in the tiny zone are just those 4 cell centers. The `addCand` dedupes via seen. The candidate map resolution 40px is coarse in a 55px-radius final circle, but the navigation path goes to cell centers. The bot will still move between those 4 cells which are 40px apart; with turn, it keeps moving. That's okay, and evade handles micro movement.

Hmm, wait, but the fine-grained evade candidates use continuous sim, not grid. Good.

The zone center at (560,360) symmetric; the four cell centers around center. Fine.

What about moving beyond a cell center? The bot reaches the goal cell center and stops (navDist<2) → but tactical scoring penalty for near self chooses another cell (within 47). So it oscillates among the 4 cells. That's continuous movement.

In the final circle, maybe better to not head to cell center but use arbitrary points. The evade handles when bullets threaten; when none threaten, sitting at a cell center is fine.

OK. Let me also double check `nearestWalkableCell` and `findPath` for cells outside the zone—the bot's own position may be in a cell that is blocked? no.

Now let me write the final code in a code block. Also the review and notes.

Let me draft the sections:

## 复盘与思考

Round 2 ffa review: rank 6, 24.08 pts, 0 wins, 1 kill, 4 deaths. Data: 236 shots, 31 hits (13.14%), damage 408, taken 440, avg survival 54.35s, zone damage 6.77, stuck 0.57%, blocked shots 1.69%. Compared with round 1: survival 8.97→54.35s, rank 9→6; but hit rate 28.9→13.14%, kills 2→1.

Key finding: the first version achieved survival mainly by evading and pathing (survival 6x), but deaths all occurred at ~50-59s near the center (ticks 3007/3045/3562/3431), i.e., exactly when the zone approaches min radius (55 at 61.1s). All 4 deaths were multi-bullet crossfires at 0-1 bounces; in round 1 death, HP 42→28 then two simultaneous hits; round 4, 86→0 in 6 hits/2.4s. So survival up to late game is fine; the final-circle brawl is the loss point. Meanwhile hit rate halved because the bot fired nearly every cooldown (59 shots/match ≈ 90% of the 66/54s max) at 188px average, and the logs show aim jumping between targets. In round 3, at tick 3540 it was aiming 1.5 rad away from the 56px-close helium; it fired once, and died 22 ticks later to helium. So: shots are too many and too eager, and turret/target selection isn't stable.

Next round changes: ricochet: bounces 3, 35% bonus per bounce (14/18.9/23.8/28.7), zone 10px/s from frame 1, fixed center (560,360), maps #4 new then #0/#1/#3. So:

1. Fire control: probabilistic shot quality p based on lead time and target lateral velocity, slightly damped lead (k=0.86 for 0.35–0.75s, 0.70 beyond) to hedge direction changes; only fire when p ≥ 0.29 (kill 0.15, threatened close 0.20); target stickiness +14 value so the turret stops flapping. Expect fewer shots, higher hit rate; verify hitRate, shotsFired, damageDealt, kills.
2. Ricochet: evaluate 1-bounce steel bank shots (18.9 dmg) for enemies with no LOS or poor direct p; scoring values them with 1.35× damage; threat sim extended to 0.90s, damage-weighted margins (2+ bounce bullets need 54px clearance). 2/3-bounce aiming left as future experiment (mention as 猜想/待验证).
3. Final circle: larger evade margins (46, heavy 54) and longer horizon 0.90s (40×0.0225); zone target margin shrinks from 0.36 to 0.22 of radius (9-46 clamp) so safeR at zr=55 is ~43 rather than 35 → more dodge room; shield pickup worth 34 when bounce bonus active.
4. Keep pathing/unstick/pickup; no changes to bricks.

Verification metrics next round: avgSurvivalSec (want ↑ or ≥54), deaths after 61s vs before (want final-circle deaths ↓), damageTaken per match (↓), hitRate (target ≥20%), shotsFired (expect ↓), damageDealt (want ↑), ricochet hits/damage (want share ↑), zoneDamageTaken small, kills ≥1 per match target, rank. Specifically if hit rate rises but damage falls, threshold too strict; if deaths still at 50-59s, final-circle evade/positioning needs next iteration.

Also honest: previous notes "0.025s sim vs 60Hz error" remains unverified; no direct evidence it failed; the death logs show evade ran but multi-angle crossfire couldn't be escaped. "没把握的留作猜想": whether lead damping helps; whether bank shots actually land. Note these as hypotheses to verify.

The "复盘挑一件真影响输赢的事" — pick one thing that really matters: for this round, the decisive thing: 4 deaths all in the final circle multi-party crossfire; consistent survival until there. Also hit rate. I'll frame it around 实战数据: 236发31中; 4死全在3007/3045/3562/3431; hp traces. "打了几发才命中" → 每 7.6 发才 1 中 (236/31). Yes, say "打 7.6 发才中 1 发". "多少血丢在圈外" → zoneDamageTaken 6.77 out of 440 total damage taken (1.5%), i.e., almost none outside; so the circle isn't the bleeding; deaths are. Also "拿战报里的数说话".

"上回猜错就认，没把握的留作猜想" — prior notes predicted low-exposure positioning would reduce deaths and bounce share rises; actual: deaths still 4, bounce share? ricochetHits 5/31 hits = 16%, damage 70/408 = 17%. So the "低暴露站位是否降低击杀" — can't tell; we got 1 kill. I should admit: the previous "先活" paid off (survival 54.35 vs 8.97), but the prediction that survival alone would bring wins was wrong — 4 deaths all in the last circle; and hit rate dropped, which previous notes didn't foresee. Keep uncertainty as conjecture.

## 战术笔记

Full notes: updated baseline (round 2), observed, changes, thresholds, map order, what to verify, open questions.

Include:
- Baseline round 2 ffa data: 4 matches, rank 6, 24.08 pts, 0 wins, 1 kill, 4 deaths, avg survival 54.35s, shots 236, hits 31 (13.14%), damage 408, taken 440, zone damage 6.77, stuck 0.57%, blocked shots 1.69%, pickups heal 1/rapid 2/shield 3, ricochet hits 5 (70 dmg), timeouts 0, errors 0, avgMs 1.31 max 6.08.
- Deaths: t=3007/3045/3562/3431 (~50.1/50.8/59.4/57.2s), all near center (within 50-60px), all to direct/bounced bullets from 2-4 enemies; hp traces (42→28→0; 9.23→0; 30→16→2→0; 86→72→58→30→16→2→0). So final circle is the bottleneck; did not die early, did not die to zone.
- Round 3 setup: ricochet, bounces 3, bonus 0.35 (14/18.9/23.8/28.7), zone 10px/s from f0, min 55 at ~61.1s, 90s cap; maps #4 (new, inspect grid first), #0, #1, #3; center fixed (560,360).
- New controller behaviors:
  - aim: p = 21/(21 + 0.9*lat*t + 55*t² + 5) clamp .03-.93; lead factor 1 / 0.86 / 0.70 by t; fire if ready(cd<=0.06) & p≥0.29 (kill .15, threatened<190 .20); tolerance direct atan2(15,max(70,d)) clamp .022-.08; bank atan2(7,max(60,d1)) clamp .02-.055.
  - target value: 38 - 0.06d + 0.24*missingHp; +24/12/5 at hp≤14/28/42; -5 shield; +11 aiming at me (+5 if cd≤0.12); +7 d<140; +14 sticky same target.
  - bank: single steel/border bounce, 2 candidates (highest value among no-LOS or p<0.16 & d>150), damage 1.35×, p with +70t²+12 spread; bank threshold p≥0.25 (kill .16).
  - threat: trace 0.90s (40×0.0225), detect within 160px, margin 46, heavy (>19 dmg) margin 54, zone exit penalty 5×excess+14, trigger clear<46, take if score +3.5 / clear<30 & +1.
  - safe margin = clamp(9, 0.22*zr, 46) → safeR 43 at zr=55.
  - shield pickup 34 when bonus active; heal unchanged; rapid 32/10.
  - brick fallback retained when no direct/bank option (top 2 low hp / near enemies).
- Unverified/pending: lead damping worth?; bank shots landing?; 2-3 bounce aiming not implemented; 0.025 vs 0.0225 sim accuracy; recoil/wall-slide mismatch; whether gating p≥0.29 starves damage (compare shots/hits next); whether shield 34 over-prioritizes vs heal.
- Metrics to compare next round: hitRate, shotsFired, damageDealt, kills, avgSurvivalSec, deaths tick distribution (goal: survive past 61s more), damageTaken, pickups counts, ricochet hits/damage share, zoneDamageTaken, avgMs/maxMs (bank search cost), stuckRatio/blockedShotRatio.

## 赛后发言

Something like "上把活到 54 秒，四回都倒在决赛圈。这轮打 7.6 发才中 1 发，先把准星稳住、借钢墙收账。" That's >24 but okay for 赛后发言. Prior texts were ~40. Let me make two lines maybe. "四回都倒在决赛圈，问题不在圈，在枪；这轮三连反弹，先算准再开火。" That's concise. Maybe also mention specific rival: gemini-neon killed me twice; could say "neon 两枪记着，这轮墙后见。" But the instructions say "谁在墙后阴了你，下把想找他算账就点名". neon killed twice (round 1 & 4), both direct-ish. Could include. Keep short: "活到 54 秒，四回都倒在决赛圈；打 7.6 发才中 1 发，这轮先稳住准星，neon 的两枪记着。" Hmm, 24字 limit applies to radio; the lounge speech presumably can be longer. I'll write ~30 chars in two short clauses. Fine.

Now write the final code carefully. I must double-check the entire code compiles logically. Let me write it out in full.

Also, one more check: in the plan() and elsewhere references to `safeR`, `pickupValue`, `tacticalScore`, etc. Ensure all defined.

Potential issue: `for (let ...)` and `const` inside `if` blocks fine in modern JS.

Let me write the code now in full, then mentally review each part.

```javascript
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const bounceBonus = rules.ricochetDamageBonus !== undefined
    ? rules.ricochetDamageBonus
    : ((state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0);
  const baseDamage = rules.damage || 14;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(46, Math.max(9, zr * 0.22));
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const moveCost = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    const drow = dur && dur[r] ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      tileType[idx] = t;
      let blk = 0;
      if (t === T_STEEL) blk = 1;
      else if (t === T_BRICK) {
        const dv = drow && drow[c] !== undefined ? drow[c] : 1;
        if (dv > 0) blk = 1;
      }
      blocked[idx] = blk;
      if (blk) moveCost[idx] = 99;
      else if (t === T_MUD) moveCost[idx] = 1 / mudScale;
      else if (t === T_BOOST) moveCost[idx] = 1 / boostScale;
      else moveCost[idx] = 1;
    }
  }

  const scenario = state.scenario || {};
  const mapIndex = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);

  function resetTransient() {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.aimTargetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.unstickHeading = undefined;
    memory.unstickReverse = false;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.lastTurn = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
  }

  if (tick === 0) resetTransient();
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) resetTransient();
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) resetTransient();
  memory.mapIndex = mapIndex;
  memory.rulesVersion = rulesVersion;
```

Hmm, careful: calling resetTransient at tick 0 sets memory.rulesVersion undefined; then memory.mapIndex undefined check false; then set. Fine. But if memory persists between matches and tick restarts at 0, reset works. If tick===0 every match, fine.

Wait, there's a subtlety: `if (tick === 0) resetTransient();` then later `memory.rulesVersion !== undefined` would be undefined, fine.

Continue color functions. One more: the block grid caches durability; state updates each frame, fine.

Evade sim uses terrainSpeedAt defined using these arrays.

Let me include `zonePenalty` as before.

Now write the rest identical to the original where unchanged.

I need to be careful with `findBankShot` referencing `evx/evy` of enemy — unchanged.

Also remove `attack` etc.

Let me write the final code slowly and completely (will be long ~600 lines). Ensure no missing braces.

One more consideration: the original code computed `threats` before `danger` and `pickupValue` etc. Keep order.

In the evade section, the candidate "stand" base when navDist<2 or unstickActive: if standing and threats exist and baseEv.clear<46 → candidates evaluate full speed moves; with take conditions. When standing still and a bullet is coming, base clear < 46 → likely candidate better → evade. Good.

One concern: when navDist<2 (at goal) and no threats, no evade. fine.

Another: in the original code, when `unstickActive`, the unstick movement is applied, then evade can override. That's fine; but the unstick target heading uses `memory.unstickHeading`; after 48 ticks expires; if evade overrode, stuck detection still accumulates? memory.lastMove = move after evade, and moved compare next frame; if stuck, stuckFrames increases. fine.

Let me also double check `evalTrajectory` uses `threats.length`; threats may include bullets far; all simulated 0.9s.

Now let me think about the **initial frame** (tick 0): memory resets; plan runs; pickups at (560,360) heal, (220,360) shield, (900,360) rapid. Our spawn position unknown (from map). Bot will evaluate pickups: heal value maybe 0 if full HP (missing 0 → returns 0); shield value 34-30; rapid 32. Nearest maybe shield/rapid. It will go. Fine.

Now write the notes/review text in Chinese. Also mention "不要调用工具" — we aren't.

Let me also double check the review requirement: "先写「## 复盘与思考」，说清这版要改什么、为什么、下场怎么验证。需要更新私有备忘时写「## 战术笔记」全文。再写「## 赛后发言」，一两句就好，也可留空。最后用完整的 ```javascript 代码块交付独立控制器，不要补丁或外部依赖。"

So structure:
## 复盘与思考
...
## 战术笔记
...
## 赛后发言
...
```javascript
...
```

Let me finalize numbers for the review:
- 236 发 31 中 = 7.6 发/中; hit rate 13.14%.
- damage 408 / taken 440; zone 6.77 (1.5% of taken).
- 4 deaths at 3007, 3045, 3562, 3431 ticks = 50.1s, 50.8s, 59.4s, 57.2s.
- avg survival 54.35s vs round 1 8.97s.
- pickups heal 1, rapid 2, shield 3.
- ricochet hits 5, 70 damage (17% of 408).
- stuck 0.57%, blocked shots 1.69%, timeouts 0, errors 0.

Death HP traces:
- #1 (十字要塞, tick 3007, neon): 42→28 (2910)→28...→0 (3007, two bullets same tick from neon+helium? incoming at 3000 neon 14, helium 14; yes 28→0).
- #2 (砖墙迷宫, 3045, hy-4-flash): 9.23 from 2895 on; at 3045 hit.
- #3 (空旷狙击场, 3562, helium): 30→16 (3480)→2 (3510)→0 (3562).
- #4 (四象限据点, 3431, neon): 86→72 (3330)→58 (3345)→30 (3375? 58→30 means two hits=28 at some point)→16 (3390)→2 (3420)→0 (3431).
Check #4: at 3345 hp 58; at 3375 hp 30 (28 dmg = two hits between); 3390 hp16; 3420 hp2; 3431 hp0. Yes 6 hits in 146 ticks (2.43s).

Review analysis:
- The previous notes set out to verify whether low-exposure positioning reduces kills etc. Outcome: survival ↑45s, rank ↑3, but damage per match ~102 and hit rate halved; kills 2→1; 0 wins. So "先活" worked for placement but not for winning; the deaths just moved to the final circle.
- Decisive: the final circle at 50-59s, fixed center, multiple angles; the bot kept firing at nearly max rate (59 shots/match ~ 90% of cooldown capacity over 54s) and only 13% hit. Target switching visible in logs (e.g., 第3局 t=3540 炮口瞄 2.49 rad while 56px 的 helium 在 0.965 rad; 只开一炮, 22 帧后倒下). This supports the changes.

Actually let me double check the round-3 tick 3540 aim: command.aimAngle = 2.4947; nearest helium distance 56.13 angle 0.965. The aim difference is 1.53 rad ⇒ 85px lateral at 56px; definitely not aiming at helium. Could be aiming at astra: at tick 3562 nearest astra distance 92.34 angle 1.797 (not 2.49). Hmm at 3540 astra's position unknown. Or aiming at a bank/brick? The previous code only bank when no direct target; if any direct target exists it aims at bestDirect. So aiming at some other enemy with higher score. The point stands: closest threat wasn't the target; it fired once at 3540 (cooldown ready) and died 22 ticks later. I'll phrase carefully: "第3局 3540 帧炮口对着 2.49 rad，56 像素外的 helium 在 0.965 rad；这一发没换掉它，22 帧后自己倒下" — factual from the snapshot.

Also mention the "aim dithering" evidence: aimAngle in death snapshots jumps (第1局 2985→3000 稳定在 1.44-1.46，其他时刻在 -2.6/-2.0 间跳). Eh, maybe not overclaim; say target stickiness added because snapshots show switching targets. It's a reasonable inference.

Changes summary with rationale:

1. 枪法/开火纪律:
   - lead damping k 1/0.86/0.70 by t; p model; thresholds; stickiness +14.
   - why: 7.6 shots/hit means many low-p shots; turret switching.
   - verify: shotsFired ↓, hitRate ↑ (target ≥20%), damageDealt ↑; if damage ↓, pMin too tight (adjust).
2. 折射利用:
   - 1-bounce bank for no-LOS or low-p targets, 1.35× damage, scoring; threat sim horizon 0.9s and damage-weighted margin 46/54 for heavy bullets.
   - why: next round bounces 3 & +35%/bounce; previous ricochet hits 5/31 = 16%, 70 dmg; more bounce potential; also incoming 2-3 bounce bullets need earlier/heavier avoidance.
   - verify: ricochetHits/ricochetDamage up; hits from bank; also deaths to bounced bullets.
   - note: 2-3 bounce aiming not yet implemented (kept as conjecture/future), because 2-bounce shots have lower p & only +26% damage over 1-bounce; risk.
3. 决赛圈生存:
   - evade horizon 0.9s (40×0.0225), margin 46/54, trigger <46, thresholds; safeR margin 0.22*zr clamp 9-46 (at 55 → 43); shield value 34.
   - why: 4 deaths all in the final 50-59s; zone damage only 6.77 total → not zone death; crossfire. Give more room in the small circle for dodging, prioritize heavy bullets.
   - verify: tick of death (goal >61s or more survivals past zone min), damageTaken, avgSurvivalSec, deaths after min radius.

Keep code's unchanged parts: path planning A* every 8 ticks, unstick, pickups, mud/boost handling.

Now, is there any risk that `pMin = 0.29` makes the bot not shoot at all in early game? Early on enemies are 300-500px away; p low → doesn't shoot; that's intended. In final circle distances <150; p: t at 150px = 0.417s; lat 90: spread 0.9*90*0.417=33.8 + 55*0.174=9.6 +5 = 48.4 → p=0.30. Just above threshold. If lat 120 → 45+9.6+5=59.6 → p=0.26 → not fired unless kill/threat. Hmm, that might be too strict in the final circle where everyone's moving laterally at 105. Let me reconsider: The target moving laterally at 105 px/s; at t=0.42 the bullet arrives where predicted; actual error sources: target's turn/reversal. My spread formula has lat*t*0.9 = 40px, meaning prediction error proportional to lateral movement, which is weird: if the target moves straight, prediction error is zero (we lead perfectly, aim damping leaves 0.14*lat*t = 6px). The uncertainty comes from *changes* in velocity, not from lateral speed itself. Including lat*t punishes fast targets even though we lead them. But fast lateral targets are harder because any prediction error from delay/turning matters. With k=0.86 at t=0.42, residual = 0.14*lat*t = 5.3px, fine. Turning uncertainty over t: 0.5*a*t². If the enemy changes heading during t, deviation. So maybe spread should be `0.14*lat*t + 70*t*t + 4` for t>0.35? At t=0.42, lat=105: 6.2+12.3+4 = 22.5 → p=0.48. At t=0.3: 4.4+6.3+4=14.7 → p=0.59. At t=0.6: 0.14*105*0.6=8.8+25+4=37.8 → p=0.36. At t=1.0: k=0.70 so residual 0.3*105*1=31.5 + 70 + 4 = 105 → p=0.17. That seems more realistic and less over-conservative. Let me define uncertainty as: aim damping residual (1-k)*lat*t plus maneuvering term c*t² + small constant.

`spread = (1 - kLead) * lat * t + 60 * t * t + 5;` with kLead 1/0.86/0.7.
At t≤0.35: spread = 0 + 60t²+5: t=0.3 → 10.4 → p=0.67. t=0.15 → 6.35 → p=0.77. t=0.35 → 12.35 → p=0.63.
At t=0.5 (k .86): 0.14*lat*0.5=7.35 (lat105) + 15 + 5=27.3 → p=0.43.
At t=0.75: 11+33.8+5=49.8 → p=0.30.
At t=1.0 (k .7): 31.5+60+5=96.5 → p=0.18.
At t=1.3: 0.3*105*1.3=41+101+5=147 → p=0.125.
This seems reasonable: p threshold 0.29 means fire up to t~0.76 (dist ~270) for fast lateral target; stationary target lat=0: t=0.75 → 33.8+5=38.8 → p=0.35; t=1.0 → 65+5=70 → p=0.23; t=0.5 → 20 → p=0.51. Hmm stationary at 360px t=1.0 should be higher p (~0.6) because it's easy. But a stationary enemy will likely move soon (bots always move); 0.23 maybe too low. With lat=0 and moving toward/away, the target's direction changes still uncertain. Fine, 0.23 → won't fire at 360px stationary unless kill/threat. Acceptable.

Let me update the p formula in code to use `(1 - kLead) * lat * t + 60 * t * t + 6`. Hmm at t=0.2: 2.4+6=8.4→p=0.71. Good.

For the bank p: t usually 0.3-0.8; bounce adds reflection-point uncertainty and target motion; use `spread = (1 - kb) * lat * t + 80 * t * t + 14`? Bank path uses full lead iteration, so residual 0; but bounce point precision and longer flight; use `lat * t * 0.15 + 80 * t * t + 12`. At t=0.5, lat 90: 6.75+20+12=38.75 → p=0.35. At t=0.8: 10.8+51.2+12=74 → p=0.22. OK bank threshold 0.25 → fires when t≲0.7. Fine.

Let me also reconsider pMin. With new p model, in close range t<0.35 p is high (~0.6-0.75), so threshold 0.29 means fires at medium too. In final circle p mostly >0.4 → fires. Good. Maybe keep 0.29. For a target at 270px moving laterally: p~0.32 → fires. That's fine.

Also `value` thresholds for hp use baseDamage 14; in ricochet mode enemy hp thresholds for "finish" should be 14 direct; for bank kill check uses bankDmg. Fine.

Let me revise the fire loop code with the new kLead/spread.

Also the "kill" bonus `score += 8 * p + 4` — okay.

One more thing: `directOpts.push` includes `e` object; `best.e.id` used for aimTargetId. IDs exist. Good.

Now let me also double check `interceptTime` with damped lead: t is full-lead flight time; the damped point is not exactly where the target is at t; bullet aiming at damped point will reach that point in about t' slightly different; negligible.

Now the code's `findBankShot` uses `e.vx,e.vy` maybe >170 (boost 152); fine.

Let me think about whether the bank shot gets chosen too often vs direct: bank score = value * p * 1.35 (+kill bonus) vs direct score = value * p_direct. If bank p=0.35 → 0.47*value; direct p=0.43 → 0.43*value → bank wins, aims at bank. Is that good? Bank takes longer and is more fragile. Our p formula tries to account. Hmm, but bank cands are only enemies lacking direct LOS or with p<0.16; so direct targets at p 0.4 won't compete against their own bank. Other near enemies with p 0.6 will have score 0.6*value likely beating bank. So bank only used when direct options are weak. Good.

Wait, the bank selection compares across different enemies: bank on a far low-hp enemy with value 80 and p 0.3 → 80*0.3*1.35 = 32.4; direct on near full-hp enemy value 45 p 0.5 → 22.5 → bank chosen. Is that okay? Hitting the low-hp far enemy for 18.9 could kill; reasonable.

Now, finalize the review text. Also the previous notes mention "基线：ffa 4 局，45 发 13 中..." from round 1. In the new notes, include both rounds summary and focus on round 3.

Let me also note in "复盘与思考" the map order and new map #4: the controller parses grid dynamically; first frames on #4 will plan from grid; if #4 has lots of steel, bank faces built accordingly; verify bank-shot performance there by ricochetHits and blocked shots.

Also "每帧限时16ms": bank search adds cost; watch maxMs (was 6.08). Mention verify avgMs/maxMs.

Now, write the code block. Let me be thorough and write it in the final answer. I should avoid any typos. I'll reproduce with modifications.

Let me assemble the code now mentally and check each function.

The parts:

1. preamble, constants, grid, reset.
2. terrainSpeedAt, pointBlocked, circleBlocked, segClear, fastLos, bulletClear, nearestWalkableCell, zonePenalty.
3. SIM constants, traceBullet.
4. threats loop.
5. danger grid.
6. pickupValue.
7. tacticalScore.
8. buildFaces, smoothPath, findPath, bouncePoint, findBankShot, findBrickAttack, interceptTime.
9. plan.
10. pickup goal validity check, plan trigger.
11. path following navDesired/navDist.
12. pickup stopping logic.
13. moved/unstick.
14. simTank, evalTrajectory, evade.
15. control move/turn (need order: control move/turn computed before evade; in original, control computed then evade overrides; but evade's base uses unstickActive & navDist; fine).
16. store prev.
17. fire logic.
18. return.

Wait, in the original, the control move/turn block comes before simTank definitions; function declarations hoist, so fine.

Let me write the final code text now. I'll include modest comments.

Also check `resetTransient` sets memory.aimTargetId = null; in fire section `memory.aimTargetId !== undefined && memory.aimTargetId === e.id` works with null.

One question: should `memory.aimTargetId` be reset if we haven't aimed for a while? It's set each frame to best.e.id; if no best, we set null. If brick fallback sets it to brick target id; then next frame that enemy gets +14 stickiness even though we were shooting brick; minor. Fine.

Another subtle point: `if (!clear || (p < 0.16 && dist > 150)) bankCands.push(...)` — for an enemy behind a brick wall, findBankShot may find a steel-faced route around; if not, brick fallback handles.

Now, the "brick" fallback: previous code's brick attack is used only when no bank either. In my fire logic, "best" includes bank; only if no best (no direct, no bank) do we consider brick. Fine.

Wait: Actually if direct options exist but all have low p (below pMin), best exists so no brick fallback; we hold fire and track. Good—better than shooting bricks.

Let me also ensure `fire` only true if `best.p >= pMin`; with damped p model, fine.

One more possible bug source: `Math.atan2(ty - me.y, tx - me.x)` when tx=me.x, ty=me.y (dist tiny) — we skip dist<1; okay.

Let's also double check `findBankShot` properties: b.t computed as total/bulletSpd with total ≤ 640 → t ≤ 1.78; we filter t ≤ 1.3 in bank opts. In findBankShot, it rejects tt > 1.28. fine.

Now let me also think: should we use bankDmg for kill check only if bounces allowed? bounceBonus could be 0 in non-ricochet → bankDmg=14 and bank equals direct damage; bank still used; fine.

Also for "bounces" of our bank shot: one bounce always? The bank shot path hits the steel wall once → bounces=1 → damage 14*(1+0.35*1)=18.9. Good.

Now, the review's "猜想" list: lead damping, bank accuracy, p model calibration, 2-bounce future, sim step accuracy, shield value. Good.

Let me now write out everything. I'll aim for clarity and correctness in Chinese text, and full code.

One last check on the death snapshot note: "第1局 3007 帧，42→28→0，最后一帧同时吃到 neon 与 helium 各一发（incoming 3000 帧 neon 14、helium 14）". Actually at tick 3000 incoming list shows neon bullet at (543,308) and helium bullet at (613,381); hp 28 at 3000; hp 0 at 3007. Might be both hit between 3000 and 3007. Fine to say "临死一帧前后同时被两发打中". Or just cite hp trace. Keep it factual: "42→28→0（3007 帧倒下）".

Also "多少血丢在圈外": zoneDamageTaken 6.77 over 4 matches total; total damageTaken 440 → 1.5%. So answer: 几乎没丢在圈外，问题在圈内对枪。Good line.

Also "打了几发才命中": 236发31中 = 每 7.6 发中 1 发. Good.

Let me write the response now. Keep it reasonably concise but complete. Code is long.

Let me finalize the full code text (I'll write carefully).

I'll now compose the final answer.

## 完整回复

## 复盘与思考

第 2 轮（ffa，4 局）我拿到第 6 名、24.08 分、0 胜、1 杀、4 死，均存活 54.35 秒。和上轮相比，存活时间从 8.97 秒提升到 54.35 秒、名次从 9 升到 6，但命中率从 28.89% 降到 13.14%、击杀从 2 变成 1，说明“先活”的思路对了一半。

用战报数据看：4 局共打 236 发、31 中，即每 7.6 发才命中 1 发，伤害 408、承伤 440，其中圈外伤害仅 6.77（占总承伤的 1.5%）。4 次死亡都发生在 3007/3045/3562/3431 帧（约 50.1/50.8/59.4/57.2 秒），位置在中心点附近，血量变化依次为 42→28→0、9.23→0、30→16→2→0、86→72→58→30→16→2→0。它们都不是毒圈造成的，而是在缩圈到半径几十像素时，被 2～4 个方向的交叉火力打死。也就是说，前 50 秒的走位基本够用，输赢关键在最后 10 秒的小圈乱战和开火质量。第 3 局 3540 帧的炮口还在瞄 2.49 rad，而 56 像素外的 helium 在 0.965 rad，只开了一炮，22 帧后自己倒下。上轮笔记里“低暴露站位能否换来击杀”的猜想，目前数据不支持；上轮没有预见到命中率会降低，我承认这一点；0.025 秒模拟与 60Hz 引擎之间的误差仍未证实。

下一轮是 ricochet：反弹 3 次、每跳 +35% 伤害（14 / 18.9 / 23.8 / 28.7），第 1 帧即开始以 10 px/s 缩圈、约 61.1 秒收至 55，中心固定在 (560,360)，顺序是 #4 折射密室（新图，需靠首帧读格）→ #0 → #1 → #3。这版只做三件事：

1. **开火纪律与瞄准稳定**：把“能不能打中”做成概率 p，公式为 `p = 21 / (21 + (1-k)*lat*t + 60t² + 6)`。当 t>0.35s 时把提前量打折到 0.86，t>0.75s 时打到 0.70，以对冲对手每 8 帧重规划；只有 p≥0.29 才开火（残血击杀可放宽到 0.15，近身威胁可到 0.20）。当前目标获得 +14 的粘滞分，避免炮口来回摆动。验证指标：shotsFired 下降、hitRate 升到 20% 以上、damageDealt 不降；若伤害反而下降，就说明阈值设得太高。
2. **借钢墙反弹**：当敌人没有直射线、或直射的 p 低于 0.16 时，尝试用单次钢墙/边界反弹（伤害 18.9，按 1.35 倍计分），以补偿弹道变长带来的 p 损失。同时把威胁模拟延长到 0.9 秒，对 2～3 跳的重弹把避让余量从 46 提高到 54。验证指标：ricochetHits/ricochetDamage 的占比、被反弹打死的情况；2～3 跳瞄准这版不做，因为第二跳只多 26% 伤害却明显拉低 p，留作下一轮实验。
3. **决赛圈生存**：避弹采样改为 40×0.0225 秒、触发阈值 46，让小圈内多留活动余量（安全半径余量由 0.36·r 改为 clamp(9, 0.22r, 46)，r=55 时约 43，原来只有 35）；在有折射加成时，护盾值提到 34。验证指标：死亡帧分布（看能否更多活过 61 秒）、承伤、存活均值。

其余寻路、脱困、拾取逻辑保持不动。

## 战术笔记

- 第 1 轮 ffa：第 9 名、7.7 分、0 胜、2 杀；45 发 13 中（28.89%）；170 伤害 / 400 承伤；均存活 8.97s；卡墙 0.09%。
- 第 2 轮 ffa：第 6 名、24.08 分、0 胜、1 杀、4 死；236 发 31 中（13.14%，约 7.6 发/中）；408 伤害 / 440 承伤；均存活 54.35s；圈伤 6.77；卡墙 0.57%；炮口前 120px 被挡 1.69%；拾取 heal 1 / rapid 2 / shield 3；反弹命中 5 发 70 伤害；超时 0、报错 0；avgMs 1.31、maxMs 6.08。
- 死亡账：3007 帧（十字要塞，neon；42→28→0）、3045 帧（砖墙迷宫，hy-4-flash；9.23→0）、3562 帧（空旷狙击场，helium；30→16→2→0；3540 帧瞄 2.49 rad，56px 外 helium 在 0.965 rad，仅开 1 炮）、3431 帧（四象限据点，neon；2.43 秒内挨 6 发，86→0）。全部在中心附近、均为圈内交叉火力，不是毒圈。
- 下轮环境：ricochet，bounces=3，ricochetDamageBonus=0.35（14/18.9/23.8/28.7）；shrinking 从第 1 帧起 10px/s，约 61.1s 到 55；上限 90s；中心固定 (560,360)；图序 #4（新）→#0→#1→#3；每帧 16ms。
- 本版火控：直射拦截 t=interceptTime；提前量系数 k=1（t≤0.35）/0.86（≤0.75）/0.70；p=21/(21+(1-k)·lat·t+60t²+6) 夹 [0.03,0.93]；冷却 ≤0.06 算 ready；开火门槛 p≥0.29，击杀 0.15，近身受瞄 0.20；对准容差 atan2(15,max(70,d)) 夹 [0.022,0.08]。
- 目标估值：38−0.06d+0.24·已损血；血≤14/28/42 加 24/12/5；带盾 −5；瞄我 +11（冷却≤0.12 再 +5）；d<140 +7；粘滞同目标 +14。
- 反弹：findBankShot 只走单次钢墙/边界；仅对无直射或 p<0.16 且 d>150、估值最高的 2 个候选计算；伤害 1.35 倍；p=21/(21+0.15·lat·t+80t²+12)；门槛 0.25（击杀 0.16）；容差 atan2(7,max(60,d1)) 夹 [0.02,0.055]。无任何可打目标时，才回退到打砖（2 个最近/残血）。
- 威胁与避弹：弹道前推 40×0.0225s（0.9s），160px 内纳入；轻弹余量 46、重弹（>19 伤害）54；避弹候选 16 向 × 正/倒；触发 base clear<46；score 高 3.5 或 clear<30 且好 1 才接管；stickiness +3。圈外出界罚 5×超出+14。
- 走位/道具不变：8 帧重规划 A*，16 角 × 3 半径战术候选，安全线随圈取 clamp；heal 按已损血、rapid 32（剩余>1.5s 跳过）、shield 无盾时 34（有折射加成）/30；维修低于 45% 血额外 +18。
- 待验证/猜想：提前量打折是否真能提命中（还是反而丢直线目标）；p 阈值 0.29 是否卡太死；单次反弹实际命中率与性价比；40×0.0225 模拟与引擎是否仍有偏差（0.025 旧值无直接反证）；本版避弹更保守会不会让小圈 dps 下降；护盾 34 是否挤掉维修；2～3 跳瞄准留待下轮再评估。
- 下轮重点看：hitRate、shotsFired、damageDealt、kills、avgSurvivalSec、死亡帧是否跨过 61.1s、damageTaken、预期避弹/弹道、ricochetHits/ricochetDamage、avgMs/maxMs（反弹搜索开销）、stuckRatio。

## 赛后发言

活到 54 秒，四回都倒在决赛圈；打 7.6 发才中 1 发。这轮钢墙三跳，先算准再开火，neon 的两枪先记着。

```javascript
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const bounceBonus = rules.ricochetDamageBonus !== undefined
    ? rules.ricochetDamageBonus
    : ((state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0);
  const baseDamage = rules.damage || 14;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(46, Math.max(9, zr * 0.22));
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const moveCost = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    const drow = dur && dur[r] ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      tileType[idx] = t;
      let blk = 0;
      if (t === T_STEEL) blk = 1;
      else if (t === T_BRICK) {
        const dv = drow && drow[c] !== undefined ? drow[c] : 1;
        if (dv > 0) blk = 1;
      }
      blocked[idx] = blk;
      if (blk) moveCost[idx] = 99;
      else if (t === T_MUD) moveCost[idx] = 1 / mudScale;
      else if (t === T_BOOST) moveCost[idx] = 1 / boostScale;
      else moveCost[idx] = 1;
    }
  }

  const scenario = state.scenario || {};
  const mapIndex = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);

  function resetTransient() {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.aimTargetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.unstickHeading = undefined;
    memory.unstickReverse = false;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.lastTurn = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
  }

  if (tick === 0) resetTransient();
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) resetTransient();
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) resetTransient();
  memory.mapIndex = mapIndex;
  memory.rulesVersion = rulesVersion;

  function terrainSpeedAt(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return 0;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return 0;
    const idx = r * cols + c;
    if (blocked[idx]) return 0;
    const t = tileType[idx];
    if (t === T_MUD) return mudScale;
    if (t === T_BOOST) return boostScale;
    return 1;
  }

  function pointBlocked(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return true;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
    return blocked[r * cols + c] === 1;
  }

  function circleBlocked(px, py, rad) {
    if (px - rad < 0 || px + rad > W || py - rad < 0 || py + rad > H) return true;
    const minC = Math.max(0, Math.floor((px - rad) / tile));
    const maxC = Math.min(cols - 1, Math.floor((px + rad) / tile));
    const minR = Math.max(0, Math.floor((py - rad) / tile));
    const maxR = Math.min(rows - 1, Math.floor((py + rad) / tile));
    const rr2 = rad * rad;
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (!blocked[r * cols + c]) continue;
        const rx0 = c * tile, ry0 = r * tile;
        const nx = px < rx0 ? rx0 : (px > rx0 + tile ? rx0 + tile : px);
        const ny = py < ry0 ? ry0 : (py > ry0 + tile ? ry0 + tile : py);
        const dx = px - nx, dy = py - ny;
        if (dx * dx + dy * dy < rr2) return true;
      }
    }
    return false;
  }

  function segClear(x1, y1, x2, y2, rad, skipEnd) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const skip = skipEnd || 0;
    if (len <= skip + 0.001) return true;
    const usable = len - skip;
    const step = rad > 0 ? 6 : 5;
    const steps = Math.max(1, Math.ceil(usable / step));
    for (let i = 0; i <= steps; i++) {
      const d = usable * i / steps;
      const px = x1 + dx * d / len;
      const py = y1 + dy * d / len;
      if (rad > 0) {
        if (circleBlocked(px, py, rad)) return false;
      } else {
        if (pointBlocked(px, py)) return false;
      }
    }
    return true;
  }

  function fastLos(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return true;
    const steps = Math.max(1, Math.ceil(len / 10));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (pointBlocked(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  function bulletClear(x1, y1, x2, y2) {
    return segClear(x1, y1, x2, y2, bulletR, 0);
  }

  function nearestWalkableCell(c0, r0, maxRad) {
    c0 = _clamp(c0, 0, cols - 1);
    r0 = _clamp(r0, 0, rows - 1);
    if (!blocked[r0 * cols + c0]) return { c: c0, r: r0 };
    const R = maxRad || 8;
    let best = null, bd = 1e9;
    const rMin = Math.max(0, r0 - R), rMax = Math.min(rows - 1, r0 + R);
    const cMin = Math.max(0, c0 - R), cMax = Math.min(cols - 1, c0 + R);
    for (let rr = rMin; rr <= rMax; rr++) {
      for (let cc = cMin; cc <= cMax; cc++) {
        if (blocked[rr * cols + cc]) continue;
        const d = (rr - r0) * (rr - r0) + (cc - c0) * (cc - c0);
        if (d < bd) { bd = d; best = { c: cc, r: rr }; }
      }
    }
    if (best) return best;
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        if (!blocked[rr * cols + cc]) return { c: cc, r: rr };
      }
    }
    return null;
  }

  function zonePenalty(px, py) {
    const dc = Math.hypot(px - zx, py - zy);
    let p = 0;
    if (dc > safeR) p += (dc - safeR) * 0.25;
    if (dc > zr - 6) p += 60 + (dc - zr) * 2;
    return p;
  }

  const SIM_DT = 0.0225;
  const SIM_N = 40;

  function traceBullet(b) {
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    const al = new Uint8Array(SIM_N + 1);
    let x = b.x, y = b.y;
    let vx = b.vx || 0, vy = b.vy || 0;
    let bouncesLeft = b.maxBounces !== undefined
      ? b.maxBounces - (b.bounces || 0)
      : maxBounces - (b.bounces || 0);
    if (bouncesLeft < 0) bouncesLeft = 0;
    xs[0] = x; ys[0] = y; al[0] = 1;
    let alive = true;
    for (let i = 1; i <= SIM_N; i++) {
      if (!alive) { al[i] = 0; continue; }
      const nx = x + vx * SIM_DT;
      const ny = y + vy * SIM_DT;
      let hitX = false, hitY = false, absorb = false, hitAny = false;
      if (nx < 0 || nx >= W) { hitX = true; hitAny = true; }
      if (ny < 0 || ny >= H) { hitY = true; hitAny = true; }
      if (!hitX) {
        const c = Math.floor(nx / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitX = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitX = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitY) {
        const c = Math.floor(x / tile), r = Math.floor(ny / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitY = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitY = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitAny) {
        const c = Math.floor(nx / tile), r = Math.floor(ny / tile);
        if (c >= 0 && c < cols && r >= 0 && r < rows) {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
            else { hitX = true; hitY = true; }
          }
        }
      }
      if (absorb) { alive = false; al[i] = 0; continue; }
      if (hitAny) {
        if (bouncesLeft > 0) {
          if (hitX) vx = -vx;
          if (hitY) vy = -vy;
          bouncesLeft -= 1;
          xs[i] = x; ys[i] = y; al[i] = 1;
        } else {
          alive = false; al[i] = 0;
        }
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y; al[i] = 1;
      }
    }
    return { xs: xs, ys: ys, al: al };
  }

  const threats = [];
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 90;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (me.team !== undefined && b.team !== undefined && b.team === me.team && !rules.friendlyFire) continue;
    const vx = b.vx || 0, vy = b.vy || 0;
    if (vx * vx + vy * vy < 400) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > threatRange) continue;
    const tr = traceBullet(b);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    if (min2 < 160 * 160) {
      tr.dmg = (b.damage !== undefined && b.damage > 0) ? b.damage : baseDamage;
      threats.push(tr);
    }
  }

  const danger = new Float32Array(n);
  function addDanger(px, py, w) {
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const idx = r * cols + c;
    if (!blocked[idx]) danger[idx] += w;
  }
  for (let ti = 0; ti < threats.length; ti++) {
    const tr = threats[ti];
    const w0 = (tr.dmg || baseDamage) / baseDamage;
    for (let k = 1; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], w0 * 1.25 * (1 - k / (SIM_N + 2)));
    }
  }
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const ca = Math.cos(et), sa = Math.sin(et);
    for (let d = 24; d <= 360; d += 24) {
      const px = e.x + ca * d, py = e.y + sa * d;
      if (pointBlocked(px, py)) break;
      addDanger(px, py, 0.42 * (1 - d / 420));
    }
  }

  function pickupValue(p) {
    if (!p) return 0;
    const type = p.type;
    if (type === 'heal') {
      const hp = me.hp !== undefined ? me.hp : maxHp;
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * healRatio);
      if (hp < maxHp * 0.45) v += 18;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : (bounceBonus > 0 ? 34 : 30);
    if (type === 'rapid') {
      let rem = 0;
      if (typeof me.rapid === 'number') rem = me.rapid;
      else if (me.rapid) rem = 8;
      if (rem > 1.5) return 0;
      return rem > 0 ? 10 : 32;
    }
    return 0;
  }

  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.006;
    if (dSelf < 50) s -= 6;
    if (dSelf < 24) s -= 8;
    s -= Math.min(danger[idx] || 0, 10) * 0.35;
    if (tileType[idx] === T_MUD) s -= 1.2;
    else if (tileType[idx] === T_BOOST) s += 0.8;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 250) crowdPen += (250 - d) * 0.032;
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 260) losPen += (260 - d) * 0.011;
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toCand)) < 0.24) losPen += 1.5;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 150) s -= (150 - near) * 0.25;
    else if (near > 260) s += Math.min(6, (near - 260) * 0.02);
    if (losCount === 0) s += 1.0;
    else if (losCount === 1) s += 2.0;
    else if (losCount === 2) s += 0.2;
    else s -= (losCount - 2) * 2.0;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.5;
    s += Math.min(open, 6) * 0.15;

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.4;
    }
    return s;
  }

  function buildFaces() {
    const fs = [];
    fs.push({ vertical: true, pos: 0, lo: 2, hi: H - 2 });
    fs.push({ vertical: true, pos: W, lo: 2, hi: H - 2 });
    fs.push({ vertical: false, pos: 0, lo: 2, hi: W - 2 });
    fs.push({ vertical: false, pos: H, lo: 2, hi: W - 2 });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (tileType[idx] !== T_STEEL) continue;
        const x0 = c * tile, y0 = r * tile;
        if (c > 0 && !blocked[idx - 1]) {
          fs.push({ vertical: true, pos: x0, lo: y0 + 2, hi: y0 + tile - 2 });
        }
        if (c < cols - 1 && !blocked[idx + 1]) {
          fs.push({ vertical: true, pos: x0 + tile, lo: y0 + 2, hi: y0 + tile - 2 });
        }
        if (r > 0 && !blocked[idx - cols]) {
          fs.push({ vertical: false, pos: y0, lo: x0 + 2, hi: x0 + tile - 2 });
        }
        if (r < rows - 1 && !blocked[idx + cols]) {
          fs.push({ vertical: false, pos: y0 + tile, lo: x0 + 2, hi: x0 + tile - 2 });
        }
      }
    }
    return fs;
  }

  function smoothPath(raw, sx, sy) {
    if (!raw || raw.length === 0) return raw;
    const out = [];
    let cx = sx, cy = sy;
    const clearR = tankR - 1.5;
    let i = 0;
    while (i < raw.length) {
      let far = i;
      const maxJ = Math.min(raw.length - 1, i + 12);
      let found = false;
      for (let j = maxJ; j >= i; j--) {
        if (segClear(cx, cy, raw[j].x, raw[j].y, clearR, 0)) {
          far = j;
          found = true;
          break;
        }
      }
      if (!found) far = i;
      const p = raw[far];
      const last = out.length ? out[out.length - 1] : null;
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.5) {
        out.push({ x: p.x, y: p.y });
      }
      cx = p.x; cy = p.y;
      i = far + 1;
    }
    return out;
  }

  function findPath(sx, sy, tx, ty) {
    let sc = _clamp(Math.floor(sx / tile), 0, cols - 1);
    let sr = _clamp(Math.floor(sy / tile), 0, rows - 1);
    let gc = _clamp(Math.floor(tx / tile), 0, cols - 1);
    let gr = _clamp(Math.floor(ty / tile), 0, rows - 1);
    if (blocked[sr * cols + sc]) {
      const nb = nearestWalkableCell(sc, sr, 6);
      if (!nb) return null;
      sc = nb.c; sr = nb.r;
    }
    if (blocked[gr * cols + gc]) {
      const nb = nearestWalkableCell(gc, gr, 8);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
    }
    const sidx = sr * cols + sc;
    const tidx = gr * cols + gc;
    if (sidx === tidx) {
      return [{ x: (sc + 0.5) * tile, y: (sr + 0.5) * tile }];
    }

    const hazard = new Float32Array(n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx]) continue;
        const x = (c + 0.5) * tile, y = (r + 0.5) * tile;
        const dc = Math.hypot(x - zx, y - zy);
        let h = 0;
        if (dc > zr - 10) h += 7 + (dc - (zr - 10)) * 0.5;
        h += Math.min(danger[idx] || 0, 8) * 0.85;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const dx = e.x - x, dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 58 * 58) h += (58 - Math.sqrt(d2)) * 0.075;
        }
        hazard[idx] = h;
      }
    }

    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const parent = new Int16Array(n);
    parent.fill(-1);
    const closed = new Uint8Array(n);
    const heapI = [], heapF = [];

    function hpush(idx, fv) {
      let i = heapI.length;
      heapI.push(idx);
      heapF.push(fv);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= fv) break;
        heapI[i] = heapI[p];
        heapF[i] = heapF[p];
        i = p;
      }
      heapI[i] = idx;
      heapF[i] = fv;
    }

    function hpop() {
      const top = heapI[0];
      const li = heapI.pop();
      const lf = heapF.pop();
      const len = heapI.length;
      if (len > 0) {
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          if (l >= len) break;
          const r = l + 1;
          let m = l;
          if (r < len && heapF[r] < heapF[l]) m = r;
          if (heapF[m] >= lf) break;
          heapI[i] = heapI[m];
          heapF[i] = heapF[m];
          i = m;
        }
        heapI[i] = li;
        heapF[i] = lf;
      }
      return top;
    }

    const h0 = (Math.abs(sc - gc) + Math.abs(sr - gr)) * 0.69;
    gScore[sidx] = 0;
    hpush(sidx, h0);
    const drs = [-1, 1, 0, 0];
    const dcs = [0, 0, -1, 1];
    let found = false;

    while (heapI.length) {
      const cur = hpop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === tidx) { found = true; break; }
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      for (let k = 0; k < 4; k++) {
        const nr = cr + drs[k], nc = cc + dcs[k];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (blocked[ni] || closed[ni]) continue;
        const step = moveCost[ni] + hazard[ni];
        const ng = gScore[cur] + step;
        if (ng < gScore[ni] - 1e-5) {
          gScore[ni] = ng;
          parent[ni] = cur;
          const hh = (Math.abs(nc - gc) + Math.abs(nr - gr)) * 0.69;
          hpush(ni, ng + hh);
        }
      }
    }

    if (!found) return null;
    const cells = [];
    let cur = tidx;
    while (cur !== -1) {
      cells.push(cur);
      if (cur === sidx) break;
      cur = parent[cur];
    }
    if (cells[cells.length - 1] !== sidx) return null;
    cells.reverse();
    const out = [];
    for (let i = 0; i < cells.length; i++) {
      const ci = cells[i];
      const rr = Math.floor(ci / cols);
      const cc = ci - rr * cols;
      out.push({ x: (cc + 0.5) * tile, y: (rr + 0.5) * tile });
    }
    return out;
  }

  function bouncePoint(f, side, px, py) {
    const sx = me.x, sy = me.y;
    if (f.vertical) {
      if ((px - f.pos) * side <= 2) return null;
      const mx = 2 * f.pos - px;
      const den = mx - sx;
      if (Math.abs(den) < 0.01) return null;
      const u = (f.pos - sx) / den;
      if (!(u > 0.01 && u < 0.99)) return null;
      const yb = sy + (py - sy) * u;
      if (yb < f.lo || yb > f.hi) return null;
      return { x: f.pos, y: yb };
    } else {
      if ((py - f.pos) * side <= 2) return null;
      const my = 2 * f.pos - py;
      const den = my - sy;
      if (Math.abs(den) < 0.01) return null;
      const u = (f.pos - sy) / den;
      if (!(u > 0.01 && u < 0.99)) return null;
      const xb = sx + (px - sx) * u;
      if (xb < f.lo || xb > f.hi) return null;
      return { x: xb, y: f.pos };
    }
  }

  function findBankShot(e) {
    const sx = me.x, sy = me.y;
    const ex = e.x, ey = e.y;
    const evx = e.vx || 0, evy = e.vy || 0;
    const faces = memory.faces || [];
    let best = null;

    for (let fi = 0; fi < faces.length; fi++) {
      const f = faces[fi];
      let side;
      if (f.vertical) {
        side = sx > f.pos ? 1 : (sx < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ex - f.pos) * side <= 2) continue;
        if (Math.abs(sx - f.pos) > 600) continue;
      } else {
        side = sy > f.pos ? 1 : (sy < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ey - f.pos) * side <= 2) continue;
        if (Math.abs(sy - f.pos) > 600) continue;
      }

      let t = Math.hypot(ex - sx, ey - sy) / bulletSpd;
      let px = ex, py = ey;
      let b = null;
      let ok = true;
      for (let it = 0; it < 4; it++) {
        px = ex + evx * t;
        py = ey + evy * t;
        b = bouncePoint(f, side, px, py);
        if (!b) { ok = false; break; }
        const nt = (Math.hypot(b.x - sx, b.y - sy) + Math.hypot(px - b.x, py - b.y)) / bulletSpd;
        if (nt > 1.35) { ok = false; break; }
        if (Math.abs(nt - t) < 0.0005) { t = nt; break; }
        t = nt;
      }
      if (!ok || !b) continue;

      px = ex + evx * t;
      py = ey + evy * t;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      let d1 = Math.hypot(b.x - sx, b.y - sy);
      let d2 = Math.hypot(px - b.x, py - b.y);
      let total = d1 + d2;
      let tt = total / bulletSpd;
      if (tt > 1.25 || total > 600 || total < 30) continue;

      px = ex + evx * tt;
      py = ey + evy * tt;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      d1 = Math.hypot(b.x - sx, b.y - sy);
      d2 = Math.hypot(px - b.x, py - b.y);
      total = d1 + d2;
      tt = total / bulletSpd;
      if (tt > 1.28 || total > 640 || total < 30) continue;

      const preX = f.vertical ? f.pos + side * 4.5 : b.x;
      const preY = f.vertical ? b.y : f.pos + side * 4.5;
      const postX = f.vertical ? f.pos + side * 5.5 : b.x;
      const postY = f.vertical ? b.y : f.pos + side * 5.5;
      if (!segClear(sx, sy, preX, preY, 2.5, 0)) continue;
      if (!segClear(postX, postY, px, py, 2.5, 0)) continue;

      const ang = Math.atan2(b.y - sy, b.x - sx);
      if (!best || tt < best.t) {
        best = {
          type: 'bank',
          angle: ang,
          t: tt,
          d1: d1,
          total: total,
          x: b.x,
          y: b.y,
          targetId: e.id
        };
      }
    }
    return best;
  }

  function findBrickAttack(e) {
    const sx = me.x, sy = me.y;
    const dx = e.x - sx, dy = e.y - sy;
    const len = Math.hypot(dx, dy);
    if (len <= 25 || len > 480) return null;
    const limit = len - 18;
    const steps = Math.max(1, Math.ceil(limit / 4));
    for (let i = 1; i <= steps; i++) {
      const d = Math.min(limit, i * 4);
      if (d <= 0) continue;
      const px = sx + dx * d / len;
      const py = sy + dy * d / len;
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
      const idx = r * cols + c;
      if (blocked[idx]) {
        if (tileType[idx] === T_BRICK) {
          return {
            type: 'brick',
            angle: Math.atan2(py - sy, px - sx),
            dist: d,
            x: px,
            y: py,
            targetId: e.id
          };
        }
        return null;
      }
    }
    return null;
  }

  function interceptTime(ex, ey, evx, evy, sx, sy) {
    const dx = ex - sx, dy = ey - sy;
    const a = evx * evx + evy * evy - bulletSpd * bulletSpd;
    const b = 2 * (dx * evx + dy * evy);
    const c = dx * dx + dy * dy;
    let t = -1;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) t = -c / b;
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const t1 = (-b - sq) / (2 * a);
        const t2 = (-b + sq) / (2 * a);
        const mn = Math.min(t1, t2);
        const mx = Math.max(t1, t2);
        if (mn > 1e-4) t = mn;
        else if (mx > 1e-4) t = mx;
      }
    }
    if (!(t > 0) || !isFinite(t)) t = Math.hypot(dx, dy) / bulletSpd;
    return t;
  }

  function plan() {
    memory.planTick = tick;
    memory.forceReplan = false;
    memory.faces = buildFaces();
    const distC = Math.hypot(me.x - zx, me.y - zy);
    const prev = memory.goal;
    let bestGoal = null;
    let bestScore = -1e9;

    if (distC > zr - 14) {
      const ang = distC > 0.5 ? Math.atan2(me.y - zy, me.x - zx) : 0;
      const tr = Math.max(0, Math.min(safeR * 0.55, zr * 0.30));
      bestGoal = { x: zx + Math.cos(ang) * tr, y: zy + Math.sin(ang) * tr, kind: 'zone' };
      bestScore = 1e9;
    } else {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (!p || p.x === undefined || p.y === undefined) continue;
        const val = pickupValue(p);
        if (val <= 0.5) continue;
        const ed = Math.hypot(p.x - me.x, p.y - me.y);
        if (ed > 540) continue;
        const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
        if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
        const pidx = pr * cols + pc;
        let sc = val * 2.0 - ed * 0.075 - zonePenalty(p.x, p.y) - Math.min(danger[pidx] || 0, 10) * 0.5;
        let minE = 1e9;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const de = Math.hypot(e.x - p.x, e.y - p.y);
          if (de < minE) minE = de;
        }
        if (minE < 70) sc -= 18;
        else if (minE < 140) sc -= 7;
        if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) sc += 3;
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
        }
      }

      const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
      const radii = [0.40, 0.70, 0.94];
      const angN = 16;
      const seen = new Uint8Array(n);
      const addCand = function (x, y) {
        let c = Math.floor(x / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) return;
        let idx = r * cols + c;
        if (blocked[idx]) {
          let bc = -1, br = -1, bd = 1e9;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const ni = nr * cols + nc;
              if (blocked[ni]) continue;
              const cx = (nc + 0.5) * tile, cy = (nr + 0.5) * tile;
              const dd = (cx - x) * (cx - x) + (cy - y) * (cy - y);
              if (dd < bd) { bd = dd; bc = nc; br = nr; }
            }
          }
          if (bc < 0) return;
          c = bc; r = br;
          idx = r * cols + c;
        }
        if (seen[idx]) return;
        seen[idx] = 1;
        const cx = (c + 0.5) * tile, cy = (r + 0.5) * tile;
        const dCz = Math.hypot(cx - zx, cy - zy);
        if (dCz > safeR + tile * 0.55) return;
        if (dCz > zr - 8) return;
        const sc = tacticalScore(cx, cy, idx, prevTac);
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: cx, y: cy, kind: 'tactical' };
        }
      };

      for (let ri = 0; ri < radii.length; ri++) {
        const rad = safeR * radii[ri];
        if (rad < 4) continue;
        for (let k = 0; k < angN; k++) {
          const a = k * (Math.PI * 2 / angN);
          addCand(zx + Math.cos(a) * rad, zy + Math.sin(a) * rad);
        }
      }
      addCand(zx, zy);
    }

    if (!bestGoal) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) bestGoal = { x: (nb.c + 0.5) * tile, y: (nb.r + 0.5) * tile, kind: 'zone' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }

    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y);
    if (path && path.length) path = smoothPath(path, me.x, me.y);
    if (!path || !path.length) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy);
        if (p2 && p2.length) {
          p2 = smoothPath(p2, me.x, me.y);
          if (p2 && p2.length) {
            path = p2;
            bestGoal = { x: gx, y: gy, kind: 'zone' };
          }
        }
      }
    }

    memory.goal = bestGoal;
    memory.path = (path && path.length) ? path : [{ x: me.x, y: me.y }];
    memory.pathIdx = 0;
  }

  if (memory.goal && memory.goal.kind === 'pickup') {
    let found = false;
    for (let pi = 0; pi < pickups.length; pi++) {
      const p = pickups[pi];
      if (p && p.x !== undefined && p.y !== undefined &&
          Math.hypot(p.x - memory.goal.x, p.y - memory.goal.y) < 25) {
        found = true;
        break;
      }
    }
    if (!found) memory.forceReplan = true;
  }

  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 ||
      (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }

  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  if (path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 &&
           Math.hypot(me.x - path[idx].x, me.y - path[idx].y) < 12) {
      idx++;
    }
    memory.pathIdx = idx;
    const node = path[idx];
    const dx = node.x - me.x, dy = node.y - me.y;
    navDist = Math.hypot(dx, dy);
    if (navDist > 0.5) navDesired = Math.atan2(dy, dx);
    if (idx === path.length - 1 && navDist < 8) memory.forceReplan = true;
  }

  if (memory.goal && memory.goal.kind === 'pickup') {
    const dx = memory.goal.x - me.x, dy = memory.goal.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d < 80) {
      const stopD = 22;
      if (d <= stopD + 1) {
        navDist = 0;
      } else {
        const tx = memory.goal.x - dx / d * stopD;
        const ty = memory.goal.y - dy / d * stopD;
        if (segClear(me.x, me.y, tx, ty, tankR - 1.5, 0)) {
          navDesired = Math.atan2(dy, dx);
          navDist = d - stopD;
        }
      }
    }
  }

  const moved = memory.prevX !== undefined
    ? Math.hypot(me.x - memory.prevX, me.y - memory.prevY)
    : 99;
  let unstickActive = tick < (memory.unstickUntil || 0);
  if (!unstickActive) {
    if (Math.abs(memory.lastMove || 0) > 0.25 && moved < 0.22) {
      memory.stuckFrames = (memory.stuckFrames || 0) + 1;
    } else {
      memory.stuckFrames = 0;
    }
    if ((memory.stuckFrames || 0) >= 9) {
      let bestA = me.angle, bestRev = false, bestCost = 1e9, hasClear = false;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        let clear = true;
        for (let d = 24; d <= 66; d += 21) {
          if (circleBlocked(me.x + Math.cos(a) * d, me.y + Math.sin(a) * d, tankR - 2)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        const df = Math.abs(_normAng(a - me.angle));
        const dr = Math.abs(_normAng(a + Math.PI - me.angle));
        const rev = dr < df;
        const cost = Math.min(df, dr) + 0.12 * Math.abs(_normAng(a - navDesired));
        if (cost < bestCost) {
          bestCost = cost;
          bestA = a;
          bestRev = rev;
          hasClear = true;
        }
      }
      if (!hasClear) {
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8;
          if (circleBlocked(me.x + Math.cos(a) * 24, me.y + Math.sin(a) * 24, tankR - 4)) continue;
          const df = Math.abs(_normAng(a - me.angle));
          const dr = Math.abs(_normAng(a + Math.PI - me.angle));
          if (Math.min(df, dr) < bestCost) {
            bestCost = Math.min(df, dr);
            bestA = a;
            bestRev = dr < df;
            hasClear = true;
          }
        }
      }
      memory.unstickHeading = bestA;
      memory.unstickReverse = bestRev;
      memory.unstickUntil = tick + 48;
      memory.unstickStart = tick;
      memory.stuckFrames = 0;
      memory.forceReplan = true;
      memory.planTick = -999;
      unstickActive = true;
    }
  } else {
    memory.stuckFrames = 0;
  }

  let move = 0;
  let turn = 0;
  if (unstickActive) {
    const chassisTarget = _normAng(memory.unstickHeading + (memory.unstickReverse ? Math.PI : 0));
    const udiff = _normAng(chassisTarget - me.angle);
    turn = _clamp(udiff * 3.2, -1, 1);
    if (Math.abs(udiff) < 0.38) move = memory.unstickReverse ? -0.95 : 0.95;
    else move = 0;
  } else if (navDist < 2) {
    move = 0;
    turn = 0;
  } else {
    const nd = _normAng(navDesired - me.angle);
    turn = _clamp(nd * 3.2, -1, 1);
    const ad = Math.abs(nd);
    const mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
    move = mag;
  }

  function simTank(chassisTarget, sign, magMode) {
    let th = me.angle, x = me.x, y = me.y;
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    xs[0] = x; ys[0] = y;
    let wallAt = 0;
    for (let i = 1; i <= SIM_N; i++) {
      const diff = _normAng(chassisTarget - th);
      const trn = _clamp(diff * 3.2, -1, 1);
      th += trn * turnRate * SIM_DT;
      let mag = 1;
      if (magMode === 'stand') {
        mag = 0;
      } else if (magMode === 'nav') {
        const ad = Math.abs(diff);
        mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
      }
      if (mag === 0) {
        xs[i] = x; ys[i] = y;
        continue;
      }
      let ss = terrainSpeedAt(x, y);
      if (!(ss > 0)) ss = 0.7;
      const v = tankSpeed * ss * mag * sign;
      const nx = x + Math.cos(th) * v * SIM_DT;
      const ny = y + Math.sin(th) * v * SIM_DT;
      if (circleBlocked(nx, ny, tankR - 1.2)) {
        if (!wallAt) wallAt = i;
        xs[i] = x; ys[i] = y;
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y;
      }
    }
    return { xs: xs, ys: ys, wallAt: wallAt };
  }

  function evalTrajectory(tr) {
    let minGlobal = 76;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      const margin = (bt.dmg || baseDamage) > 19 ? 54 : 46;
      let minD = 76;
      for (let i = 0; i <= SIM_N; i++) {
        if (!bt.al[i]) continue;
        const dx = tr.xs[i] - bt.xs[i];
        const dy = tr.ys[i] - bt.ys[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) minD = Math.sqrt(d2);
      }
      if (minD < minGlobal) minGlobal = minD;
      if (minD < margin) expoPen += (margin - minD) * 0.45;
    }
    let maxZoneEx = 0;
    for (let i = 0; i <= SIM_N; i++) {
      const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ex = d - (zr - 4);
      if (ex > maxZoneEx) maxZoneEx = ex;
    }
    let sc = Math.min(minGlobal, 76);
    if (minGlobal < 44) sc -= (44 - minGlobal) * 1.7;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    return { score: sc, clear: minGlobal, zoneEx: maxZoneEx, wallAt: tr.wallAt };
  }

  let evadeInfo = null;
  if (threats.length > 0) {
    let baseTr;
    if (unstickActive || navDist < 2) {
      baseTr = simTank(me.angle, 0, 'stand');
    } else {
      baseTr = simTank(navDesired, 1, 'nav');
    }
    const baseEv = evalTrajectory(baseTr);
    if (baseEv.clear < 46) {
      let best = null;
      const candAngles = [];
      for (let k = 0; k < 16; k++) candAngles.push(k * Math.PI / 8);
      candAngles.push(me.angle);
      for (let ci = 0; ci < candAngles.length; ci++) {
        const ang = candAngles[ci];
        for (let m = 0; m < 2; m++) {
          const rev = m === 1;
          const chassisTarget = _normAng(ang + (rev ? Math.PI : 0));
          const trj = simTank(chassisTarget, rev ? -1 : 1, 'full');
          const ev = evalTrajectory(trj);
          let sc = ev.score;
          if (memory.evadeHeading !== undefined &&
              Math.abs(_normAng(ang - memory.evadeHeading)) < 0.14 &&
              (memory.evadeMode === 1) === rev) {
            sc += 3.0;
          }
          if (!best || sc > best.score) {
            best = { angle: ang, reverse: rev, score: sc, eval: ev };
          }
        }
      }
      if (best) {
        const navClear = baseEv.clear;
        let take = false;
        if (navClear < 30 && best.eval.clear > navClear + 1.0) take = true;
        if (best.eval.score > baseEv.score + 3.5) take = true;
        if (best.eval.clear > navClear + 8) take = true;
        if (take) evadeInfo = best;
      }
    }
  }

  if (evadeInfo) {
    const chassisTarget = _normAng(evadeInfo.angle + (evadeInfo.reverse ? Math.PI : 0));
    const ediff = _normAng(chassisTarget - me.angle);
    turn = _clamp(ediff * 3.2, -1, 1);
    move = evadeInfo.reverse ? -1 : 1;
    memory.evadeHeading = evadeInfo.angle;
    memory.evadeMode = evadeInfo.reverse ? 1 : 0;
  } else {
    memory.evadeHeading = undefined;
    memory.evadeMode = undefined;
  }

  memory.prevX = me.x;
  memory.prevY = me.y;
  memory.lastMove = move;
  memory.lastTurn = turn;

  if (!memory.faces) memory.faces = buildFaces();
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;

  const bankDmg = baseDamage * (1 + bounceBonus);
  const directOpts = [];
  const bankCands = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.26;

    let value = 38 - dist * 0.06 + Math.max(0, emax - ehp) * 0.24;
    if (ehp <= 14) value += 24;
    else if (ehp <= 28) value += 12;
    else if (ehp <= 42) value += 5;
    if (eShield > 0) value -= 5;
    if (e.rapid) value += 3;
    if (threat) value += 11;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 140) value += 7;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 14;

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 1.0;
    if (t > 0.75) kLead = 0.70;
    else if (t > 0.35) kLead = 0.86;
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spread = (1 - kLead) * lat * t + 60 * t * t + 6;
    const p = _clamp(21 / (21 + spread), 0.03, 0.93);

    const clear = (t > 0.02 && t < 1.45 && dist < 468) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 8 * p + 4;
      directOpts.push({
        kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x),
        p: p, t: t, dist: dist, score: score, kill: kill, value: value, threat: threat
      });
    }
    if (!clear || (p < 0.16 && dist > 150)) {
      bankCands.push({ e: e, value: value, ehp: ehp, eShield: eShield, dist: dist, lat: lat });
    }
  }

  bankCands.sort(function (a, b) { return b.value - a.value; });
  const bankOpts = [];
  const bn = Math.min(2, bankCands.length);
  for (let i = 0; i < bn; i++) {
    const bc = bankCands[i];
    const b = findBankShot(bc.e);
    if (!b) continue;
    const t = b.t;
    if (!(t > 0.05) || t > 1.3) continue;
    const spread = bc.lat * t * 0.15 + 80 * t * t + 12;
    const p = _clamp(21 / (21 + spread), 0.03, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 8 * p + 4;
    bankOpts.push({
      kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist,
      score: score, kill: kill, value: bc.value, threat: false, d1: b.d1
    });
  }

  let best = null;
  for (let i = 0; i < directOpts.length; i++) {
    const o = directOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  for (let i = 0; i < bankOpts.length; i++) {
    const o = bankOpts[i];
    if (!best || o.score > best.score) best = o;
  }

  if (best) {
    aimAngle = best.angle;
    memory.aimTargetId = best.e.id;
    let pMin = 0.29;
    if (best.kind === 'bank') pMin = best.kill ? 0.16 : 0.25;
    else if (best.kill) pMin = 0.15;
    else if (best.threat && best.dist < 190) pMin = 0.20;
    let tol;
    if (best.kind === 'bank') {
      tol = Math.max(0.02, Math.min(0.055, Math.atan2(7, Math.max(60, best.d1))));
    } else {
      tol = Math.max(0.022, Math.min(0.08, Math.atan2(15, Math.max(70, best.dist))));
    }
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) {
      fire = true;
    }
  } else {
    memory.aimTargetId = null;
    const cands = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d > 420) continue;
      cands.push({ e: e, d: d, hp: e.hp !== undefined ? e.hp : maxHp });
    }
    cands.sort(function (a, b) { return (a.hp - b.hp) || (a.d - b.d); });
    let brickOpt = null;
    const cn = Math.min(2, cands.length);
    for (let i = 0; i < cn; i++) {
      const br = findBrickAttack(cands[i].e);
      if (br && (!brickOpt || br.dist < brickOpt.dist)) brickOpt = br;
    }
    if (brickOpt) {
      aimAngle = brickOpt.angle;
      const tol = Math.max(0.045, Math.min(0.11, Math.atan2(14, Math.max(50, brickOpt.dist))));
      if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
      memory.targetId = brickOpt.targetId;
      memory.aimTargetId = brickOpt.targetId;
    }
  }

  return {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire
  };
}
```