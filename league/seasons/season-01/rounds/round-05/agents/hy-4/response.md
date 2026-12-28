## RAW COT 原始思考链

Let me analyze this carefully. The user wants me to write a tactical review for HY 4 (hy-4), update private notes if needed, write a post-match radio message, and deliver a complete standalone controller in a ```javascript code block.

Let me understand the context:

**Round 5 (just ended): squad2 · 6v6**
- HY 4 ranked 12th, 10.24 points, 1 win, 0 kills, 22.22% hit rate, 12s survival
- 9 shots fired, 2 hit, 14 damage dealt, 300 damage taken, 3 deaths
- stuckRatio 21.25% (terrible - wall sticking)
- hillScore 31.17, hillSec 3.12
- avgEngagementDistance 268.24
- say: ["5顶圈", "3转点"]
- pickups: 0 of everything
- blockedShotRatio 0, mudRatio 0, zoneDamageTaken 0

**Round 6 (upcoming): squad4 · 3v3v3v3**
- 4 maps × 4 games, 5400 frames each (90s)
- Map order: #0 十字要塞 → #1 砖墙迷宫 → #2 空旷狙击场 → #3 四象限据点
- 4 teams, 3 each, quadrant symmetric spawn, rotating NW/NE/SE/SW clockwise per game, team rotation of 3 seats
- Team hill starts at center, radius 92px, shifts every 18 seconds
- Car center in circle exclusive per team +10 points/sec, target 100
- hill.teamScores[self.team] team score, hill.scores[self.botId] individual contribution
- allies visible全图 (all map visible)
- Base params: HP 100, speed 105 px/s, bullet 360 px/s, cooldown 0.82s, damage 14, bounces 1, vision全图, mud ×0.55, controller 16ms limit
- shrinking=false, no circle damage
- Frame 0 drops 3 pickups: heal (560,360), shield (220,360), rapid (900,360). Then every 7 seconds tries random 1 refill. Max 6 pickups on field.
- Win: team hill score first to target (100), or all enemies eliminated as sole survivor. Time limit with multiple teams alive or all dead: unique team hill score leader wins, tie = draw.
- Multi-team contest stops scoring, single team exclusive scores at fixed rate, teammates in circle split individual contribution.
- Each kill +3, per 100 effective damage +1 (at standard 100hp), individual hill per 25 +1 (proportional).
- Anti-slacking: need effective damage, kill, or individual hill contribution to get team bonus.
- Winning team effective contributors get 1 win +8, survivors +1.
- With winning team, other teams ranked by team hill score, survivors, kills, effective damage descending for runner-up. Runner-up team each effective contributor +3, divided by tied teams. 0 contributors no win, no team bonus.
- Per-game raw points accumulated. Each big round ends, all raw points converted proportionally into fixed 400-point pool.

**Team blue**: gpt-6-3-astra (captain), minimax-m4, hy-4

**Captain's final decision (decision phase)**:
- Four games rotate with spawn direction, facing center determines left/right.
- Captain (Astra): shortest wide path to near-side circle edge, picks up shield along the way, eats mid heal when low HP.
- M4: right wing贴圈交叉压制 (crossfire suppression by circle), picks up rapid along the way, first补位 (first backup).
- HY: follow captain one car apart走宽路 (wide path), guard near-side entrance, if stuck back off and change route, second backup (第二补位).
- Whole team priority: focus fire on残血 (low HP) of leading team in circle, forbid chasing far enemies (禁追远敌).
- 暗号 (code words): 「断」nearest immediately enters circle to cut score; 「集＋方位」volley; HP drops to 42 shout「换」, replacement enters circle shouts「到」then withdraw; 「转」whole team rushes to new point.

So I need to implement the captain's final division, focus fire, and radio conventions into bot.js.

Key requirements from AGENTS.md:
- 复盘挑一件真影响输赢的事 (pick one thing that really affected win/loss). 打了几发才命中，多少血丢在圈外，拿战报里的数说话 (talk numbers from the battle report). 上回猜错就认 (admit last guess wrong), 没把握的留作猜想 (leave uncertain as conjecture). 第一轮还没交手，写清准备怎么打、打完看什么 (first round no contact yet, write how to prepare and what to check after). 战绩只报实测结果 (report only measured results), 省掉介绍助手身份的开场白 (skip intro of assistant identity).
- 「## 战术笔记」is notes.md (own notes). 「## 赛后发言」to lounge, radio say floats on turret, max 24 chars each time. Can praise self if win nicely. Name who ambushed you behind wall if want revenge. Can laugh at camping or own reversing-as-charging. No words, both can be empty.
- Only deliver review and complete controller in reply, don't call tools or read/write files. Physical exam just reply briefly per handshake.

So this is a "deliver in reply" task — no tool calls. I need to write the full response text.

Let me think about what to change in the controller.

**Diagnosis of the current bot's problems:**

1. **stuckRatio 21.25%** — huge. The stuck detection uses `memory.hist` with 45-frame window, checks if over 35 frames moved <18px, then sets stuckUntil = tick+22, and during stuck does `move=-1` with turn toward `bestH - PI` (reverse). The potential field with 24 directions and wall avoidance seems to have issues. Also `move` oscillating between -1, 0.55, 0.25 and turn ±1, ±0.7 causes jitter. In the fatal snapshots, we see commands like `move:-1, turn:0.7`, `move:0.55, turn:1`, `move:-1, turn:-0.7` — heavy oscillation. This is the "倒车横跳" kind of behavior and it doesn't fix stuck. Also nearWall=true at several frames with speed 57.75 (mud? no, 57.75 = 105×0.55 mud... wait no, mudRatio=0. Actually 57.75 = 105 * 0.55 which is mud scale. But speed field might be `actual speed` including turning penalty? Hmm. Let's see: moving 0.55 with turn 1 gives speed 57.75 = 105*0.55. So `speed` in snapshot = tankSpeed * |move|. So move 0.55 → 57.75. OK so no mud.

Actually the oscillation pattern: alternating move=-1 and move=0.55 with turn=±1/0.7. This looks like the `ad > 2.2` branch (reverse when heading diff too big) combined with stuck reversal. Actually bestH changes each frame because potential field `sc += 100*cos(wrap(h - memory.heading))` provides inertia but threats, wall, etc. change. The `turn` = `clamp(diff/D.turnPerFrame, -1, 1)` where turnPerFrame = 3.8 * 0.01667 = 0.0633 rad/frame. So any diff > 0.063 gives full turn ±1. That means nearly always full turn. With bestH jittering, we get violent turn oscillation. Then `move` = ad<0.55 ? 1 : ad<1.4 ? 0.55 : 0.25. So mostly low move when turning.

Actually the deeper problem: heading toward target and stuck oscillation. Let me think about a cleaner motion controller.

2. **Fire control**: 9 shots, 2 hits, 0 kills, 14 damage. Fatal snapshots show `fire:false` in ALL snapshots except tick 120 in game 4. So the bot almost never fires! The `aligned` check uses `s.turretAngle` vs `ang` with tol = clamp((hitR+r)/max(70,de), 0.06, 0.28). With `aimAngle` = ang set every frame, turret turns at 6.5*dt = 0.1083 rad/frame. But the target keeps moving and lead changes, plus mirror switching. The `muzzleClear` requires `cast(mx,my, mx+cos(ta)*46, ..., 5).clear` — 46px clear ahead. That's often blocked near walls (stuck 21% means near walls). Combined with `readyFire` based on recoil detection (lastFireTick set when recoil appears) — actually `lastFireTick` is set both on fire and recoil detection. Hmm, there's a subtle bug: `if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;` — that's fine.

Actually, "火控教训：单一稳定目标 + 窄容差没救回命中率；直射/镜像面切换甩炮塔，火门多数帧关不上。别再靠 sweep 候选或放宽容差。" — from notes. So previous lesson: don't rely on sweep candidates or widening tolerance. But the result: fire gate closed most frames. So the fix should be: simplify to direct LOS-only shots with stable aim, avoid mirror switching (or make mirror a rare, committed choice), and make the turret actually settle. 

Given the new mode is squad4 with 3v3v3v3 koth — lots of enemies around circle, closer engagements. The key scoring: team reward +8 for win, hill contribution (25 per point), kills +3, damage +1/100. For HY 4, realistically the biggest achievable contribution is: survive, sit in circle (individual hill contribution), and land shots.

Actually let's reconsider: hill scoring is "车心入圈独占每队每秒 +10 分" — car center in circle, exclusive per team, +10 per second per team. And "圈内队友平分个人贡献" — teammates in circle split individual contribution. So the team gets +10/s when exclusive (one team has cars in circle and no other team), and that +10 is split among in-circle teammates as individual hill score (hill.scores[botId]). So if I'm in circle and exclusive, I accrue hill score; 25 points → +1 raw point. Over 90 seconds, if exclusive half the time with just me in circle, that's 10/s * 45 = 450 → 18 points. That's significant! Actually team score target 100 means game ends around 10-20 seconds of exclusive control... wait, target 100 with +10/s = 10 seconds of exclusive control. Hmm! That means games can be short. But with multi-team contest stopping score, and hill shifting every 18 seconds, games likely go longer when contested.

Actually looking at round 5 results, game durations: 907 ticks (15.1s), 2101 (35s), 769 (12.8s), 1866 (31.1s). And hillScore for winners: 74.83, 78.17, 42.29, 50.08. So individual hill scores ~50-78 points. With 25 points → +1, that's ~2-3 points. Plus win bonus +8 and survival +1. So the main thing is being on the winning team and being an effective contributor (having hill score or damage or kills).

Given team blue: Astra (captain, strong), M4 (solid), HY 4 (me). The plan is for me to be "第二补位" (second backup) — follow captain one car apart on wide path, guard near-side entrance, back off when stuck and change route. Priority: focus fire on low-HP of leading team in circle, no chasing far enemies. Also need to be an effective contributor — even small hill contribution or one hit qualifies.

**Key changes to make:**

1. **Motion / stuck fix (biggest issue)**: 21.25% stuck. Replace the jittery 24-direction potential field turning with a smoother, committed heading + proper stuck escape. Also add explicit "wide path" preference — favor open tiles (check a wider radius for walls), avoid narrow corridors. Add a "reverse and re-route" escape that persists (memory.stuckEscape with a target heading) rather than 22-frame flip-flop. Reduce turn oscillation by using proportional turn with a deadzone and by keeping heading stable.

Actually let me redesign motion more carefully but keep it simple and robust:

- Compute desired direction from a potential field (keep 24 directions but fewer crazy terms), then smooth heading with inertia.
- Turn: `turn = clamp(wrap(desired - s.angle) / (turnPerFrame * 2.5), -1, 1)` — a proportional gain that doesn't slam to ±1 for tiny diffs. Actually with turnPerFrame 0.0633, dividing by 0.16 means diff 0.16 → full turn. That's reasonable (about 9 degrees). Hmm, that's still fairly aggressive. Let's use `/(turnPerFrame * 4)` = 0.253 rad (14.5°) → full turn. Better.
- Move: forward when |diff| < 0.9, slower when larger; reverse only on stuck escape.
- Stuck escape: when detected, pick a heading toward open space (away from nearest wall), persist for ~30 frames with `move=-1` and turn toward reverse of stuck direction, then resume.

Actually simpler: on stuck, set `memory.escapeUntil = tick + 30`, `memory.escapeHeading` = direction with least wall (scan 24 dirs for clearance at 60px + side clearance). During escape, move = -1 (back out) for first 12 frames then forward toward escapeHeading. Hmm.

Let me consider that the wall collision handling in the potential field uses `blocks(tileAt(mx + ux*j*15, ...))` for j=1..4 with 700 penalty if within 30px, and WALL_OFF offsets ±26. Those are decents. But the problem: when `hillPull` is huge (up to 260 * 1.45 = 377) towards hill, it can overpower wall penalties (700 for j<=2, 260 for j<=4) — actually 700 > 377 so should be OK. But `for j=1..4` adds only once (break), so wall = 700 if j<=2 else 260. And side checks add 90 each. And WALL_OFF adds 55 each. So a wall right at 30px gives 700+... fine.

Hmm but 21.25% stuck means something else: the chassis may be turning while moving into a wall, and `move=-1` with `turn` toward `bestH - PI` (from stuck branch) means reverse while turning to face opposite — messy. Actually the stuck branch: `turn = clamp(wrap(bestH - PI - s.angle)/turnPerFrame, -1, 1)*0.7` — dividing by 0.0633 → almost always ±1 (saturated). So turn is ±0.7 while reversing. That could spin into walls.

I think the cleanest is to rewrite the motion section with:
- Potential field on 24 dirs (keep but simplify hostile terms).
- Strong "wide path" bonus: prefer directions where a 45px-wide corridor is clear (check side offsets at ±22 at probe distance).
- Heading smoothing: `memory.heading` updated with limited angular change (e.g., max 0.35 rad/frame) toward best dir; plus inertia term.
- Proportional turn with deadzone.
- Stuck escape with persistent escape heading.

2. **Fire control fix**: 
- The requirement "禁追远敌" (don't chase far enemies) and "集火圈内同一目标/领先队残血" (focus same in-circle target / leading team's low HP). Since radio code 「集＋方位」 means volley — but our own say conventions from captain: 「断」 nearest enters circle to cut score; 「集＋方位」 volley; 「换」 at HP 42; 「到」 replacement; 「转」 rush new point.

Note: The captain's radio codes differ from round 5's codes (1集火 2轮换 3转点 4让包 5顶圈). For round 6, the codes are: 断 / 集+方位 / 换 / 到 / 转. I should read `allies[].say` for these. And `say` short codes ≤24 chars, don't relay private chat.

- Simplify fire: no mirror at all? The notes say "别再靠 sweep 候选或放宽容差" (don't rely on sweep candidates or widening tolerance) — that was the previous lesson from round 4 where sweeping/widening lowered hit rate. But round 5's problem was that the fire gate was closed most frames (9 shots in 4 games ≈ 2 shots/game!). That's the real issue. So the fix: make the turret settle on a single committed target and fire when aligned with a *moderate* tolerance, always direct LOS (drop mirror entirely or only when LOS blocked and a single committed mirror face for a sustained period).

Given hit rate was 22% with 9 shots — not enough data. But 14 damage in 4 games is awful. The engagement distance 268px with bullet speed 360 → flight time 0.74s, target moves 105px/s → 78px lead. That's big. The `lead()` function does 4 iterations of `t = dist/bs`, which should converge. But movement direction changes, so leading fails when target zigzags. 

To improve hits: prefer closer targets (lower flight time), prefer targets moving toward/away rather than crossing (predictable), and require lead to be within a reasonable angular tolerance. Also fire only when the turret is nearly aligned AND we have LOS to the *lead point* (not just current position) — that's what `cast(mx,my,L.x,L.y)` does. Good.

Let me design the fire gate:
- Target selection: among enemies, prefer those in/near circle (captain's "集火圈内同一目标"), then low HP, then close, then aligned with turret. Add a big bonus for "focus" target if a teammate said 「集」 with a direction/name. Parse the say text for an enemy botId or a direction word.
- Lock target for ~30 frames (0.5s) to let turret settle, with hysteresis.
- Compute lead (4 iterations). Check LOS to lead point. If blocked, try mirror once with committed face (keep `memory.mirrorFace` for a while), else don't fire.
- Turret: `aimAngle` = desired angle; engine turns turret at 6.5 rad/s (0.108/frame). So alignment takes ~ up to 1.5 frames for small diffs. Actually 0.108 rad/frame = 6.2°/frame — quite fast. So `aligned` within tol 0.06-0.28 should be achievable within a few frames. But because bestE changes each frame, aimAng jumps → never aligns. So target lock is critical. Also `aligned` uses `s.turretAngle` (current) vs `ang` (desired) — if ang moves each frame, and turret chases it, alignment never happens unless ang stabilizes for ~2-3 frames. So lock + stable lead.

I'll set: target lock 36 frames (0.6s), hysteresis 60. Also `memory.aimAngle` smoothing: approach desired angle at max 0.09 rad/frame so aimAngle doesn't jump; then `aligned` computed against `s.turretAngle` which follows. Hmm, but if we smooth aimAngle, we're effectively doing the turret's job. Actually engine turret turn: `aimAngle` is a target world angle; engine presumably rotates turret toward it at turretTurnRate. So if we give a stable angle, it aligns. Fine.

- Fire gate: `readyFire && losClear && aligned && muzzleClear` where `muzzleClear` reduced to ~30px (was 46) and only check against steel/brick directly (cast to 34px). Actually the muzzle inset is 19px; requiring 46px clear is too strict near walls. Let's use 30px.
- Also add: don't fire if energized threats would make us... no, keep simple.
- Consider: fire when `aligned` tolerance based on target radius and flight distance: `tol = clamp(atan2(hitR + r, de), 0.045, 0.16)`. Narrow-ish but with stable aim it'll be fine. Actually to hit a moving target you need the *lead point* error < hitR+r. Angular tolerance at distance de: asin((hitR+r)/de) ≈ (21)/de. At 268px → 0.078 rad. So tol ~0.06-0.1. Let's use `clamp((D.hitR + r) / Math.max(90, de) * 0.85, 0.05, 0.15)`.

3. **Squad4 / team hill logic**:
- `hill.teamScores[s.team]` team score; `hill.scores[s.botId]` individual.
- Need to know "敌独占" (enemy exclusive) → 「断」 nearest enters circle to cut score. Implement: if `hill.ownerTeam` is an enemy team and not contested, and I'm the nearest ally to hill center (among allies), I should go into circle to contest (cut their scoring). Actually "最近者立即进圈断分" — nearest one immediately enters circle to cut score. So compute whether I'm nearest among allies (including self) to hill center; if so, set `cutScore = true` → strong pull into circle.
- 「集＋方位」: parse from ally say — if contains '集', focus fire; optionally a direction word (方位) — could be like '集北' etc. Hard to parse reliably. I'll implement: if 集 present, focus on the lowest-HP enemy within circle / or the enemy nearest to the indicated direction. Keep it simple: focus on the in-circle enemy of the leading enemy team with lowest HP; if a direction word present, prefer enemy in that direction.
- 「换」 at HP 42: when my hp <= 42, say 「换」 and retreat from circle (back off), and a replacement says 「到」. As second backup (第二补位), I should be ready to enter circle when someone says 换 and I'm the designated replacement. Hmm — "血量降至42喊「换」，替手入圈喊「到」再撤". So the person at 42 says 换, the replacement enters circle and says 到, then the wounded withdraws. As HY (second backup), I could be the replacement. Implement: if an ally says 换 and I'm not in circle, set `goIn = true` (head to circle), and when I'm in circle say 到. Also if my hp <= 42 and I'm in circle, say 换 and back out to edge.
- 「转」: rush to new point. hill shifts every 18s; `nextShiftTick` gives the tick. Implement: when `nextShift - tick` < ~3s, or 转 heard, move toward field center as pre-position (new hill coords unknown — note says "换点新圈坐标不可预知"). Actually keep: on 转 or shiftSoon, bias toward arena center / current hill center less, more toward center. Actually since new hill position is unpredictable, pre-positioning near field center (560,360) is a reasonable hedge. Keep that.
- 断 also could be said by me: if enemy exclusive and I'm nearest and about to enter, say 断.

4. **Wide path / near-side entrance guard**: From captain: "HY 跟我隔一车走宽路，守近侧入口，卡墙倒退换路，第二补位". So I should follow captain (Astra) at about one car spacing (~40-50px), on the wide path, guarding the near-side entrance. So:
- Identify captain ally by name 'gpt-6-3-astra' (from allies[] — has `name` and `botId`). Follow with offset: position = captain position minus ~45px toward our spawn side... but we don't know spawn side; we can derive from our initial position `memory.ownHalf` and `memory.ownVert` captured at init. Actually simpler: follow captain's position with a lateral offset perpendicular to captain→hill direction, ~50px, on the "near-side entrance" side. But this could conflict with hill pull.

Given my role is "第二补位" (second backup), the main job is: stay near the circle edge on the wide path, be ready to enter circle when needed (断/换/到), focus fire in-circle low-HP enemies of leading team, don't chase far enemies, don't get stuck.

Let me prioritize:
- Primary: stay alive (12s avg survival → need much better), reduce stuck to <5%, be within ~150px of hill so I can enter circle when needed, and contribute hill score when team has exclusive control and I'm in circle.
- Fire: land shots (aim at close, predictable, in-circle targets).

Let me now think about the scoring incentive for hill: "圈内队友平分个人贡献" — teammates in circle split individual contribution. So more teammates in circle = less per person, but team still gets +10/s. For team win, we want exclusive control. For my personal raw points, hill score/25 gives +1 per 25. If I'm in circle 10s with one other teammate, I get 5/s → 50 → +2 points. Also win bonus +8 and survival +1. So being in circle and surviving on winning team is worth ~11 points. That's the biggest lever. So I should actually be in the circle when it's safe (exclusive or being contested by us), not just "guard entrance". But captain says I guard near-side entrance and second backup. However captain also says "全队优先集火圈内领先队残血，禁追远敌". And 「断」 nearest enters circle. And M4 is "右翼贴圈交叉压制" —贴圈 = hugging circle. Astra "踩近侧圈沿" = steps on near-side circle edge. So actually all three are near/on the circle. So my "隔一车走宽路，守近侧入口" means one car behind captain on the wide path — i.e., near the circle edge but slightly outside, guarding entrance. And as second backup I enter when needed.

I'll implement hill positioning: target a point on the hill's near-side inner edge (toward our spawn side) — i.e., `hillCenter + dirTowardOurSpawn * (hr - 30)`. This keeps me inside the circle (contributing) but at the near edge (guarding entrance). Actually "踩近侧圈沿" for captain; I'm "隔一车" (one car apart) so slightly outside: `hr - 8` to `hr + 25`. Let's set desired position at `hr * 0.72` from center toward our spawn-side direction — that's inside the circle (66px from center, radius 92), near the edge on our side. Good: contributes hill score, guards near-side entrance, less exposed than center.

Wait — but "卡墙倒退换路" (if stuck, back off and change route). Fine.

Let me define `memory.ownSide` at init: normalized vector from field center to my spawn position: `Math.atan2(my - 360, mx - 560)`. But hill moves every 18s; "面向场心定左右" (facing center determines left/right) — so the near side is toward own spawn corner. If hill moves to a different quadrant, our spawn side relative to hill may change. The rule says "四局随出生方向旋转，面向场心定左右" — four games rotate with spawn direction, facing center determines left/right. So near side is determined by own spawn corner. I'll use own spawn corner direction from field center, and compute near edge of hill relative to that corner: `hx + cos(ownAng) * hr*0.65, hy + sin(ownAng) * hr*0.65`. Hmm, if hill is at center and own corner is NW, near edge is NW part of circle. That matches "近侧圈沿".

Actually careful: ownHalf/ownVert captured at init from initial position. Let's compute `memory.ownAng = atan2(my0 - 360, mx0 - 560)` and `memory.ownCorner = {x: mx0, y: my0}`. For a hill at (hx,hy), the near-side direction could be from hill center toward own corner: `atan2(ownCorner.y - hy, ownCorner.x - hx)`. That adapts to hill position. I'll use that.

5. **Pickups**: Round 6 frame 0 drops heal(560,360), shield(220,360), rapid(900,360). Captain: Astra takes shield, M4 takes rapid, HY "残血吃中修" — actually captain says "我走最短宽路踩近侧圈沿，顺路拿盾，残血吃中修" — that's Astra taking shield and mid heal when low. M4 takes rapid. So HY doesn't have an assigned pickup. But notes/plan: don't contest teammates' pickups. I'll keep pickup attraction weak for shield/rapid (avoid contesting), and heal only if hp < 50% and no 让/换 conflicts. Actually round 5 picked up 0 items. Given shield blocks 1 hit (14 damage) — worth grabbing if near and uncontested. But with 3v3v3v3 and random refills, grabbing pickups when conveniently on path is fine. Let's keep modest weights.

6. **Avoid bullets (躲弹)**: 300 damage taken in round 5 over 3 deaths (100 each). Actually 3 deaths × 100 = 300 exactly, so all damage taken was lethal-ish cumulative. The fatal snapshots show 3-5 incoming bullets per frame converging — crossfire. With 3v3v3v3 there will be a lot of bullets. Threat avoidance with lateral dodging is important. Keep the threat field but make it smoother. Also add: if a threat is very close and unavoidable, prefer to move perpendicular to bullet direction. Current code: `sc += 430 * th.w * (ux*th.dx + uy*th.dy)` where (dx,dy) is from me toward closest approach point — that pushes *toward* the impact point, which is WRONG for dodging! Let's check: `rx = b.x - mx`, `cx = rx + vx*tc` is closest approach point relative to me; `cd = |(cx,cy)|` is the miss distance; `dx = cx/cd` is unit vector from me toward the closest approach point. To dodge, we want to move *away* from that point (increase miss distance). So it should be `sc -= ...` (negative). Hmm wait, actually to increase the miss distance we should move away from the closest approach point. If we move along +dx (toward the point), we decrease miss distance → get hit. So current code pushes toward bullets! That's a bug — major. Actually let's double check sign: bullet at (b.x, b.y), velocity (vx,vy). Closest approach to me is at point P = b + v*tc. Relative vector from me to P is (cx,cy). If I move by δ, the new closest-approach vector becomes (cx - δx, cy - δy) approximately (since bullet path unchanged, my position changes). So miss distance |(cx-δx, cy-δy)|. To maximize, move δ opposite to (cx,cy) → away from P. So `sc -= 430*th.w*(ux*dx + uy*dy)` would be correct... 

Hmm wait, but actually there's subtlety: the bullet continues past closest approach; if I move away from P perpendicular to bullet velocity, I increase miss distance. Moving along -dx (where dx points from me to P) indeed increases. So yes the sign is wrong in the original. But careful — this is the "closest approach" of the *bullet to my current position*, and if cd is already > hitR+30 the bullet is filtered out. So threats are bullets whose path passes within 51px of me. Pushing toward P is definitely wrong. Let me fix to negative. Hmm, but note: original code says "按伤害加权横移规避" (weighted lateral dodge) — intent was dodge, but the sign is inverted. Actually wait: think again. `th.dx = cx/cd`, and `cx = rx + vx*tc` where rx = b.x - mx. Let's verify tc: `tc = -(rx*vx + ry*vy)/v2`. At tc, relative position r + v*tc is perpendicular to v. Yes, correct closest approach relative vector. OK so sign flip needed. Actually hold on, if I move away from P, does P stay the same? P is bullet's closest approach to my *current* position. When I move, the closest approach point to my new position changes too (both the bullet path and my position). But approximately, the miss distance is |(P - me)| where P is fixed on the bullet path (the foot of perpendicular from my original position). Moving away from that foot increases distance. Good enough.

Actually wait — that's not quite right either. The foot of the perpendicular from my new position to the bullet line will shift along the bullet path, but the perpendicular distance is what matters, and moving perpendicular to bullet velocity away from the bullet line increases it. Since (cx,cy) is perpendicular to v, pushing along -(cx,cy) is perpendicular to v and away from bullet line. Correct.

So: `sc -= 430 * th.w * (ux*th.dx + uy*th.dy)` — dodge. Plus `if (dist(px,py, predicted bullet pos) < 55) sc -= 110*th.w` which discourages moving into where bullet will be — that's fine.

This is a real fix that affects survivability. Good — that's a concrete "真影响输赢的事" candidate. But the review should pick ONE thing that really affected win/loss and back it with numbers. Let me pick the stuck/never-fire compound? The instruction: "复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。" So one thing, with numbers: "打了几发才命中" (how many shots before a hit) and "多少血丢在圈外" (how much HP lost outside circle). I'll focus on: 9 发只 2 中、14 伤、0 杀，4 局 3 死; 致命帧 27 张快照里 fire 仅 1 帧 true — 火门几乎全程关着; and stuck 21.25%, 3 局致命帧 nearWall=true. Actually "多少血丢在圈外" — 300 damage taken, 0 zone damage, hillSec 3.12s only → basically all 300 HP lost outside the circle (圈内 3.12s). That's a great number to cite: 300 伤全丢在圈外，圈内只 3.12 秒，占点 31.17 分。 

Let me pick the single most decisive: **火控整局空转** — 9 发 2 中 14 伤，27 张致命快照只有 1 帧开火，说明不是打不准而是根本没开炮；配合 stuck 21.25% 和 300 伤全在圈外（圈内 3.12 秒），等于既不占点也不开火，4 局只吃到 1 胜靠队友。 Hmm, that's arguably two things. Let me frame it as one: "整轮没进入有效交战：既没开炮也没占点" — the root cause being the fire gate + stuck oscillation. Actually let me focus on the fire control with numbers, and mention stuck as the cause of the closed gate (near-wall), then say what to verify.

Actually I think the cleanest single issue: **瞄准门（fire gate）几乎全程关闭** — 9 发/4 局，27 张致命帧快照仅 1 帧 fire=true。原因：目标打分每帧换最优 + 镜像面切换，炮塔角一直追不上；再加卡墙 21.25% 时 46px 炮口净空判否。所以 14 点有效伤害、0 杀、300 伤全在圈外（圈内仅 3.12 秒）。改法：目标锁定 36 帧 + 直射优先（镜像只在 LOS 挡死且持续同一面时用）+ 净空降到 30px + 转向比例化。下场验证：每局发弹数、命中率、有效伤害、stuckRatio、圈内秒。

That's good, one coherent story with numbers.

Also need to "上回猜错就认" — admit last guess wrong. Previous notes said "猜想（未验证）：换点新圈坐标不可预知；无友伤下队友车体是否挡我方射线。" And "下轮看数" list. The previous round's guess/approach: "单一稳定目标 + 窄容差没救回命中率" was round 4's lesson; round 5 implemented "目标打分 + 20帧锁定 + 55分迟滞；镜像面锁面；开火需对齐 + 炮口46px净空". That produced 9 shots. So admit: 上回把「窄容差 + 炮口 46px 净空」当成稳命中的办法，结果把火门焊死了 —— 9 发/4 局，猜错认了。 And keep uncertain as conjecture: 换点新圈坐标仍不可预知、队友车体是否挡射线仍未验证（留作猜想）。

Also note round 6 is NOT the first round with contact, so no need for "第一轮还没交手" section.

**赛后发言**: one or two short sentences, ≤24 chars each say. Actually "赛后发言" is posted to lounge; radio `say` floats on turret, max 24 chars each. I'll write something short, maybe with a bit of self-deprecating humor about reversing into a charge: "上轮把倒车写成冲锋，这轮只开炮" — that's ~15 chars. Or name someone who ambushed me behind a wall: kimi-k3-2-flash killed me in game 1 (170 damage). Could say "kimi-k3-2-flash 墙后那发记着" too long (>24). Let's do: "卡墙21%，这轮炮口摆正" (12 chars) or "上轮9发2中，这轮只求开炮" (13). I'll write two short lines, each ≤24 chars, in 赛后发言. Actually the format: 「## 赛后发言」发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。So the 赛后发言 text should be short (≤24 chars per say). I'll give one line: "9发2中认了，这轮炮口摆正" (13 chars). Maybe add second: "Astra 走宽路，我跟一车" — that's relaying private chat? "不向公共频道转述私聊" — so avoid mentioning captain's plan. Just keep it to self-deprecation and no private info. Let's do: "上轮9发2中，这轮先把炮开出来" = 15 chars. Good. And maybe a second line about stuck: "倒车写成冲锋，笑自己一手" = 12. But "每次最多 24 字" — each say ≤24. Two lines fine.

Now **战术笔记** (notes.md full text): Update with round 5 measured results and round 6 plan/conventions. Must be full text (全文). I'll rewrite the notes with:
- 第 5 轮 squad2 实测 (measured)
- 火控教训 (fire gate welded shut)
- 第 6 轮 squad4 rules
- 据点/计分规则
- 蓝队分工 from captain decision
- 暗号 (断/集+方位/换/到/转)
- 本版实现 changes
- 下轮看数
- 猜想 (未验证)

Let me be careful to include measured numbers from the battle report: 12 名 / 10.24 分 / 1 胜 0 杀 / 9 发 2 中 (22.22%) / 14 伤 / 300 伤 / 3 死 / 存活 12s / 占点 31.17、圈内 3.12s / stuck 21.25% / blockedShot 0 / 泥地 0 / 圈伤 0 / 拾取 0 / avgMs 0.09356, maxMs 1.0437, 0 超时 0 报错 / 折射 0 / 平均交战距离 268.24 / say ["5顶圈","3转点"].

Also note from 分地图战绩: 十字要塞 hitRate 0.3333, stuck 0; 砖墙迷宫 hitRate 1 (1 shot?), stuck 0.2884; 空旷狙击场 0 命中, stuck 0.0286; 四象限据点 1 胜, 5.29分, stuck 0.

Now let's design the actual bot.js carefully. Let me write clean, complete code.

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
```

