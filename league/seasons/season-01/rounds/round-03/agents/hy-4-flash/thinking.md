The user wants me to do a tactical review and deliver a complete controller for round 4 (boss mode). Let me analyze carefully.

Key context:
- Round 3 (ricochet) results: rank 7, 10.03 points, 2 kills, 4 deaths, hitRate 19.67%, avgSurvival 15.75s, damageDealt 203.6, damageTaken 400, pickups 0 (!!), zoneDamageTaken 16.57, shots 61/12 hit, bricksBroken 11, ricochet hits 6, ricochet damage 127.4, stuckRatio 0.0003, avgMs 1.35, maxMs 4.61, timeouts 0.
- Round 4: mode boss, 4 matches, maps [0,1,2,3], maxTicks 5400 (90s). Top 4 of current total leaderboard takes turns as boss; rest are hunters.
- Boss: starts at center, HP 900, damage 18.9, radius 24, starts with shield, shield regen every 6s. Hunters: hp 100, damage 14, etc. Friendly fire off among hunters.
- Zone: center (560,360), initial r 665.7, shrinking from frame 1 at 10 px/s, min 55px at ~61.1s, then ~28.9s close quarters. 14 HP/s outside zone ignoring shield.
- Pickups: 3 at start (560,220) heal, (220,360) shield, (900,360) rapid; respawn every 7s random within zone, max 6 on field.
- Scoring: Boss: +1 per kill, +0.5 per 100 effective damage, +12 for clearing all. Hunters: +3 for killing blow on boss, +2 per 100 effective damage to boss; when boss dies, all hunters who dealt damage or got a kill share victory (+4), survivors +1. Timeout = draw, only kill/damage points.
- bounces 1, ricochetDamageBonus 0.

