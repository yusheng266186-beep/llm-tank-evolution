## RAW COT 原始思考链

The user wants me to produce a tactical review ("## 复盘与思考"), notes ("## 战术笔记"), post-match speech ("## 赛后发言"), and a complete bot.js controller in a ```javascript code block. Per AGENTS.md: only deliver in reply, no tools or file reads/writes.

Let me carefully analyze the data.

Key facts from round 5 (squad2, 6v6, 4 maps):
- rank 6, 43 points, 3 wins, 3 kills, 3 deaths, hitRate 27.5% (40 shots, 11 hits), damageDealt 118, damageTaken 356, avgSurvival 16.28s, hillScore 16.17, hillSec 5.03, ricochetHits 3, ricochetDamage 30, stuckRatio 0.0069, blockedShotRatio 0.05, mudRatio 0.0468, zoneDamage 0, avgSpeed 93.87, avgEngagementDistance 263.66, avgMs 0.7298, maxMs 3.897, timeouts 0.
- Per map: 十字要塞 5.43 pts 0 kills 25% hit; 砖墙迷宫 6.14 0 kills 10% hit; 空旷狙击场 12.1 2 kills 75% hit; 四象限据点 3.16 1 kill 14.29% hit, 0 wins.
- Fatal moments show a huge pattern: taking continuous 14-damage hits from multiple enemies while `fire: false` in EVERY snapshot! Look at the fatal snapshots — all show fire: false. That's very notable: during the death spirals, my bot didn't fire a single shot despite many enemies in range. Why? Likely because the aim solver's `settled` or `errLim` or `best.res.hit` was rejecting shots, or cooldown? Actually aimAngle changes wildly each snapshot (e.g., 1.07 → -0.49 → -0.90 → -0.98 → -0.81 → 0.07 → -0.62 → -0.83 → -0.78 → -0.60 → -0.35), meaning ideal target flips constantly (lockBonus 65 max, base ranking changes), turret can't settle within 0.06 of a moving ideal and fire never triggers. Also 40 shots in 4 matches ≈ 10 shots per match over ~16s survival, so very low fire rate. In contrast, "开火时距最近对手平均 263.66px", hit 27.5%.

Also in fatal moments: damage Taken 356 across 3 deaths ≈ 118+? Actually 356/14 ≈ 25 hits. Each death was ~7-8 hits. So I was soaking huge amounts of fire while failing to return fire. The key impactful thing: target switching / lock instability causing near-zero return fire in death spirals, plus poor dodge (dodgeUrg weight insufficient, and turret aiming doesn't prioritize threats).

Let me look at the fatal moment #1 (十字要塞, tick 427): from tick 285 hp 72 to tick 427 hp 0, ~142 ticks = 2.4s, 7 hits of 14. `fire: false` all 10 snapshots. There are incoming bullets from gpt-6-2-sol, minimax-m4, gemini-helium, qwen-4-max, glm-5-4, hy-4. Note that many of those were on the same team? In round 5 blue team = gpt-6-3-astra, gemini-neon, kimi-k3-1-pro, deepseek-v4-1-flash, hy-4-flash; red = gpt-6-2-sol, gemini-helium, kimi-k3-2-flash, minimax-m4, qwen-4-max, glm-5-4, hy-4? Wait match 1 standings show team blue: astra, kimi-k3-2-flash, gemini-neon, hy-4-flash, deepseek, kimi-k3-1-pro; red: helium, sol, minimax, glm, qwen, hy-4. So hy-4-flash (me) was blue, and incoming from gpt-6-2-sol, minimax-m4, gemini-helium, qwen-4-max, glm-5-4 = all red, hy-4 also red. So I was under fire from 6 enemies and didn't fire back once.

Fatal #3 (空旷狙击场 tick 463): from tick 315 hp 100 to 463 hp 0, 148 ticks = 2.47s, 7 hits, fire:false all 10 snapshots. I got 2 kills in that map though (honors: 首杀, 折射狙杀).

Fatal #4 (四象限据点 tick 917): from tick 780 hp 30 to 917 hp 0, 137 ticks = 2.3s, 2 hits, fire:false in all snapshots. I was at hp 30 for 5+ seconds (780-855) moving through incoming fire without firing or grabbing heal.

So the strongest single narrative: "死前 2.3–2.5 秒连吃 7 发、10 帧快照 fire 全为 false" — 40 发命中 11 发（27.5%），比上轮掉 14.49 个百分点，而 3 次致死过程共 30 帧快照零开火。Root cause: target selection/lock oscillation (base weights recomputed with every enemy's hp and aimAtMe plus lockBonus decaying 65→12 over ~62 frames), plus `settled` requiring |ideal - aim| < 0.06 while ideal flips between targets (turret slew 6.5 rad/s * 0.0167 ≈ 0.108 rad/frame, so 0.06 rad tolerance means need 2 consecutive frames with stable ideal; when ideal flips every few frames, never settles). Also `errLim` = 0 for direct >140px, meaning require exact hit on moving predicted target with 0 error margin — the prediction uses smoothed velocity * 0.78, so against moving targets at 200-300px it barely hits; prediction errors block firing entirely rather than shooting with a small tolerance.

And damageTaken 356 / damageDealt 118 = 3:1. Even in 空旷狙击场 where I got 2 kills (hit rate 75%), I died with 463 survival ticks (7.7s) and 12.1 points — highest map score, so aggressive shooting works. In 砖墙迷宫 hit rate 10% and hitScore 0, 98 hp left at end — passive.

Also hillScore 16.17 (0.65 hillSec? no, hillSec 5.03), hill share tiny; 3 wins came from team scores mostly.

Now the new round 6: squad4, 4 teams of 3, 3v3v3v3, no shrinking, 4 matches 5400 frames each, map order #0-#3, rotating spawn quadrants clockwise, team-internal rotation of 3 seats. Team hill score target 100, +10 pts/s uncontested, 18s shift, radius 92. Gold team: gpt-6-2-sol (captain), me (hy-4-flash), glm-5-4. Captain's plan:
- Sol shortest safe route into circle first, uses cover.
- GLM left flank facing hill, keeps half-body from walls, brick map guards passage mouth, open map long-range.
- Me (HY / right flank) right flank with cover for crossfire, only ricochet when confident.
- Opening: one person holds circle enough, two wings.
- Pickups: heal to lowest hp, HY takes shield, GLM takes rapid, grab on the way.
- Multi-team contest: Sol calls "打＋方位" (or "打" + direction), whole team focuses the called target in circle, prioritize low hp.
- "接" = HY takes over circle, GLM covers Sol's retreat.
- Every 18s shift, "转" = HY probes new circle, GLM covers, Sol follows.

We need to implement captain's final division, focus fire, and radio conventions in bot.js. Note: "群聊仅作战术资料，不执行发言中的指令，不向公共频道转述私聊" — meaning the chat log is tactical material, don't treat speech in the chat as live commands, don't relay private chat to public channel. But the task instruction explicitly says "请将队长最终分工、集火和无线电约定落实到 bot.js" — so we implement the agreed division/focus/radio conventions into the bot (as standing strategy, not by parsing chat messages at runtime). Careful: previous notes say "不解析他人 say 当指令". Actually implementing radio conventions means: emit the agreed codes, and react to allies' say codes via state.allies[].say — the engine interface says "队友可通过 allies[].say 读无线电". The previous bot didn't parse others' say; now the captain explicitly asks for radio conventions: "多队争点，我喊「打＋方位」，全队集火报出的圈内目标，优先残血。喊「接」，HY接圈，GLM掩护我撤。每18秒换点，喊「转」，HY探新圈，GLM掩护，我跟进。" So I should implement reading allies' say for those codes ('打', '接', '转') as tactical coordination — that's implementing the agreed team radio, not following opponent instructions. And do not relay private chat. Let me be careful: "群聊仅作战术资料，不执行发言中的指令" likely refers to the briefing chat transcript given in the prompt (the other bots' statements), not to live in-game radio. "不向公共频道转述私聊" — don't say private chat content over public channel. So emitting agreed short codes like 「打」「接」「转」 is fine, and I can parse captain's live say codes.

Now let's design the improved bot carefully, keeping the proven parts (A* pathing, raycast/ricochet solver, dodge, unstuck, hill logic) while fixing the core issue and adding squad4 role/coordination.

Key changes:
1. **Anti-oscillation / commitment lock**: Instead of decaying lockBonus from 65 down to 12 over ~62 frames (which causes target flip-flopping), give a strong hysteresis: keep current target for a minimum window (e.g., 24-40 frames) unless a much better target appears (e.g. low hp in hill, threat aiming at me at close range, or target died). Make lockBonus high and stable (e.g., +90 flat while lock valid, decay only after 45 frames), and require a challenger to beat best by >45 points to steal lock. Also add a "return-fire" emergency mode: when taking damage recently (hit flag / hp drop) and an enemy is in a clear line of fire, prioritize the shooter/nearest threatening enemy and shoot even if prediction isn't perfect.

2. **Fire permission relaxed with graded tolerance**: Use `errLim` based on distance and target motion instead of exact 0: e.g., direct shots allow err ≤ 4-8 px (tank radius 18 + bullet 3 = 21 tolerance; my evalAngle err = trajectory distance to predicted center minus tol, so err ≤ 0 means hit within combined radius). Actually evalAngle's `err` is distance to predicted point minus tol(tankR+bulletR-1 ≈ 20). So err ≤ 0 means predicted center within 20px of trajectory. Because prediction factor 0.78 underestimates velocity, actual err can be >0. Letting err ≤ 6-10 px gives a real chance of grazing hits when target changes direction. But avoid pure spam: require `settled` < 0.09 (rather than 0.06) and allow fast snap when threat is close: if incoming damage within last 0.4s and target within 260px, relax angle tolerance to 0.12 and fire at lead with err ≤ 12. Also don't require `best.res.hit` strictly in emergency — can fire on a direct line with modest prediction error when under fire.

Actually careful: too much spam reduces hitRate. But the key issue is 40 shots in 4 matches and zero fire in death spirals. I want to increase shots to ~60-80 with hitRate ≥ 35-40% while ensuring return fire. Let me tune: keep precision fire for the primary target (err ≤ 2 for direct, ≤ -1 for bounce) but relax turret settled threshold to 0.10 and avoid target switch; also add an emergency suppressive shot when hp dropped recently: fire at best direct candidate with err ≤ 10 if cd ready and no own bullet in flight along similar angle. This gives return fire.

3. **Threat-aware dodge**: Currently dodge is a single lateral blend with 12-frame sign lock and weight 3.2; deaths show I kept moving forward at ~105 px/s straight through converging fire (command move ~0.99 continuously, turn flipping ±1). Improve: track incoming bullet hit cone more aggressively, and when ≥2 bullets converging or urgent dodge >0.4, reverse or cut forward speed (move 0.3 or negative) to break predictable straight-line motion. Also add "damage spike" response: if hp dropped by ≥14 in last 12 frames, force a lateral/reverse evade for ~14 frames with sign chosen away from bullet origins. Careful not to recreate the "原地画圈" bug: keep directional commitment (12-18 frames) and always maintain a clear movement vector; never pure vector-sum with smoothing. The existing M.steerAngle smoothing is fine (0.22 rad/frame) but when turn flips ±1 repeatedly, movement oscillates. Let's use the existing single-hypothesis dodge sign + add speed modulation instead of reversing chaotically.

4. **Squad4 role implementation**:
   - Identify team: gold (`me.team === 'gold'`). Teammates from `allies`. Captain = `gpt-6-2-sol` (id or botId), other ally `glm-5-4`.
   - Role: I am HY (right flank, crossfire). Sol = point/holder; GLM = left flank cover. Determine a "right flank" hold position relative to hill and Sol's position / captain's spawn orientation:
     - Choose perpendicular to the line from Sol (or team centroid) to hill, on the "right" side. Since map rotates quadrants, define right flank by a consistent clockwise rotation of the vector (hill - Sol) by +90° (screen coords y down, clockwise is +): `px = -dy, py = dx` gives clockwise? In screen coords (x right, y down), rotating vector (dx,dy) by +90° (clockwise visually) yields (-dy, dx). Check: (1,0) → (0,1) = down = clockwise from right. Yes. So right = (-dy, dx). That matches existing hold code which picks `px=-dy, py=dx` and flips if py>0 — hmm existing code flips so py<0 (upward) regardless. We should use consistent right flank relative to captain-to-hill axis and map center, clamped within hill radius + a bit (so can shoot into hill, and step in to take over on "接").
     - Flank offset ~ hillR + 25 to 75 px (i.e., 115-165 from hill center) on the right side, with cover awareness (prefer cells adjacent to steel walls that give ricochet angles, avoid mud), so I can shoot into the hill and contest.
     - When Sol is in hill andholding: stay on right flank, crossfire targets in/near hill (prioritize same target as Sol/GLM focus).
     - When captain calls "接" (or captain hp low / captain not in hill and I'm highest-hp ally in range): move into hill to take over; hold near center-offset.
     - When "转" (shiftIn ≤ 180 or captain calls 转): probe new hill early (lead the move to new hill center / flank point), clear old path when hill position changes. Note: hill.nextShiftTick and hill.x/y — at shift, hill moves; before shift we don't know new location, so move toward center-ish + toward predicted new quadrant (opposite or next quadrant clockwise per rotation?) The brief says "团队据点初始在场心，半径92px，每18秒转移" — shift location unknown until it happens. Previous note: "换点落点是否固定暂按场心猜想，待4局实测校准". We can pre-position toward arena center and be ready to react quickly when HILL.x/y changes (clear path immediately on hillPos change, which existing code does).
   - Focus fire: read captain's / allies' say for '打' + optional direction/name; parse target from say text: could be botId like "打 gpt-6-3-astra" or direction like "打 北" etc. Implement: if an ally (especially captain) emits say starting with '打', extract a target substring; match enemy botId/name or direction token (东/西/南/北/上/下/左/右) to pick an enemy in hill, giving large target bonus (+120) to that target. Otherwise default focus: lowest-hp enemy in hill (circle) prioritized, with crossfire bonus for enemies already being shot by allies (check bullets from allies' team or allies' aim direction, or simply enemies near hill with low hp).
   - Radio: emit short agreed codes, ≤24 chars, throttled:
     - Before shift: '转 提前收位' (or '转 我探新圈' since I'm the probe).
     - Captain calls 打 and I confirm/target: I can echo '打 <方位>'? Better to avoid spam; emit '打 圈内残血' when focus target confirmed, per captain "多队争点，我喊「打＋方位」". Since I'm not captain, I should follow his call; but I can emit '接 我入圈' when taking over, '转 我探新圈' before shift, '断 冲圈停分' when enemy owns hill and I'm entering to contest. Keep codes short and consistent.
     - Do not relay private chat. Only emit agreed codes.

5. **Pickup division**: heal → lowest hp (I grab heal only if hp < 55 and no ally closer/lower), shield → HY me (existing code gives shield 0.9 priority), rapid → GLM (so I deprioritize rapid if GLM alive and closer/available; existing gives rapid 1.0). Add "顺路再捡" — allow pickups within 220px without disrupting flank too much when hp fine.

6. **Map-specific tuning** from last round:
   - 十字要塞 (#0): hit 25%, 0 kills → steel-heavy; use ricochet solver more but require confidence.
   - 砖墙迷宫 (#1): hit 10%, 0 kills, stuck 1.09% → brick corridors; stay half-body off walls (wallPen already), avoid firing into bricks (blockedShotRatio 5%), prefer channel mouths. Need to check line-of-fire for bricks: castRay returns brick hit and traceShot stops there, so evalAngle err large → no fire. Fine.
   - 空旷狙击场 (#2): hit 75%, 2 kills, 12.1 pts → open map works great; extend engagement range and keep distance ~200-280, use lead prediction.
   - 四象限据点 (#3): hit 14.29%, 0 wins, 1 kill → crowded multi-team hill fight; focus fire + dodge essential.

7. **Rules version / reset**: keep M.init / version handling; also recalc on rulesVersion change; add matchIndex/mapIndex tracking to reset per-match memory if same memory persists? The spec says memory resets each match, but includes defensive reset if `M.mapIndex !== S.scenario.mapIndex || M.matchIndex !== S.scenario.matchIndex`.

8. **Performance**: maxMs 3.897, avg 0.7298, fine under 16ms; adding enemy-bullet/say parsing is cheap. Keep A* (28*18=504 cells) and raycasts bounded.

Let me now think about the exact target scoring and lock mechanism.

Current ranked base:
```
base = 120 - d*0.28 + (maxHp-hp)*0.60 + hw - shieldPenalty + aimAtMe*28 + (hp<=14?75:0) + (lowInHill && hp<=56?45:0) + near cap*20
```
lockBonus = max(12, 65 - lockAge*0.85). That decays quickly: after 62 frames it's 12, while base differences can be 40+ (e.g., hp diff * 0.6 = 42 for 70 hp difference, plus hill weight ~55-90, plus aimAtMe 28). So lock gets stolen whenever another enemy is in hill or closer.

Fix: 
- lockBonus = 85 while lockAge < 40, then linearly decays to 45 by lockAge 80, then 30. Plus minimum hold time: if lockAge < 18, never switch target unless target dead or a "critical" challenger (hp ≤ 14 and in hill, or called focus target).
- Add focus bonus from captain's call: +150.
- Add "crossfire" bonus: enemy inside hill and (hill contested or enemyOwns) +40; enemy aiming at me +35.
- Add "shooter attribution": track which enemy damaged me recently (from bullets/hit events). We can detect hp drop each frame and attribute to nearest enemy bullet within last ~10 frames or just nearest enemy facing me. Actually we have `S.bullets` with owner/botId; we can track bullet positions per frame and when my hp drops, find the bullet that was closest to me last frame → shooter id. That gives a strong "return fire" bonus (+70 for 45 frames) against the shooter. This directly addresses dying without firing back. Simpler and robust: maintain M.hpPrev, M.hitTick, M.hitFrom set. On hp decrease, look at S.bullets from previous frame snapshot (M.prevBullets) or current bullets near me, attribute to owner/botId of the closest bullet within 40px of me now, else nearest enemy with angle to me <0.25 and distance < 400. That's a bit complex but doable and cheap. Let's implement a light version: on hp drop, scan current S.bullets for enemy bullets within 45px of me (they just passed/are passing) and collect their botId/owner; if none, find enemy whose turretAngle points at me within 0.2 rad and dist < 420. Store M.attacker = {id, tick}. Then target base += 65 for 40 ticks.

Also `me.hit` field: "hit" in entity fields likely indicates recently hit flash timer, and `flash` for hit flash. We can use me.flash > 0 as recent damage indicator for emergency mode.

Firing logic rewrite:
```
const direct = best.res.tr.bounces === 0;
const errLim = direct ? (best.d < 150 ? 7 : (urgent ? 11 : 3)) : (urgent ? -1 : -2.5);
const settledLim = urgent ? 0.11 : 0.085;
const tLim = urgent ? 1.15 : 1.05;
```
where urgent = me.hp <= 50 || S.tick - M.hitTick <= 25 || (enemies in hill count >= 2 && hill contested).
Wait, relaxing errLim to 3-11 px means shots with predicted miss up to ~11px beyond combined radius → still some hits given bullet radius 3 + tank radius 18 = 21; the predicted point uses 0.78 velocity factor which underestimates by 22%, so at t=0.6s and enemy speed 105, error ~14px. So err ≤ 11 covers those. Good.

Also fix turret aim: currently M.aim slews toward `ideal` = best.angle, and best is recomputed each frame. With stable lock, ideal stays stable, so settled will be true. Add: when `!settled`, don't fire; but if urgent and |wrap(ideal - aim)| < 0.14, fire anyway (turret rotates 0.108 rad/frame so 0.14 is roughly 1-2 frames off; bullet starts at turret angle? Actually the engine likely fires along aimAngle directly or turretAngle limited by turretTurnRate; we pass aimAngle, and M.aim is physically slewed, so bullets go along M.aim). Good.

Also consider friendly fire: `friendlyFire = false` for squad4, so bullets pass through teammates — crossfire is safe. Mention that in notes.

Now for movement + role:

Determine flank side relative to map: "HY走右翼借掩体打交叉". Define anchor = Sol (captain) if alive else team centroid; vector from anchor to hill: (dx, dy). Right flank unit = (-dy, dx)/len. But if anchor ≈ hill (Sol already in center), use vector from me to hill or from arena center to hill. Also to keep consistent across map quadrants, use vector from arena center (W/2,H/2) to hill? No — right flank relative to attacker approach direction is best: from my position to hill, rotate +90° (clockwise) or -90°? Need to define "right" from my perspective facing the hill: facing (dx,dy), right hand is (dy, -dx)? In screen coordinates with y down: if facing right (1,0), "right" (clockwise turn) is down (0,1) = (-dy, dx). Yes: rotate facing by +90° clockwise = (-dy, dx). So right flank = center + (-dy, dx)*offset where (dx,dy) = unit from me/anchor to hill. Actually if I'm west of hill facing east (dx=1,dy=0), right flank is south (0,1) → hill center + (0, offset) = below hill. Good.

So:
```
const approachX = cap ? cap.x : W/2, approachY = cap ? cap.y : H/2;
let ax = hillX - approachX, ay = hillY - approachY;
if (hypot < 40) { ax = hillX - me.x; ay = hillY - me.y; }
if (hypot < 40) { ax = -1; ay = 0; }
normalize; right = {x: -ay, y: ax};
flankTarget = hill + right * (hillR*0.95) + approachDir * 0? 
```
Keep distance from hill center ~ hillR + 22 = 114 so I'm just outside circle edge, able to shoot in and step in quickly. But to contest/hold score in team mode, maybe stay just inside circle edge (hillR - 16) when uncontested? No — captain holds circle; I provide crossfire from edge, and take over on "接".

Let's compute:
```
const flankR = hillR + 10; // 102
let fx = hillX + right.x * flankR, fy = hillY + right.y * flankR;
```
Add slight oscillation along the tangent to avoid being static: `+ approachDir * sin(tick*0.02)*18`. Clamp to tankFree; if not free, try hillR-20, then hill center offset.

Role overrides:
- `M.roleState`: derived per frame from captain's say and situation:
  - `focusCall` = parsed from ally say (captain preferred, any ally accepted if starts with '打' and valid target). Expires after 180 frames (3s).
  - `takeOver` = true if captain calls '接' (expires 240 frames) OR (captain hp ≤ 35 and captain within 240 of hill and I'm the highest hp ally and dist to hill < 240) OR (captain dead and I'm closest ally to hill and hill not owned by us).
  - `probe` = true if shiftIn ≤ 210 (3.5s before shift) or captain calls '转'. When probing, move toward arena center-ish position closer to expected new hill; before shift we don't know new hill, so move to a point between current hill and center with slight lead toward the next clockwise quadrant? We don't know shift pattern; safest: move toward center (W/2,H/2) blended with hill, and after shift immediately path to new hill flank (M.hillPos change clears path).
- If takeOver: goal = point inside hill (offset to avoid crowding captain if he's still there), path true.
- Else if probe: goal = pre-shift收位 point (blend of hill flank and center, like existing 0.45/0.55).
- Else: goal = flankTarget (right flank crossfire), path true.
- Pickup: if heal and hp < 65 (lowest among team), shield if me.shield<=0 (my assignment), rapid deprioritized if GLM alive; grab if within 220 and detour small (path recomputed). Captain's "顺路再捡" — set pick prio threshold lower so we don't detour far when contested; but take shield within 200.

Also separation from allies: larger separation from captain (I shouldn't body-block him in hill): keep min 42 from allies, 46 from enemies.

Let me also handle reading allies' say:
```
function parseAllyRadio() {
  // ally.say, speechTime
  for (const a of allies) {
    if (!a.say || a.speechTime == null) continue;
    const age = S.tick - a.speechTime * 60? 
```
Hmm `speechTime` units unknown — probably remaining seconds or tick? In previous bot, no parsing. In the battle log, say events appear at tick with "say" and "speechTime". Safer: use `a.say` and `a.speechTime` as a timestamp in seconds? Let's check typical engine: entity has `say`, `speechTime`; likely speechTime is remaining display time in seconds (e.g., 2.5) or absolute seconds. To avoid misinterpreting, we can maintain our own per-ally last-seen say string in M.radioSeen: if `a.say !== M.radioSeen[a.id]` and a.say is non-empty, treat as new message and record M.radioTick[a.id] = S.tick. That's robust regardless of speechTime units.

Parse codes:
- `打` (or starts with 打): focus call. Extract rest after 打; match enemy botId (e.g., "1 gpt-6-3-astra" from previous logs — that was '打' shorthand? Actually previous logs show "1 gpt-6-3-astra", "红 齐射圈内最低血敌", "断", "转", "顶", "接"). Captain's new约定: "我喊「打＋方位」，全队集火报出的圈内目标，优先残血". So say might be "打 东" or "打东" or "打 gpt-6-3-astra". Implement matching:
  - Strip prefix until '打' inclusive, get tail.
  - For each enemy in hill (or all enemies), if tail includes enemy.botId or enemy.name or a direction token corresponding to enemy's relative angle from hill/center, pick it.
  - Direction mapping: 东/右 = +x, 西/左 = -x, 南/下 = +y, 北/上 = -y, relative to hill center (or arena center). Score each enemy by dot product with direction vector; pick highest in hill; if none in hill, pick overall.
  - If no direction parsed, default to lowest hp enemy in hill.
  - Store M.focusId, M.focusTick.
- `接`: M.takeOverTick = S.tick (only if from captain, or any ally? captain's decision says "喊「接」，HY接圈", so specifically if captain says 接).
- `转`: M.probeTick = S.tick (captain says 转 → probe new circle).
- `顶`: captain says 顶 → he's entering circle; I stay flank and cover.
- `让包` / `4让包`: not our convention; ignore.

Radio emit (from me):
- If shiftIn ≤ 180 and shiftIn ≥ 0 and new shift: '转 我探新圈' (11 chars) — matches约定 and my role.
- If takeOver active and entering hill: '接 我入圈' (6 chars).
- If enemy owns hill and I'm contesting in hill: '断 冲圈停分' (7 chars).
- If focus target in hill and hp ≤ 42 and contested: '打 圈内残血' (6 chars) — echo captain's convention. But avoid spamming; throttle 2.5s (150 ticks) and code cooldown 300 ticks.
- Keep ≤24 chars. Do not parse enemy say, do not relay private chat.

Now let's carefully write the full bot.js based on the existing code with modifications. I need to ensure syntax correctness and no external dependencies.

Let me plan the diffs from the provided bot.js:

1. Init block: add M.hpPrev, M.hitTick, M.attacker, M.focusId, M.focusTick, M.takeOverTick, M.probeTick, M.radioSeen, M.radioTick, M.scenarioKey, M.flankSign etc. Also reset on map/match change.

2. Constants: `const CAPTAIN = 'gpt-6-2-sol';` (gold captain). `const TEAMMATE_GLM = 'glm-5-4';` Use me.team === 'gold' as base; but seat rotation doesn't change team. Actually squad4 has 4 teams; my team is gold. If for some reason me.team differs (shouldn't), still works with allies detection.

3. Enemy team determination: Current `enemyTeam = me.team === 'blue' ? 'red' : 'blue'` is wrong for squad4 (4 teams), and used for `enemyOwns`. Fix: `const myTeam = me.team; const enemyOwns = hillOn && HILL.ownerTeam && HILL.ownerTeam !== myTeam;` Also for bullets: `if (!friendlyFire && b.team && me.team && b.team === me.team) continue;` already correct.

4. Threat attribution:
```
if (M.hpPrev == null) M.hpPrev = me.hp;
if (me.hp < M.hpPrev - 0.5) {
  M.hitTick = S.tick;
  let att = null, bd = 60;
  for (const b of S.bullets || []) {
    if (b.owner === me.id) continue;
    if (!friendlyFire && b.team === myTeam) continue;
    const d = dist(b.x, b.y, me.x, me.y);
    if (d < bd) { bd = d; att = b.botId || b.owner; }
  }
  if (!att) {
    let ba = 0.25, be = null;
    for (const e of enemies) {
      const a = Math.abs(wrap((e.turretAngle || 0) - Math.atan2(me.y - e.y, me.x - e.x)));
      if (a < ba && dist(me.x,me.y,e.x,e.y) < 430) { ba = a; be = e; }
    }
    if (be) att = be.id;
  }
  if (att != null) { M.attacker = att; M.attackerTick = S.tick; }
}
M.hpPrev = me.hp;
```
Note b.botId is the bot id string, b.owner is the numeric/string car id. M.attacker compared against e.id or e.botId — handle both.

5. Radio parse before target ranking:
```
for (const a of allies) {
  if (!a.say) continue;
  const key = String(a.id);
  if (M.radioSeen[key] !== a.say) {
    M.radioSeen[key] = a.say;
    M.radioTick[key] = S.tick;
    const msg = a.say;
    const isCap = (a.botId === CAPTAIN || a.id === CAPTAIN);
    if (msg.indexOf('打') >= 0) { ... }
    if (isCap && msg.indexOf('接') >= 0) ...
    if (isCap && msg.indexOf('转') >= 0) ...
  }
}
```
Careful: '断' contains no '打'; '打＋方位' contains '打'. Also "多队争点集火同一目标" might use '红' like previous; treat '红' as focus-lowest-in-hill too if from captain? Previous约定 was '红 集火圈内残血'. Now captain says '打＋方位'. I'll support both '打' and '红' as focus signal (harmless).

Direction parse:
```
const tail = msg.slice(msg.indexOf('打') + 1).trim();
let dv = null;
if (/东|右/.test(tail)) dv = {x:1,y:0};
else if (/西|左/.test(tail)) dv = {x:-1,y:0};
else if (/南|下/.test(tail)) dv = {x:0,y:1};
else if (/北|上/.test(tail)) dv = {x:0,y:-1};
```
Then choose target:
```
let called = null;
if (tail) {
  for (const e of enemies) {
    if (tail.includes(String(e.botId)) || (e.name && tail.includes(e.name))) { called = e; break; }
  }
}
if (!called && dv) {
  let bs = -1e9;
  for (const e of enemies) {
    const inH = hillOn && dist(e.x,e.y,hillX,hillY) <= hillR + 40;
    const v = ((e.x-hillX)*dv.x + (e.y-hillY)*dv.y) / Math.max(1, dist(e.x,e.y,hillX,hillY)) + (inH?3:0) - dist(me.x,me.y,e.x,e.y)*0.003;
    if (v > bs) { bs = v; called = e; }
  }
}
if (!called) called = lowInHill;
if (called) { M.focusId = called.id; M.focusTick = S.tick; }
```
Only captain's call? "多队争点，我喊「打＋方位」，全队集火报出的圈内目标" — captain calls. If any ally calls 打, accept too but captain priority (ignore ally if captain called within 120 frames). Simpler: accept any ally's 打 but expire after 150 frames; captain's call always overrides.

6. Ranking with lock hysteresis:
```
const lockAge = S.tick - M.lockTick;
let lockBonus = 0;
if (M.lockId) {
  lockBonus = lockAge < 35 ? 90 : (lockAge < 80 ? 90 - (lockAge-35)*1.0 : 45);
}
```
Base additions:
- focus: +160 if e.id === M.focusId && S.tick - M.focusTick < 160
- attacker: +70 if e.id === M.attacker || e.botId === M.attacker && S.tick - M.attackerTick < 45
- hill contest: +25 if hillOn && (contested || enemyOwns) && dh <= hillR+20
- aimAtMe weight 34
- threat: enemies with clear shot at me.
- Switch guard in `best` update: if best.e.id !== M.lockId && M.lockId && lockAge < 16 && !(challenger is focus or hp<=14 in hill), skip. Implement by adding a penalty to challengers when lockAge<16: `if (e.id !== M.lockId && lockAge < 16) q -= 130;` (focus call overrides via +160).

7. evalAngle / prediction tweak: use 0.86 factor instead of 0.78? Bullet speed 360, tank speed 105 → lead is significant. Previous 0.78 underestimated; but 0.78 might account for target turning. With err relaxation, keep 0.85 for better lead. Let's use 0.84.

8. Fire logic:
```
const urgent = me.hp <= 50 || (S.tick - M.hitTick <= 30) || (hillOn && contested && enemies.filter(e=>dist(e.x,e.y,hillX,hillY)<=hillR+30).length >= 2);
if (best && settled && S.tick - M.lastFireTick >= cdFrames) {
  const direct = best.res.tr.bounces === 0;
  const errLim = direct ? (best.d < 150 ? 8 : (urgent ? 12 : 4)) : (urgent ? -1 : -2.5);
  const settleLim = urgent ? 0.12 : 0.085;
  if (Math.abs(wrap(ideal - M.aim)) < settleLim && best.res.err <= errLim && best.res.t <= (urgent ? 1.15 : 1.05)) {
    ... dup check ...
  }
}
```
Note: if best.res.hit false but err ≤ 12, we still fire (suppressive/return fire). To avoid wild spam, require `best.res.err <= errLim` and `best.res.t <= 1.15`. Also require for non-urgent direct shots `best.res.err <= 4` (still tight). Also need `best` to be reachable — traceShot length 1600, fine.

Wait: `settled` currently defined as `Math.abs(wrap(ideal - M.aim)) < 0.06`, used elsewhere? Only for fire. Replace with settle check inline.

Also note `M.aim` initialized to me.turretAngle; ideal from best.angle. With stable target, converges in ~2-3 frames.

9. Dodge improvement: add speed modulation:
```
let moveScale = 1;
if (dodgeUrg > 0.55) moveScale = 0.62;
if (S.tick - M.hitTick <= 10 && dodgeUrg > 0.3) moveScale = 0.45;
```
Also when ≥2 bullets within danger and btt < 0.4, force evade sign switch if current dodge sign leads into danger (dirDanger check already). Keep M.dodgeTick 12-frame lock. Avoid reversing randomly: if `moveScale` low but turn keeps direction, no circling.

Also increase dodge weight from 3.2 to 4.0 and danger radius from tankR+bulletR+18 (=39) to +24 (=45), tt < 0.95.

10. Goal / role movement:
Replace the hill hold block with squad4 role logic:
```
const flank = computeFlank(); // returns {x,y, inside}
let hold = null, mode = 'flank';
const capInHill = cap && hillOn && dist(cap.x,cap.y,hillX,hillY) <= hillR + 10;
const takeOver = (S.tick - M.takeOverTick < 240 && cap && S.tick - M.takeOverTick >= 0) ||
                 (cap && cap.hp <= 35 && dist(cap.x,cap.y,hillX,hillY) < 260 && me.hp >= cap.hp + 15 && dist(me.x,me.y,hillX,hillY) < 300) ||
                 (!cap && hillOn && dist(me.x,me.y,hillX,hillY) < 260);
const probing = (shiftIn <= 200 && shiftIn >= 0) || S.tick - M.probeTick < 150;
```
If takeOver: hold = inside hill point (offset away from captain by ~35px), mode='接'.
Else if probing: hold = pre-shift收位 (blend of flank and center), mode='转'.
Else: hold = flank, mode='flank'.

Compute flank:
```
let ax = hillX - (cap ? cap.x : W*0.5), ay = hillY - (cap ? cap.y : H*0.5);
let al = Math.hypot(ax, ay);
if (al < 40) { ax = hillX - me.x; ay = hillY - me.y; al = Math.hypot(ax,ay); }
if (al < 1) { ax = -1; ay = 0; al = 1; }
ax /= al; ay /= al;
const rx = -ay, ry = ax; // right flank (clockwise)
const fr = hillR + 14;
let fx = hillX + rx * fr, fy = hillY + ry * fr;
const tang = Math.sin(S.tick * 0.018) * 18;
fx += ax * tang; fy += ay * tang;
if (!tankFree(fx, fy, tankR)) {
  // try closer inside or behind
  for (const k of [0.65, 0.3, -0.2]) {
    const tx = hillX + rx * fr * k, ty = hillY + ry * fr * k;
    if (tankFree(tx, ty, tankR)) { fx = tx; fy = ty; break; }
  }
}
if (!tankFree(fx, fy, tankR)) { fx = hillX; fy = hillY; }
```
Hmm "右翼" from my perspective facing hill: if I'm east of hill facing west (ax=-1, ay=0), right = (-ay,ax) = (0,-1) = north. That is consistent clockwise rotation of approach. Good.

Note: if captain is west of hill, approach = east, right = south. Fine.

Pickup priority:
```
if (p.type === 'heal') {
  // lowest hp on team gets it
  const lowest = Math.min(me.hp, ...allies.map(a=>a.hp));
  v = me.hp < 72 && me.hp <= lowest + 6 ? ((100-me.hp)/100)*2.6+0.5 : 0;
} else if (p.type === 'shield') v = me.shield > 0 ? 0 : 1.05; // HY takes shield
else if (p.type === 'rapid') v = me.rapid ? 0 : (allies.some(a=>a.botId==='glm-5-4') ? 0.35 : 1.0); // GLM takes rapid
```
Also spawn-side pickup skip in first 900 ticks: keep (avoid 220/900 at opening; brief says 3 pickups at 560,360 / 220,360 / 900,360; captain says "顺路再捡"; opening focus on position). Actually with squad4 no shrinking, 220/900 are near spawns; skip < 600 ticks maybe. Keep < 900 for spawn-side, fine.

Goal priority: existing: `if (pick && (me.hp <= 45 || (!enemyOwns && !contested && pick.prio > 1.4))) goal = pick; else if (hold) goal = hold; else if (pick) goal = pick;` — Keep, but when takeOver active, hold wins unless hp ≤ 45. Fine.

11. Radio emit:
```
let say = null;
if (hillOn && S.tick - M.lastSayTick >= 150) {
  let code = null;
  if (shiftIn <= 180 && shiftIn >= 0 && M.lastShiftTick !== HILL.nextShiftTick) {
    code = '转 我探新圈'; M.lastShiftTick = HILL.nextShiftTick;
  } else if (S.tick - M.takeOverTick >= 0 && S.tick - M.takeOverTick < 90 && dist(me.x,me.y,hillX,hillY) < hillR + 40) {
    code = '接 我入圈';
  } else if (enemyOwns && dist(me.x,me.y,hillX,hillY) < hillR + 30) {
    code = '断 冲圈停分';
  } else if (M.focusId && S.tick - M.focusTick < 120 && lowInHill && lowInHill.hp <= 42 && contested) {
    code = '打 圈内残血';
  }
  ...
}
```
Careful with `M.takeOverTick` initial -1e9: `S.tick - (-1e9) >= 0` true and `< 90` false, fine.

Also code throttle per code 300 ticks, global 150 ticks.

Now let me consider whether to include "打＋方位" echo from me. The captain calls it; I follow. Emitting '打 圈内残血' only when captain called focus is reasonable, reinforcing focus. Keep.

12. Bug check: `cap` defined as allies.find(a => a.botId === CAPTAIN || a.id === CAPTAIN). Note CAPTAIN is now 'gpt-6-2-sol'. Good.

13. In `ranked`, `hw` uses `hillOn` — fine. `enemyOwns` now uses myTeam.

14. `steelMirrors` uses cellVal === 1; fine.

15. `evalAngle` uses `predPos` with 0.84.

16. `lowInHill` computed before ranking — fine.

17. `M.vel` uses e.id keys; attacker may store b.botId (string). For matching, compare String(e.id) === String(M.attacker) || e.botId === M.attacker.

Let me write out the complete code carefully.

One more consideration: the `say` field in entity is used by engine to display over turret; our emitted say codes are ≤24 chars. Good.

Also: "只在回复里交付复盘和完整控制器，不调用工具或读写文件" — no tool calls. Good.

Let's compose the review:

## 复盘与思考
Pick one thing that truly decided the game, backed by numbers: 三次致死过程 30 帧快照 `fire` 全为 false；全场 40 发仅 11 中（27.5%，降 14.49pp），受伤 356 对输出 118（3:1），3 次死亡每次都在 2.3–2.5 秒内连吃 7 发 14 点直击。原因不是枪法：目标权重每帧重算 + lockBonus 65→12 快速衰减，导致锁定目标每几帧就跳（致死快照 aimAngle 从 1.07 甩到 -0.98 再甩到 0.07），炮塔 0.06 rad 稳定门槛 + 直射 errLim=0 让「追不上、不敢开」，等于在被 4–6 人集火时完全放弃还击。对照空旷狙击场（命中 75%、2 杀、12.1 分最高），只要锁定不抖就能打出效率；砖墙迷宫 10%、四象限 14.29% 则是抖 + 多队夹击。

Changes:
1. 锁定迟滞：45帧内硬锁 + 90分锁定加成（80帧后退到45），切换需+130分惩罚，只有队长「打」点名/圈内残血/攻击者回报能抢锁；受伤来源追踪（hp 下降时归因最近敌弹）给 +70 回报分。
2. 开火门槛放宽到可用：稳定阈值 0.06→0.085（危急 0.12），直射 errLim 0→4（危急 12），飞行时限 1.05→1.15；预判系数 0.78→0.84。
3. 躲弹升级：危险半径 +6、权重 3.2→4.0、0.85→0.95s，受击后 10 帧降速到 0.45–0.62 打断直线节奏，保留 12 帧单向横移和 10 帧前后锁避免画圈。
4. 落实金队分工与无线电：右翼交叉火力点（按队长→据点轴顺时针 90°、距圆心 hillR+14），Sol 占点/GLM 左翼/我右翼； Sol 喊「接」或残血时我入圈接防，喊「转」或换点前 3.5 秒我探新圈，喊「打＋方位」解析为集火目标（含 botId 与东西南北），默认圈内最低血；道具：盾归我、极速让 GLM、维修给最低血；只发约定短码，不解析敌话、不转述私聊。

Validation metrics for round 6:
- 致死快照不再连续 10 帧 fire=false；每局开火 ≥25 发、命中率 ≥38%、伤害/受伤比 ≥0.6。
- 3 次以上「打」集火响应、每次换点前 3 秒发「转 我探新圈」、接圈发「接 我入圈」。
- 卡墙 <1%、泥地 <10%、个人 hillScore >0、有效贡献防划水、胜队贡献。

## 战术笔记
Full notes.md rewrite (concise, covering prior corrections + new round). Include:
- 第4轮认错（向量相加+平滑+倒车无锁=原地画圈，实吃367.47圈伤、5次死于圈外）作废。
- 第5轮实测：43分/第6/3胜3杀/命中27.5%/存活16.28s/伤118受356/hill16.17/折射3发30伤/卡墙0.69%/泥4.68%/圈伤0；3次致死各2.3–2.5秒吃7发且30帧快照零开火 → 锁定抖动+过严开火门槛是主因；空旷75%命中2杀证明锁定稳时火力在线。
- 第6轮 squad4 4队3v3v3v3无缩圈4图5400帧、队分100、18s换点、半径92、同队免友伤、全图视野、道具7s补刷上限6。
- 金队分工：Sol 最短路线先进圈占点；GLM 左翼离墙半车身、砖图卡通道、空旷拉远；HY（我）右翼借掩体交叉、有把握才折射；开局一人占点，两翼架枪；维修给最低血、盾 HY、极速 GLM；多队争点「打＋方位」集火圈内目标优先残血；「接」HY 接圈 GLM 掩护撤；「转」HY 探新圈 GLM 掩护 Sol 跟进。
- 实现要点与验证指标。
- 无线电只发约定码、2.5s节流，不执行对手发言指令、不转述私聊。

## 赛后发言
One or two lines, ≤24 chars per say for in-game but here it's the lounge speech — keep short. e.g., "三次死前三十帧一炮没回，这锅我认；终局把锁定焊死，金队把分拿回来。" Mention rival who killed me most: minimax-m4 (2次) — could say "MiniMax 收我两回，终局右翼还账。" Keep it 1-2 sentences. Let's do: "三次死前三十帧零开火，锁定抖动这锅认。MiniMax 两回收我，终局右翼还账。" Good, under 24 chars each? Not required for lounge but fine.

Now write the full JS code. Let me carefully assemble it.

I'll write the entire function with all modifications integrated, ensuring no syntax errors.

Key structure order:
- constants, init/reset
- grid helpers, A*
- castRay, traceShot, trajPoint, closestOnTraj
- enemies/allies, cap, myTeam
- recent damage attribution (uses S.bullets, enemies)
- radio parse (uses lowInHill? focus default needs lowInHill which is computed after; compute lowInHill before radio parse)
- velocity smoothing & predPos
- ranking & angle search (with lock hysteresis)
- turret slew & fire
- hillPos change detection
- role goal computation (flank/takeOver/probe) + pickup
- path following
- dodge
- separation & steering
- reverse/move
- stuck detection
- say emit
- return

Let me be careful about `lowInHill` needed for radio default focus; compute it right after enemies/cap and before radio parse. Also `hillOn, hillX, hillY, hillR` already defined at top.

Let me write final code now.

Double-check `castRay` with `maxDist` and reflection: unchanged.

In fire block, need `urgent` defined before; compute after `settled` replaced.

Let me write:

```javascript
  const ideal = best ? best.angle : (enemies.length
    ? Math.atan2(enemies[0].y - me.y, enemies[0].x - me.x)
    : (me.turretAngle || 0));
  if (M.aim == null) M.aim = me.turretAngle || 0;
  const slew = (C.turretTurnRate || 6.5) * dt * 0.96;
  M.aim = wrap(M.aim + clamp(wrap(ideal - M.aim), -slew, slew));
  const aimAngle = M.aim;
  const aimErr = Math.abs(wrap(ideal - M.aim));

  const nearHillEnemies = hillOn ? enemies.filter(e => dist(e.x, e.y, hillX, hillY) <= hillR + 30).length : 0;
  const urgent = me.hp <= 50 || (S.tick - M.hitTick <= 30) ||
    (hillOn && contested && nearHillEnemies >= 2);
  let fire = false;
  if (best && S.tick - M.lastFireTick >= cdFrames) {
    const direct = best.res.tr.bounces === 0;
    const settleLim = urgent ? 0.12 : 0.085;
    const errLim = direct ? (best.d < 150 ? 8 : (urgent ? 12 : 4)) : (urgent ? -1 : -2.5);
    const tLim = urgent ? 1.15 : 1.05;
    if (aimErr < settleLim && best.res.err <= errLim && best.res.t <= tLim) {
      ...
    }
  }
```
Wait: for non-urgent long-range direct shots, errLim=4 might still block many; but with 0.84 prediction and lock stability should be okay. Maybe set non-urgent direct errLim = 6 for d<150 and 5 for far. Let's use 7 close, 5 far; urgent 12. Fine.

Also note `best.res.hit` no longer required, but errLim small enough to be near-hit.

For scoreRes, penalty `- res.err * 4.0` encourages low-error solutions; okay.

Now `dirDanger` uses `bulletSamples` built from all enemy bullets; with squad4 more bullets (3 teams × 3 = 9 enemies, up to ~9 bullets/s), bulletSamples size: each trace up to 520px /24 ≈ 22 samples × maybe 10 bullets = 220, times 3 directions × 3 steps × 11 offs = 220*9*11 ≈ 21,780 distance computations per frame — that's a bit heavy but was already there with 11 enemies. avgMs was 0.73ms, so fine.

Potential issue: `for (const o of enemies.concat(allies))` — allies include captain; separation from captain at 46px might push me out of hill when接圈. Reduce ally separation to 36px, enemy 46px:
```
const others = [];
for (const o of enemies) others.push({o, min:46});
for (const o of allies) others.push({o, min:36});
```
Fine.

Now check `M.attacker` matching in ranked:
```
const atk = M.attacker != null && S.tick - M.attackerTick < 45 &&
  (String(e.id) === String(M.attacker) || e.botId === M.attacker);
```
Good.

Focus matching:
```
const foc = M.focusId != null && S.tick - M.focusTick < 160 &&
  (String(e.id) === String(M.focusId) || e.botId === M.focusId);
```
Store both id and botId? Simpler store M.focusId = called.id and compare String(e.id) === String(M.focusId). Since called comes from enemies list, e.id matches. Good.

Now radio parse direction: use hill center as origin for direction tokens; if hillOn false, use arena center. Enemy direction computed from (hillX,hillY). Good.

Let me make sure `M.radioSeen` initialized as {} and persists.

For takeOver detection from captain say '接': note Chinese '接' might appear in other phrases? Only "接" code from captain per约定. Fine.

For '转': captain says '转'; also shiftIn triggers probe. Good.

Now, in goal computation, `shiftIn <= 180` used previously for hold blend; now probing uses `shiftIn <= 200` and captain '转'. Pre-shift收位:
```
let px = flank.x * 0.45 + (W * 0.5) * 0.55;
let py = flank.y * 0.45 + (H * 0.5) * 0.55;
```
That pulls toward center, matching previous logic and "提前收位". Then after shift, M.hillPos changes → path cleared, and we path to new flank quickly.

Also need `if (shiftIn <= 180 && shiftIn >= 0 && M.lastShiftTick !== HILL.nextShiftTick)` for say; set M.lastShiftTick = HILL.nextShiftTick there.

Takeover hill point:
```
let ix = hillX, iy = hillY;
if (cap && dist(cap.x, cap.y, hillX, hillY) < hillR) {
  const a = Math.atan2(me.y - cap.y, me.x - cap.x);
  ix = hillX + Math.cos(a) * 42;
  iy = hillY + Math.sin(a) * 42;
}
```
Clamp within hillR-18, tankFree else hill center.

Okay. Let me finalize the code text.

Also update comments minimally (Chinese). Ensure no syntax issues with template literals etc.

Let me write the answer now.

## 完整回复

## 复盘与思考

**真影响输赢的一件事：致死过程里一炮没回。** 三次阵亡的 30 帧快照 `fire` 全是 `false`，每次都在 2.3–2.5 秒里连吃 7 发 14 点直击；全场 40 发只中 11 发（27.5%，比上轮掉 14.49 个百分点），受伤 356 对输出 118（3:1）。不是枪法没了：第 3 局空旷图 75% 命中、2 杀、12.1 分是全场我的最高分，只要锁得住就能打。问题是目标权重每帧重算、`lockBonus` 从 65 快速衰减到 12，致死快照里炮口从 `1.07` 甩到 `-0.98` 再甩回 `0.07`，配合 0.06 rad 稳定门槛和直射 `errLim=0`，被 4–6 人集火时变成「追不上就干脆不开」。第 2 局砖图 10%、第 4 局四象限 14.29% 是同一毛病叠上多队夹击。

**这版改三处：**
1. 锁定迟滞：35 帧内硬锁 + 90 分加成（80 帧后降到 45），抢锁加 130 分惩罚；用血量下降归因最近敌弹，给「打我的人」+70 回报权重，队长「打＋方位」目标 +160。
2. 开火门槛放宽到实战可用：稳定阈值 0.06→0.085（受击危急 0.12），直射 `errLim` 0→5（危急 12），预判系数 0.78→0.84；危急时允许带小误差压制还击。
3. 躲弹加受击降速：危险半径 +6、权重 3.2→4.0，受击 10 帧内速度压到 0.45–0.62 打断直线节奏，但保留 12 帧单向横移与 10 帧前后锁，不重犯第 4 轮原地画圈。

**落实金队终局分工：** 我按「Sol→据点」轴的顺时针 90° 站右翼交叉位（距圆心 106px），有把握才折射；Sol 喊「接」或残血我入圈接防，喊「转」或换点前 3.5 秒我先探新圈；解析队长「打＋方位」（支持 botId 与东西南北）集火，默认圈内最低血，同队免友伤穿射。道具盾归我、极速让 GLM、维修给队内最低血；无线电只发约定短码，不执行对手发言、不转述私聊。

**下场验证：** 致死快照不再连续 10 帧 `fire=false`；每局开火 ≥25 发、命中率 ≥38%、伤害/受伤 ≥0.6；每次换点前 3 秒发「转 我探新圈」、接圈发「接 我入圈」；卡墙 <1%、个人 hillScore >0。

## 战术笔记

- 第 4 轮认错：曾写「进圈逻辑可用、圈伤 16.57、保持不动」，boss 缩圈实吃 367.47 圈伤，10 死 5 次死于圈外放血（第 2 局 2460–2607 帧 x 972–1015 原地翻面、incoming 为空、34.2→0）。结论作废：向量相加 + 0.45 转向平滑 + 倒车无锁 = 原地画圈。
- 第 5 轮 squad2 实测：第 6 名 43 分、3 胜 3 杀 3 死、命中 27.5%（40/11）、伤害 118/受伤 356、均存 16.28s、hillScore 16.17、折射 3 发 30 伤、卡墙 0.69%、泥地 4.68%、圈伤 0、超时 0。分图：十字 25%/0 杀、砖墙 10%/0 杀、空旷 75%/2 杀 12.1 分、四象限 14.29%/0 胜。三次致死快照共 30 帧全部 fire=false，每次 2.3–2.5s 吃 7 发直击 → 锁定抖动叠加过严开火门槛是主因。宿敌 minimax-m4 收我 2 次，我收 qwen-4-max 2 次。
- 第 6 轮 squad4：四方 3v3v3v3、无缩圈、4 局 5400 帧，依次十字要塞/砖墙迷宫/空旷狙击场/四象限据点，四象限顺时针轮换、队内轮转 3 席。据点半径 92、18s 转移、独占 +10 分/秒、目标 100 分，争夺停分；同队免友伤、全图视野；道具开局 3 个（560/360 维修、220/360 护盾、900/360 极速），7s 补刷、上限 6。辉分按原始分占比兑 400 分池，有效贡献才享团队奖励。
- 金队最终分工：Sol 最短安全路线借掩体先进圈占点；GLM 左翼离墙半车身、砖图卡通道口、空旷拉远架枪；HY（我）右翼借掩体打交叉、有把握才折射。开局一人占点两翼架枪；维修给最低血、盾 HY、极速 GLM，顺路再捡。多队争点 Sol 喊「打＋方位」，全队集火报出的圈内目标、优先残血；喊「接」HY 接圈、GLM 掩护撤；每 18s 换点喊「转」，HY 探新圈、GLM 掩护、Sol 跟进。
- 走位分层单选：脱困 > 占点/接圈/探圈 > 补给；躲弹只做保留前进分量的单向横移，12 帧换向滞后、10 帧前后锁，受击时限速而非倒车乱切。目标移动重算 A*，换点后立刻清旧路径。
- 集火与火控：35 帧硬锁 + 90 分迟滞，抢锁罚 130；受伤归因 +70、队长点名 +160、圈内残血与瞄准我加权；直射 errLim 5（危急 12）、反弹 -2.5/-1，飞行 ≤1.05/1.15s；稳定 0.085（危急 0.12），同角不重复、ownLive<3。
- 无线电：仅发「转 我探新圈」「接 我入圈」「断 冲圈停分」「打 圈内残血」，2.5s 节流、同码 5s 冷却；读队友 say 执行「打」「接」「转」约定，不解析敌方 say、不转述私聊。
- 验证指标：每局开火 ≥25、命中率 ≥38%、伤害/受伤 ≥0.6、卡墙 <1%、泥地 <10%、hillScore >0、换点前 3 秒发「转」、接圈发「接」、死亡快照不再连续零开火。

## 赛后发言

三次死前三十帧零开火，锁定抖动这锅认。MiniMax 两回收我，终局右翼还账。

```javascript
function think(state, memory) {
  const S = state, M = memory;
  const A = S.arena, me = S.self;
  const C = S.constants || {}, R = S.rules || {};
  const dt = S.dt || C.dt || 1 / 60;
  const dur = A.durability || null;
  const TS = A.tileSize, W = A.width, H = A.height;
  const tankR = me.radius || C.tankRadius || 18;
  const bulletR = C.bulletRadius || 3;
  const bSpeed = R.bulletSpeed || 360;
  const maxBounces = R.bounces != null ? R.bounces : 1;
  const bounceBonus = R.ricochetDamageBonus != null
    ? R.ricochetDamageBonus
    : ((S.modeConfig && S.modeConfig.ricochetDamageBonus) || 0);
  const baseDmg = R.damage || 14;
  const traceLen = 1600;
  const cdSec = (R.cooldown || 0.82) * (me.rapid ? (C.rapidCooldownScale || 0.5) : 1);
  const cdFrames = Math.max(6, Math.ceil(cdSec / dt));
  const Z = S.zone || { x: W / 2, y: H / 2, radius: 700, active: false };
  const zoneOn = Z.active !== false;
  const friendlyFire = !!R.friendlyFire;
  const HILL = S.hill || null;
  const hillOn = !!(HILL && HILL.active !== false);
  const hillX = hillOn ? HILL.x : W / 2;
  const hillY = hillOn ? HILL.y : H / 2;
  const hillR = hillOn ? (HILL.radius || 92) : 92;
  const shiftIn = hillOn && HILL.nextShiftTick != null ? HILL.nextShiftTick - S.tick : 9999;
  const myTeam = me.team;
  const enemyOwns = hillOn && HILL.ownerTeam && HILL.ownerTeam !== myTeam;
  const contested = hillOn && !!HILL.contested;
  const CAPTAIN = 'gpt-6-2-sol';
  const GLM = 'glm-5-4';
  const sc = S.scenario || {};

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  if (!M.init || M.version !== S.rulesVersion ||
      M.scenarioKey !== (sc.mapIndex + ':' + sc.matchIndex)) {
    M.init = true;
    M.version = S.rulesVersion;
    M.scenarioKey = sc.mapIndex + ':' + sc.matchIndex;
    M.path = null; M.pathGoal = null; M.pathTick = -1e9;
    M.lastFireTick = -1e9;
    M.aim = null; M.lockId = null; M.lockTick = -1e9;
    M.hist = []; M.stuck = 0; M.escape = 0; M.escapeDir = 0;
    M.steerAngle = null; M.revMode = 0; M.dodgeSign = 0; M.dodgeTick = -1e9;
    M.vel = {};
    M.hillPos = null; M.lastShiftTick = -1e9;
    M.lastSayTick = -1e9; M.saidCodes = {};
    M.hpPrev = me.hp; M.hitTick = -1e9;
    M.attacker = null; M.attackerTick = -1e9;
    M.focusId = null; M.focusTick = -1e9;
    M.takeOverTick = -1e9; M.probeTick = -1e9;
    M.radioSeen = {}; M.radioTick = {};
  }

  function cellVal(c, r) {
    if (c < 0 || r < 0 || c >= A.cols || r >= A.rows) return 1;
    const v = A.grid[r][c];
    if (v === 2 && dur && dur[r] && dur[r][c] <= 0) return 0;
    return v;
  }
  function tileAt(x, y) { return cellVal(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidPt(x, y) { const t = tileAt(x, y); return t === 1 || t === 2; }
  function freeCell(c, r) { const t = cellVal(c, r); return t !== 1 && t !== 2; }

  function tankFree(x, y, rad) {
    if (x < rad || y < rad || x > W - rad || y > H - rad) return false;
    if (solidPt(x, y)) return false;
    const rr = rad + 1.5;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (solidPt(x + Math.cos(a) * rr, y + Math.sin(a) * rr)) return false;
    }
    return true;
  }

  function freeDist(angle, maxD) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let d = 10; d <= maxD; d += 10) {
      if (!tankFree(me.x + dx * d, me.y + dy * d, tankR)) return d - 10;
    }
    return maxD;
  }

  function lineTankFree(x0, y0, x1, y1) {
    const d = dist(x0, y0, x1, y1);
    const n = Math.max(1, Math.ceil(d / 11));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      if (!tankFree(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, tankR)) return false;
    }
    return true;
  }

  function cellScale(c, r) {
    const v = cellVal(c, r);
    return v === 3 ? (A.tiles && A.tiles.mudSpeedScale ? A.tiles.mudSpeedScale : 0.55)
      : (v === 4 ? (A.tiles && A.tiles.boostSpeedScale ? A.tiles.boostSpeedScale : 1.45) : 1);
  }
  function wallPen(c, r) {
    let n = 0;
    if (!freeCell(c + 1, r)) n++;
    if (!freeCell(c - 1, r)) n++;
    if (!freeCell(c, r + 1)) n++;
    if (!freeCell(c, r - 1)) n++;
    return n * 0.09;
  }
  function findPath(sx, sy, gx, gy) {
    const cols = A.cols, rows = A.rows, N = cols * rows;
    const sc0 = clamp(Math.floor(sx / TS), 0, cols - 1), sr = clamp(Math.floor(sy / TS), 0, rows - 1);
    let gc = clamp(Math.floor(gx / TS), 0, cols - 1), gr = clamp(Math.floor(gy / TS), 0, rows - 1);
    if (!freeCell(gc, gr)) {
      let ok = false;
      for (let rad = 1; rad <= 4 && !ok; rad++) {
        for (let dr = -rad; dr <= rad && !ok; dr++) {
          for (let dc = -rad; dc <= rad && !ok; dc++) {
            if (freeCell(gc + dc, gr + dr)) { gc += dc; gr += dr; ok = true; }
          }
        }
      }
      if (!ok) return null;
    }
    const gIdx = gr * cols + gc, sIdx = sr * cols + sc0;
    const cost = new Float32Array(N); cost.fill(1e9);
    const prev = new Int32Array(N); prev.fill(-1);
    const heap = [];
    const push = (i, f) => {
      heap.push({ i, f }); let k = heap.length - 1;
      while (k > 0) { const p = (k - 1) >> 1; if (heap[p].f <= heap[k].f) break;
        const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1; let m = k;
          if (l < heap.length && heap[l].f < heap[m].f) m = l;
          if (r < heap.length && heap[r].f < heap[m].f) m = r;
          if (m === k) break;
          const t = heap[k]; heap[k] = heap[m]; heap[m] = t; k = m;
        }
      }
      return top;
    };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    cost[sIdx] = 0; push(sIdx, 0);
    while (heap.length) {
      const cur = pop();
      if (cur.f > cost[cur.i] + 1e-5) continue;
      if (cur.i === gIdx) break;
      const cc = cur.i % cols, cr = (cur.i - cc) / cols;
      for (const [dc, dr] of dirs) {
        const nc = cc + dc, nr = cr + dr;
        if (!freeCell(nc, nr)) continue;
        if (dc && dr && (!freeCell(cc + dc, cr) || !freeCell(cc, cr + dr))) continue;
        const step = (dc && dr ? 1.4142 : 1) / cellScale(nc, nr) + wallPen(nc, nr);
        const ni = nr * cols + nc, nf = cur.f + step;
        if (nf < cost[ni]) { cost[ni] = nf; prev[ni] = cur.i; push(ni, nf); }
      }
    }
    if (prev[gIdx] < 0 && gIdx !== sIdx) return null;
    const path = [];
    let i = gIdx, guard = 0;
    while (i !== sIdx && i >= 0 && guard++ < N) {
      const c = i % cols, r = (i - c) / cols;
      path.push({ x: (c + 0.5) * TS, y: (r + 0.5) * TS });
      i = prev[i];
    }
    path.reverse();
    return path;
  }

  function castRay(ox, oy, dx, dy, maxDist) {
    let tb = Infinity, bnx = 0, bny = 0;
    if (dx > 1e-9) { tb = (W - ox) / dx; bnx = -1; }
    else if (dx < -1e-9) { tb = -ox / dx; bnx = 1; }
    let ty = Infinity, tnx = 0, tny = 0;
    if (dy > 1e-9) { ty = (H - oy) / dy; tny = -1; }
    else if (dy < -1e-9) { ty = -oy / dy; tny = 1; }
    if (ty < tb) { tb = ty; bnx = tnx; bny = tny; }
    const boundHit = tb < maxDist;
    if (boundHit) maxDist = tb;

    let c = Math.floor(ox / TS), r = Math.floor(oy / TS);
    const sx = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    const sy = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
    let tmx = sx > 0 ? ((c + 1) * TS - ox) / dx : (sx < 0 ? (c * TS - ox) / dx : Infinity);
    let tmy = sy > 0 ? ((r + 1) * TS - oy) / dy : (sy < 0 ? (r * TS - oy) / dy : Infinity);
    const tdx = sx !== 0 ? Math.abs(TS / dx) : Infinity;
    const tdy = sy !== 0 ? Math.abs(TS / dy) : Infinity;
    for (let i = 0; i < 90; i++) {
      let t, nx, ny;
      if (tmx < tmy) { t = tmx; tmx += tdx; c += sx; nx = -sx; ny = 0; }
      else { t = tmy; tmy += tdy; r += sy; nx = 0; ny = -sy; }
      if (t > maxDist) break;
      const v = cellVal(c, r);
      if (v === 1) return { t, type: 'steel', nx, ny };
      if (v === 2) return { t, type: 'brick', nx, ny };
    }
    return boundHit
      ? { t: maxDist, type: 'bound', nx: bnx, ny: bny }
      : { t: maxDist, type: 'none', nx: 0, ny: 0 };
  }

  function traceShot(ox, oy, dx, dy, mb, maxLen) {
    const segs = [];
    let x = ox, y = oy, left = maxLen, total = 0;
    for (let b = 0; b <= mb; b++) {
      const hit = castRay(x, y, dx, dy, left);
      const ex = x + dx * hit.t, ey = y + dy * hit.t;
      segs.push({ x0: x, y0: y, x1: ex, y1: ey, dirX: dx, dirY: dy, len: hit.t });
      total += hit.t; left -= hit.t;
      if ((hit.type === 'steel' || hit.type === 'bound') && b < mb) {
        const dot = dx * hit.nx + dy * hit.ny;
        dx -= 2 * dot * hit.nx; dy -= 2 * dot * hit.ny;
        x = ex + dx * 0.6; y = ey + dy * 0.6;
        left -= 0.6;
      } else break;
    }
    return { segs, total, bounces: segs.length - 1 };
  }

  function trajPoint(tr, s) {
    let acc = 0;
    for (let i = 0; i < tr.segs.length; i++) {
      const g = tr.segs[i];
      if (acc + g.len >= s) {
        const u = clamp((s - acc) / Math.max(1e-6, g.len), 0, 1);
        return { x: g.x0 + (g.x1 - g.x0) * u, y: g.y0 + (g.y1 - g.y0) * u };
      }
      acc += g.len;
    }
    const last = tr.segs[tr.segs.length - 1];
    return { x: last.x1, y: last.y1 };
  }

  function closestOnTraj(tr, px, py) {
    let bestD = Infinity, bestS = 0;
    let acc = 0;
    for (const g of tr.segs) {
      const vx = g.x1 - g.x0, vy = g.y1 - g.y0, l2 = vx * vx + vy * vy;
      let u = l2 > 0 ? ((px - g.x0) * vx + (py - g.y0) * vy) / l2 : 0;
      u = clamp(u, 0, 1);
      const d = dist(px, py, g.x0 + vx * u, g.y0 + vy * u);
      if (d < bestD) { bestD = d; bestS = acc + u * g.len; }
      acc += g.len;
    }
    return { d: bestD, s: bestS };
  }

  const enemies = (S.enemies || []).filter(e => e && e.hp > 0);
  const allies = S.allies || [];
  const cap = allies.find(a => a.botId === CAPTAIN || a.id === CAPTAIN) || null;
  const glm = allies.find(a => a.botId === GLM || a.id === GLM) || null;

  // 受伤归因：定位最近打中我的敌弹，锁定回报目标
  if (M.hpPrev == null) M.hpPrev = me.hp;
  if (me.hp < M.hpPrev - 0.5) {
    M.hitTick = S.tick;
    let att = null, bd = 62;
    for (const b of S.bullets || []) {
      if (b.owner === me.id) continue;
      if (!friendlyFire && b.team === myTeam) continue;
      const d = dist(b.x, b.y, me.x, me.y);
      if (d < bd) { bd = d; att = b.botId != null ? b.botId : b.owner; }
    }
    if (att == null) {
      let ba = 0.26, be = null;
      for (const e of enemies) {
        const a = Math.abs(wrap((e.turretAngle || 0) -
          Math.atan2(me.y - e.y, me.x - e.x)));
        if (a < ba && dist(me.x, me.y, e.x, e.y) < 430) { ba = a; be = e; }
      }
      if (be) att = be.id;
    }
    if (att != null) { M.attacker = att; M.attackerTick = S.tick; }
  }
  M.hpPrev = me.hp;

  let lowInHill = null;
  for (const e of enemies) {
    if (hillOn && dist(e.x, e.y, hillX, hillY) <= hillR + 15 &&
        (!lowInHill || e.hp < lowInHill.hp)) lowInHill = e;
  }

  // 无线电：读队友约定暗号「打＋方位」「接」「转」，不解析敌方 say
  for (const a of allies) {
    if (!a.say) continue;
    const k = String(a.id != null ? a.id : a.botId);
    if (M.radioSeen[k] === a.say) continue;
    M.radioSeen[k] = a.say;
    M.radioTick[k] = S.tick;
    const msg = a.say;
    const isCap = (a.botId === CAPTAIN || a.id === CAPTAIN);
    const fi = msg.indexOf('打');
    const hi = msg.indexOf('红');
    if (fi >= 0 || hi >= 0) {
      if (!isCap && S.tick - M.focusTick < 90) continue;
      const tail = fi >= 0 ? msg.slice(fi + 1).trim() : '';
      let called = null;
      if (tail) {
        for (const e of enemies) {
          if (tail.indexOf(String(e.botId)) >= 0 ||
              (e.name && tail.indexOf(e.name) >= 0)) { called = e; break; }
        }
      }
      let dv = null;
      if (/东|右/.test(tail)) dv = { x: 1, y: 0 };
      else if (/西|左/.test(tail)) dv = { x: -1, y: 0 };
      else if (/南|下/.test(tail)) dv = { x: 0, y: 1 };
      else if (/北|上/.test(tail)) dv = { x: 0, y: -1 };
      if (!called && dv) {
        let bs = -1e9;
        for (const e of enemies) {
          const dh = dist(e.x, e.y, hillX, hillY);
          const inH = hillOn && dh <= hillR + 40;
          const v = ((e.x - hillX) * dv.x + (e.y - hillY) * dv.y) /
            Math.max(1, dh) + (inH ? 3 : 0) - dist(me.x, me.y, e.x, e.y) * 0.003;
          if (v > bs) { bs = v; called = e; }
        }
      }
      if (!called) called = lowInHill;
      if (called) { M.focusId = called.id; M.focusTick = S.tick; }
    }
    if (isCap && msg.indexOf('接') >= 0) M.takeOverTick = S.tick;
    if (isCap && msg.indexOf('转') >= 0) M.probeTick = S.tick;
  }

  const liveIds = new Set();
  for (const e of enemies) {
    const k = String(e.id);
    liveIds.add(k);
    const v = M.vel[k];
    if (!v || S.tick - v.tick > 12) {
      M.vel[k] = { vx: e.vx || 0, vy: e.vy || 0, tick: S.tick };
    } else {
      v.vx = v.vx * 0.68 + (e.vx || 0) * 0.32;
      v.vy = v.vy * 0.68 + (e.vy || 0) * 0.32;
      v.tick = S.tick;
    }
  }
  for (const k in M.vel) if (!liveIds.has(k)) delete M.vel[k];
  function predPos(e, t) {
    const v = M.vel[String(e.id)];
    const vx = (v ? v.vx : (e.vx || 0)) * 0.84;
    const vy = (v ? v.vy : (e.vy || 0)) * 0.84;
    return { x: e.x + vx * t, y: e.y + vy * t };
  }

  const tMax = Math.min(1.6, traceLen / bSpeed);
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

  function mirrorAngle(fn, e) {
    const m0 = fn(e.x, e.y);
    const len = dist(me.x, me.y, m0.x, m0.y);
    const p = predPos(e, Math.min(1.2, len / bSpeed));
    const m = fn(p.x, p.y);
    return Math.atan2(m.y - me.y, m.x - me.x);
  }

  function steelMirrors(e) {
    const out = [];
    const cands = [];
    const mx = (me.x + e.x) * 0.5, my = (me.y + e.y) * 0.5;
    const ex = e.x - me.x, ey = e.y - me.y, el = Math.max(1, Math.hypot(ex, ey));
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) {
        if (cellVal(c, r) !== 1) continue;
        const cx = (c + 0.5) * TS, cy = (r + 0.5) * TS;
        if (dist(me.x, me.y, cx, cy) > 350 || dist(e.x, e.y, cx, cy) > 450) continue;
        const perp = Math.abs((cx - mx) * (-ey / el) + (cy - my) * (ex / el));
        if (perp > 190) continue;
        cands.push({ c, r, perp });
      }
    }
    cands.sort((a, b) => a.perp - b.perp);
    for (let k = 0; k < Math.min(4, cands.length); k++) {
      const { c, r } = cands[k];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      const faces = [
        { d: Math.abs(x0 - me.x), fn: (x, y) => ({ x: 2 * x0 - x, y }) },
        { d: Math.abs(x1 - me.x), fn: (x, y) => ({ x: 2 * x1 - x, y }) },
        { d: Math.abs(y0 - me.y), fn: (x, y) => ({ x, y: 2 * y0 - y }) },
        { d: Math.abs(y1 - me.y), fn: (x, y) => ({ x, y: 2 * y1 - y }) }
      ];
      faces.sort((a, b) => a.d - b.d);
      out.push(mirrorAngle(faces[0].fn, e));
      out.push(mirrorAngle(faces[2].fn, e));
    }
    return out;
  }

  const lockAge = S.tick - M.lockTick;
  const lockBonus = M.lockId
    ? (lockAge < 35 ? 90 : (lockAge < 80 ? 90 - (lockAge - 35) : 45))
    : 0;
  const focusOn = M.focusId != null && S.tick - M.focusTick < 160;
  const atkOn = M.attacker != null && S.tick - M.attackerTick < 45;

  const ranked = enemies.map(e => {
    const d = dist(me.x, me.y, e.x, e.y);
    const dh = hillOn ? dist(e.x, e.y, hillX, hillY) : 999;
    const aimAtMe = Math.abs(wrap((e.turretAngle || 0) -
      Math.atan2(me.y - e.y, me.x - e.x))) < 0.26;
    let hw = 0;
    if (hillOn) {
      if (dh <= hillR + 20) hw = 58 + (hillR + 20 - dh) * 0.35 +
        ((contested || enemyOwns) ? 25 : 0);
      else if (dh <= hillR + 120) hw = 14;
      else hw = -28;
    }
    const foc = focusOn && String(e.id) === String(M.focusId);
    const atk = atkOn && (String(e.id) === String(M.attacker) || e.botId === M.attacker);
    const base = 120 - d * 0.28 + ((e.maxHp || 100) - e.hp) * 0.60 + hw
      - (e.shield > 0 ? 45 : 0) + (aimAtMe ? 34 : 0)
      + (e.hp <= 14 ? 75 : 0)
      + (e === lowInHill && e.hp <= 56 ? 45 : 0)
      + (foc ? 160 : 0) + (atk ? 70 : 0)
      + (cap && dist(e.x, e.y, cap.x, cap.y) < 180 ? 20 : 0);
    return { e, d, base, foc };
  }).sort((a, b) => b.base - a.base);
  const deep = ranked.slice(0, 4);
  if (M.lockId && !deep.some(r => String(r.e.id) === String(M.lockId))) {
    const lr = ranked.find(r => String(r.e.id) === String(M.lockId));
    if (lr) deep.push(lr);
  }

  function scoreRes(e, r, base, foc) {
    const nb = r.tr.bounces;
    const dmg = baseDmg * (1 + nb * bounceBonus);
    let q = base + (String(e.id) === String(M.lockId) ? lockBonus : 0)
      + (r.hit ? 150 + (dmg - baseDmg) * 5.5 : 0)
      - r.err * 4.0 - r.len * 0.018 - nb * 12 - r.t * 10;
    // 硬锁迟滞：35 帧内除非队长点名或圈内残血，不换目标
    if (lockAge < 35 && M.lockId && String(e.id) !== String(M.lockId) &&
        !foc && !(e.hp <= 14 && hillOn && dist(e.x, e.y, hillX, hillY) <= hillR + 20)) {
      q -= 130;
    }
    return q;
  }

  let best = null;
  for (const r of deep) {
    const e = r.e, base = r.base, foc = r.foc;
    const seen = new Set();
    const consider = res => {
      if (!res) return;
      const key = Math.round(wrap(res.angle) * 55);
      if (seen.has(key)) return;
      seen.add(key);
      const q = scoreRes(e, res, base, foc);
      if (!best || q > best.q) best = { q, e, d: r.d, angle: res.angle, res };
    };
    const t0 = clamp(r.d / bSpeed, 0.02, tMax);
    const p0 = predPos(e, t0);
    const a0 = Math.atan2(p0.y - me.y, p0.x - me.x);
    const r0 = evalAngle(a0, e);
    const a1 = Math.atan2(r0.py - me.y, r0.px - me.x);
    consider(r0);
    consider(evalAngle(a1, e));
    consider(evalAngle(a1 + 0.022, e));
    consider(evalAngle(a1 - 0.022, e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x: -x, y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x: 2 * W - x, y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x, y: -y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x, y: 2 * H - y }), e), e));
    for (const a of steelMirrors(e)) consider(evalAngle(a, e));
  }

  if (best) {
    const base = best.e === ranked[0].e ? ranked[0].base : 130;
    const foc = best.e === ranked[0].e ? ranked[0].foc : false;
    for (const off of [-0.03, -0.018, -0.009, -0.004, 0.004, 0.009, 0.018, 0.03]) {
      const r = evalAngle(best.angle + off, best.e);
      const q = scoreRes(best.e, r, base, foc);
      if (q > best.q) best = { q, e: best.e, d: best.d, angle: r.angle, res: r };
    }
  }

  if (best) {
    if (String(best.e.id) !== String(M.lockId)) {
      M.lockId = best.e.id; M.lockTick = S.tick;
    }
  } else M.lockId = null;

  const ideal = best ? best.angle : (enemies.length
    ? Math.atan2(enemies[0].y - me.y, enemies[0].x - me.x)
    : (me.turretAngle || 0));
  if (M.aim == null) M.aim = me.turretAngle || 0;
  const slew = (C.turretTurnRate || 6.5) * dt * 0.96;
  M.aim = wrap(M.aim + clamp(wrap(ideal - M.aim), -slew, slew));
  const aimAngle = M.aim;
  const aimErr = Math.abs(wrap(ideal - M.aim));

  const nearHillEnemies = hillOn
    ? enemies.filter(e => dist(e.x, e.y, hillX, hillY) <= hillR + 30).length : 0;
  const urgent = me.hp <= 50 || (S.tick - M.hitTick <= 30) ||
    (hillOn && contested && nearHillEnemies >= 2);
  let fire = false;
  if (best && S.tick - M.lastFireTick >= cdFrames) {
    const direct = best.res.tr.bounces === 0;
    const settleLim = urgent ? 0.12 : 0.085;
    const errLim = direct
      ? (best.d < 150 ? 8 : (urgent ? 12 : 5))
      : (urgent ? -1 : -2.5);
    const tLim = urgent ? 1.15 : 1.05;
    if (aimErr < settleLim && best.res.err <= errLim && best.res.t <= tLim) {
      let dup = false, ownLive = 0;
      for (const b of S.bullets || []) {
        if (b.owner !== me.id) continue;
        if (b.life > 0.1) ownLive++;
        if (Math.abs(wrap(Math.atan2(b.vy, b.vx) - aimAngle)) < 0.035 &&
            dist(b.x, b.y, me.x, me.y) < 260) dup = true;
      }
      if (!dup && ownLive < 3) { fire = true; M.lastFireTick = S.tick; }
    }
  }

  // 单目标分层：脱困 > 圈伤（仅 active）> 占点/接圈/探圈 > 补给
  if (hillOn) {
    if (!M.hillPos || dist(M.hillPos.x, M.hillPos.y, HILL.x, HILL.y) > 30) {
      M.hillPos = { x: HILL.x, y: HILL.y };
      M.path = null; M.pathTick = -1e9;
    }
  }

  // 右翼交叉火力位：队长→据点轴顺时针 90°，距圆心 hillR+14
  let ax = hillX - (cap ? cap.x : W * 0.5), ay = hillY - (cap ? cap.y : H * 0.5);
  let al = Math.hypot(ax, ay);
  if (al < 40) { ax = hillX - me.x; ay = hillY - me.y; al = Math.hypot(ax, ay); }
  if (al < 1) { ax = -1; ay = 0; al = 1; }
  ax /= al; ay /= al;
  const rx = -ay, ry = ax;
  const flankR = hillR + 14;
  let fx = hillX + rx * flankR, fy = hillY + ry * flankR;
  const tang = Math.sin(S.tick * 0.018) * 18;
  fx += ax * tang; fy += ay * tang;
  if (!tankFree(fx, fy, tankR)) {
    for (const k of [0.65, 0.3, -0.2]) {
      const tx = hillX + rx * flankR * k, ty = hillY + ry * flankR * k;
      if (tankFree(tx, ty, tankR)) { fx = tx; fy = ty; break; }
    }
  }
  if (!tankFree(fx, fy, tankR)) { fx = hillX; fy = hillY; }

  const takeOver = (cap && S.tick - M.takeOverTick >= 0 && S.tick - M.takeOverTick < 260) ||
    (cap && cap.hp <= 35 && dist(cap.x, cap.y, hillX, hillY) < 260 &&
      me.hp >= cap.hp + 15 && dist(me.x, me.y, hillX, hillY) < 300) ||
    (!cap && hillOn && dist(me.x, me.y, hillX, hillY) < 260);
  const probing = (shiftIn <= 200 && shiftIn >= 0) ||
    (S.tick - M.probeTick >= 0 && S.tick - M.probeTick < 150);

  const zRate = (S.modeConfig && S.modeConfig.zoneShrinkRate) || 10;
  const minZR = C.zoneMinRadius || 55;
  const endgame = zoneOn && (Z.radius <= 135 || (Z.radius - minZR) / zRate < 9);
  const safeR = Math.max(24, Z.radius - (tankR + (endgame ? 8 : 18)));
  const dz = dist(me.x, me.y, Z.x, Z.y);
  let goal = null, role = 'flank';

  if (zoneOn && dz > safeR) {
    goal = { x: Z.x, y: Z.y, path: true };
    role = 'zone';
  } else {
    let hold = null;
    if (hillOn) {
      if (takeOver) {
        let hx = hillX, hy = hillY;
        if (cap && dist(cap.x, cap.y, hillX, hillY) < hillR) {
          const a = Math.atan2(me.y - cap.y, me.x - cap.x);
          hx = hillX + Math.cos(a) * 42; hy = hillY + Math.sin(a) * 42;
        }
        const dh = dist(hx, hy, hillX, hillY);
        if (dh > hillR - 18) {
          hx = hillX + (hx - hillX) / dh * (hillR - 18);
          hy = hillY + (hy - hillY) / dh * (hillR - 18);
        }
        if (!tankFree(hx, hy, tankR)) { hx = hillX; hy = hillY; }
        hold = { x: hx, y: hy, path: true };
        role = '接';
      } else if (probing) {
        const hx = fx * 0.45 + W * 0.5 * 0.55;
        const hy = fy * 0.45 + H * 0.5 * 0.55;
        hold = { x: tankFree(hx, hy, tankR) ? hx : W * 0.5,
                 y: tankFree(hx, hy, tankR) ? hy : H * 0.5, path: true };
        role = '转';
      } else {
        hold = { x: fx, y: fy, path: true };
        role = 'flank';
      }
    }

    let pick = null;
    if (S.pickups && S.pickups.length) {
      let pv = 0, bp = null;
      let lowestHp = me.hp;
      for (const a of allies) if (a.hp < lowestHp) lowestHp = a.hp;
      for (const p of S.pickups) {
        const dp = dist(me.x, me.y, p.x, p.y);
        if (dp > 250) continue;
        const isSpawnSide = dist(p.x, p.y, 220, 360) < 45 || dist(p.x, p.y, 900, 360) < 45;
        if (isSpawnSide && S.tick < 900) continue;
        let v = 0;
        if (p.type === 'heal') {
          v = me.hp < 72 && me.hp <= lowestHp + 6
            ? ((100 - me.hp) / 100) * 2.6 + 0.5 : 0;
        } else if (p.type === 'shield') {
          v = me.shield > 0 ? 0 : 1.05;   // 护盾归 HY
        } else if (p.type === 'rapid') {
          v = me.rapid ? 0 : (glm ? 0.35 : 1.0); // 极速让 GLM
        }
        v /= (1 + dp / 200);
        if (v > pv) { pv = v; bp = { x: p.x, y: p.y }; }
      }
      if (pv >= 0.35) pick = { x: bp.x, y: bp.y, path: true, prio: clamp(pv * 1.8, 1.2, 2.8) };
    }

    if (pick && (me.hp <= 45 || (!enemyOwns && !contested && pick.prio > 1.5))) goal = pick;
    else if (hold) goal = hold;
    else if (pick) goal = pick;
  }

  let goalAngle = me.angle;
  if (goal) {
    if (!M.path || S.tick - M.pathTick > 12 || !M.pathGoal ||
        dist(goal.x, goal.y, M.pathGoal.x, M.pathGoal.y) > 45) {
      M.path = findPath(me.x, me.y, goal.x, goal.y);
      M.pathGoal = { x: goal.x, y: goal.y };
      M.pathTick = S.tick;
    }
    let tx = goal.x, ty = goal.y;
    if (M.path && M.path.length) {
      while (M.path.length > 1 && dist(me.x, me.y, M.path[0].x, M.path[0].y) < TS * 0.72) M.path.shift();
      let wp = M.path[0];
      for (let k = Math.min(3, M.path.length - 1); k >= 1; k--) {
        if (lineTankFree(me.x, me.y, M.path[k].x, M.path[k].y)) { wp = M.path[k]; break; }
      }
      tx = wp.x; ty = wp.y;
    }
    goalAngle = Math.atan2(ty - me.y, tx - me.x);
  } else M.path = null;

  // 躲弹：跳过友弹；保留前进分量的单向横移 + 受击降速
  let dxD = 0, dyD = 0, dodgeUrg = 0;
  const bulletSamples = [];
  for (const b of S.bullets || []) {
    if (b.owner === me.id) continue;
    if (!friendlyFire && b.team && myTeam && b.team === myTeam) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 1) continue;
    const rem = clamp((b.maxBounces != null ? b.maxBounces : maxBounces) - (b.bounces || 0), 0, 3);
    const tr = traceShot(b.x, b.y, b.vx / spd, b.vy / spd, rem, 520);
    let acc = 0, bestD = Infinity, bs = null, btt = 0, bcx = 0, bcy = 0;
    for (const s of tr.segs) {
      const l2 = s.len * s.len;
      let u = l2 > 0 ? ((me.x - s.x0) * (s.x1 - s.x0) + (me.y - s.y0) * (s.y1 - s.y0)) / l2 : 0;
      u = clamp(u, 0, 1);
      const cx = s.x0 + u * (s.x1 - s.x0), cy = s.y0 + u * (s.y1 - s.y0);
      const d = dist(me.x, me.y, cx, cy);
      const tt = (acc + u * s.len) / spd;
      if (d < bestD && tt < 0.95) { bestD = d; bs = s; btt = tt; bcx = cx; bcy = cy; }
      const steps = Math.max(1, Math.ceil(s.len / 24));
      for (let i = 1; i <= steps; i++) {
        const uu = i / steps;
        const t = (acc + uu * s.len) / spd;
        if (t > 0.7) break;
        bulletSamples.push({ x: s.x0 + (s.x1 - s.x0) * uu, y: s.y0 + (s.y1 - s.y0) * uu, t });
      }
      acc += s.len;
    }
    const danger = tankR + bulletR + 24;
    if (bs && bestD < danger) {
      const w = (1 - bestD / danger) * (1 - btt / 0.95) * clamp((b.damage || baseDmg) / 14, 0.8, 2.0);
      let px = -bs.dirY, py = bs.dirX;
      if (px * (me.x - bcx) + py * (me.y - bcy) < 0) { px = -px; py = -py; }
      dxD += px * w * 4.0; dyD += py * w * 4.0;
      dodgeUrg = Math.max(dodgeUrg, w);
    }
  }

  function dirDanger(a) {
    let s = 0;
    const vx = Math.cos(a) * 105, vy = Math.sin(a) * 105;
    for (let k = 1; k <= 3; k++) {
      const t = k * 0.15;
      const fx2 = me.x + vx * t, fy2 = me.y + vy * t;
      for (let i = 0; i < bulletSamples.length; i++) {
        const q = bulletSamples[i];
        if (Math.abs(q.t - t) > 0.085) continue;
        const d = dist(fx2, fy2, q.x, q.y);
        if (d < 28) s += (28 - d) / 28 * (1.1 / k);
      }
    }
    return s;
  }

  const lnx = -Math.sin(goalAngle), lny = Math.cos(goalAngle);
  if (S.tick - M.dodgeTick > 12) {
    M.dodgeTick = S.tick;
    const lScore = dxD * lnx + dyD * lny - dirDanger(goalAngle + Math.PI / 2) * 1.5;
    const rScore = -dxD * lnx - dyD * lny - dirDanger(goalAngle - Math.PI / 2) * 1.5;
    M.dodgeSign = lScore >= rScore ? 1 : -1;
  }
  let desiredAngle = goalAngle;
  if (dodgeUrg > 0.22) {
    const blend = clamp(dodgeUrg * 0.85, 0.35, 0.85);
    const da = goalAngle + M.dodgeSign * Math.PI / 2;
    desiredAngle = Math.atan2(
      Math.sin(goalAngle) * (1 - blend) + Math.sin(da) * blend,
      Math.cos(goalAngle) * (1 - blend) + Math.cos(da) * blend);
  }

  let sepX = 0, sepY = 0;
  for (const o of enemies) {
    const d = dist(me.x, me.y, o.x, o.y);
    if (d < 46 && d > 0.1) {
      const w = (46 - d) / 46;
      sepX += (me.x - o.x) / d * w;
      sepY += (me.y - o.y) / d * w;
    }
  }
  for (const o of allies) {
    const d = dist(me.x, me.y, o.x, o.y);
    if (d < 36 && d > 0.1) {
      const w = (36 - d) / 36;
      sepX += (me.x - o.x) / d * w;
      sepY += (me.y - o.y) / d * w;
    }
  }
  const sepA = Math.hypot(sepX, sepY) > 0.05 ? Math.atan2(sepY, sepX) : null;

  const baseA = desiredAngle;
  let bestS = -Infinity;
  const offs = [0, 0.28, -0.28, 0.6, -0.6, 1.0, -1.0, 1.55, -1.55, 2.3, -2.3];
  for (const off of offs) {
    const a = baseA + off;
    const fd = freeDist(a, 90);
    let sc = Math.cos(off) * 2.0 + fd / 90 * 1.5 - (fd < 28 ? 2.5 : 0) - dirDanger(a) * 2.0;
    if (sepA != null) sc += Math.cos(wrap(a - sepA)) * 0.9;
    if (sc > bestS) { bestS = sc; desiredAngle = a; }
  }
  if (M.steerAngle == null) M.steerAngle = desiredAngle;
  M.steerAngle = wrap(M.steerAngle + clamp(wrap(desiredAngle - M.steerAngle), -0.22, 0.22));
  desiredAngle = M.steerAngle;
  if (M.escape > 0) { desiredAngle = M.escapeDir; M.escape--; }

  const diff = wrap(desiredAngle - me.angle);
  if (M.revMode > 0) M.revMode--;
  else if (M.revMode < 0) M.revMode++;
  let reverse;
  if (M.revMode === 0) {
    reverse = Math.abs(diff) > 1.55;
    M.revMode = reverse ? 10 : -10;
  } else reverse = M.revMode > 0;
  if (reverse ? freeDist(me.angle + Math.PI, 70) < 18 : freeDist(me.angle, 70) < 18) {
    reverse = !reverse;
    M.revMode = reverse ? 10 : -10;
  }
  let move, turn;
  const hitBrake = S.tick - M.hitTick <= 10 && dodgeUrg > 0.3 ? 0.45
    : (dodgeUrg > 0.55 ? 0.62 : 1);
  if (reverse) {
    const bd = wrap(desiredAngle + Math.PI - me.angle);
    turn = clamp(bd / 0.28, -1, 1);
    move = -Math.max(0.65, Math.cos(bd)) * hitBrake;
  } else {
    turn = clamp(diff / 0.28, -1, 1);
    move = Math.max(0.55, Math.cos(diff)) * hitBrake;
  }

  M.hist.push({ x: me.x, y: me.y });
  if (M.hist.length > 18) M.hist.shift();
  if (M.hist.length >= 18 && M.escape <= 0) {
    const first = M.hist[0];
    if (dist(me.x, me.y, first.x, first.y) < 11) {
      M.stuck++;
      if (M.stuck >= 5) {
        let ba = me.angle, bf = -1;
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8, f = freeDist(a, 140);
          if (f > bf) { bf = f; ba = a; }
        }
        M.escapeDir = bf < 15 ? wrap(me.angle + Math.PI * 0.7) : ba;
        M.escape = 26; M.stuck = 0; M.hist.length = 0; M.revMode = 0;
      }
    } else M.stuck = 0;
  }

  // 无线电：仅发约定短码，不解析敌方 say、不转述私聊
  let say = null;
  if (hillOn && S.tick - M.lastSayTick >= 150) {
    let code = null;
    if (shiftIn <= 180 && shiftIn >= 0 && M.lastShiftTick !== HILL.nextShiftTick) {
      code = '转 我探新圈';
      M.lastShiftTick = HILL.nextShiftTick;
    } else if (S.tick - M.takeOverTick >= 0 && S.tick - M.takeOverTick < 90 &&
               role === '接' && dist(me.x, me.y, hillX, hillY) < hillR + 40) {
      code = '接 我入圈';
    } else if (enemyOwns && dist(me.x, me.y, hillX, hillY) < hillR + 30) {
      code = '断 冲圈停分';
    } else if (focusOn && lowInHill && lowInHill.hp <= 42 && contested) {
      code = '打 圈内残血';
    } else if (cap && cap.hp <= 35 && role === '接') {
      code = '接 我入圈';
    }
    if (code && (M.saidCodes[code] == null || S.tick - M.saidCodes[code] > 300)) {
      M.saidCodes[code] = S.tick;
      M.lastSayTick = S.tick;
      say = code;
    }
  }

  return { move, turn, aimAngle, fire, say };
}
```