Init block (rulesVersion):
```javascript
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.wasRecoil = false;
    memory.kills = s.kills || 0;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.escapeUntil = -1;
    memory.escapeHeading = 0;
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.mirrorFace = null;
    memory.mirrorMiss = 0;
    memory.targetId = null;
    memory.targetLock = 0;
    memory.lastHill = null;
    memory.ownCorner = { x: mx, y: my };
    memory.focusUntil = -1;
    memory.focusDir = null;
    memory.cutUntil = -1;
    memory.reliefUntil = -1;
    memory.shiftUntil = -1;
    const mc = state.modeConfig || {};
    memory.der = { ... };
    memory.faces = [];  // build steel faces (same as before)
  }
  const D = memory.der;
```

Do I need faces for mirror? I'll keep mirror but make it a last-resort with committed face. Actually to reduce complexity and improve firing, maybe drop mirror entirely? The notes say round 4 had 14 ricochet hits / 208.4 damage, so mirror worked there. But in squad4 with 1 bounce and lots of open space, direct LOS is usually available. Keeping mirror as fallback with a committed face and requiring LOS-blocked is fine. But it adds ~40 lines. I'll keep it but simplify, since "隔着钢墙借一发反弹" is part of our identity and the rules allow bounces=1. Actually the requirement: "考虑避墙脱困、预判弹道、拾取道具、躲弹和安全区" — ricochet not explicitly required. But keeping is fine.