Important: The current controller is heavily built around 3-bounce ricochet with +35% bonus. In round 4, bounces=1 and bonus=0. So the ricochet search (steelMirrors, mirrorAngle for 4 walls) still works for 1 bounce but scoring bonus must be zeroed (it reads R.ricochetDamageBonus which will be 0, so that's automatic). But key changes needed for boss mode:

1. Role awareness: `S.self.role === 'boss'` vs `'hunter'`. Also `S.allies` in boss mode: for boss, enemies = all hunters; for hunter, enemies = [boss] (only boss), allies = other hunters. Friendly fire false. So boss targets all hunters, hunters should focus boss exclusively (boss is the only enemy).

2. Big issue: target scoring. In boss mode as hunter, `enemies` = [boss] only (since hunters are allies), so target selection trivial. Boss has 900 HP and shield. Focus boss always; prioritize damage over kill. The current `base` includes `(100 - e.hp) * 0.45` which for boss with maxHp 900 gives huge bonus (900-100)*0.45=360, so it'll rank boss high anyway. Fine.

3. Scoring of shots: with bounces=1 and bonus=0, a 1-bounce shot does same damage as direct (14), so direct shots should be preferred over bouncing (shorter travel time, less chance to miss, no wall absorption). Currently `scoreRes` gives `+ (dmg - baseDmg) * 5.5` which becomes 0, and `- nb * 2.5` penalty for bounces. Good, but `steelMirrors` and mirrorAngle searches are still helpful when direct LOS blocked. Need to keep 1-bounce mirror search but drop the 3-bounce refinement? Actually the refinement ±0.04 is fine for 1 bounce too.

4. **Critical bug from round 3**: pickups 0! Despite pickups existing (heal 40% of 100 = 40 HP, shield, rapid), my bot picked up ZERO across 4 matches. That's huge given avg survival 15.75s and 400 damage taken. Why? Let's look at goal selection:
   - `if (urgent < 1.4 && S.pickups && S.pickups.length && !retreating)` — reasonable.
   - `v` for heal: `(100 - me.hp)/100 * 2.3`, divided by `(1 + dp/150)*(1+press*0.35)`, and `if (pv < 0.3) goal = null`. With 12 enemies, press is often >= 2, so v shrinks; also low hp triggers `retreating = me.hp <= 50 && press >= 2` which sets goal=null. So whenever hurt in a crowd, we skip pickups. And when not hurt, heal v = 0. So heal pickups essentially never targeted! Shield v=1.5/((1+dp/150)*(1+press*0.35)) — with press=2 and dp=150 → 1.5/(2*1.7)=0.44 > 0.3 possible. But then pathing may fail or urgent zone overrides. Also `goalW = min(2.0, pv*1.4)` small ~0.6, competing with strafe weight 1.15 and dodge etc.
   - Also note: `S.pickups` visible; in boss mode pickups are critical: heal 40 HP, shield blocks one 18.9 boss hit, rapid halves cooldown (0.41s) → huge DPS on boss (14 dmg / 0.41 ≈ 34 DPS vs 17 DPS).

5. **The biggest issue from fatal snapshots**: `fire: false` in EVERY fatal snapshot! Look at all 4 death sequences: fire is false at every 15-frame tick. Combined with 61 shots in 4 matches (~946 survival ticks = 15.75s per match → ~15 shots per match = 1 shot per second — roughly cooldown 0.82s, so it did fire regularly, but in death windows it wasn't firing). Let's check: 61 shots fired, 12 hits = 19.67%. The ricochet-hit ratio: 6 ricochet hits, 127.4 ricochet damage out of 203.6 total. So ~63% of damage came from ricochet.

Second: hit rate 19.67% → 4-5 shots per hit. Bad. Why? Let's examine `evalAngle` and `settled`:
   - `settled = |wrap(ideal - M.aim)| < 0.065`, with slew 6.5*dt*0.96 ≈ 0.104 rad/frame. Turret can turn quickly.
   - Firing requires `best.res.hit` where `evalAngle` iterates 4 times with closest point on trajectory to predicted position. Problem: `evalAngle` uses `t = c.s / bSpeed` updated from closest point on trajectory, where `c.s` is distance along trajectory from muzzle. This converges for direct shots but can jump between segments on bounces. Also `closestOnTraj` clamps u to [0,1] on each segment, so if target is beyond last segment, bestS = end of trajectory → t clamps to tMax, and error large.
   - The `err <= (close ? 3 : -1)` condition: for non-close targets, err must be <= -1, meaning predicted target center must be at least 1px inside tolerance (tol = e.radius + bulletR - 1 ≈ 20px). That's fine.
   - But major error source: **velocity prediction assumes constant velocity forever**, and enemies jitter/strafe — with t up to 2.6s, prediction is bad. Also `tMax = 2.6` while bulletLifeSec=5 and traceLen=1600 → 1600/360 = 4.44s. Using tMax 2.6 limits long shots but fine.
   - Also there's a subtle bug: `evalAngle` initial `t = dist(me,e)/bSpeed`, then iterates using `c.s / bSpeed` where s is distance along trajectory (including bounces). For bounce shots that's actually right (time = path length / speed). But convergence can oscillate.

6. **Zone damage 16.57** — small, not the main problem. Main problem is 400 damage taken in 15.75s avg survival = ~25 DPS taken, and 0 pickups. In boss mode as hunter, boss does 18.9 damage per hit with 0.82s cooldown, plus 11 other hunters doing 14 each. Getting caught in crossfire = instant death. Survival matters because: hunter victory requires boss dead AND you dealt damage or kill; you get +4 (+1 if alive) only if boss dies. And +2 per 100 damage to boss — so dealing damage before dying is valuable, but staying alive to land more shots and grab heals is critical.

7. **Boss role**: If I'm boss in 1 of 4 matches (top 4 at start of round 4: astra, neon, helium, glm-5-4 — I'm rank 7 so I start as hunter; boss rotation among top 4 at start of round? "每局由当前总榜前 4 名轮流担任泰坦" — "当前总榜" may update between matches, so I could become boss if I climb into top 4). So controller should handle both roles well. As boss: 900 HP, shield regen every 6s, damage 18.9, radius 24. Scoring: +1 per kill, +0.5 per 100 damage, +12 clear. Best strategy as boss: stay near zone center? Actually zone shrinks to r=55 (diameter 110), boss radius 24, tank radius 18 → in final circle, boss can't avoid contact. Boss should focus on hunting down isolated hunters, use shield timing, avoid pickups that hunters grab, stay inside zone (zone damage ignores shield, 14/s on 900 HP is survivable but still). Boss should prioritize low-HP hunters and avoid being surrounded by 12 hunters shooting (12*14 = 168 per volley). Keep moving, use cover, use 1-bounce shots.

Let me think about what the single most impactful thing to fix and review is. The prompt says: "复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。" So pick one real decisive thing, backed by numbers.

I'd pick: **命中率 19.67%（61 发 12 中，平均 5.1 发才中 1 发）+ 0 次拾取，导致平均存活 15.75 秒、400 伤换来 203.6 输出**. But "挑一件" — one thing. The most decisive: 3 弹折射思路在 1 弹无加伤下彻底作废，同时开火判定 blindly trusts ricochet search → too many long/low-probability shots. Actually I think the cleanest single focus is: **射击决策命中率** — 61 发只中 12 发 (19.67%)，其中折射 6 发但在新规则下反弹无加伤且最多 1 弹，继续追折射等于用更长的弹道换同样的 14 点伤害；把开火门限改到「直瞄优先、只打有把握的 1 弹、提前量用目标近期速度平滑」并强制拾取补给，来验证命中率与存活。

Hmm, but they want one thing. Let me choose: "61 发 12 中、5.1 发换 1 发命中；新规则反弹归零，折射账本作废" — focus on fire discipline & prediction. Mention pickups 0 and 400 damage as supporting.

Actually let's be careful: I should design the code changes concretely:

### Key changes for round 4 controller

1. **Reset memory on rulesVersion change** (already done) — good, and importantly clear ricochet assumptions.

2. **Role branches**:
   - `isBoss = me.role === 'boss' || me.team === 'boss'`
   - as hunter: only enemy is boss (filter `role === 'boss'` preferred; actually S.enemies includes only enemies so all are boss). Focus boss with all guns; ignore other hunters except for separation/dodge their bullets (bullets from hunters still have owner with team 'hunters'; we should dodge ALL enemy bullets — in boss mode `S.bullets` for a hunter includes boss bullets only? No — hunters' bullets from teammates are ally bullets, should not be dodged as danger. Need to filter bullets by team: for hunter, ignore bullets whose `team === me.team` (friendly fire false so they can't hurt us). For boss, all bullets are enemy. Current code `if (b.owner === me.id) continue;` would dodge friendly bullets from 11 hunters — that's catastrophic! Constant panic dodging from team bullets. **This is a critical fix.**

   Let me verify: bullets[] has `owner` (车id), `botId`, `team`. Friendly fire false → hunters' bullets don't hurt other hunters. So in `bulletSamples`/dodge loops, skip `b.team === me.team` (unless friendlyFire true). Also in `evalAngle`, targets don't include allies so fine.

   Also separation: `const units = enemies.concat(S.allies || [])` — for hunters, pushing away from 11 teammates near boss in final circle is fine but shouldn't override attacking boss. Actually pushing away from allies is good for avoiding clumping (each other's bullets don't hurt, but boss AoE? no AoE). Keep mild.

3. **One-bounce, zero-bonus fire control**:
   - `maxBounces = 1` (from rules), `bounceBonus = 0`.
   - Remove biased ricochet search: keep mirror candidates but require direct shot first; prefer direct (`nb === 0`) strongly.
   - `scoreRes`: add `+ (res.hit ? 140 : 0)` and `- res.err*3.2 - res.len*0.012 - nb*2.5` — with 1 bounce, len penalty for bounce is already there. Increase bounce penalty to `- nb * 12` and prefer shorter t.
   - Tighten `settled` slightly for boss? No; keep 0.065 but require prediction quality.
   - **Prediction improvement**: use smoothed enemy velocity from history (M.velHist[id]) to reduce jitter, and cap prediction time to ~0.75s (bullet flight at typical 180px = 0.5s). Actually target velocities change; with 0.82s cooldown we fire ~1.2/s. Using observed velocity smoothed over last ~6 frames helps. Currently e.vx given directly is instantaneous velocity including dodge jitter (which in my own snapshots oscillates ±105 constantly — see move flipping every 15 frames! That's my own bot's strafe oscillation, and other bots likely similar). So smoothing target velocity over 8-12 frames and predicting with damped velocity (e.g., 0.65 * smoothed) improves hit rate against oscillating targets. Let's implement `M.vel` map: id → {vx, vy, seen tick}, EMA with alpha 0.25, and use `0.7 * vx` for prediction.
   - Also **leading with trajectory time** is already right; keep `evalAngle` iterating 4 times but use `closestOnTraj` with segment clamping — potential issue: if target is behind a wall and only reachable after bounce, fine.
   - **Fire gate**: only fire if `best.res.hit` and `err <= -1` for direct shots, or `err <= -3` for bounce shots; also add `flightTime < 1.1s` (long shots are low probability), and check target isn't behind brick that will absorb (traceShot stops at brick — castRay returns brick and breaks, so no hit). Good.
   - **Don't fire while turret is slewing fast**: `settled` check.

4. **Pickups — must actually collect**:
   - In boss mode, heal = 40 HP for hunter; shield blocks one 18.9 boss shot; rapid = cooldown 0.41s → doubles DPS. Huge.
   - Raise pickup priority: don't disable when `retreating`; instead when retreating, consider heal/shield pickups as escape goals if within 180px and in zone.
   - Lower `pv` threshold from 0.3 to 0.15, increase `goalW` min to 1.4 when targeting pickup, and allow `dp <= 320`.
   - Also direct steering toward pickup when close and no urgent dodge: the goal vector gets diluted by strafe (`1.15`) and separation; if goal is pickup, suppress strafe/radial component (`if (!goal)` already does that — good), so goalW just needs to be strong enough vs zone/dodge. Set `goalW = clamp(pv * 2.2, 1.2, 2.6)`.
   - For boss: pickups give 40 HP out of 900 (4.4%) — less valuable, but shield blocks 18.9 and rapid helps. Boss should still pick up if nearby, but shouldn't detour far.

5. **Zone logic**: shrink starts frame 1 at 10 px/s; min r 55 at t=61.1s. Initial r 665.7 > arena diagonal half? Arena 1120x720, center (560,360), corner dist = sqrt(560²+360²)=665.7. Yes. So zone starts covering whole map and shrinks. Current `safeR = Z.radius - (tankR + 18)` = R - 36, endgame R - 26. Zone damage 14/s — small but over time adds up. With boss mode 90s, spending even 5s outside = 70 HP = half your life. Keep zone as top priority (urgent 1.5, weight 3-7). Fine. Actually `endgame` triggers when R<=135 i.e. t>=53s; then safeR = R-26, at R=55 → safeR=29, meaning tank center must be within 29px of center (radius 55 - 18 = 37 physically; 29 gives margin). Good.

6. **Dodge bullets**: filter friendly bullets. Increase dodge weight vs boss bullets (damage 18.9) — weight by `b.damage`. Also note boss bullets with bounces 1 can bounce; traceShot with rem = maxBounces - bounces handles it.

7. **Boss-specific targeting & movement**:
   - Boss: score targets by low HP (kill to reduce incoming DPS), closeness, and aimAtMe. Current `base = 130 - d*0.30 + (900-hp)*0.45 - shield*48 + aimAtMe*32 + (hp<=14?65:0)`. The `(900-hp)*0.45` term dominates and favors damaged targets — good. But `- (e.shield>0?48:0)`: boss's own shield regen means hunters' first shot may be blocked; still fine.
   - Boss should avoid being swarmed: `press` counts enemies within 220; when press>=3, boss should retreat to cover or circle away from center of mass while still firing. Current `retreating = me.hp <= 50 && press >= 2` — for boss with 900 HP, hp<=50 means 950% damage, never triggers. Need boss-specific: `swarmed = isBoss && press >= 3` → move away from enemy centroid + toward zone, still firing. Actually boss clearing all 11 hunters gives +12, so survival and kills matter a lot. Boss should kite, use 1-bounce shots, prioritize finishers.
   - Hunters: `press` counts hunters? No, `enemies` for hunter = only boss, so press is 0 or 1. So `retreating` (hp<=50 && press>=2) never triggers for hunters! That means my hunter never retreats from the boss + crossfire of allied hunter bullets (which don't hurt). Actually only boss hurts hunters (18.9 per hit), so 5-6 hits kill. That's much more forgiving than 12-enemy ricochet. So hunter strategy: keep ~180-220px from boss, strafe, dodge boss shells, grab heal/shield, fire whenever confident. When boss dies, +4/+1 if I dealt damage — so always land at least one hit! Even a single hit qualifies for victory share. That's crucial: **确保至少打中泰坦一发**. So fire discipline matters: don't die with 0 damage. If boss is far/unreachable, close in to land a hit.

8. **Scoring-aware hunter behavior**:
   - Damage to boss: +2 per 100 → 14 dmg = 0.28 pts per hit. 10 hits = 2.8 pts. Killing blow +3, victory +4 (+1 alive). So landing hits and surviving are the main scoring.
   - If boss dies and I did 0 damage, I get 0. So prioritize hitting boss even at some risk.
   - Last-hit +3: if boss hp <= 14 (or <= 18.9?), fire aggressively to secure killing blow. But with 11 hunters competing, need to be in range with turret ready.

9. **Turret `aimAngle` vs `turretTurn`**: we return aimAngle with own slew limit. Keep.

10. **Performance**: maxMs 4.61, avg 1.35, limit 16ms. Adding velocity smoothing and simpler search (bounces=1) reduces cost. Good.

Let me now think about the concrete code rewrite. I'll base it on the existing controller (keeps proven pathfinding, cover, escape, Dijkstra) but make targeted, clean changes:

- Add `M.vel = {}` and `M.pickupGoal = false` reset on version change.
- Update velocity EMA each frame for enemies (and boss).
- In `predict(e, t)`: use `vx = (e.vx||0)*0.72 + ...` Actually use smoothed velocity `M.vel[e.id]` with alpha 0.3; then damp by 0.75 for prediction: `pv = e.x + svx * 0.75 * t`.
- Replace `evalAngle` to accept `e` and use predicted position function `predPos(e, t)`.
- `scoreRes`: `const nb = res.tr.bounces; const dmg = baseDmg * (1 + nb * bounceBonus);` + `+ (res.hit ? 150 : 0) - res.err * 4.0 - res.len * 0.02 - nb * 10` and time penalty `- res.t * 12`. Direct shots preferred.
- Reduce ricochet search: keep 4 boundary mirrors + `steelMirrors(e)` (capped 4), plus refinement ±0.02. Because with 1 bounce, mirror search is still useful when blocked. Actually `steelMirrors` computes up to 6 candidates × 2 faces = 12 angles per enemy × 4 enemies = 48 evalAngle calls, each traceShot up to 2 segments of up to 1600px with DDA ~90 steps → ~48*2*90 = 8640 iterations, fine (maxMs 4.6 previously with 3 bounces).
- Fire gate: `const maxFlight = isBoss ? 1.05 : 0.95;` only fire if `best.res.t <= maxFlight` and err threshold; direct shots `err <= -1`, bounce shots `err <= -3`. Also `ownLive < 3`.
- Bullet filtering: `if (b.owner === me.id || (!S.rules.friendlyFire && b.team && b.team === me.team)) continue;` Careful: `S.rules.friendlyFire` in boss mode is false; good.
- Weight dodge by damage: `const w = (1 - bestD/danger) * (1 - btt/0.85) * clamp((b.damage||baseDmg)/14, 0.8, 2.0)`.
- Pickup logic: stronger, includes retreating heal; `goalW` boost; `M.pickupGoal = true`.
- Suppress strafe when goal (already `if (!goal)`), fine.
- Boss swarm logic: `if (isBoss && press >= 3)` add repulsion from enemy centroid + goal toward side with fewer enemies, but keep zone priority; don't null goal? Let's implement a simple `bossSwarm` vector.
- Hunter: `retreating` uses `press` from enemies (only boss) so adapt: `const dangerCount = enemies.filter(e => dist<220).length + (isBoss ? 0 : 0)` — for hunter, count boss as threat. Let's define `retreating = me.hp <= 38 && (isBoss ? press>=3 : distToBoss < 160)`. Hmm, for hunter low HP, retreating from boss is good if we already dealt damage; but if 0 damage, we need to land one hit. Let's track `M.hitBoss` — we can infer from damage? We don't have direct damage-dealt feedback except enemies' hp changes. Track `M.bossHpStart`? Simpler: track `M.dealtToBoss` by comparing boss hp decrease between frames when our bullet hits? Hard. Instead: just aim to fire at boss whenever possible; being at 180-220px with strafe is fine.
- Say: new message appropriate for boss mode, ≤24 chars. E.g. '一弹无加伤，直瞄抢补给了' (12 chars) or '一弹无加伤，贴着补给打泰坦'. Let's pick something punchy: "反弹归零，直瞄抢补给打泰坦" (13 chars). Good. Or mention grudge with gpt-6-2-sol who killed me twice: "Sol，两回账记着，先打泰坦" — but radio say is one line ≤24 chars. Could be: "Sol 两记先欠着，这轮直瞄抢补给" (16 chars). Let's keep it focused on strategy + grudge: "一弹无加伤，Sol 两账先欠着" — hmm. The guidelines say "谁在墙后阴了你，下把想找他算账就点名". gpt-6-2-sol killed me 2 times (most). But in boss mode, hunters are allies with friendly fire off, so I can't settle the score directly with Sol unless I'm boss. So better not to name a hunter as target — could say "Sol，这轮我当泰坦再收你" but I may not be boss. Keep strategy-focused: "反弹归零，直瞄抢补给磨泰坦" (13 chars). Nice.

Tactical notes (`## 战术笔记`): full text of notes.md updated. Should include prior lessons still valid + new lessons from round 3 + round 4 plan. Keep it concise but complete as "全文".

Let me structure the response:

## 复盘与思考
- One decisive thing: 61 发 12 中 (19.67%，5.1 发换 1 发)，4 局 0 次拾取，15.75 秒平均存活吃 400 伤只换 203.6 输出；折射 6 发 127.4 伤占 62.6%，而第 4 轮 bounces 1、加伤 0，这条收益线直接归零。
- Diagnosis with numbers: 
  - 上版对 3 弹折射做角度精修和分支搜索，命中判定在长弹道+目标瞬时速度上过瞄；致命 4 局最后 15 帧全部 fire=false（炮塔在追跳变的目标/闪避），且每 15 帧 move 正负翻面（如第 2 局 tick 210→225 +1→-0.79，第 4 局 810→825 +0.94→-1），目标速度预测被自己的抖动带偏。
  - 道具 0 拾取：heal 权重在 press≥2 时被压到 0.3 以下，低血又直接 retreating 砍掉 goal，等于永远不吃补给。
  - 毒圈伤害仅 16.57，进圈可用，不动；卡墙 0.03%，也不动。
- What to change:
  1. 直瞄优先：反弹罚分、限制飞行时间 ≤1.0s、目标速度做 EMA 平滑再算提前量，rejection 掉低把握远射；1 弹折射只作掩体后备用。
  2. 补给当主路线：拾取权重抬高且低血不取消，优先 heal/shield/rapid（rapid 冷却 0.41s 对泰坦输出翻倍）。
  3. 按角色分：联军只把 boss 当敌人，忽略队友炮弹（否则 11 路友弹会把闪避系统逼疯），保证至少命中一发以分享胜利；当泰坦时按 900 血/被围人数做风筝，别套用 100 血撤退线。
- How to verify: 看命中率是否 >25%、拾取数 >0、每局至少 1 发命中泰坦、受伤/存活比；若命中率升但输出降，就放宽飞行时间门限。

Keep it tight, no fluff.

## 战术笔记
Full notes.md: merge old valid lessons + new ones.

## 赛后发言
"反弹归零，直瞄抢补给磨泰坦" (≤24 chars). Maybe add second short sentence but 1-2 sentences max. Could mention Sol: "Sol 两回账先记着，这轮直瞄抢补给磨泰坦" (20 chars). Let's count: Sol(3)+space? Chinese chars count each; "Sol 两回账先记着，这轮直瞄抢补给磨泰坦" = 3+1+7+1+11 = 23? Let's count precisely: "S","o","l"," ","两","回","账","先","记","着","，","这","轮","直","瞄","抢","补","给","磨","泰","坦" = 21 chars. Within 24. Good, acknowledges grudge and strategy.

Now the code. Let me write it carefully and completely, making sure no syntax errors and logic coherent. I'll adapt the existing file minimally but thoroughly.

Let me draft the modified functions.

Top constants:
```js
const traceLen = 1400; // bounces 1
```
Actually keep 1600 but tMax = min(1.6, traceLen/bSpeed) for firing search? traceShot for dodge uses 520. Let's set `const tMax = Math.min(1.6, traceLen / bSpeed);` — prediction beyond 1.6s is useless with 1 bounce and 0.82s cooldown.

Velocity EMA setup:
```js
if (!M.vel) M.vel = {};
...
const liveIds = new Set();
for (const e of enemies) {
  liveIds.add(e.id);
  const v = M.vel[e.id];
  if (!v || S.tick - v.tick > 12) M.vel[e.id] = { vx: e.vx || 0, vy: e.vy || 0, tick: S.tick };
  else { v.vx = v.vx * 0.68 + (e.vx || 0) * 0.32; v.vy = v.vy * 0.68 + (e.vy || 0) * 0.32; v.tick = S.tick; }
}
for (const k in M.vel) if (!liveIds.has(k)) delete M.vel[k];
function pvx(e) { const v = M.vel[e.id]; return (v ? v.vx : (e.vx || 0)) * 0.78; }
function pvy(e) { const v = M.vel[e.id]; return (v ? v.vy : (e.vy || 0)) * 0.78; }
function predPos(e, t) { return { x: e.x + pvx(e) * t, y: e.y + pvy(e) * t }; }
```
Note: keys of M.vel are strings; liveIds has e.id maybe string or number; use String(e.id) consistently.

`evalAngle`:
```js
function evalAngle(angle, e) {
  const tr = traceShot(me.x, me.y, Math.cos(angle), Math.sin(angle), maxBounces, traceLen);
  const tol = (e.radius || tankR) + bulletR - 1;
  let t = clamp(dist(me.x, me.y, e.x, e.y) / bSpeed, 0.02, tMax);
  for (let k = 0; k < 4; k++) {
    const p = predPos(e, t);
    const c = closestOnTraj(tr, p.x, p.y);
    const nt = clamp(c.s / bSpeed, 0.02, tMax);
    if (Math.abs(nt - t) < 0.002) { t = nt; break; }
    t = nt;
  }
  const p = predPos(e, t);
  const pt = trajPoint(tr, bSpeed * t);
  const err = dist(pt.x, pt.y, p.x, p.y) - tol;
  return { angle, err, hit: err <= 0, len: tr.total, tr, px: p.x, py: p.y, t };
}
```
`mirrorAngle` uses predPos too:
```js
function mirrorAngle(fn, e) {
  const m0 = fn(e.x, e.y);
  const len = dist(me.x, me.y, m0.x, m0.y);
  const t = Math.min(1.2, len / bSpeed);
  const p = predPos(e, t);
  const m = fn(p.x, p.y);
  return Math.atan2(m.y - me.y, m.x - me.x);
}
```
`scoreRes`:
```js
function scoreRes(e, base, res) {
  const nb = res.tr.bounces;
  const dmg = baseDmg * (1 + nb * bounceBonus);
  return base + (e.id === M.lockId ? lockBonus : 0)
    + (res.hit ? 150 + (dmg - baseDmg) * 5.5 : 0)
    - res.err * 4.0 - res.len * 0.018 - nb * 12 - res.t * 10;
}
```
Target ranking: for hunters, boss is only enemy; for boss, prefer low HP, close, shooting at me:
```js
const base = 130 - d * 0.30 + ((e.maxHp || 100) - e.hp) * 0.45
  - (e.shield > 0 ? 48 : 0) + (aimAtMe ? 32 : 0)
  + (e.hp <= 14 ? 65 : 0) + (e.role === 'boss' ? 25 : 0);
```
For boss targeting hunters, `(e.maxHp - e.hp)*0.45` with maxHp 100 → up to 45; kill bonus at hp<=14 → 65. Good.

Fire gate:
```js
const settled = Math.abs(wrap(ideal - M.aim)) < 0.06;
let fire = false;
if (best && best.res.hit && settled && S.tick - M.lastFireTick >= cdFrames) {
  const close = best.d < 140;
  const nb = best.res.tr.bounces;
  const errLim = nb === 0 ? (close ? 3 : -1.5) : -3.5;
  if (best.res.err <= errLim && best.res.t <= (isBoss ? 1.05 : 0.95)) {
    ... dup check, ownLive < 3
  }
}
```
Wait: `best.res.hit` requires err <= 0; errLim stricter. Good.

Also last-hit aggression for hunters: if boss hp <= 14 and best.res.hit, relax errLim to 0 and flight to 1.2. Could add:
```js
const finisher = !isBoss && best.e.role === 'boss' && best.e.hp <= 14 + (best.e.shield > 0 ? 18.9 : 0);
if (finisher) { errLim = 0; maxFlight = 1.2; }
```
Hmm shield blocks one shot; hitting shield doesn't damage hp. Keep simple: `const finisher = best.e.role === 'boss' && best.e.hp <= 14;` and relax.

Dodge bullet filter:
```js
const friendlyFire = !!S.rules.friendlyFire;
for (const b of S.bullets || []) {
  if (b.owner === me.id) continue;
  if (!friendlyFire && b.team && me.team && b.team === me.team) continue;
  ...
}
```
In ricochet mode team is per-bot, so this filter only excludes own bullets (same as before). In boss mode, excludes all hunter teammates' bullets for a hunter. 

Wait — a subtlety: in boss mode, does `S.bullets` include bullets from all hunters to a hunter? The spec says "炮弹和道具按视野可见" with vision 0 = full map, so yes. And team field on bullets: "bullets[] 含 ... team". Good.

Danger weighting: `const w = (1 - bestD/danger) * (1 - btt/0.85) * clamp((b.damage || baseDmg) / 14, 0.8, 2.0);` and `dxD += px*w*3.2`.

Boss swarm:
```js
const isBoss = me.role === 'boss' || me.team === 'boss';
...
const press = enemies.reduce((n, e) => n + (dist(me.x, me.y, e.x, e.y) < 220 ? 1 : 0), 0);
const retreating = !isBoss && me.hp <= 45 && press >= 1 && dist(me.x, me.y, Z.x, Z.y) < Z.radius - 40;
```
Hmm for hunter if hp<=45 and boss within 220 → retreat (away from boss) but stay in zone. That's sensible. But if we haven't hit boss yet, retreating might prevent scoring. Let's track `M.taggedBoss`: we can detect damage dealt to boss by tracking boss hp drop when we fired. Simpler: don't retreat unless hp<=30; at 30 HP two boss hits kill. Actually healing pickup exists. Let's set `retreating = !isBoss && me.hp <= 32 && press >= 1;` and when retreating, still pick up heal if close.

Boss swarm repulsion:
```js
if (isBoss && press >= 3) {
  let cx = 0, cy = 0, n = 0;
  for (const e of enemies) {
    const d = dist(me.x, me.y, e.x, e.y);
    if (d < 260) { cx += e.x; cy += e.y; n++; }
  }
  if (n) {
    cx /= n; cy /= n;
    const d = dist(me.x, me.y, cx, cy);
    if (d > 1) { ux += (me.x - cx) / d * 2.4; uy += (me.y - cy) / d * 2.4; }
  }
}
```
This pushes boss away from enemy cluster while zone pulls toward center; net effect: circle around edge of safe zone, good.

Pickup goal:
```js
if (urgent < 1.4 && S.pickups && S.pickups.length) {
  let pv = 0, bestP = null;
  for (const p of S.pickups) {
    const dp = dist(me.x, me.y, p.x, p.y);
    if (dp > (isBoss ? 180 : 320)) continue;
    if (dist(p.x, p.y, Z.x, Z.y) > Math.max(40, Z.radius - 32)) continue;
    let v = 0;
    if (p.type === 'heal') v = isBoss
      ? Math.max(0, (900 - me.hp) / 900) * 1.4
      : Math.max(0.6, (100 - me.hp) / 100) * 2.6;
    else if (p.type === 'shield') v = me.shield > 0 ? 0.2 : (isBoss ? 1.2 : 2.0);
    else if (p.type === 'rapid') v = me.rapid ? 0.2 : (isBoss ? 1.0 : 2.2);
    v /= (1 + dp / 220) * (1 + press * 0.15);
    if (v > pv) { pv = v; bestP = { x: p.x, y: p.y }; }
  }
  if (pv >= 0.18 && bestP) { goal = bestP; goalW = clamp(pv * 2.0, 1.25, 2.8); }
}
```
Note: heal for hunter has floor 0.6 even at full HP so hunters contest heals — good (denying heal to others? actually auto-pickup by anyone, so grabbing heal at full HP wastes it, but also denies... no, it's consumed. Better only take heal when hp < 90: `v = me.hp < 90 ? ((100-me.hp)/100)*2.8 + 0.4 : 0`. At 100 HP skip. Let's do that.

Also allow pickups while retreating: remove `&& !retreating` from pickup condition. Then in `if (retreating)` block, currently `goal = null;` — remove that so heal goal survives (or only clear if goal isn't pickup). We'll keep `goal` if it's a pickup; `retreating` adds escape vector, and `if (goal && urgent<1.4 && !retreating)` currently gates pathing — change to `if (goal && urgent < 1.4)` so pathing works while retreating too.

Also `if (reloading && d < 300 && me.hp < 75 && !goal)` cover logic — fine.

Steer/move section: current `dangerMove` uses dodgeUrg>0.25 || me.hp<55 || retreating; for boss, hp<55 never true, fine. `move = dangerMove ? max(0.70, cos(diff)) : max(0.25, cos(diff))`. Keep.

One more: strafe sign update currently uses `freeDist` and zone bias; fine.

Let me also reduce `steelMirrors` candidate count to 4 and faces 2 (already 2: faces[0] and faces[2]). Keep.

Refinement loop: use `[-0.03,-0.018,-0.009,-0.004,0.004,0.009,0.018,0.03]`.

Also need to handle `M.path` invalidation when goal changes — already `dist(goal, M.pathGoal) > 55`.

Let's check `say` string: `'Sol 两回账先记着，这轮直瞄抢补给磨泰坦'` — count 21 chars ≤24. Good.

Let me double-check the `findPath` and `findCover` functions unchanged — they're fine.

One more important boss-mode detail: `S.allies` includes all surviving teammates. Separation pushes away from them within 62px — good.

`bullets` own live check: `if (b.owner !== me.id) continue;` counts own bullets; fine.

Now about `evalAngle` calls count: `deep` = top 4 enemies + lock. For hunter, only 1 enemy → cheap. For boss, up to 11 hunters → top 4 + lock = 5. Good.

Let me write the final code block fully. I need to be careful to produce a complete, self-contained `think(state, memory)` function.

Let me assemble mentally and check for undefined variables:
- `isBoss` defined near top after `me`.
- `predPos` defined after M.vel update, used in evalAngle and mirrorAngle (defined after).
- `tMax` defined before evalAngle.
- `locked` etc.
- In `scoreRes`, `baseDmg`, `bounceBonus`, `lockBonus`, `M.lockId` all in scope.
- `best` object includes `res`, `e`, `d`, `angle`.
- `finisher` uses `best.e.role`.
- `Z.active !== false` — if zone active.
- `zRate`, `minZR`, `endgame`, `safeR`, `dz`, `ux`, `uy`, `urgent` defined before pickup section? Order: currently zone comes after firing/dodge, before Dijkstra/pickup. In my draft, pickup section comes after `press`/`retreating` which is after `findCover` definition... Let's keep the same overall order as original: compute `best`, fire, dodge, zone, Dijkstra helpers, findCover, press/retreating, pickup goal, target/cover/strafe, boss swarm, retreating vector, goal path, separation, dodge add, desiredAngle/steering, move/turn, stuck, say. That works: `ux, uy, urgent` from zone are available.

Wait: in original, pickup goal is computed before `const tgt = ...`, and `press` before pickup. Good.

Let me make sure `goalW` is defined when goal is set (0 otherwise). Set `let goal = null, goalW = 0;` before pickup block.

Also in retreating block, don't null goal if goal is pickup; we can just remove `goal = null;` and rely on adding escape vector; but if goal is a cover point from earlier (computed after pickup), retreating overrides... Actually cover block is after pickup and only sets goal if `!goal`. So if retreating and no pickup, goal stays null. Good. Remove `goal = null;` from retreating block so pickup pathing survives.

Let me write out final code now.

Also note `A.tiles.mudSpeedScale` etc unchanged.

I should keep response concise per tone guidelines but the user explicitly asks for full sections and full code, so output those.

Let me verify the fatal moments claim about fire=false: yes all snapshots show "fire":false. And move flipping: tick 210 move=0.9999, 225 move=-0.79, 240 move=0.7, 255=0.9996, 270=-0.9946, 285=0.9989, 300=0.7, 315=-0.55, 330=0.7 — yes oscillating. Good evidence for velocity smoothing.

One more thought: the `blockedShotRatio` 8.2% (muzzle front 120px steel) is low; the main miss cause is prediction/aim, not walls. Good to mention.

Let me now write the answer.