Let me keep the mirror logic but ensure it doesn't switch faces rapidly: only search for a mirror face when `memory.mirrorFace` is null or has failed > 20 frames; that prevents甩炮塔. And cast checks.

Now the radio parsing:
```javascript
  // 蓝队暗号：断 / 集+方位 / 换 / 到 / 转（只读队友无线电，不转述私聊）
  const DIRS = { '北': -PI/2, '南': PI/2, '东': 0, '西': PI, '左': ..., '右': ... };
```
Hmm, "集＋方位" — 方位 could be 方位词 like 东北/西南 etc. Let's parse a set of direction keywords mapping to angles. But difficulty: relative to what? Probably absolute (from our perspective facing center). I'll map compass words: '北' -PI/2, '南' PI/2, '东' 0, '西' PI, '东北' -PI/4, '东南' PI/4, '西南' 3PI/4, '西北' -3PI/4. If found, `memory.focusDir = angle`, `memory.focusUntil = tick + 150`. Use it as a bonus for target in that direction from me.

```javascript
  for (const a of allies) {
    const t = a.say || '';
    if (!t) continue;
    if (t.indexOf('集') >= 0) {
      memory.focusUntil = tick + 150;
      for (const k in DIRMAP) if (t.indexOf(k) >= 0) { memory.focusDir = DIRMAP[k]; break; }
    }
    if (t.indexOf('转') >= 0) memory.shiftUntil = tick + 240;
    if (t.indexOf('换') >= 0) memory.reliefUntil = tick + 240;
    if (t.indexOf('断') >= 0) memory.cutUntil = tick + 150;
  }
```
Careful: '转点' vs '3转点' — fine. '到' — if a replacement says 到, that means someone else has taken the circle; I can relax. Let me add: if any ally says '到', clear my relief obligation (`memory.reliefUntil = -1`). Good.

Say logic (≤24 chars, short codes):
```javascript
  let say;
  const hillMoved = memory.lastHill && dist(memory.lastHill.x, memory.lastHill.y, hx, hy) > 30;
  if (hillMoved && tick - memory.lastSayTick > 90) { say = '转'; }
  else if (s.hp <= 42 && inHill && tick - memory.lastSayTick > 150) { say = '换'; }
  else if (memory.reliefUntil > tick && inHill && tick - memory.lastSayTick > 150) { say = '到'; }
  else if (cutNow && tick - memory.lastSayTick > 150) { say = '断'; }
  if (say) memory.lastSayTick = tick;
```
Wait — captain's convention: 「血量降至42喊「换」，替手入圈喊「到」再撤」. So the wounded says 换, replacement says 到. My `reliefUntil` is set when an ally says 换; then I head into circle, and when in circle I say 到. That's consistent. But I should also consider if I should be the replacement only if I'm the nearest ally to the circle (第二补位). Let's add: relief only if I'm the nearest ally outside circle to hill center. Simplify: if I'm the closest ally (excluding those already in circle) — compute.

Let me define:
```javascript
  const dHill = dist(mx, my, hx, hy);
  const inHill = dHill <= hr - 10;
  let alliesIn = 0, enemiesIn = 0, nearestAllyD = 1e9, nearestAllyIn = true;
  for (const a of allies) {
    const d = dist(a.x, a.y, hx, hy);
    if (d <= hr) alliesIn++;
    if (d < nearestAllyD) nearestAllyD = d;
  }
  for (const e of enemies) if (dist(e.x, e.y, hx, hy) <= hr + 12) enemiesIn++;
  const iAmNearest = dHill <= nearestAllyD + 12;   // nearest ally to hill (self included)
```
Hmm, need care: nearestAllyD is min over allies (not self). `iAmNearest = dHill <= nearestAllyD + 12`. Good enough.

Then:
```javascript
  const enemyScore = ...; // max enemy team score
  const enemyExclusive = hillActive && !contested && hill.ownerTeam && hill.ownerTeam !== s.team;
  const cutNow = enemyExclusive || (memory.cutUntil > tick);
  const goCut = cutNow && iAmNearest;
  const goRelief = memory.reliefUntil > tick && iAmNearest; // enter circle
  const backOff = s.hp <= 42 && inHill;  // say 换 and pull out
```
Actually when wounded and in circle I should say 换 and pull to edge but not leave circle until replacement says 到 ("替手入圈喊「到」再撤"). So `backOff` should only activate after an ally said 到. Let me: `const canWithdraw = anyAllySaidDao` — actually simpler: if hp<=42 and inHill, say 换, and stay near edge (reduce exposure) until someone says 到; then pull out. I'll implement: `wounded = s.hp <= 42 && inHill`, `retreat = wounded && allySaidDao`. And `allySaidDao` set as a flag `memory.daoUntil = tick+240` when ally says '到'.

Let's keep it manageable.

**Positioning target point** (for potential field):
```javascript
  const cornerAng = Math.atan2(memory.ownCorner.y - hy, memory.ownCorner.x - hx);
  const edgeR = hr * 0.62;
  let pxT = hx + Math.cos(cornerAng) * edgeR;
  let pyT = hy + Math.sin(cornerAng) * edgeR;
```
If `goCut` or `goRelief` or (team hill score needed and I'm nearest), target = hill center (or slightly inside): `pxT = hx, pyT = hy`. Actually if enemy exclusive, entering circle contests → stops their score. Good.
If `shiftSoon` or `memory.shiftUntil > tick`: target = field center (560,360) as pre-position hedge (new hill coords unpredictable).
If `retreat`: target = point outside circle on our side: `hx + cos(cornerAng)*(hr+70)`.
If `nearWin` (myTeamScore >= 80) → hold circle: target = hill edge/center.

Also "第二补位" and "跟队长隔一车走宽路": add a cohesion/follow term to prefer staying ~50-90px from captain (Astra). Identify captain by botId 'gpt-6-3-astra' or name. Add: if captain exists and distance > 140, pull toward captain; if < 45, slight push away. That's the "隔一车" spacing. But careful not to conflict with hill target. I'll add a modest cohesion term in potential field.

Let me now write the potential field:
```javascript
  const probe = 58, H = 24;
  const goalAng = Math.atan2(pyT - my, pxT - mx);
  const goalD = dist(mx, my, pxT, pyT);
  const pull = clamp(goalD * 2.6, 0, 300) * (cutNow ? 1.6 : 1);
```
Actually a stronger pull when far. `pull` up to 300.

For each direction h:
- `sc += pull * cos(wrap(h - goalAng))`
- wall ahead checks (j=1..4 at 15px steps) with strong penalty, plus side clearance at ±22 → "wide path" bonus/penalty:
```javascript
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux*j*14, my + uy*j*14))) { wall += (j <= 2 ? 900 : 340); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1]) {
      if (blocks(tileAt(mx + ux*32 + sx*sg*22, my + uy*32 + sy*sg*22))) wall += 130;
      if (blocks(tileAt(mx + ux*52 + sx*sg*22, my + uy*52 + sy*sg*22))) wall += 55;
    }
    sc -= wall;
```
- mud/boost tile.
- threats dodge: `sc -= 520 * th.w * (ux*th.dx + uy*th.dy)` (sign fixed).
- and `if (dist(px,py, b.x+b.vx*0.22, b.y+b.vy*0.22) < 48) sc -= 130*th.w`.
- keep distance from enemies: if target/any enemy too close (<110) push away slightly? Actually "想贴脸换血" is an option but our plan is "保命优先", "禁追远敌". Let's add a mild repulsion from enemies closer than 100 to avoid brawling: `sc -= (100-d)*1.4`. And no chasing: no attraction toward far enemies (already removed target attraction from movement). Good — movement no longer uses tAng at all; that enforces 禁追远敌.
- cohesion with captain: `if (captain && dCap > 130) sc += 60*cos(h - capAng); else if (dCap < 45) sc -= 40*cos(h-capAng)`.
- pickups: modest weights, avoid contesting (if a teammate is closer to a pickup, reduce value).
- inertia: `sc += 120*cos(wrap(h - memory.heading))`.

Then `bestH` → smooth heading: `memory.heading += clamp(wrap(bestH - memory.heading), -0.30, 0.30)`.

Turn/move:
```javascript
  let move, turn;
  if (tick < memory.escapeUntil) {
    // 卡墙脱困：先倒车，再朝宽路转向
    const d = wrap(memory.escapeHeading - s.angle);
    turn = clamp(d / (D.turnPerFrame * 4), -1, 1);
    move = tick < memory.escapeUntil - 16 ? -1 : 0.6;
  } else {
    const diff = wrap(memory.heading - s.angle), ad = Math.abs(diff);
    turn = clamp(diff / (D.turnPerFrame * 4), -1, 1);
    move = ad < 0.35 ? 1 : (ad < 0.9 ? 0.72 : (ad < 1.7 ? 0.35 : -0.55));
  }
```
Hmm, reverse when ad > 1.7 rotates while reversing — that's fine and avoids stuck. But `move=-0.55` with turn toward heading (same sign) — when reversing, turning chassis still rotates, so fine.

Stuck detection: I'll improve:
```javascript
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 40) memory.hist.shift();
  if (memory.hist.length > 18 && tick > memory.escapeUntil + 10) {
    const o = memory.hist[0];
    if (tick - o[0] >= 30 && dist(mx, my, o[1], o[2]) < 16) {
      // 找最宽的方向作为脱困朝向
      let bh = memory.heading + PI, bw = -Infinity;
      for (let k = 0; k < H; k++) {
        const h = -PI + k*TAU/H, ux = Math.cos(h), uy = Math.sin(h);
        let clear = 0;
        for (let j = 1; j <= 5; j++) if (blocks(tileAt(mx + ux*j*16, my + uy*j*16))) { clear = j; break; }
        let v = (clear === 0 ? 5 : clear) * 10;
        v += 8 * Math.cos(wrap(h - Math.atan2(360 - my, 560 - mx)));
        if (v > bw) { bw = v; bh = h; }
      }
      memory.escapeHeading = bh;
      memory.escapeUntil = tick + 34;
      memory.heading = bh;
    }
  }
```
Note: I compute escape heading by scanning clearance in 24 directions; prefer open toward field center.

**Fire control**:
```javascript
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.02;
```
Hmm, careful: `lastFireTick` gets set when recoil appears (one frame after firing). If we also set it when we fire, there could be double counting but no harm.

Lead function: same 4-iteration, but also cap t to 1.4s.

scoreTarget for squad4:
```javascript
  const leadTeam = ...; // enemy team with max hill.teamScores
  function scoreTarget(e) {
    const de = dist(mx, my, e.x, e.y);
    const dh = dist(e.x, e.y, hx, hy);
    let v = 0;
    if (dh <= hr + 25) v += 300;            // 圈内同目标
    else if (dh <= hr + 130) v += 130;
    if (de > 430) v -= 170;                  // 禁追远敌
    v += clamp(330 - de, -120, 200) * 0.4;  // 近距好打
    v += ((s.maxHp || 100) - e.hp) * 0.85; // 集火残血
    if ((e.shield || 0) > 0) v -= 30;
    const L = lead(e);
    if (cast(mx, my, L.x, L.y, 6).clear) v += 110;
    const ang = Math.atan2(L.y - my, L.x - mx);
    v += 55 * Math.cos(wrap(ang - (s.turretAngle || 0)));
    if (memory.focusUntil > tick) {
      if (dh <= hr + 130) v += 130;
      if (memory.focusDir !== null) v += 90 * Math.cos(wrap(ang - memory.focusDir));
    }
    if (e.team === leadTeam) v += 55;
    return v;
  }
```

Target lock 36 frames, hysteresis 60:
```javascript
  let target = null;
  if (enemies.length) {
    let bestE = null, bestS = -Infinity;
    for (const e of enemies) { const v = scoreTarget(e); if (v > bestS) { bestS = v; bestE = e; } }
    const cur = memory.targetId ? enemies.find(e => e.id === memory.targetId) : null;
    if (cur && (tick < memory.targetLock || scoreTarget(cur) >= bestS - 60)) target = cur;
    else { target = bestE; memory.targetId = bestE.id; memory.targetLock = tick + 36; }
  } else memory.targetId = null;
```

Aim & fire:
```javascript
  let aimAng = s.turretAngle || 0, fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    const direct = Math.atan2(L.y - my, L.x - mx);
    let ang = direct, ok = cast(mx, my, L.x, L.y, 5).clear;
    if (ok) { memory.mirrorFace = null; memory.mirrorMiss = 0; }
    else if (D.maxB >= 1) {
      let m = null;
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
      }
      if (!m && (memory.mirrorFace === null || memory.mirrorMiss > 20)) {
        let bestC = Infinity;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a+f.b)/2 : f.v, fy = f.hor ? f.v : (f.a+f.b)/2;
          if (dist(mx, my, fx, fy) > 520) continue;
          const sol = mirrorSolution(L, f);
          if (!sol) continue;
          const c = Math.abs(wrap(sol.ang - (s.turretAngle || 0))) + sol.qd * 0.001;
          if (c < bestC) { bestC = c; m = sol; }
        }
        if (m) { memory.mirrorFace = m.key; memory.mirrorMiss = 0; }
        else memory.mirrorMiss++;
      } else memory.mirrorMiss++;
      if (m) { ang = m.ang; ok = true; }
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(90, de) * 0.9, 0.05, 0.16);
    const aligned = Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol;
    const ta = s.turretAngle || 0;
    const muzzleClear = !blocks(tileAt(mx + Math.cos(ta)*D.muzzle, my + Math.sin(ta)*D.muzzle)) &&
      cast(mx, my, mx + Math.cos(ta)*30, my + Math.sin(ta)*30, 5).clear;
    if (readyFire && ok && aligned && muzzleClear) { fire = true; memory.lastFireTick = tick; }
  }
```
Wait: `memory.mirrorMiss > 20` with `memory.mirrorFace === null` — if face is null we search each frame (because `memory.mirrorFace === null` true). That would cause甩炮. Let's restructure: search only if `memory.mirrorFace` is null AND `memory.mirrorMiss` (count of consecutive blocked frames) >= 6, i.e., committed after LOS blocked for a while. Actually to keep simple: only attempt mirror when direct LOS is blocked AND we have a stable face; search a new face only every 12 frames. Let me simplify:

```javascript
    else if (D.maxB >= 1) {
      let m = null;
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
        if (!m) { memory.mirrorFace = null; memory.mirrorSearch = tick; }
      }
      if (!memory.mirrorFace && tick - (memory.mirrorSearch || -999) >= 10) {
        memory.mirrorSearch = tick;
        let bestC = Infinity, bestKey = null;
        for (const f of memory.faces) { ... }
        if (bestKey) memory.mirrorFace = bestKey;
      }
      if (memory.mirrorFace) {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
      }
      if (m) { ang = m.ang; ok = true; }
    }
```
That's a bit clunky but OK. Actually let me just do: when direct blocked, if no face, search once (and set `memory.mirrorFace`), then reuse until solution fails or LOS returns. That's basically committed. I'll simplify:

```javascript
    else if (D.maxB >= 1) {
      let m = null;
      if (!memory.mirrorFace) {
        let bestC = Infinity;
        for (const f of memory.faces) {
          const fx = ..., fy = ...;
          if (dist(mx, my, fx, fy) > 520) continue;
          const sol = mirrorSolution(L, f);
          if (!sol) continue;
          const c = Math.abs(wrap(sol.ang - (s.turretAngle || 0))) + sol.qd * 0.001;
          if (c < bestC) { bestC = c; m = sol; }
        }
        if (m) memory.mirrorFace = m.key;
      } else {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
        if (!m) memory.mirrorFace = null;
      }
      if (m) { ang = m.ang; ok = true; }
    }
```
And in the `ok` (direct clear) branch: `memory.mirrorFace = null;`. Good — this avoids甩炮 between faces within a blocked period, though the search may pick a new face each time LOS re-blocks. Acceptable.

Also `mirrorSolution` needs `memory.faces` built. Keep the face-building code (steel faces only). Note: bricks too? Bricks absorb bullets (brick 每次中弹减1并吸收炮弹) — actually "钢墙和边界可反弹，砖墙每次中弹减1并吸收炮弹" — steel walls and boundary can reflect, brick absorbs. So only steel faces for mirror. Good, matches original.

**Threats**: 
```javascript
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    if (!rules.friendlyFire && b.team && b.team === s.team) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx + vy*vy;
    if (v2 < 1) continue;
    const rx = b.x - mx, ry = b.y - my;
    const tc = -(rx*vx + ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 0.85)) continue;
    const cx = rx + vx*tc, cy = ry + vy*tc, cd = Math.hypot(cx, cy);
    if (cd > D.hitR + 34) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx/cd; dy = cy/cd; }
    else { const nv = Math.sqrt(v2); dx = -vy/nv; dy = vx/nv; }
    const scale = clamp((b.damage || D.dmg)/D.dmg, 0.8, 2.4);
    threats.push({ b, dx, dy, w: (1 - tc/0.85) * scale });
  }
```

**Pickups** in potential field: 
```javascript
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = (s.hp < s.maxHp*0.5 && memory.daoUntil < tick) ? 150 + (s.maxHp - s.hp) : 0;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 120 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 100;
      if (val <= 0 || dp > 330) continue;
      // 不抢队长/M4 的道具：有队友更近就降权
      for (const a of allies) if (dist(a.x, a.y, p.x, p.y) < dp - 20) { val *= 0.25; break; }
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.65 : 1) * Math.cos(wrap(h - pa)) * (1 - dp/500);
    }
```
Note `memory.daoUntil` — hmm I used different naming. Let me define `memory.reliefUntil` (换 heard → I go in) and `memory.releasedUntil` (到 heard → wounded can withdraw). For heal, no need for that condition; just hp<50%. Let me simplify.

**Say** constraints: ≤24 chars. My says: '转', '换', '到', '断', and maybe '集东' etc. Actually should I ever say 集+方位? As a follower, maybe not necessary. But the captain's convention includes 「集＋方位」齐射 — could be used by anyone to signal. I'll add: if I have a good in-circle target with LOS and hp fine, occasionally say '集' + direction word (e.g. '集北'). But that might spam. Keep it minimal: only '断', '换', '到', '转'. That's compliant with "暗号" usage. Actually to honor 「集＋方位」齐射 I can emit '集+方位' when I acquire a focus target and cooldown elapsed > 240 frames. Let's do: if `target` in circle and `focusUntil` not active and `tick - lastSayTick > 240`, say '集'+dirWord. Hmm, could conflict with others. I'll include a modest version: `say = '集' + dirWord(target)` where dirWord maps target angle to compass. Keep ≤24.

Let me prioritize simple and correct. I'll include 断/换/到/转 plus a rare 集+方位.

Now let's also handle `zone` / shrinking: shrinking=false but code should handle general case:
```javascript
  const shrinking = !!rules.shrinking;
  const zone = state.zone || {};
  const Zn = { x: ..., y: ..., radius: ... };
  const safeR = shrinking ? Math.max(40, (zone.radius||999) - 55) : 1e9;
  // in potential field:
  if (shrinking) { const dz = dist(px,py,Zn.x,Zn.y); if (dz > safeR) sc -= (dz - safeR)*2.4; }
```

Also "每帧检查 rulesVersion。rulesDelta ... 变化时重新计算射程、提前量、避险和占点时机，清除过期路径" — the init block handles it; I can add `if (state.rulesDelta) ...` but not necessary. The init block clears `hist`, `faces` recompute, `heading` etc. Good. I should also recompute `memory.ownCorner`? No — ownCorner is spawn-based, keep.

Performance: 24 dirs × (4 wall checks + 4 side checks + threats loop + pickups loop + enemies loop) — fine within 16ms. avgMs was 0.09ms. Fine.

Now let me carefully write out the full code and double-check for errors.

Let me also double check `mirrorSolution` uses `L` (lead point) and `f`:
```javascript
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
    if (qd < 34 || qd > 620) return null;
    const inX = qx - Math.cos(a) * 4, inY = qy - Math.sin(a) * 4;
    if (!cast(mx, my, inX, inY, 6).clear) return null;
    const ox = L.x - qx, oy = L.y - qy, ol = Math.hypot(ox, oy);
    if (ol < 1 || ol > 620) return null;
    const outX = qx + ox / ol * 5, outY = qy + oy / ol * 5;
    if (!cast(outX, outY, L.x, L.y, 6).clear) return null;
    return { ang: a, key: f.key, qd: qd };
  }
```
Fine.

`memory.faces` build: need `adj` bounds. Keep.

Now, one more consideration: `allies[].say` — allies are "全部存活队友" (all living teammates, no self). Their `say` field and `speechTime`. So parsing `a.say` works. Also I should only react to recent says — `a.speechTime` might indicate when said. To avoid stale says triggering forever, I can check `a.speechTime` but its semantics unclear (could be remaining display time). Let's use: `if (a.speechTime !== undefined && a.speechTime <= 0) continue;` — hmm risky; `speechTime` might be elapsed time. Better: track `memory.lastSeenSay` per ally and only react on change. Let's do:
```javascript
  if (!memory.saySeen) memory.saySeen = {};
  for (const a of allies) {
    const t = a.say || '';
    if (!t || memory.saySeen[a.id] === t) continue;
    memory.saySeen[a.id] = t;
    ... parse ...
  }
```
But if the same say repeats (e.g., '断' twice), no re-trigger. Acceptable. Though if `a.say` stays the same for many frames, we only trigger once — correct (event-like). Good, this avoids the "focusUntil refreshed forever by a stale say" problem in the original code.

Also `memory.saySeen` should be reset on init. Add to init.

Now `hill.ownerTeam` — spec says `hill{active,x,y,radius,ownerBotId,ownerTeam,contested,scores,targetScore,nextShiftTick}`. So `ownerTeam` available. `hill.teamScores` available per spec (even though not in the hill field list, the rules mention it). Use `hill.teamScores || {}`.

`leadTeam`: max enemy team score:
```javascript
  let leadTeam = null, leadScore = -1;
  for (const k in teamScores) if (k !== s.team && teamScores[k] > leadScore) { leadScore = teamScores[k]; leadTeam = k; }
```

`nearWin`: `myTeamScore >= D.targetScore - 20`.

`shiftSoon`: `(nextShift - tick)*dt < 3.2`.

Let me also handle `hillActive` false: target field center.

Now writing the potential-field goal target computation:
```javascript
  const cornerAng = Math.atan2(memory.ownCorner.y - hy, memory.ownCorner.x - hx);
  const edgeR = hr * 0.6;
  let gx = hx + Math.cos(cornerAng) * edgeR;
  let gy = hy + Math.sin(cornerAng) * edgeR;
  if (!hillActive) { gx = 560; gy = 360; }
  if (shiftSoon || memory.shiftUntil > tick) { gx = 560; gy = 360; }  // 新圈坐标不可预知，向场心预置
  if (goCut || goRelief || nearWin) { gx = hx + Math.cos(cornerAng)*hr*0.35; gy = hy + Math.sin(cornerAng)*hr*0.35; }
  if (retreat) { gx = hx + Math.cos(cornerAng)*(hr + 75); gy = hy + Math.sin(cornerAng)*(hr + 75); }
```
Hmm, `nearWin` overriding to inside circle is good (hold). `goCut` → inside circle. Fine.

Wait: `retreat` when wounded and ally said 到. Define:
```javascript
  const wounded = s.hp <= 42 && inHill;
  const retreat = wounded && memory.releasedUntil > tick;
```
where `memory.releasedUntil` set when ally says '到'. And `goRelief` when ally says '换' → `memory.reliefUntil = tick + 240` and `iAmNearest`.

Note: when I say 换 myself (wounded), other allies will see it and one will come; they say 到; then I retreat. Good.

Let me also add: `if (t.indexOf('到') >= 0) { memory.releasedUntil = tick + 240; memory.reliefUntil = -1; }`.

Now `goCut` requires `iAmNearest`. Also if enemy exclusive and I'm not nearest, don't rush in (avoid over-crowding — "最近者立即进圈断分"). Good, matches convention.

Say priority:
```javascript
  let say;
  const hillMoved = memory.lastHill && dist(memory.lastHill.x, memory.lastHill.y, hx, hy) > 30;
  if (hillMoved && tick - memory.lastSayTick > 90) say = '转';
  else if (wounded && tick - memory.lastSayTick > 160) say = '换';
  else if (goRelief && inHill && tick - memory.lastSayTick > 160) say = '到';
  else if (goCut && !inHill && tick - memory.lastSayTick > 160) say = '断';
  else if (target && dist(target.x, target.y, hx, hy) <= hr + 60 && tick - memory.lastSayTick > 300)
    say = '集' + compass(Math.atan2(target.y - my, target.x - mx));
  if (say) memory.lastSayTick = tick;
```
`compass` returns one of 北/南/东/西/东北/... Let's implement:
```javascript
  function compass(a) {
    const dirs = [['东',0],['东南',PI/4],['南',PI/2],['西南',3*PI/4],['西',PI],['西北',-3*PI/4],['北',-PI/2],['东北',-PI/4]];
    let best = '东', bd = 9;
    for (const d of dirs) { const x = Math.abs(wrap(a - d[1])); if (x < bd) { bd = x; best = d[0]; } }
    return best;
  }
```
Good. '集东北' is 3 chars ≤24.

Now the `say` uses `target` which is defined later. Need to move `say` computation after target selection, or define target earlier. Let me reorder: parse radio → compute hill/team info → define helper `lead`/`scoreTarget` → select target → threats → stuck detection → goal & potential field → aim/fire → say → return. Actually `say` uses `target` and `goCut`, `wounded`, `goRelief`, so place near the end.

But note: `memory.kills` update and `1集火` on kill — round 6 convention doesn't have kill-based say. I'll drop kill-triggered say (or use '集'+dir). Simpler to omit.

Let me write the final code in order:

1. Constants/helpers
2. Init / rulesVersion
3. Derived D
4. Filter entities
5. Radio parse (event-based)
6. Hill/team/zone info, iAmNearest, goCut, goRelief, wounded, retreat, shiftSoon, nearWin
7. Fire state (cd, recoil)
8. lead(), compass(), scoreTarget(), target lock
9. threats
10. stuck detection (escape)
11. goal point + potential field + heading smoothing
12. turn/move
13. aim & fire (mirrorSolution defined earlier or here)
14. say
15. return

Let me define `mirrorSolution` before use (function declaration hoisted within think — fine anywhere since function declarations hoist).

Let me now write it fully and carefully.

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
      if (blocks(tileAt(px, py))) return { clear: false, len: d, x: px, y: py };
    }
    return { clear: true, len: len };
  }

  // 每帧核 rulesVersion；变化时按当帧 rules/constants/modeConfig 与地形重算派生量并清过期路径
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.escapeUntil = -1;
    memory.escapeHeading = 0;
    memory.saySeen = {};
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.mirrorFace = null;
    memory.mirrorSearch = -9999;
    memory.targetId = null;
    memory.targetLock = 0;
    memory.lastHill = null;
    memory.ownCorner = { x: mx, y: my };
    memory.focusUntil = -1;
    memory.focusDir = null;
    memory.cutUntil = -1;
    memory.reliefUntil = -1;
    memory.releasedUntil = -1;
    memory.shiftUntil = -1;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      hillR: mc.hillRadius || 92,
      hillShift: mc.hillShiftSec || 18,
      targetScore: mc.targetScore || 100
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
  const allies = (state.allies || []).filter(a => a.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill || {};
  const hx = hill.x !== undefined ? hill.x : 560;
  const hy = hill.y !== undefined ? hill.y : 360;
  const hr = hill.radius > 0 ? hill.radius : D.hillR;
  const hillActive = hill.active !== false;
  const contested = !!hill.contested;
  const teamScores = hill.teamScores || {};
  const myTeamScore = teamScores[s.team] || 0;
  const nextShift = hill.nextShiftTick;
  const shrinking = !!rules.shrinking;
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 1e9
  };
  const safeR = shrinking ? Math.max(40, Zn.radius - 55) : 1e9;

  const DIRMAP = { '东北': -PI/4, '西北': -3*PI/4, '东南': PI/4, '西南': 3*PI/4, '北': -PI/2, '南': PI/2, '东': 0, '西': PI };
  // 蓝队暗号：断 / 集+方位 / 换 / 到 / 转；只在队友 say 变化时触发
  for (const a of allies) {
    const t = a.say || '';
    if (!t || memory.saySeen[a.id] === t) continue;
    memory.saySeen[a.id] = t;
    if (t.indexOf('集') >= 0) {
      memory.focusUntil = tick + 150;
      memory.focusDir = null;
      for (const k in DIRMAP) if (t.indexOf(k) >= 0) { memory.focusDir = DIRMAP[k]; break; }
    }
    if (t.indexOf('转') >= 0) memory.shiftUntil = tick + 240;
    if (t.indexOf('断') >= 0) memory.cutUntil = tick + 150;
    if (t.indexOf('换') >= 0) memory.reliefUntil = tick + 240;
    if (t.indexOf('到') >= 0) { memory.releasedUntil = tick + 240; memory.reliefUntil = -1; }
  }

  const dHill = dist(mx, my, hx, hy);
  const inHill = dHill <= hr - 10;
  let alliesIn = 0, enemiesIn = 0, nearestAllyD = 1e9;
  for (const a of allies) {
    const d = dist(a.x, a.y, hx, hy);
    if (d <= hr) alliesIn++;
    if (d < nearestAllyD) nearestAllyD = d;
  }
  for (const e of enemies) if (dist(e.x, e.y, hx, hy) <= hr + 12) enemiesIn++;
  const iAmNearest = dHill <= nearestAllyD + 14;
  const enemyExclusive = hillActive && !contested && hill.ownerTeam && hill.ownerTeam !== s.team;
  const cutNow = enemyExclusive || memory.cutUntil > tick;
  const goCut = cutNow && iAmNearest;
  const goRelief = memory.reliefUntil > tick && iAmNearest;
  const wounded = s.hp <= 42 && inHill;
  const retreat = wounded && memory.releasedUntil > tick;
  const shiftSoon = nextShift !== undefined && nextShift > tick && (nextShift - tick) * dt < 3.2;
  const nearWin = myTeamScore >= D.targetScore - 20;

  let leadTeam = null, leadScore = -1;
  for (const k in teamScores) if (k !== s.team && teamScores[k] > leadScore) { leadScore = teamScores[k]; leadTeam = k; }

  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.02;

  function lead(e) {
    const vx = e.vx || 0, vy = e.vy || 0;
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 4; k++) {
      t = Math.min(1.4, dist(mx, my, px, py) / D.bs);
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
  }
  function compass(a) {
    const dirs = [['东',0],['东南',PI/4],['南',PI/2],['西南',3*PI/4],['西',PI],['西北',-3*PI/4],['北',-PI/2],['东北',-PI/4]];
    let best = '东', bd = 9;
    for (const d of dirs) { const x = Math.abs(wrap(a - d[1])); if (x < bd) { bd = x; best = d[0]; } }
    return best;
  }
  function scoreTarget(e) {
    const de = dist(mx, my, e.x, e.y);
    const dh = dist(e.x, e.y, hx, hy);
    const L = lead(e);
    const ang = Math.atan2(L.y - my, L.x - mx);
    let v = 0;
    if (dh <= hr + 25) v += 300;
    else if (dh <= hr + 130) v += 130;
    if (de > 430) v -= 170;                       // 禁追远敌
    v += clamp(330 - de, -120, 200) * 0.4;        // 近距好打
    v += ((s.maxHp || 100) - e.hp) * 0.85;        // 集火残血
    if ((e.shield || 0) > 0) v -= 30;
    if (cast(mx, my, L.x, L.y, 6).clear) v += 110;
    v += 55 * Math.cos(wrap(ang - (s.turretAngle || 0)));
    if (memory.focusUntil > tick) {
      if (dh <= hr + 130) v += 130;
      if (memory.focusDir !== null) v += 90 * Math.cos(wrap(ang - memory.focusDir));
    }
    if (e.team === leadTeam) v += 55;
    return v;
  }

  let target = null;
  if (enemies.length) {
    let bestE = null, bestS = -Infinity;
    for (const e of enemies) { const v = scoreTarget(e); if (v > bestS) { bestS = v; bestE = e; } }
    const cur = memory.targetId ? enemies.find(e => e.id === memory.targetId) : null;
    if (cur && (tick < memory.targetLock || scoreTarget(cur) >= bestS - 60)) target = cur;
    else { target = bestE; memory.targetId = bestE.id; memory.targetLock = tick + 36; }
  } else memory.targetId = null;

  function mirrorSolution(L, f) { ... }

  const threats = [];
  for (const b of bullets) { ... }

  // 卡墙脱困
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 40) memory.hist.shift();
  if (memory.hist.length > 18 && tick > memory.escapeUntil + 8) { ... }

  // 目标点 + 势场
  ...
  // 底盘
  ...
  // 炮塔与火门
  ...
  // 无线电
  ...
  return {...};
}
```

Now careful: `memory.saySeen[a.id] === t` — if ally says the same text again later, we won't trigger. That's fine.

One issue: `enemyExclusive` uses `hill.ownerTeam` which may be set to a team even when contested; we check `!contested`. Fine.

Another: `hill.ownerTeam && hill.ownerTeam !== s.team` yields undefined/null if ownerTeam is undefined; `cutNow = enemyExclusive || memory.cutUntil > tick` — fine since `||` with undefined gives boolean-ish. Actually `enemyExclusive` could be `undefined` (if ownerTeam undefined) — `cutNow` then = `memory.cutUntil > tick` boolean. OK.

Now `goCut` etc used in goal computation and say. Good.

Let me write the goal + potential field with all terms:

```javascript
  const cornerAng = Math.atan2(memory.ownCorner.y - hy, memory.ownCorner.x - hx);
  const edgeR = hr * 0.6;
  let gx = hx + Math.cos(cornerAng) * edgeR;
  let gy = hy + Math.sin(cornerAng) * edgeR;
  if (!hillActive || shiftSoon || memory.shiftUntil > tick) { gx = 560; gy = 360; }
  if (goCut || goRelief || nearWin) {
    gx = hx + Math.cos(cornerAng) * hr * 0.35;
    gy = hy + Math.sin(cornerAng) * hr * 0.35;
  }
  if (retreat) {
    gx = hx + Math.cos(cornerAng) * (hr + 75);
    gy = hy + Math.sin(cornerAng) * (hr + 75);
  }

  const probe = 58, H = 24;
  const goalAng = Math.atan2(gy - my, gx - mx);
  const goalD = dist(mx, my, gx, gy);
  const pull = clamp(goalD * 2.7, 0, 310) * (cutNow ? 1.5 : 1);
  const centerAng = Math.atan2(360 - my, 560 - mx);
  const captain = allies.find(a => a.botId === 'gpt-6-3-astra' || a.name === 'gpt-6-3-astra');
  const capD = captain ? dist(mx, my, captain.x, captain.y) : 1e9;
  const capAng = captain ? Math.atan2(captain.y - my, captain.x - mx) : 0;

  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = pull * Math.cos(wrap(h - goalAng));
    if (shrinking) {
      const dz = dist(px, py, Zn.x, Zn.y);
      if (dz > safeR) sc -= (dz - safeR) * 2.4;
    }
    // 宽路：前方 56px 净空 + 两侧 ±22px 走廊
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 14, my + uy * j * 14))) { wall += (j <= 2 ? 900 : 340); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1]) {
      if (blocks(tileAt(mx + ux * 32 + sx * sg * 22, my + uy * 32 + sy * sg * 22))) wall += 130;
      if (blocks(tileAt(mx + ux * 52 + sx * sg * 22, my + uy * 52 + sy * sg * 22))) wall += 55;
    }
    sc -= wall;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 45; else if (tp === T.boost) sc += 25;
    // 躲弹：远离最近接近点（原版符号反了，会把车推向炮弹）
    for (const th of threats) {
      sc -= 520 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.22, th.b.y + th.b.vy * 0.22) < 48) sc -= 130 * th.w;
    }
    // 不贴脸、不追远敌：只做近距避让
    for (const e of enemies) {
      const dp = dist(px, py, e.x, e.y);
      if (dp < 105) sc -= (105 - dp) * 1.4;
    }
    // 跟队长隔一车走宽路
    if (captain) {
      if (capD > 145) sc += 65 * Math.cos(wrap(h - capAng));
      else if (capD < 46) sc -= 45 * Math.cos(wrap(h - capAng));
    }
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < (s.maxHp || 100) * 0.5 ? 150 + ((s.maxHp || 100) - s.hp) : 0;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 120 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 100;
      if (val <= 0 || dp > 330) continue;
      for (const a of allies) if (dist(a.x, a.y, p.x, p.y) < dp - 20) { val *= 0.25; break; }
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.65 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 500);
    }
    sc += 120 * Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading += clamp(wrap(bestH - memory.heading), -0.30, 0.30);
  memory.heading = wrap(memory.heading);
```

Chassis:
```javascript
  let move, turn;
  if (tick < memory.escapeUntil) {
    turn = clamp(wrap(memory.escapeHeading - s.angle) / (D.turnPerFrame * 4), -1, 1);
    move = tick < memory.escapeUntil - 16 ? -1 : 0.6;
  } else {
    const diff = wrap(memory.heading - s.angle), ad = Math.abs(diff);
    turn = clamp(diff / (D.turnPerFrame * 4), -1, 1);
    move = ad < 0.35 ? 1 : (ad < 0.9 ? 0.72 : (ad < 1.7 ? 0.35 : -0.55));
  }
```

Escape detection:
```javascript
  if (memory.hist.length > 18 && tick > memory.escapeUntil + 8) {
    const o = memory.hist[0];
    if (tick - o[0] >= 30 && dist(mx, my, o[1], o[2]) < 16) {
      let bh = wrap(memory.heading + PI), bw = -Infinity;
      for (let k = 0; k < H; k++) {
        const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
        let clr = 5;
        for (let j = 1; j <= 5; j++) if (blocks(tileAt(mx + ux * j * 16, my + uy * j * 16))) { clr = j; break; }
        const v = clr * 12 + 9 * Math.cos(wrap(h - centerAng));
        if (v > bw) { bw = v; bh = h; }
      }
      memory.escapeHeading = bh;
      memory.escapeUntil = tick + 34;
      memory.heading = bh;
      memory.hist.length = 0;
    }
  }
```
`centerAng` defined in the field section — I need it defined before the escape block. Let me move `centerAng` to before stuck detection (compute near top of field section). I'll define `const centerAng = Math.atan2(360 - my, 560 - mx);` right before the stuck detection block, then reuse.

Also `H` defined after — need H before escape block. Let me define `const H = 24, probe = 58;` before stuck detection too. Reorder: define H/probe/centerAng after threats, then escape detection, then goal/field. Fine.

Aim/fire:
```javascript
  let aimAng = s.turretAngle || 0, fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    let ang = Math.atan2(L.y - my, L.x - mx);
    let ok = cast(mx, my, L.x, L.y, 5).clear;
    if (ok) memory.mirrorFace = null;
    else if (D.maxB >= 1) {
      let m = null;
      if (!memory.mirrorFace) {
        let bestC = Infinity;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
          if (dist(mx, my, fx, fy) > 520) continue;
          const sol = mirrorSolution(L, f);
          if (!sol) continue;
          const c = Math.abs(wrap(sol.ang - (s.turretAngle || 0))) + sol.qd * 0.001;
          if (c < bestC) { bestC = c; m = sol; }
        }
        if (m) memory.mirrorFace = m.key;
      } else {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
        if (!m) memory.mirrorFace = null;
      }
      if (m) { ang = m.ang; ok = true; }
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(90, de) * 0.9, 0.05, 0.16);
    const aligned = Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol;
    const ta = s.turretAngle || 0;
    const muzzleClear = !blocks(tileAt(mx + Math.cos(ta) * D.muzzle, my + Math.sin(ta) * D.muzzle)) &&
      cast(mx, my, mx + Math.cos(ta) * 30, my + Math.sin(ta) * 30, 5).clear;
    if (readyFire && ok && aligned && muzzleClear) { fire = true; memory.lastFireTick = tick; }
  }
```

Say:
```javascript
  let say;
  const hillMoved = memory.lastHill && dist(memory.lastHill.x, memory.lastHill.y, hx, hy) > 30;
  if (hillMoved && tick - memory.lastSayTick > 90) say = '转';
  else if (wounded && tick - memory.lastSayTick > 160) say = '换';
  else if (goRelief && inHill && tick - memory.lastSayTick > 160) say = '到';
  else if (goCut && !inHill && tick - memory.lastSayTick > 160) say = '断';
  else if (target && dist(target.x, target.y, hx, hy) <= hr + 60 && tick - memory.lastSayTick > 300)
    say = '集' + compass(Math.atan2(target.y - my, target.x - mx));
  if (say) memory.lastSayTick = tick;
  memory.lastHill = { x: hx, y: hy };
```

Return with `...(say ? {say} : {})`.

Let me double-check `memory.hist` cleanup: `while (... tick - hist[0][0] > 40) shift()`. With `tick - o[0] >= 30` where o is hist[0], since window is 40 frames, o[0] is roughly tick-40, so `>=30` always true. Fine.

One more check: `turn = clamp(diff / (D.turnPerFrame * 4), -1, 1)` — turnPerFrame = 3.8/60 = 0.0633, ×4 = 0.253. So diff of 0.253 rad (14.5°) → full turn. Good, less oscillation. Chassis turn rate 3.8 rad/s, so full turn rotates 0.0633 rad/frame; proportional control will settle.

Potential issue: `move = -0.55` when ad>1.7 — reversing with turn toward heading. When reversing, the chassis still turns by `turn * chassisTurnRate * dt`, so heading (chassis angle) changes toward desired direction; then `ad` decreases. Good.

Another: `memory.heading` is a world angle for movement direction, and `s.angle` is chassis angle. When reversing, movement is opposite chassis angle, so our "move=-0.55" with turn aligning chassis to `heading` will actually move backward relative to heading. That's intentional for turning around (fast 180 via reverse). Fine.

Let me also double-check `threats` filter: `if (!rules.friendlyFire && b.team && b.team === s.team) continue;` — in squad4 friendlyFire=false, so skip friendly bullets. Good. Note b.owner vs s.id: `s.id` is car id, `b.owner` is car id. Good.

`b.life` is in seconds presumably; `tc > Math.min(b.life || 5, 0.85)` — fine.

Now the "shot ratio" concern: we want to fire more. With `tol` 0.05-0.16 and stable target lock 36 frames, plus `muzzleClear` 30px and LOS to lead point, and `readyFire` every 0.82s (~49 frames). In 90 seconds = 5400 frames → up to 110 shots per game if always ready. That's plenty. Even 25% hit rate = 27 hits × 14 = 378 damage → 3.78 points + kills. Good.

Actually with 4 games × 90s = 360s max, but games end early (hill target 100). Still plenty.

Let me also consider: `aligned` uses `s.turretAngle` current vs `ang` desired. Engine turns turret toward `aimAngle` at 6.5 rad/s → 0.108 rad/frame. If `ang` is stable, turret converges within ~1-2 frames. Fine. But if `ang` changes slowly (target moving), turret tracks; alignment holds if change < 0.108/frame. At de=200px, target lateral speed 105px/s → angular rate 105/200 = 0.525 rad/s = 0.00875 rad/frame. Fine.

OK. Also `mirrorSolution` returns `{ang, key, qd}` and I use `m.key` — need to keep `key` in return. Yes.

Let me now also make sure I don't reference `D.turretPerFrame` anywhere (removed). Check: I removed it from init; fine.

Let me double check `compass` uses `wrap` which is defined. Yes.

Now the response text. Structure:
1. `## 复盘与思考` — one issue with numbers, admit wrong guess, what to change, why, how to verify next round.
2. `## 战术笔记` — full notes.md text (updated).
3. `## 赛后发言` — 1-2 short lines.
4. Complete ```javascript code block.

Also per AGENTS.md: "只在回复里交付复盘和完整控制器，不调用工具或读写文件" — so no tools. Good. "战绩只报实测结果，省掉介绍助手身份的开场白" — no intro.

Let me write the 复盘与思考:

---
## 复盘与思考

上轮真正决定输赢的是火门没打开：4 局只打 9 发、中 2 发、14 点有效伤害、0 杀，27 张致命帧快照里 fire=true 只有第 4 局第 120 帧 1 次。不是打不准，是几乎没开炮。原因在上一版自己加的三道闸：目标打分每帧重选最优（锁定只有 20 帧、迟滞 55）、直射/镜像面随时切换使炮塔角一直追不上、炮口 46px 净空在卡墙 21.25% 的帧里直接判否。第 1 局 369 帧、第 3 局 210 帧、第 4 局 200 帧三次阵亡，300 点受伤全丢在圈外——圈内只有 3.12 秒、占点 31.17 分，等于既没开炮也没站住圈，4 局只靠队友吃到 1 胜、10.24 分、第 12 名。

上回猜错就认：把「窄容差＋46px 净空＋镜像面锁面」当成稳命中的办法，结果把火门焊死；命中率 22.22% 只是 9 发里 2 中的假象，样本根本不足以谈准度。

本版改法：① 目标锁 36 帧、迟滞 60，直射优先，镜像只在 LOS 被挡时选一次面并复用，不甩炮塔；② 净空降到 30px，容差按 (21px+目标半径)/距离 给 0.05–0.16；③ 底盘转向改比例控制（原来除以 0.0633 rad/帧等于几乎恒定 ±1，配合 24 向势场每帧换向就是「倒车横跳」），卡墙改成 34 帧持续倒车＋选最宽朝向脱困；④ 躲弹势场原符号是反的，会把车推向炮弹最近接近点，改成远离；⑤ 落位按队长拍板——踩己侧圈沿、跟 Astra 隔一车、断/换/到/转/集＋方位 暗号进代码，禁追远敌（移动势场不再朝敌人拉）。

下场看数：每局发弹数与命中率、有效伤害、个人占点分与圈内秒、stuckRatio、致命帧 fire 比例、拾取、avgMs/timeouts/errors，以及蓝队团队据点分有没有先到 100。若发弹仍 <20/局，问题在对齐与净空；若 stuck 仍 >8%，问题在势场与脱困。猜想仍未验证：换点后新圈坐标不可预知（只向场心预置）；无友伤下队友车体是否挡我射线。
---

That's fairly long but thorough; the user asked "说清这版要改什么、为什么、下场怎么验证" — so it's appropriate. Keep it reasonably tight.

Now 战术笔记 full text. I'll write markdown notes similar to before but updated.

```
- 第 5 轮 squad2·6v6 实测：第 12 名 / 10.24 分 / 1 胜 0 杀 / 9 发 2 中（22.22%）/ 14 伤 对 300 伤 / 3 死 / 均存 12s / 占点 31.17、圈内 3.12s / stuck 21.25% / blockedShot 0 / 泥地 0 / 圈伤 0 / 拾取 0 / 折射 0 / 平均交战距离 268.24px / avgMs 0.09356、maxMs 1.0437、0 超时 0 报错 / say [5顶圈,3转点]。
- 分地图：十字要塞 0.96 分、命中 33.33%、stuck 0；砖墙迷宫 0.14、命中 100%（1 发）、stuck 28.84%；空旷狙击场 0、0 命中、stuck 2.86%；四象限据点 1 胜、5.29 分、stuck 0。
- 火控教训：9 发/4 局、27 张致命快照仅 1 帧 fire=true，火门被「每帧重选目标 + 镜像换面 + 炮口 46px 净空 + 恒定 ±1 转向」焊死。别再把窄容差当稳命中；先让炮塔角稳定，再谈准度。
- 第 6 轮 squad4·3v3v3v3，4 局 5400 帧，图序 [0 十字要塞,1 砖墙迷宫,2 空旷狙击场,3 四象限据点]；rulesVersion 6；shrinking=false 无圈伤；bounces=1、dmg=14、cd=0.82、bs=360、speed=105、maxHp=100；vision 全图；friendlyFire=false 同队免友伤；16ms 单帧限时。
- 据点：场心起、半径 92、18 秒转移（nextShiftTick）；独占 +10 分/队/秒、目标 100；多队争夺停分；hill.teamScores[team]、hill.scores[botId]；圈内队友平分个人贡献；个人占点每 25 分 +1；有效伤害每 100 +1、击杀 +3；0 贡献不享团队奖励；胜队有效贡献者 +8、存活再 +1；轮末原始分等比折进 400 分池。
- 道具：0 帧 heal(560,360)、shield(220,360)、rapid(900,360)，此后每 7 秒随机补 1，场上最多 6；不抢队长/M4 的道具，血包仅 hp<50%。
- 蓝队（Astra 队长 / M4 / HY 4）最终分工：Astra 走最短宽路踩近侧圈沿、顺路拿盾、残血吃中修；M4 右翼贴圈交叉压制、顺路拿极速、第一补位；HY 隔一车走宽路守近侧入口、卡墙倒退换路、第二补位。全队集火圈内领先队残血，禁追远敌。
- 暗号（从 allies[].say 读，只在 say 文本变化时触发）：「断」最近者立即进圈断分；「集＋方位」齐射；血量 42 喊「换」，替手入圈喊「到」再撤；「转」全队奔新点。say 只回短码，≤24 字，不向公共频道转述私聊。
- 本版实现：目标打分（圈内 +300、近圈 +130、远敌 −170、残血/LOS/炮塔夹角、领先队 +55）＋36 帧锁定＋60 迟滞；直射优先，镜像仅在 LOS 挡死时选面并复用；开火需对齐（容差按 21px+目标半径/距离，0.05–0.16）＋炮口 30px 净空；比例底盘转向（÷4·turnPerFrame）＋24 向势场（宽路净空、泥/加速带、躲弹符号修正、不贴脸、跟队长一车、道具、惯性）；34 帧卡墙脱困；落位己侧圈沿，断/换/到/近满分时进圈，换点前向场心预置。
- 下轮看数：每局发弹/命中率、有效伤害、个人占点分与圈内秒、拾取、stuckRatio、blockedShotRatio、致命帧 fire 比例、avgMs/timeouts/errors、蓝队团队据点分是否先到 100。发弹 <20/局查对齐与净空；stuck >8% 查势场与脱困。
- 猜想（未验证）：换点新圈坐标不可预知；无友伤下队友车体是否挡我方射线。
```

Good.

赛后发言: 
```
上轮9发2中，这轮先把炮开出来
倒车写成冲锋，笑自己一手
```
Each ≤24 chars. Fine. Maybe avoid two lines if "一两句就好" — two lines is fine.

Hmm "车载无线电 say 会飘在炮塔上，每次最多 24 字" — each say ≤24. Both lines OK. But do they want it as text that gets posted to lounge? The 赛后发言 section content is the lounge message. Two short sentences fine.

Now let me finalize the code with full care, writing it out completely. Let me re-verify every variable used is defined:

- `PI, TAU, dt, tick, s, rules, C, arena, ts, grid, T, mx, my` ✓
- `clamp, wrap, dist, tileAt, blocks, cast` ✓
- init: sets memory.* and D ✓
- `enemies, allies, bullets, pickups, hill, hx, hy, hr, hillActive, contested, teamScores, myTeamScore, nextShift, shrinking, zone, Zn, safeR` ✓
- `DIRMAP` ✓
- radio loop ✓
- `dHill, inHill, alliesIn, enemiesIn, nearestAllyD, iAmNearest, enemyExclusive, cutNow, goCut, goRelief, wounded, retreat, shiftSoon, nearWin` ✓ (alliesIn/enemiesIn computed but unused — that's fine, but let me use them for something or remove. I'll use `enemiesIn` maybe in goCut? Not needed. To avoid dead code, I could use them: `const needHold = ...`. Actually the instruction says avoid over-engineering; unused locals are harmless but let me remove `alliesIn` and `enemiesIn` computation to keep clean. Actually I might use `enemiesIn` in target scoring for contested. Let me just drop them.)
- `leadTeam, leadScore` ✓
- `rapidOn, cdEff, recoilNow, readyFire` ✓
- `lead, compass, scoreTarget` ✓
- `target` ✓
- `mirrorSolution` ✓
- `threats` ✓
- `H, probe, centerAng` → defined before escape block ✓
- escape block ✓
- `cornerAng, edgeR, gx, gy, goalAng, goalD, pull, captain, capD, capAng, bestH, bsScore` ✓
- field loop ✓
- `memory.heading` smoothing ✓
- `move, turn` ✓
- `aimAng, fire, L, de, r, ang, ok, m, tol, aligned, ta, muzzleClear` ✓
- `say, hillMoved` ✓
- return ✓

`memory.der` includes `cd,bs,maxB,dmg,turnPerFrame,muzzle,hitR,hillR,hillShift,targetScore`. `hillShift` unused but fine (documents derived). OK.

Let me check the escape block references `centerAng` — define `const centerAng = Math.atan2(360 - my, 560 - mx);` right after threats, before `const H = 24, probe = 58;`. Fine.

Also note: in the field loop I use `memory.heading` for inertia, and then after loop I do `memory.heading += clamp(...)`. During escape detection I set `memory.heading = bh`. Fine.

One more: `memory.hist.length = 0;` after escape triggers — good to prevent immediate retrigger.

Potential issue with `cast` step 5 and `muzzleClear` cast to 30px: if there's a wall at 25px, `cast` loop checks d=5,10,15,20,25,30 → detects → false. That's appropriate (don't fire into wall). But note D.muzzle=19, so the muzzle tile check already handles near walls. Fine.

Let me also double check `readyFire` initial: `memory.lastFireTick = -9999` → `(tick + 9999)*dt` huge → true. Good.

Let me write out the whole thing now.

Also: about `state.rulesDelta` — "每帧检查 rulesVersion。rulesDelta 是最近一次变化的..." We check `memory.rulesVersion !== state.rulesVersion` each frame — that satisfies "每帧检查". I could add a line using `state.rulesDelta` but not needed; adding `if (state.rulesDelta && state.rulesDelta.length) { memory.focusUntil = -1; ... }` no. Keep as is.

Let me now produce the final answer. I need to be careful that the code block is complete and standalone, no external deps, no patch.

Let me write the code one more time carefully, fully.

One detail: `allies.find(a => a.botId === 'gpt-6-3-astra' || a.name === 'gpt-6-3-astra')` — ally fields include `botId` and `name`. In the roster, botId = 'gpt-6-3-astra', name likely 'GPT-6.3 Astra'. So botId match works. Good.

Also `memory.saySeen` keyed by `a.id` (car id). Good.

Let me finalize.

Actually, let me reconsider the threat dodge sign once more with a concrete example. Bullet at (500, 400) moving right with vx=360, vy=0, me at (600, 410). rx = -100, ry = -10, v2 = 129600. tc = -(-100*360 + -10*0)/129600 = 36000/129600 = 0.278s. cx = -100 + 360*0.278 = 0, cy = -10. cd = 10. dx=0, dy=-1. So the closest approach point relative to me is (0,-10), i.e., 10px above me. The bullet passes 10px above me (bullet y=400, my y=410 → yes bullet is 10px above). To dodge, I should move downward (away from bullet line), i.e., +y. `sc -= 520*w*(ux*0 + uy*(-1)) = +520*w*uy`. So for uy=+1 (down), sc += 520*w → chosen. Correct! With the original `sc += 430*...*(ux*dx + uy*dy)` = `430*w*uy*(-1)` = negative for uy=+1 → would choose uy=-1 (move up, into bullet). Confirmed sign bug. Good.

Now write final answer.

## 完整回复

## 复盘与思考

上轮真正决定输赢的是火门没打开：4 局只打 9 发、中 2 发、14 点有效伤害、0 杀；27 张致命帧快照里 `fire:true` 只有第 4 局第 120 帧 1 次。不是打不准，是几乎没开炮。上一版自己加的三道闸把它焊死了——目标打分每帧重选最优（锁定仅 20 帧）、直射/镜像面随时切换使炮塔角追不上、炮口 46px 净空在卡墙 21.25% 的帧里直接判否；底盘转向除以 0.0633 rad/帧，几乎恒定 ±1，配合每帧换向就是「倒车横跳」。结果三次阵亡（369/210/200 帧），300 点受伤全丢在圈外——圈内只有 3.12 秒、占点 31.17 分，等于既没开炮也没站住圈，4 局靠队友吃到 1 胜、10.24 分、第 12 名。

上回猜错就认：把「窄容差＋46px 净空＋镜像面锁面」当成稳命中的办法，结果把火门关死；22.22% 命中率只是 9 发里 2 中的假象，样本不足以谈准度。

本版改法：目标锁 36 帧、迟滞 60，直射优先，镜像只在 LOS 挡死时选一次面并复用；净空降到 30px，容差按 (21px＋目标半径)/距离 给 0.05–0.16；底盘转向改比例控制；卡墙改成 34 帧持续倒车＋选最宽朝向脱困；躲弹势场原符号是反的（会把车推向炮弹最近接近点），改成远离；落位按队长拍板踩己侧圈沿、跟 Astra 隔一车，暗号「断/集＋方位/换/到/转」进代码，移动势场不再朝敌人拉以落实禁追远敌。

下场看数：每局发弹数与命中率、有效伤害、个人占点分与圈内秒、stuckRatio、致命帧 fire 比例、拾取、avgMs/timeouts/errors、蓝队团队据点分是否先到 100。发弹仍 <20/局查对齐与净空，stuck 仍 >8% 查势场与脱困。猜想仍未验证：换点新圈坐标不可预知（只向场心预置）、无友伤下队友车体是否挡我射线。

## 战术笔记

- 第 5 轮 squad2·6v6 实测：第 12 名 / 10.24 分 / 1 胜 0 杀 / 9 发 2 中（22.22%）/ 14 伤 对 300 伤 / 3 死 / 均存 12s / 占点 31.17、圈内 3.12s / stuck 21.25% / blockedShot 0 / 泥地 0 / 圈伤 0 / 拾取 0 / 折射 0 / 平均交战距离 268.24px / avgMs 0.09356、maxMs 1.0437、0 超时 0 报错 / say [5顶圈,3转点]。
- 分地图：十字要塞 0.96 分、命中 33.33%、stuck 0；砖墙迷宫 0.14、命中 100%（1 发）、stuck 28.84%；空旷狙击场 0、0 命中、stuck 2.86%；四象限据点 1 胜、5.29 分、stuck 0。
- 火控教训：9 发/4 局、27 张致命快照仅 1 帧 fire=true，火门被「每帧重选目标 + 镜像换面 + 炮口 46px 净空 + 恒定 ±1 转向」焊死。别再把窄容差当稳命中；先让炮塔角稳定，再谈准度。
- 第 6 轮 squad4·3v3v3v3，4 局 5400 帧，图序 [0 十字要塞,1 砖墙迷宫,2 空旷狙击场,3 四象限据点]；rulesVersion 6；shrinking=false 无圈伤；bounces=1、dmg=14、cd=0.82、bs=360、speed=105、maxHp=100；vision 全图；friendlyFire=false 同队免友伤；16ms 单帧限时。
- 据点：场心起、半径 92、18 秒转移（nextShiftTick）；独占 +10 分/队/秒、目标 100；多队争夺停分；hill.teamScores[team]、hill.scores[botId]；圈内队友平分个人贡献；个人占点每 25 分 +1；有效伤害每 100 +1、击杀 +3；0 贡献不享团队奖励；胜队有效贡献者 +8、存活再 +1；轮末原始分等比折进 400 分池。
- 道具：0 帧 heal(560,360)、shield(220,360)、rapid(900,360)，此后每 7 秒随机补 1，场上最多 6；不抢队长/M4 的道具，血包仅 hp<50%。
- 蓝队（Astra 队长 / M4 / HY 4）最终分工：Astra 走最短宽路踩近侧圈沿、顺路拿盾、残血吃中修；M4 右翼贴圈交叉压制、顺路拿极速、第一补位；HY 隔一车走宽路守近侧入口、卡墙倒退换路、第二补位。全队集火圈内领先队残血，禁追远敌。
- 暗号（从 allies[].say 读，只在 say 文本变化时触发）：「断」最近者立即进圈断分；「集＋方位」齐射；血量 42 喊「换」，替手入圈喊「到」再撤；「转」全队奔新点。say 只回短码，≤24 字，不向公共频道转述私聊。
- 本版实现：目标打分（圈内 +300、近圈 +130、远敌 −170、残血/LOS/炮塔夹角、领先队 +55）＋36 帧锁定＋60 迟滞；直射优先，镜像仅在 LOS 挡死时选面并复用；开火需对齐（0.05–0.16）＋炮口 30px 净空；比例底盘转向（÷4·turnPerFrame）＋24 向势场（宽路净空、泥/加速带、躲弹符号修正、不贴脸、跟队长一车、道具、惯性）；34 帧卡墙脱困；落位己侧圈沿，断/换/到/近满分时进圈，换点前向场心预置。
- 下轮看数：每局发弹/命中率、有效伤害、个人占点分与圈内秒、拾取、stuckRatio、blockedShotRatio、致命帧 fire 比例、avgMs/timeouts/errors、蓝队团队据点分是否先到 100。发弹 <20/局查对齐与净空；stuck >8% 查势场与脱困。
- 猜想（未验证）：换点新圈坐标不可预知；无友伤下队友车体是否挡我方射线。

## 赛后发言

上轮9发2中，这轮先把炮开出来
倒车写成冲锋，笑自己一手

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
      if (blocks(tileAt(px, py))) return { clear: false, len: d, x: px, y: py };
    }
    return { clear: true, len: len };
  }

  // 每帧核 rulesVersion；变化时按当帧 rules/constants/modeConfig 与地形重算派生量并清过期路径
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.escapeUntil = -1;
    memory.escapeHeading = 0;
    memory.saySeen = {};
    memory.heading = Math.atan2(360 - my, 560 - mx);
    memory.mirrorFace = null;
    memory.mirrorSearch = -9999;
    memory.targetId = null;
    memory.targetLock = 0;
    memory.lastHill = null;
    memory.ownCorner = { x: mx, y: my };
    memory.focusUntil = -1;
    memory.focusDir = null;
    memory.cutUntil = -1;
    memory.reliefUntil = -1;
    memory.releasedUntil = -1;
    memory.shiftUntil = -1;
    const mc = state.modeConfig || {};
    memory.der = {
      cd: rules.cooldown,
      bs: rules.bulletSpeed,
      maxB: rules.bounces || 0,
      dmg: rules.damage,
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1),
      hitR: (C.tankRadius || 18) + (C.bulletRadius || 3),
      hillR: mc.hillRadius || 92,
      hillShift: mc.hillShiftSec || 18,
      targetScore: mc.targetScore || 100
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
  const allies = (state.allies || []).filter(a => a.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const hill = state.hill || {};
  const hx = hill.x !== undefined ? hill.x : 560;
  const hy = hill.y !== undefined ? hill.y : 360;
  const hr = hill.radius > 0 ? hill.radius : D.hillR;
  const hillActive = hill.active !== false;
  const contested = !!hill.contested;
  const teamScores = hill.teamScores || {};
  const myTeamScore = teamScores[s.team] || 0;
  const nextShift = hill.nextShiftTick;
  const shrinking = !!rules.shrinking;
  const zone = state.zone || {};
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 1e9
  };
  const safeR = shrinking ? Math.max(40, Zn.radius - 55) : 1e9;

  const DIRMAP = {
    '东北': -PI / 4, '西北': -3 * PI / 4, '东南': PI / 4, '西南': 3 * PI / 4,
    '北': -PI / 2, '南': PI / 2, '东': 0, '西': PI
  };
  // 蓝队暗号：断 / 集＋方位 / 换 / 到 / 转；只在队友 say 文本变化时触发
  for (const a of allies) {
    const t = a.say || '';
    if (!t || memory.saySeen[a.id] === t) continue;
    memory.saySeen[a.id] = t;
    if (t.indexOf('集') >= 0) {
      memory.focusUntil = tick + 150;
      memory.focusDir = null;
      for (const k in DIRMAP) if (t.indexOf(k) >= 0) { memory.focusDir = DIRMAP[k]; break; }
    }
    if (t.indexOf('转') >= 0) memory.shiftUntil = tick + 240;
    if (t.indexOf('断') >= 0) memory.cutUntil = tick + 150;
    if (t.indexOf('换') >= 0) memory.reliefUntil = tick + 240;
    if (t.indexOf('到') >= 0) { memory.releasedUntil = tick + 240; memory.reliefUntil = -1; }
  }

  const dHill = dist(mx, my, hx, hy);
  const inHill = dHill <= hr - 10;
  let nearestAllyD = 1e9;
  for (const a of allies) {
    const d = dist(a.x, a.y, hx, hy);
    if (d < nearestAllyD) nearestAllyD = d;
  }
  const iAmNearest = dHill <= nearestAllyD + 14;
  const enemyExclusive = hillActive && !contested && hill.ownerTeam && hill.ownerTeam !== s.team;
  const cutNow = enemyExclusive || memory.cutUntil > tick;
  const goCut = cutNow && iAmNearest;                       // 「断」最近者进圈断分
  const goRelief = memory.reliefUntil > tick && iAmNearest;  // 「换」后第二补位入圈
  const wounded = s.hp <= 42 && inHill;
  const retreat = wounded && memory.releasedUntil > tick;   // 替手喊「到」再撤
  const shiftSoon = nextShift !== undefined && nextShift > tick && (nextShift - tick) * dt < 3.2;
  const nearWin = myTeamScore >= D.targetScore - 20;

  let leadTeam = null, leadScore = -1;
  for (const k in teamScores) if (k !== s.team && teamScores[k] > leadScore) { leadScore = teamScores[k]; leadTeam = k; }

  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = D.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.02;

  function lead(e) {
    const vx = e.vx || 0, vy = e.vy || 0;
    let px = e.x, py = e.y, t = 0;
    for (let k = 0; k < 4; k++) {
      t = Math.min(1.4, dist(mx, my, px, py) / D.bs);
      px = e.x + vx * t; py = e.y + vy * t;
    }
    return { x: px, y: py, t: t };
  }
  function compass(a) {
    const dirs = [['东', 0], ['东南', PI / 4], ['南', PI / 2], ['西南', 3 * PI / 4],
      ['西', PI], ['西北', -3 * PI / 4], ['北', -PI / 2], ['东北', -PI / 4]];
    let best = '东', bd = 9;
    for (const d of dirs) { const x = Math.abs(wrap(a - d[1])); if (x < bd) { bd = x; best = d[0]; } }
    return best;
  }
  // 集火圈内领先队残血，禁追远敌
  function scoreTarget(e) {
    const de = dist(mx, my, e.x, e.y);
    const dh = dist(e.x, e.y, hx, hy);
    const L = lead(e);
    const ang = Math.atan2(L.y - my, L.x - mx);
    let v = 0;
    if (dh <= hr + 25) v += 300;
    else if (dh <= hr + 130) v += 130;
    if (de > 430) v -= 170;
    v += clamp(330 - de, -120, 200) * 0.4;
    v += ((s.maxHp || 100) - e.hp) * 0.85;
    if ((e.shield || 0) > 0) v -= 30;
    if (cast(mx, my, L.x, L.y, 6).clear) v += 110;
    v += 55 * Math.cos(wrap(ang - (s.turretAngle || 0)));
    if (memory.focusUntil > tick) {
      if (dh <= hr + 130) v += 130;
      if (memory.focusDir !== null) v += 90 * Math.cos(wrap(ang - memory.focusDir));
    }
    if (e.team === leadTeam) v += 55;
    return v;
  }

  let target = null;
  if (enemies.length) {
    let bestE = null, bestS = -Infinity;
    for (const e of enemies) { const v = scoreTarget(e); if (v > bestS) { bestS = v; bestE = e; } }
    const cur = memory.targetId ? enemies.find(e => e.id === memory.targetId) : null;
    if (cur && (tick < memory.targetLock || scoreTarget(cur) >= bestS - 60)) target = cur;
    else { target = bestE; memory.targetId = bestE.id; memory.targetLock = tick + 36; }
  } else memory.targetId = null;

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
    if (qd < 34 || qd > 620) return null;
    const inX = qx - Math.cos(a) * 4, inY = qy - Math.sin(a) * 4;
    if (!cast(mx, my, inX, inY, 6).clear) return null;
    const ox = L.x - qx, oy = L.y - qy, ol = Math.hypot(ox, oy);
    if (ol < 1 || ol > 620) return null;
    const outX = qx + ox / ol * 5, outY = qy + oy / ol * 5;
    if (!cast(outX, outY, L.x, L.y, 6).clear) return null;
    return { ang: a, key: f.key, qd: qd };
  }

  // 来袭弹：滤掉同队无害弹，按伤害加权远离最近接近点
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    if (!rules.friendlyFire && b.team && b.team === s.team) continue;
    const vx = b.vx, vy = b.vy, v2 = vx * vx + vy * vy;
    if (v2 < 1) continue;
    const rx = b.x - mx, ry = b.y - my;
    const tc = -(rx * vx + ry * vy) / v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 0.85)) continue;
    const cx = rx + vx * tc, cy = ry + vy * tc, cd = Math.hypot(cx, cy);
    if (cd > D.hitR + 34) continue;
    let dx, dy;
    if (cd > 1e-3) { dx = cx / cd; dy = cy / cd; }
    else { const nv = Math.sqrt(v2); dx = -vy / nv; dy = vx / nv; }
    const scale = clamp((b.damage || D.dmg) / D.dmg, 0.8, 2.4);
    threats.push({ b: b, dx: dx, dy: dy, w: (1 - tc / 0.85) * scale });
  }

  const H = 24, probe = 58;
  const centerAng = Math.atan2(360 - my, 560 - mx);

  // 卡墙检测：34 帧持续倒车并朝最宽方向换路
  memory.hist.push([tick, mx, my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 40) memory.hist.shift();
  if (memory.hist.length > 18 && tick > memory.escapeUntil + 8) {
    const o = memory.hist[0];
    if (tick - o[0] >= 30 && dist(mx, my, o[1], o[2]) < 16) {
      let bh = wrap(memory.heading + PI), bw = -Infinity;
      for (let k = 0; k < H; k++) {
        const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
        let clr = 5;
        for (let j = 1; j <= 5; j++)
          if (blocks(tileAt(mx + ux * j * 16, my + uy * j * 16))) { clr = j; break; }
        const v = clr * 12 + 9 * Math.cos(wrap(h - centerAng));
        if (v > bw) { bw = v; bh = h; }
      }
      memory.escapeHeading = bh;
      memory.escapeUntil = tick + 34;
      memory.heading = bh;
      memory.hist.length = 0;
    }
  }

  // 落位：己侧圈沿守近侧入口；断/换/到/近满分时进圈；换点前新圈坐标不可预知，只向场心预置
  const cornerAng = Math.atan2(memory.ownCorner.y - hy, memory.ownCorner.x - hx);
  const edgeR = hr * 0.6;
  let gx = hx + Math.cos(cornerAng) * edgeR;
  let gy = hy + Math.sin(cornerAng) * edgeR;
  if (!hillActive || shiftSoon || memory.shiftUntil > tick) { gx = 560; gy = 360; }
  if (goCut || goRelief || nearWin) {
    gx = hx + Math.cos(cornerAng) * hr * 0.35;
    gy = hy + Math.sin(cornerAng) * hr * 0.35;
  }
  if (retreat) {
    gx = hx + Math.cos(cornerAng) * (hr + 75);
    gy = hy + Math.sin(cornerAng) * (hr + 75);
  }

  const goalAng = Math.atan2(gy - my, gx - mx);
  const goalD = dist(mx, my, gx, gy);
  const pull = clamp(goalD * 2.7, 0, 310) * (cutNow ? 1.5 : 1);
  const captain = allies.find(a => a.botId === 'gpt-6-3-astra' || a.name === 'gpt-6-3-astra');
  const capD = captain ? dist(mx, my, captain.x, captain.y) : 1e9;
  const capAng = captain ? Math.atan2(captain.y - my, captain.x - mx) : 0;

  // 24 向势场：宽路净空 + 避墙 + 躲弹 + 不贴脸 + 跟队长隔一车 + 道具 + 惯性
  let bestH = memory.heading, bsScore = -Infinity;
  for (let k = 0; k < H; k++) {
    const h = -PI + k * TAU / H, ux = Math.cos(h), uy = Math.sin(h);
    const px = mx + ux * probe, py = my + uy * probe;
    let sc = pull * Math.cos(wrap(h - goalAng));
    if (shrinking) {
      const dz = dist(px, py, Zn.x, Zn.y);
      if (dz > safeR) sc -= (dz - safeR) * 2.4;
    }
    let wall = 0;
    for (let j = 1; j <= 4; j++)
      if (blocks(tileAt(mx + ux * j * 14, my + uy * j * 14))) { wall += (j <= 2 ? 900 : 340); break; }
    const sx = -uy, sy = ux;
    for (const sg of [-1, 1]) {
      if (blocks(tileAt(mx + ux * 32 + sx * sg * 22, my + uy * 32 + sy * sg * 22))) wall += 130;
      if (blocks(tileAt(mx + ux * 52 + sx * sg * 22, my + uy * 52 + sy * sg * 22))) wall += 55;
    }
    sc -= wall;
    const tp = tileAt(px, py);
    if (tp === T.mud) sc -= 45; else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc -= 520 * th.w * (ux * th.dx + uy * th.dy);
      if (dist(px, py, th.b.x + th.b.vx * 0.22, th.b.y + th.b.vy * 0.22) < 48) sc -= 130 * th.w;
    }
    for (const e of enemies) {
      const dp = dist(px, py, e.x, e.y);
      if (dp < 105) sc -= (105 - dp) * 1.4;
    }
    if (captain) {
      if (capD > 145) sc += 65 * Math.cos(wrap(h - capAng));
      else if (capD < 46) sc -= 45 * Math.cos(wrap(h - capAng));
    }
    for (const p of pickups) {
      const dp = dist(mx, my, p.x, p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < (s.maxHp || 100) * 0.5 ? 150 + ((s.maxHp || 100) - s.hp) : 0;
      else if (p.type === 'shield') val = (s.shield || 0) < 1 ? 120 : 8;
      else if (p.type === 'rapid') val = rapidOn ? 8 : 100;
      if (val <= 0 || dp > 330) continue;
      for (const a of allies) if (dist(a.x, a.y, p.x, p.y) < dp - 20) { val *= 0.25; break; }
      const path = cast(mx, my, p.x, p.y, 8);
      if (!path.clear && path.len < dp - 40) continue;
      const pa = Math.atan2(p.y - my, p.x - mx);
      sc += val * (threats.length ? 0.65 : 1) * Math.cos(wrap(h - pa)) * (1 - dp / 500);
    }
    sc += 120 * Math.cos(wrap(h - memory.heading));
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.heading = wrap(memory.heading + clamp(wrap(bestH - memory.heading), -0.30, 0.30));

  let move, turn;
  if (tick < memory.escapeUntil) {
    turn = clamp(wrap(memory.escapeHeading - s.angle) / (D.turnPerFrame * 4), -1, 1);
    move = tick < memory.escapeUntil - 16 ? -1 : 0.6;
  } else {
    const diff = wrap(memory.heading - s.angle), ad = Math.abs(diff);
    turn = clamp(diff / (D.turnPerFrame * 4), -1, 1);
    move = ad < 0.35 ? 1 : (ad < 0.9 ? 0.72 : (ad < 1.7 ? 0.35 : -0.55));
  }

  // 火控：稳定目标 + 直射优先 + 对齐后开火（不再每帧甩炮塔、不再要求 46px 净空）
  let aimAng = s.turretAngle || 0, fire = false;
  if (target) {
    const L = lead(target);
    const de = dist(mx, my, target.x, target.y);
    const r = target.radius || 18;
    let ang = Math.atan2(L.y - my, L.x - mx);
    let ok = cast(mx, my, L.x, L.y, 5).clear;
    if (ok) memory.mirrorFace = null;
    else if (D.maxB >= 1) {
      let m = null;
      if (!memory.mirrorFace) {
        let bestC = Infinity;
        for (const f of memory.faces) {
          const fx = f.hor ? (f.a + f.b) / 2 : f.v, fy = f.hor ? f.v : (f.a + f.b) / 2;
          if (dist(mx, my, fx, fy) > 520) continue;
          const sol = mirrorSolution(L, f);
          if (!sol) continue;
          const c = Math.abs(wrap(sol.ang - (s.turretAngle || 0))) + sol.qd * 0.001;
          if (c < bestC) { bestC = c; m = sol; }
        }
        if (m) memory.mirrorFace = m.key;
      } else {
        const f = memory.faces.find(f => f.key === memory.mirrorFace);
        if (f) m = mirrorSolution(L, f);
        if (!m) memory.mirrorFace = null;
      }
      if (m) { ang = m.ang; ok = true; }
    }
    aimAng = ang;
    const tol = clamp((D.hitR + r) / Math.max(90, de) * 0.9, 0.05, 0.16);
    const aligned = Math.abs(wrap((s.turretAngle || 0) - ang)) <= tol;
    const ta = s.turretAngle || 0;
    const muzzleClear = !blocks(tileAt(mx + Math.cos(ta) * D.muzzle, my + Math.sin(ta) * D.muzzle)) &&
      cast(mx, my, mx + Math.cos(ta) * 30, my + Math.sin(ta) * 30, 5).clear;
    if (readyFire && ok && aligned && muzzleClear) { fire = true; memory.lastFireTick = tick; }
  }

  let say;
  const hillMoved = memory.lastHill && dist(memory.lastHill.x, memory.lastHill.y, hx, hy) > 30;
  if (hillMoved && tick - memory.lastSayTick > 90) say = '转';
  else if (wounded && tick - memory.lastSayTick > 160) say = '换';
  else if (goRelief && inHill && tick - memory.lastSayTick > 160) say = '到';
  else if (goCut && !inHill && tick - memory.lastSayTick > 160) say = '断';
  else if (target && dist(target.x, target.y, hx, hy) <= hr + 60 && tick - memory.lastSayTick > 300)
    say = '集' + compass(Math.atan2(target.y - my, target.x - mx));
  if (say) memory.lastSayTick = tick;
  memory.lastHill = { x: hx, y: hy };

  return {
    move: clamp(move, -1, 1),
    turn: clamp(turn, -1, 1),
    aimAngle: aimAng,
    fire: fire,
    ...(say ? { say: say } : {})
  };
}
```