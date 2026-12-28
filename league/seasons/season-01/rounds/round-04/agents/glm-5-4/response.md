## RAW COT 原始思考链

Let me analyze the situation. I'm GLM 5.4 in a tank battle competition. I need to write a retrospective and a complete bot.js controller for the next round: squad2 6v6 king-of-the-hill, 4 maps, no shrinking zone, friendly fire off, hill scoring 10/sec exclusive, target 100.

I don't have memory files (MEMORY.md is empty), and the instructions say not to call tools. So I'll just produce the response.

Key design for the new controller:
- Team mode: hill control. Need to get inside the hill (radius 92) and stay, contest or exclusive.
- No friendly fire: shots through allies are fine (bullets don't hurt teammates? "同队免友伤" — bullets pass through teammates presumably, or hit them without damage. The spec says "炮弹不伤发射者" and friendlyFire false for same model... Actually rules.friendlyFire (同模型友伤). mode says "团战 squad2 / squad4 同队免友伤". So allied bullets pass through or do no damage. In the previous code, the hunter branch treats shooting through ally as ok with score -90. But does the bullet get absorbed by the ally? In many engines, bullets collide with tanks; with friendlyFire off, they pass through. I'll assume they pass through but to be safe, avoid shooting through close allies unless target is near.

Hmm, in the previous version for hunters (no friendly fire), it set ok=true when friendly. Risky but it was used. Keep that but with penalty.

- Stuck ratio 2.22%, blocked shots 19.51%. Hit rate 21%. Improve: don't fire when blocked; line-of-sight check already done. Blocked shot ratio measures muzzle 120px steel blocked. Reduce by stricter fire gate.

Key new behaviors:
1. Move to hill, hold position inside ring near edge (inner edge facing enemy side?), orbit.
2. Rotation: half-HP rotation — if my HP < 50% and another healthy ally is in hill, retreat to heal pickup.
3. Pre-shift: 5 seconds before nextShiftTick, move toward new hill location? We don't know next hill location (random). We only know nextShiftTick. So at shift time, head straight to new hill. Avoid wall corners: use pathfinding (Dijkstra) – already exists.
4. Fire control: aim at enemies in/near the hill first (focus fire), target selection: prefer enemies inside hill or closest; team focus: allies' says "1" = focus fire. Read allies[].say to get focus target? The radio codes: 1集火, 2轮换, 3转点, 4让包, 5顶圈. Say limited to 24 chars. I could implement: when I'm in the hill and an enemy is inside our hill, say "1 <botId>"? Simpler: say "1" + target name. And when receiving "1" from an ally followed by a name, focus that target. Let me implement say strings like "1gpt-6-2-sol" (focus). "2" when I rotate out (HP<50% in hill), "3" when hill shifts (within 2 sec after shift), "5" when I'm entering hill to hold.

Radio implementation: parse ally.say: if speechTime remaining... allies have say and speechTime. If say starts with '1' and includes an enemy botId substring, set m.focusId and m.focusUntil = tick+90.

5. Dodge bullets: keep simulation-based dodge.
6. Healing: heal pickup (560,360) reserved for wounded; my HP<50% → go for heal. Team rule: "4让包" — if another ally is closer to heal and needs it... Keep simple: go for heal if hp<55% and no other ally with lower HP is closer to it.
7. Shield/rapid: HY takes those; I can take if very close (within 80px) and passing. Priority low.
8. Enemy dodge: target selection favors enemies in hill.

Hill shifting every 18s: hill.nextShiftTick. When tick within ~5s before shift, positions near center of arena? Since next location unknown, position near current hill's edge toward arena center so we're close to wherever it goes. Actually after shift, I should rush the new hill. Start moving when hill.x changes: m.hillKey.

Maps: brick maze (map 1) needs pathfinding; brick walls can be shot through: Dijkstra treats brick as impassable; if no path found (Infinity), treat bricks as cost 4? Let me make Dijkstra pass bricks with high cost only if alive... Simpler: dijkstra with brick cost 6 plus requires durability 1 (one shot) for passage; passing through requires shooting the brick. The implement: if direct path cost without bricks is Infinity or path length > 1.6x Manhattan, allow bricks. Implementation: compute D with bricks impassable; if D[self] infinite → recompute with bricks as cost 5 tiles. Also if target is in a different region... fine.

Also for shooting bricks: when the next path cell is a brick, aim at brick and fire. With durability 3, takes 3 shots (2.46s). Better to avoid unless necessary. Mostly avoid bricks, but shoot brick when: target enemy is behind brick with durability 1 and close. Also shooting bricks to open firing line is a worthwhile thing on maze map. Let me add: if no firing line and an enemy within 260 and path goes through brick → shoot brick.

Actually simpler approach: allow brick tiles with cost 5 and the follower aims at the brick in front and fires at it. When the brick breaks, the path recalculates each 20 ticks.

Avoid getting stuck: stuck recovery exists.

Positioning inside hill: desired point = hill center + offset toward own side? Team decided: "卡圈内缘" (hold inner edge). Offset from center ~ radius-30 = 62 px toward own spawn side, and stratify: assign each of the 3 hill defenders a slot angle by index among hill crew (captain, qwen, glm). I'm the 5th seat. Use a slot based on my index among allies sorted by id: slot angle = toward own side ± 40°. Let me define own side sign: if spawn x < W/2 → own side is left (−1), else +1. Record m.side at tick 0 from self.x. Holding position: center + (side*55, offset perpendicular ±45 based on hash of my id among the hill crew).

Wait — if I hold at the edge toward own side, enemies come from the opposite side, and I'd be far from them (184px) while Qwen holds... Actually being on the far edge (enemy side) means being closer to enemies (more dangerous but blocks their entry). Better: hold on enemy-facing side to block, with strafe. Compromise: hold at center + toward enemy 40px, with strafing orbit.

Hmm, but the radius is 92; the tank radius 18; being inside requires distance < 92 (车心入圈). So valid ring: 0..92 from center. Hold at ~50px from center on the enemy side. When HP low, switch to own-side edge (60px toward own side).

Contested state: when both teams in the ring, no scoring. Then need kills: the enemy in the ring is within ~184px of me — close range, my hit rate should be higher. Aim gate: fire tolerance scaled by distance.

 fair.

Enemy count in hill vs ours: if enemies in hill ≥ allies-in-hill (incl. me) and my hp high → enter. If enemies in hill > our count+1 and I'm low → hold outside at ~130px, shoot in.

Scoring: 10/sec exclusive = 10 sec exclusive to 100. Team scores persist across shifts. Getting exclusivity for 10 seconds cumulative is the win condition; wipes also win. So: kill priority for enemies in ring.

Also if our team has fewer alive than enemies by ≥2 → still must contest (stop them scoring): go in and contest even at disadvantage; just contesting denies them points.

Kill steal consideration: bonus for enemy hp ≤ dmg.

Also the "防划水" rule: need damage, kill, or hill contribution. So I need at least some contribution. With this plan I'll have hill time.

Movement when in the ring: strafe perpendicular to nearest enemy, keep within radius-25 of center.

Timing budget: 16ms/frame. Dijkstra 28x18=504 cells with O(N^2) selection = 254k ops, fine, cached 20 ticks.

Now the geometry for the previous code's walk function has a subtle bug: bullets step 4 px (bulletStep 4) per sub-step. Keep.

Let me also consider the "dodge" simulation uses tracks of real bullets + hypothetical aimed shots. Keep.

Let me now also handle fire gating to reduce blocked shots: walk from muzzle to predicted point; only fire if ok (line reaches the target). Already. Blocked ratio 19.5% probably came from bounce shots & brick shots & the aim tolerance 0.11 at close range. I'll tighten: at the fire frame, re-verify walk with the actual turret angle (since aimAngle requested vs. turret actual differ). Important: fire only when the line from the muzzle along the *actual* turretAngle (where the turret will be this frame) is clear. I'll do the final check: use out.aimAngle if |na(aim - turret)| < turnRate*dt (turret will reach it this frame), else use turret. Simpler: the gate tolerance is fireTol; re-run walk along the actual turret angle with maxBounces and require it hits target radius (er+BR-2). I'll implement `lineHits(e, px,py, ang)`.

Since turretTurnRate 6.5 rad/s * 1/60 = 0.108 rad/frame; aimAngle absolute sets the turret to rotate toward it at max rate. So if the error is < 0.03, the turret arrives this frame. OK so verifying with the actual aim angle at the gate is fine for tol ≤ 0.03; for bigger tol the actual angle may be off by up to tol. At 0.11 rad over 160px → 17px lateral error; acceptable vs. radius 21. For walls: verify with both angles (turret current and aim). I'll verify with the current turret angle when |err|>0.02.

Hit rate 21% → predicted lead with 0.92 velocity factor; enemies at ~250px; bullets take 0.7s; enemies strafe. Improve by firing only when predicted intercept time is small relative to... Choose targets with lower |v| perpendicular component? Add a hit-probability heuristic: lateral speed of the target relative to the line → if the target's perpendicular speed > 60 px/s and distance > 220, hold fire (unless it's about to be cooldown wasted...). Hmm, firing costs nothing but blocked ratio/hit rate aren't scored. Points come from damage. Holding fire doesn't gain points, except when shots would hit bricks that give cover to enemies... Actually bricksBroken 23 — I wasted shots on bricks. In squad mode, breaking bricks is neutral. The only consideration: fire when likely to hit. Miss cost: nothing really (no ammo). So just keep firing at the best line, but the target scoring should prefer closer/stationary targets. I'll add a modest "track" memory: lead factor adaptive—record my shots and whether hit? Not available directly (self.hit indicates I was hit). Skip.

Actually, one clever thing: with no friendly fire and bullets that pass through allies, nothing changes.

Do bullets collide with allies and get absorbed? "炮弹不伤发射者" & "同队免友伤" – unknown if absorbed. Prior code assumed not absorbed for hunters. I'll keep the conservative approach: don't fire if an ally is within 40px of the muzzle line (close), otherwise fire.

Now say: opening line, kill lines, radio codes. Keep say minimal: opening, "1"+target id on focus, "2" when rotating out, "3" after shift, "5" when entering hill. Rate-limit.

Parsing ally radio: allies[i].say string; set m.focus if starts with '1' and contains an enemy name; speechTime>0 presumably indicates it's current. Use `a.say` and `a.speechTime > 0` if defined.

Let me define the code. I'll restructure from the previous bot, removing boss logic, adding hill logic.

Structure:

```js
'use strict';
const PI=..., helpers...
function think(state, memory) {
  ...
}
```

Details:

Constants: BSPD, TSPD, DMG, BMAX, TR, BR, CTR.

Hill: `const HL = state.hill; const hx, hy, hr`. hill.active may be false? Use `HL && HL.active !== false && isFinite(HL.x)`. If no hill → fall back to arena center.

Own side: `if (m.side === undefined) m.side = S.x < W/2 ? -1 : 1;` Note that the side swaps each match but memory resets per match. Good.

Allies alive list; enemies list.

In-hill counts: `myIn = hyp(S.x-hx,S.y-hy) < hr`; allies in count; enemies in count (with distance to hill < hr).

Role decision (state machine), evaluated each frame:
- `needHeal = S.hp < 58` (and heal pickup exists reachable) → mode 'heal' if heal exists and (no ally needing it more: ally with hp<40 closer to it than me by 60px... keep simple: if an ally with hp < 35 is closer to the heal than me, don't go).
- if myIn: 'hold' unless hp < 45 and alliesIn ≥ 2 (rotate out: say "2").
- else 'go' (go to hill). Exception: enemiesIn ≥ 3 && alliesIn(me excluded)==0 && hp<40 → 'wait' at 150px on own side? Nah — simply go; contesting is valuable. But with hp<35, go heal first.

Goal point:
- 'go'/'hold': target point in hill: base = center + dir*(0.55*hr) where dir = unit vector from hill center toward the nearest enemy (blocking) blended with enemy side (−side). Let me compute enemy centroid `ecx, ecy`; dirTo = normalize(enemyCentroid − hill center); if no enemies, dir = (−side, 0). Target = center + dirTo * hr*0.55. Plus personal offset perpendicular: ± based on my index among team (idx%2 ? 1 : -1) * 30. Plus strafe.
- If enemiesIn > alliesIn+1 and hp<50: target = center − dirTo*hr*0.6 (far edge, still in ring).

Strafing while in hold: perpendicular to nearest enemy, with flip every 0.5–1.1s, wall check, and ring boundary check (if the strafe point is outside hr−20, flip).

Shift handling: when hill x/y changes (m.hx differs by >5): m.shiftTick = tick. Say "3" once. During 0..? nothing else; pathfinding handles it. Pre-shift: if tick > nextShiftTick − 300 (5s) and I'm holding at the enemy-side edge, move to the center (closer to wherever it goes). Good: `preShift = nextShiftTick - tick < 300` → target = center offset small.

Pickups: heal when hp<62; shield 70; rapid 55, only if within 200px and (not contested), and pickup isn't on the enemy side heavily... Keep the pickup logic from before with the zone check removed, distance limit 260 for non-heal, and lowHP weight.

Team "4让包": if a lower-HP ally is closer to heal → skip. Implement for heal.

Fire control: candidates all enemies within 620; score = 400 − d*0.6 − t*160; +200 if enemy in hill (dist to hill center < hr+20); +120 if hp ≤ 2*DMG; +60 if it's focus target; −25 if shield. Direct line OK → best. Else bounce as before (keep findBounce; it's useful: 19 ricochet hits last round). Brick: if blocked by brick with durability 1 and enemy in hill → fire at brick.

When no line: hold.

Dodge: keep the simulate code. In hold mode, the wx, wy weights include ring-center pull when near the edge.

Chassis control: keep. Stuck: keep. Also add anti-stall: if the target direction flips rapidly... fine.

Brick maze path: Dijkstra with bricks impassable; if unreachable → allow bricks with cost 6 (only bricks with durability ≤ 2?). Just all alive bricks cost 7. And when following the path, if the next waypoint cell is a live brick within 200px and in line → aim at the brick center and fire (fireTol 0.05). That gets me through the maze. Also bricks between me and the hill goal... the path handles.

followPath: when the direct line is clear → go direct. Else Dijkstra. In followPath's lookahead loop it requires clearLine to the waypoint w2; a brick cell would fail clearLine (solid) → break, so we'd target the first next cell (brick). Then shoot it. OK: nextCell returns n (brick cell), wp(n) = center of brick; movement toward it is blocked by the brick itself (the tank pushes against it) until it breaks — fine, but the wall repulsion pushes back. Add brick-shoot: if the current goal cell is a live brick within 160px in front: fire at it, and move=0.2.

Let me write `goalIsBrick` detection: gcell = followPath result; if solidAt(g.x,g.y) && tile is brick → brickTarget.

Dijkstra performance: N=504, selection loop O(N²)=254k comparisons; every 20 ticks; fine.

Let me also think about `walk` for steel bounce inside the maze: fine.

Dodge simulation ACC 0.2 guess. Keep.

Fire gate final check: after computing out.move/turn (dodge may change them), the turret is independent. OK.

One more consideration: separation from allies in the ring — keep the 80px separation but lighter (1.0) since we must cluster in a 92px ring with 3 tanks. And separation from enemies within 170 with weight 3 → reduce to 120/1.5, as in the ring we must stay close; the radial pref distance handles it.

Preferred distance to nearest enemy: 170 (close enough to hit: bullet flight 0.47s). Lateral dodging still works.

The hold-mode ring: add a strong pull when dist from center > hr − 22: weight 4.

Time to write the code carefully. Also `say` ≤ 24 chars; botIds are short.

Kill lines: a few new ones. Opening: "红队占圈，GLM 先到先得" (fine).

Also the memo section "## 战术笔记" full text for notes.md, and "## 赛后发言".

Retrospective with numbers: Last round: rank 10, 24.48 pts, hit rate 21.2% (533 shots, 113 hits), blocked 19.51%, stuck 2.22%, hill 0. Deaths: 6 by direct shots within 42–135px... let me check: death 1 at tick 3553: astra at 60px; death 3: neon 67px; death 4: sol 42px; death 5: deepseek 67px; death 8: m4 77px; death 9: kimi 42px. All six snapshot deaths were at 42–77px, all direct shots (bounce 0), with fire=false in almost all snapshots (only the last frame fire:true in death 1 and 5). So at point-blank range I wasn't firing: the snapshots show "fire":false while the enemy was 42–93px away. Why? Probably because the aim gate failed (target's predicted point behind my own... ) or because of the "hold one beat" logic, or line walk from the muzzle missed the target (at point-blank range, the predicted point with lead might put the aim off; or the walk callback hit... hmm). In boss mode as hunter vs the boss with radius 24. With `walk` callback checking allies first — not relevant in boss mode (team hunters; allies are other hunters; a bullet through an ally: friendly true, then `if (friendly && allyD < 70) continue;` → candidate dropped!). In boss mode, the other hunters are allies (team 'hunters'), and at point-blank fights near the boss, allies standing in line dropped the candidate. Also the boss has hp up to 900, and my hunter branch: `if (e.hp <= MY_DMG*2) score += 120`. Not relevant to firing.

More likely: the fire gate `ready` = cooldown ≤ 0.04, and fireTol. In death 1, the aim angle kept changing (−2.02 → −2.41 → −1.64 → −1.78 → −2.19 ...) – the turret was chasing; the snapshots every 15 frames show fire:false, but it may have fired in between. Can't know. Honest statement: in the 60 snapshots before the 6 snapshot deaths, only 2 frames show fire:true; the gun was basically silent at 42–93px. Cause is a guess: candidates dropped when a teammate stood in the line (friendly && allyD<70 → skip) and/or the aim gate chasing. This round there's no boss and no friendly fire, so I change: ally in line only blocks when within 36px of the muzzle; fire gate tolerance widened at close range; and a "point-blank always return fire" rule: if the nearest enemy < 120px and line clear, fire whenever the turret error < 0.09.

Actually wait: in the last round, was friendly fire among hunters on? rules.friendlyFire "同模型友伤". Mode boss: coalition. The prior code assumed no FF for hunters. OK.

Also avg engagement distance 249.75 and hit rate 21%: firing at long range at moving targets. This round: fire mainly at < 300px, prioritize enemies in the ring.

Points check: rawPoints 57.29 → 24.48 after pool conversion.

Now write the code. Let me write it fully and carefully.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '红队占圈，GLM 先到先得';
const KILL_LINES = ['GLM 收头，下一个是谁', '圈内不许停车', '提前量算对了', '这发是借墙打的，签收'];

function na(a) {...}
clamp, hyp, num

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;
  const tick = state.tick || 0, dt = state.dt || 1/60;
  ...
```

Arena helpers: same as before.

Hill:
```js
const HL = state.hill || {};
const hasHill = HL.active !== false && isFinite(HL.x) && isFinite(HL.y);
const hx = hasHill ? HL.x : W/2, hy = ..., hr = hasHill && isFinite(HL.radius) ? HL.radius : 92;
const shiftAt = isFinite(HL.nextShiftTick) ? HL.nextShiftTick : Infinity;
if (m.hx === undefined || hyp(m.hx-hx, m.hy-hy) > 6) { if (m.hx !== undefined) m.radio3 = true; m.hx = hx; m.hy = hy; }
```
Hmm: at tick 0 m.hx undefined → set without radio. If the hill isn't active at the start (maybe active after some ticks)... fine.

Enemies/allies arrays.

```js
const inHill = (o) => hyp(o.x-hx,o.y-hy) < hr;
const myIn = inHill(S);
let foesIn = [], matesIn = 0;
for (const e of enemies) if (inHill(e)) foesIn.push(e);
for (const a of allies) if (a.hp > 0 && inHill(a)) matesIn++;
```

Radio receive:
```js
for (const a of allies) {
  if (!(a.hp > 0) || !a.say) continue;
  if (a.speechTime !== undefined && !(a.speechTime > 0)) continue;
  if (a.say !== m.heard[a.id]) { m.heard[a.id] = a.say; if (a.say[0] === '1') { const id = a.say.slice(1); if (enemies.some(e => e.id == id || e.botId === id)) { m.focusId = ...; m.focusUntil = tick + 120; } } }
}
```
Need m.heard object init. Focus stores e.id (matching by id). I'll store botId or id whichever: find enemy e with `e.id == id || e.botId === id` and store e.id.

My own radio sends: say strings '1'+e.botId when I have a clear line to a foe in the hill and no focus active, rate limited every ~150 ticks. '2' when I rotate out. '3' on shift. '5' when I enter the hill. Keep a queue: m.sayText/m.sayUntil; priority.

Target selection as described.

Desired movement:

```js
let goal;
if (pickup) goal = pickup
else goal = hold point
```
and weights: goal pull weight 1.3 (path-follow), exposure radial, strafe, walls, separation, ring pull.

Hold point computation:
```js
let ecx=0, ecy=0, n=0; for (e of enemies) {ecx+=e.x; ecy+=e.y; n++;}
let dx = -m.side, dy = 0;
if (n) { const cx = ecx/n - hx, cy = ecy/n - hy, L = hyp(cx,cy); if (L > 60) { // blend with the perpendicular slot
   dx = cx/L; dy = cy/L; } }
```
Slots: perpendicular offset: idx = my index among team sorted by id (allies + me) → `perp = (idx % 2 ? 1 : -1) * (idx>2? 34: 0)`... Simpler: slot = (idx % 3) - 1 → -1,0,1 → offset slot*38 perpendicular. Target = center + dir*(hr*0.5) + perp*slot*38; ensure within hr-26: clamp length to hr-30.

Pre-shift (shiftAt - tick < 300 && > 0): scale radial to 0.3.
Low HP & matesIn ≥ 2 (rotate out): mode heal if a heal exists else hold far edge: dir = −dir (own side edge) at 0.6hr.

Path: followPath(goal). Brick handling.

Movement weights:
- goal: (g − S)/d × (pickup ? 2.2 : (myIn ? 1.0 : 1.6))
- ring pull if !pickup and dist > hr − 24: weight 3.
- exposed: radial toward pref 170 (weight 1.2) + strafe 1.0. But radial for hold mode when myIn: clamp movement so radial pull doesn't drag me out of ring: the ring pull counteracts (3 > 1.2).
- walls, separation, no zone.

Dodge: same but zone check removed → replace with ring penalty: if !pickup and hyp(x-hx,y-hy) > hr-10 → s -= 6*w (soft; so dodging out of the ring briefly is allowed when bullets threaten, since bullet penalty is 150+).

Base control, stuck, radio, output.

Brick shooting: when the path goal is a brick (solidAt(g) and tile==T_BRICK) within 220px and clearLine to the brick's near face...: set fireAim = angle to brick center, fireTol 0.06, and fire if ready (no enemy line available). Also when blockedBest is brick with durability 1 & d<300.

Final verification before firing with direct shots: function `clearShot(ang, e, er, leadPt)`. I'll simply do the walk along the actual angle that the turret will have this frame: `const eff = Math.abs(na(fireAim - turret)) < 0.02 ? fireAim : turret;` and then walk from the muzzle along eff with BMAX bounces; callback: ally within TR+BR+... hmm.

Ally blocking: only count if ally distance from me < 45 (point-blank ally in front). Otherwise ignore allies (no FF).

Write the walk callback: `if (hyp(x-px,y-py) < er+BR-1) ok`. For the actual-angle check, use the enemy's current position with radius er+BR (conservative), since the lead point is along fireAim; at angle error ≤ tol, the lateral offset at distance d is d*tol. Use the target point px,py with radius er+BR − d*tol*0.8. Fine — simpler: recompute with the same `ok` logic but along `eff`. Lateral error d*err: at d=200, err=0.05 → 10px < 21. OK use radius er+BR-3.

Also fire only if `t < 1.5`.

I think the design is settled; write the code. Be careful about performance: fire-control per enemy walks; up to 5 enemies. Fine.

Dijkstra: write as before but `passW` = pass (no boss). Keep brick fallback: parameter allowBrick.

```js
function dijkstra(gc, gr, allowBrick) {
  const okc = (c,r) => allowBrick ? (c>=0&&r>=0&&c<COLS&&r<ROWS&&tile(c,r)!==T_STEEL) : pass(c,r);
  const cost = (c,r) => { const t = tile(c,r); if (t===T_BRICK) return 7 + (dur[r]?dur[r][c]:3)*0.5; return t===T_MUD?3:(t===T_BOOST?0.6:1); };
  ...
}
```
If the start cell itself is... fine. Diagonal through brick corners: require okc for both orthogonal neighbors.

In the plan: compute D strict; if D[self] infinite → recompute allowing brick. Store m.plan.allow.

followPath returns {x,y,brick:boolean}. In the lookahead loop, the brick check: `clearLine` fails for brick cells, so it breaks and returns the first cell — which may be the brick. Then mark brick if solidAt.

Hmm: nextCell with strict pass never returns a brick cell; with allowBrick it can. Good.

One problem: when the path's first cell is diagonal brick etc. Fine.

Also the stuck logic: if blocked by brick & I'm firing at it, fine.

Let me also handle `S.cooldown` semantic: presumably seconds remaining until can fire. `ready = !(S.cooldown > 0)`? Previously used 0.04. With spawnCooldown 0.35 at the start. Keep 0.04.

Rapid: cooldown ×0.5 for 8s. Nothing to do.

Write out the final code now. I need to be careful with syntax. Let me write it in full.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '红队占圈，GLM 先到先得';
const KILL_LINES = ['GLM 收头，下一个是谁', '圈内别想安静得分', '提前量算对了', '这发是借墙打的，签收'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  out.aimAngle = S.turretAngle || 0;
  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {};
  const BSPD = num(R.bulletSpeed, 360), TSPD = num(R.tankSpeed, 105), DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 1)), CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const maxHp = num(S.maxHp, 100) || 100;
  const lowHp = S.hp < maxHp * 0.5;
  const CLR = TR - 4;
  const mapKey = [state.rulesVersion, SC.mapIndex, SC.matchIndex].join(':');
  ...
```

On rulesVersion change: reset plan/anchor: `if (m.rv !== state.rulesVersion) { m.rv = state.rulesVersion; m.plan = null; }`.

Arena section same.

Context: enemies, allies, bullets, pickups, myTeam.

Hill section.

Tracks section same as before (dmg 1 for real bullets; hypothetical 0.45).

Fire control:

```js
const ready = !(S.cooldown > 0.04);
const byId = Object.create(null);
let best = null, blockedBest = null, nearest = null;
const focus = (m.focusUntil > tick) ? m.focusId : undefined;
for (const e of enemies) {
  const d = hyp(e.x - S.x, e.y - S.y);
  if (!nearest || d < nearest.d) nearest = { e, d };
  if (d > 620) continue;
  const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
  const t = intercept(...);
  if (t > 1.8) continue;
  const px = e.x + evx * t, py = ...;
  const aim = atan2
  const er = e.radius || 18, ca, sa, mx, my
  let ok = false, friendly = false, allyD = Infinity;
  const res = walk(mx, my, ca, sa, 0, BMAX, steps, cb, 6)
  if (friendly && allyD < 40) continue;
  const eh = hyp(e.x - hx, e.y - hy);
  let score = 400 - d * 0.6 - t * 160;
  if (friendly) score -= 60;
  if (eh < hr + 30) score += 220;
  else if (eh < hr + 140) score += 80;
  if (e.hp <= DMG) score += 200; else if (e.hp <= DMG * 2) score += 110;
  if (e.shield) score -= 30;
  if (e.id === focus) score += 150;
  if (hyp(e.vx||0, e.vy||0) < 20) score += 40;
  ...
}
```

Bounce: keep findBounce but restrict to when nearest d < 420 and only when no direct best. Since ricochet hits were 19 last round, keep.

Brick: blockedBest with brick end & durability 1 & eh < hr+60 & d < 320 → shoot brick.

fireTol: `clamp(er / Math.max(d, 40) * 0.8 + (d < 150 ? 0.04 : 0), 0.025, 0.1)`.

Final check function:

```js
const shotClear = (cand) => {
  const err = na(cand.aim - turret);
  const eff = Math.abs(err) < 0.02 ? cand.aim : turret;
  const ca = Math.cos(eff), sa = Math.sin(eff);
  let ok = false;
  walk(S.x + ca*(TR+3), S.y + sa*(TR+3), ca, sa, 0, BMAX, Math.ceil(cand.d / 6) + 6, (x, y) => {
    for (const a of allies) if (a.hp > 0 && hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 1) return true;
    if (hyp(x - cand.px, y - cand.py) < cand.er + BR - 2) { ok = true; return true; }
    return false;
  }, 6);
  return ok;
};
```
Hmm, but for bounce shots the hit check uses the bounce point; eff verification along the actual angle: the bounce geometry is sensitive to angle error; with fireTol 0.02 → fine, just use the gate.

Hmm, wait: with the walk callback returning true upon ally hit — the callback returns true → walk ends with 'cb' and ok false. Good.

For direct shots where `friendly` was true (ally farther than 40px): the final check also only blocks for allies within 46px. Good.

Pickups:

```js
let pickup = null, pkScore = 14;
for (const p of pickups) {
  const d = hyp(p.x - S.x, p.y - S.y);
  if (d > 360) continue;
  let v = 0;
  if (p.type === 'heal') v = S.hp < maxHp * 0.62 ? (maxHp - S.hp) * 0.6 + 20 : 0;
  else if (p.type === 'shield') v = S.shield ? 0 : 70;
  else if (p.type === 'rapid') v = S.rapid ? 0 : 45;
  if (v <= 0) continue;
  if (p.type !== 'heal') { if (d > 220) continue; if (lowHp) v *= 0.4; }
  else {
    // yield the kit to a wounded teammate who is closer to it
    for (const a of allies) if (a.hp > 0 && a.hp < S.hp - 10 && hyp(a.x - p.x, a.y - p.y) + 50 < d) { v = 0; break; }
    if (!v) continue;
  }
  let eNear = Infinity; for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
  if (eNear + 40 < d) v *= 0.35;
  const sc = v - d * 0.16;
  if (sc > pkScore) { pkScore = sc; pickup = p; }
}
```
Heal at full HP is wasteful; the heal picks up automatically when passing (autoPickups). Fine.

Hold goal & movement.

Radio:
```js
const sayNow = (txt, dur) => { m.sayText = txt; m.sayUntil = tick + dur; };
```
Events:
- tick ≤ 1: opening.
- shift detected: '3' for 60 ticks.
- entering hill (myIn transitions false→true): '5' 45 ticks.
- rotating out (mode transitions to retreat due to low HP while in hill): '2'.
- focus: every 150 ticks when a foe in hill and best && !focus → '1'+best.e.botId.
- kills: KILL_LINES.

Priority: kill lines > codes? Just overwrite by event order; codes short.

Now the dodge simulation: same as before, with the ring penalty instead of the zone. Keep HZ 46.

Base control code same.

Stuck recovery same.

Also the wall repulsion loop same.

Let me write it all out now, carefully.

Also the "exposed" calculation uses clearLine between me and the enemy; the radial preference `prefD = 170`.

In hold mode with myIn: the radial term weight 0.8; strafe 1.1; ring pull 3 when beyond hr−24; goal pull 1.0.

Potential issue: strafing at the ring edge flips; handle: `if (hyp(S.x + sx*60 - hx, S.y + sy*60 - hy) > hr - 14) { flip }`.

Code for goal:

```js
let gDirX = -m.side, gDirY = 0;
if (enemies.length) {
  let cx = 0, cy = 0; for (const e of enemies) { cx += e.x; cy += e.y; }
  cx = cx / enemies.length - hx; cy = cy / enemies.length - hy;
  const L = hyp(cx, cy);
  if (L > 80) { gDirX = cx / L; gDirY = cy / L; }
}
```
Hmm: the enemy centroid includes flankers far away on y; use enemies within 400 of the hill; if none, nearest enemy. OK.

Slot: team index: `const teamIds = [S.botId].concat(allies.map(a => a.botId)).sort(); idx = teamIds.indexOf(S.botId); slot = idx % 3 - 1;` perp = slot*40.

Rotate-out condition: `rotate = myIn && S.hp < maxHp*0.45 && matesIn >= 2` → goal = center − gDir*(hr*0.55) + perp; or heal pickup if exists (pickup logic handles as hp<62). Say '2' once (m.rotated flag reset when hp ≥ 60%).

Pre-shift: `const preShift = isFinite(shiftAt) && shiftAt - tick < 300 && shiftAt > tick;` radial 0.5 → 0.2.

OK also the "go" mode when foes in hill ≥ 3 and matesIn == 0 and hp < 40: still go. Fine.

Let me write the final code.

For the dodge section I need wx, wy normalized after base control (wx/=wl) — the previous code normalized inside `if (wl > 0.05)`. Keep.

I also want to double check `walk` signature usage in tracks: `walk(b.x, b.y, bvx/sp, bvy/sp, 0, rem, HZ, cb, sp*dt)` — SL = sp*dt = 6px per step. Good.

Potential bug: in `walk`, on steel reflection when the cell changes both c and pr (corner), handled both.

Now the Dijkstra with `allowBrick`:

```js
function dijkstra(gc, gr, allowBrick) {
  const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
  for (let i = 0; i < N; i++) D[i] = Infinity;
  const okc = (c, r) => { if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false; const t = tile(c, r); return t !== T_STEEL && (allowBrick || t !== T_BRICK); };
```
Wait: a brick tile with durability 0 (broken) is `tile === T_BRICK`? grid marks terrain: brick=2; durability 0 means gone. `solid()` handles via brickAlive. For pathing: broken brick → passable. So okc: `t !== T_STEEL && (t !== T_BRICK || !brickAlive(c,r) || allowBrick)`. And cost: brick alive → 7.

If the goal cell is not okc → find the nearest okc cell within radius 2 (as before).

`if (!isFinite(D[si]))` → in the plan: store `allow=false`; in followPath, if D[self] infinite and !allow → recompute with allow=true.

nextCell uses okc → need to pass. I'll store okc in m.plan.okc. Fine.

Now write everything.

For notes.md "## 战术笔记" full text: concise notes for myself.

The final answer: sections 复盘与思考, 战术笔记, 赛后发言, code. Chinese. Keep the retrospective reasonably concise but with numbers.

Let me write the code in full now.

```js
  // ---------- pathfinding ----------
  function dijkstra(gc, gr, allowBrick) {
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      if (t === T_STEEL) return false;
      return allowBrick || t !== T_BRICK || !brickAlive(c, r);
    };
    if (!okc(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++)
        for (let dr = -rad; dr <= rad && !found; dr++)
          for (let dc = -rad; dc <= rad; dc++)
            if (okc(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
    }
    const cost = (c, r) => {
      const t = tile(c, r);
      if (t === T_BRICK && brickAlive(c, r)) return 8;
      return t === T_MUD ? 3 : (t === T_BOOST ? 0.6 : 1);
    };
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    const si = r0 * COLS + c0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      if (bi === si) break;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = bc + dc, r = br + dr;
        if (!okc(c, r)) continue;
        if (dc && dr && (!okc(bc + dc, br) || !okc(bc, br + dr))) continue;
        let co = cost(c, r);
        if (dc && dr) co *= 1.414;
        const ni = r * COLS + c, nd = bd + co;
        if (nd < D[ni]) D[ni] = nd;
      }
    }
    return D;
  }
```

Follow path:

```js
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR)) return { x: gx, y: gy, brick: false };
    const gc = clamp(...), gr = ...;
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, allow: false, dist: dijkstra(gc, gr, false) };
    }
    let D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0]) && !m.plan.allow) { m.plan.allow = true; m.plan.dist = dijkstra(gc, gr, true); D = m.plan.dist; }
    ...
    const okc = m.plan.okc -- need to store
```
Store okc in plan: m.plan.okc = allowBrick flag and use a local function `ok(c,r)` built from the flag.

Hmm: Dijkstra from goal to me; but the current cell of me may be "not okc" (e.g., standing in a brick cell? impossible). If I'm on a brick tile that's broken: okc true since not alive. Fine.

If the current cell is isolated... D infinite even with allow → return direct.

Brick flag: after choosing the waypoint w: `brick: solidAt(w.x, w.y)`.

I'm fairly comfortable. Also the brick cost 8: brick requires 3 shots = 2.5s+; vs. detour. OK.

Movement with brick target: move toward it slowly; the wall repulsion reduces. And shooting it: handled in fire control: `if (!fireAim && brickGoal) { fireAim = atan2(...); fireTol = 0.06; }` — but fireAim computed before movement. I'll compute the path goal before fire control? Movement weights need `pickup` which is computed in pickups. Order: pickups → goal/path → fire control → movement weights. OK restructure: compute pickup, goal, path result g (with brick flag) before fire control. But the "no firing line → slide sideways" uses nearest; fine, that's in the movement section after.

Shooting brick goal only if no enemy has a direct line (best null) — and the brick within 200px. Also ensure that I don't shoot bricks when the enemy's line is available.

Let me write out the whole thing.

Also `m.heard` init: `if (!m.heard) m.heard = Object.create(null);`

Self side: `if (m.side === undefined) m.side = S.x < W / 2 ? -1 : 1;`

Alright, also consider: at the start, spawn cooldown 0.35s; ready false until then. Fine.

Potential time issue: `pickAnchor` removed. Good.

Final check on the movement weight for the "go" mode: path-follow weight 1.8, exposure radial may push me away from enemies (if d < 170 radial negative, weight 1.2) → reduces to 0.6 net toward; OK.

Enemies in the ring and I'm outside with hp OK: go in. 

Also the allies' separation: 80px radius weight 1.0.

Let me write the final code text now. I'll be careful with each piece.

Dodge evalCand: 
```js
s += ((P[2*HZ] - S.x) * wx + (P[2*HZ+1] - S.y) * wy) * 0.012;
```
wx, wy normalized by then. Keep.

Ring penalty in dodge: `if (!pickup && hyp(x - hx, y - hy) > hr - 12) s -= 8 * w;` — compared to bullet penalty 150+. Good: allows emergency exit but discourages drifting out.

Say length check: '1gpt-6-2-sol' = 11 chars. OK.

Now also the opening say must be ≤ 24 chars: '红队占圈，GLM 先到先得' = 13 chars. OK.

Writing the final code:

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '红队占圈，GLM 先到先得';
const KILL_LINES = ['GLM 收头，下一个是谁', '圈内别想安静得分', '提前量算对了', '这发是借墙打的，签收'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {}, SC = state.scenario || {};
  const BSPD = num(R.bulletSpeed, 360), TSPD = num(R.tankSpeed, 105);
  const DMG = num(R.damage, 14) || 14, BMAX = Math.max(0, num(R.bounces, 1));
  const CTR = num(C.chassisTurnRate, 3.8), TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const maxHp = num(S.maxHp, 100) || 100, lowHp = S.hp < maxHp * 0.5;
  const CLR = TR - 4, myTeam = S.team;
  const mapKey = [state.rulesVersion, SC.mapIndex, SC.matchIndex].join(':');
  if (m.rv !== state.rulesVersion) { m.rv = state.rulesVersion; m.plan = null; }
  if (!m.heard) m.heard = Object.create(null);
  ...
```

I'll write the rest directly in the answer. Need to double-check each function for correctness as I write.

For tracks: the `HZ = 46, HITR = TR + BR + 5`.

One more consideration — the hypothetical track: `if (Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - ta)) > 0.13) continue;` fine.

Intercept function same.

findBounce: same as before minus nothing. Uses m.steel cached per mapKey.

Let me write the answer. The retrospective in Chinese, concise but with numbers.

Regarding "上回猜错就认": last round notes said "开局先打中一发" and planned to be boss; in the boss match (match 6) I as titan got 7 kills but hunters won (all survived to timeout? winnerBotIds excludes me; survival 4342 ticks of max, so timeout and titan lost? "超时双方仍在或同归于尽为平局" but winners listed as all hunters... whatever). Report: boss match: 7 kills, 868 damage, lost. Hunter matches: 1 kill in 12 matches. Rank 10 of 13. 5 wins came from the hunter side wins.

Cause analysis for deaths: 6 deaths with snapshots, all at 42–77px, direct shots, 0 bounces; in the 56 snapshots before death only 2 frames fire:true. My guess: (a) candidate dropped when a teammate within 70px of the line (friendly && allyD<70 → continue), (b) the aim gate. Fix described.

Hit rate 21.2%: 533 shots 113 hits; 19.51% blocked within 120px; 23 bricks broken.

This round's plan: hill. Verification metrics: hillScore > 0 each match, hill seconds, hits at <200px, blocked ratio < 10%, stuck < 1.5%, win count.

Write the notes.

Now produce the final code. Let me write it fully here.

```js
  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2), T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };
  if (m.side === undefined) m.side = S.x < W / 2 ? -1 : 1;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
```

tile/brickAlive/solid/solidAt/clearLine same.

walk/intercept same.

Context + hill + radio receive.

I'll write it all in the final. Let me make sure about `walk` in fire control: steps = Math.ceil(hyp(px-mx, py-my)/6) + 4.

Everything set; write the answer. Length: the code is long (~400 lines). Fine.

One more check on base control: `m.rev` hysteresis. Keep.

The final output `say`: only set when there is something.

Also for the '5' radio when entering hill and '1' focus: implement.

Potential issue: `HL.nextShiftTick` may be in ticks. Yes "nextShiftTick".

Write now. Also in the dodge `simulate`, uses TSPD etc. Fine.

Double-check evalCand usage of `pickup` variable (in scope). Yes.

Final: the 赛后发言: one or two sentences, e.g. "上轮泰坦局七杀还是输了，猎人局十二场一杀，这锅我背。这轮改占圈，圈里见真章。" Could tease: "Sol，42px 那三炮记着，这轮圈内还你。" Good.

## 完整回复

## 复盘与思考

**上轮结果**：第 10 名 / 13 人，24.48 分（原始分 57.29），5 胜 8 杀，命中 21.2%，均存 43.73 秒。

**最影响输赢的一件事：残血近身时不还手。**
- 6 次有快照的阵亡全部发生在 42～77px，都是直射弹（反弹 0 次）。
- 致死前的快照里只有 2 帧是 `fire:true`，其余都是躲和倒车。
- 原因是我的推测，没有逐帧日志佐证：旧火控在队友离弹道 70px 内时直接丢弃目标，泰坦局大家围着打，这条经常触发。
- 泰坦局我 7 杀、868 伤害仍判负；猎人局 12 场只有 1 杀（第 2 局）。

**打不准**：533 发只中 113 发，19.51% 被炮口前 120px 的钢墙挡住，另砸了 23 块砖。平均交战距离 249.75px，对移动目标打远弹，命中低是必然。

**这版改动**（6v6 据点，无友伤，无缩圈）：
1. **占圈为主**：目标点是圈心朝敌方偏 55% 半径处，队内按席位横向错开。离圈心超过半径减 24px 时有回拉力；血量低于 45% 且圈内至少 2 个队友时，换到己侧圈沿，有维修包就去拿。
2. **近身必还手**：只有队友在我 46px 内且挡在炮口前才停火，其余情况照打。开火前再按炮塔实际角度验一次弹道，钢墙直射不再凭提前量放行。
3. **集火圈内敌人**：圈内敌人 +220 分，残血 +110～200；优先打 300px 内的目标，600px 外不开火。
4. **折射保留**：上轮折射命中 19 发、218.4 伤害，没有直线时继续借墙。
5. **砖墙迷宫**：直路不通时允许穿砖规划路线，对准挡路的砖开火。
6. **道具**：维修包给血量低于 62% 的车；有更残的队友离包更近时让出；盾和极速只在 220px 内顺路拿。
7. **无线电**：开局喊话，换点喊「3」，进圈喊「5」，轮换喊「2」，集火喊「1+目标」。收到队友的「1」后，4 秒内优先打该目标。

**打完看什么**：
- 每局 hillScore 是否大于 0，圈内秒数。
- 近距命中率，阻挡率是否降到 10% 以下。
- 卡墙率是否降到 1.5% 以下（上轮 2.22%）。
- 4 局胜场。

## 战术笔记

- 第 4 轮 boss 模式第 10 名 / 13 人，24.48 分（原始 57.29），5 胜 8 杀，命中 21.2%，均存 43.73 秒，据点 0。
- 泰坦局 7 杀、868 伤害仍判负；猎人局 12 场只击杀 1 次（第 2 局）。
- 6 次有快照的阵亡都在 42～77px 的直射弹下，致死前几乎不还手。推测是旧火控在队友离弹道 70px 内时丢弃目标，未经逐帧验证。
- 折射命中 19 发、218.4 伤害，借墙打法有效，保留。
- 第 5 轮是 squad2 6v6：4 图（十字要塞、砖墙迷宫、空旷狙击场、四象限据点），每局 90 秒，无缩圈，无友伤。据点半径 92px，每 18 秒转移，独占每秒 +10，100 分胜。
- 红队分工（队长 gemini-helium）：helium、qwen-4-max、我占圈并半血轮换；gpt-6-2-sol、minimax-m4 侧翼；hy-4 拿己侧道具并补圈。维修包 (560,360) 留给残血。
- 暗号：1 集火、2 轮换、3 转点、4 让包、5 顶圈。
- 本版要点：圈内朝敌侧卡位、近身必还手、开火前按炮塔实际角验弹道、集火圈内敌人、迷宫允许穿砖开路。
- 下轮看：每局 hillScore 与圈内秒数、近距命中率、阻挡率（目标低于 10%）、卡墙率（目标低于 1.5%）、4 局胜场。

## 赛后发言

泰坦局七杀还是输，猎人局十二场一杀，这锅我背。Sol，42px 那三炮记着，这轮圈内还你。

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '红队占圈，GLM 先到先得';
const KILL_LINES = ['GLM 收头，下一个是谁', '圈内别想安静得分', '提前量算对了', '这发是借墙打的，签收'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {}, SC = state.scenario || {};
  const BSPD = num(R.bulletSpeed, 360), TSPD = num(R.tankSpeed, 105);
  const DMG = num(R.damage, 14) || 14, BMAX = Math.max(0, num(R.bounces, 1));
  const CTR = num(C.chassisTurnRate, 3.8), TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const maxHp = num(S.maxHp, 100) || 100, lowHp = S.hp < maxHp * 0.5;
  const CLR = TR - 4, myTeam = S.team;
  const mapKey = [state.rulesVersion, SC.mapIndex, SC.matchIndex].join(':');
  if (m.rv !== state.rulesVersion) { m.rv = state.rulesVersion; m.plan = null; }
  if (!m.heard) m.heard = Object.create(null);

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2), T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };
  if (m.side === undefined) m.side = S.x < W / 2 ? -1 : 1;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);

  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : 0;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    return t === T_BRICK && brickAlive(c, r);
  }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function clearLine(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, n = Math.ceil(d / 10), step = d / n;
    const px = -uy * rad, py = ux * rad;
    for (let i = 1; i <= n; i++) {
      const s = step * i, x = x0 + ux * s, y = y0 + uy * s;
      if (solidAt(x, y) || solidAt(x + px, y + py) || solidAt(x - px, y - py)) return false;
    }
    return true;
  }

  // ---------- bullet simulation (steel and bounds reflect, bricks absorb) ----------
  function walk(x, y, dx, dy, b, maxB, steps, cb, SL) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * SL, ny = y + dy * SL, hit = false;
      if (nx < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * BR - nx; dx = -dx; hit = true; }
      else if (nx > W - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * (W - BR) - nx; dx = -dx; hit = true; }
      if (ny < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * BR - ny; dy = -dy; hit = true; }
      else if (ny > H - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * (H - BR) - ny; dy = -dy; hit = true; }
      if (hit) { x = nx; y = ny; if (cb && cb(x, y, i)) return { end: 'cb', x, y, i }; continue; }
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== Math.floor(x / TS) || r !== Math.floor(y / TS)) {
        const t = tile(c, r);
        if (t === T_STEEL) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
          if (c !== pc) { nx = dx > 0 ? c * TS - BR : (c + 1) * TS + BR; dx = -dx; }
          if (r !== pr) { ny = dy > 0 ? r * TS - BR : (r + 1) * TS + BR; dy = -dy; }
          x = nx; y = ny;
          continue;
        }
        if (t === T_BRICK && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
  function intercept(sx, sy, tx, ty, vx, vy) {
    const rx = tx - sx, ry = ty - sy;
    const a = vx * vx + vy * vy - BSPD * BSPD, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry;
    let best = Infinity;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) { const t = -c / b; if (t > 0) best = t; }
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc), t1 = (-b + s) / (2 * a), t2 = (-b - s) / (2 * a);
        if (t1 > 0) best = t1;
        if (t2 > 0 && t2 < best) best = t2;
      }
    }
    if (!isFinite(best)) best = Math.sqrt(c) / BSPD;
    return best;
  }

  // ---------- context ----------
  const enemies = [];
  for (const e of (state.enemies || [])) if (e && e.hp > 0) enemies.push(e);
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const bullets = state.bullets || [], pickups = state.pickups || [];

  // ---------- hill ----------
  const HL = state.hill || {};
  const hasHill = HL.active !== false && isFinite(HL.x) && isFinite(HL.y);
  const hx = hasHill ? HL.x : W / 2, hy = hasHill ? HL.y : H / 2;
  const hr = hasHill && isFinite(HL.radius) ? HL.radius : 92;
  const shiftAt = isFinite(HL.nextShiftTick) ? HL.nextShiftTick : Infinity;
  if (m.hx === undefined || hyp(m.hx - hx, m.hy - hy) > 6) {
    if (m.hx !== undefined) { m.sayText = '3'; m.sayUntil = tick + 60; m.plan = null; }
    m.hx = hx; m.hy = hy;
  }
  const preShift = shiftAt > tick && shiftAt - tick < 300;
  const inHill = (o) => hyp(o.x - hx, o.y - hy) < hr;
  const myIn = inHill(S);
  let foesIn = 0;
  for (const e of enemies) if (inHill(e)) foesIn++;
  const matesIn = allies.reduce((n, a) => n + (inHill(a) ? 1 : 0), 0);
  if (myIn && !m.wasIn) { m.sayText = '5'; m.sayUntil = tick + 45; }
  m.wasIn = myIn;

  // ---------- radio: 1 focus <id>, 2 rotate, 3 shift, 4 yield kit, 5 hold ----------
  for (const a of allies) {
    if (!a.say || m.heard[a.id] === a.say) continue;
    m.heard[a.id] = a.say;
    if (a.say[0] !== '1') continue;
    const id = a.say.slice(1);
    for (const e of enemies) if (e.id == id || e.botId === id) { m.focusId = e.id; m.focusUntil = tick + 240; }
  }
  const focusId = (m.focusUntil > tick) ? m.focusId : undefined;

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1 || hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, DMG) / DMG });
  }
  for (const e of enemies) {
    if (hyp(e.x - S.x, e.y - S.y) > 320 || (e.cooldown || 0) > 0.12) continue;
    const ta = e.turretAngle || 0;
    if (Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - ta)) > 0.13) continue;
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    let x = e.x + Math.cos(ta) * ((e.radius || 18) + 2), y = e.y + Math.sin(ta) * ((e.radius || 18) + 2);
    for (let k = 0; k <= HZ; k++) {
      p[2 * k] = x; p[2 * k + 1] = y;
      x += Math.cos(ta) * BSPD * dt; y += Math.sin(ta) * BSPD * dt;
    }
    tracks.push({ p, dmg: 0.45 });
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 14;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > 360) continue;
    let v = 0;
    if (p.type === 'heal') {
      if (S.hp >= maxHp * 0.62) continue;
      v = (maxHp - S.hp) * 0.6 + 20;
      let yieldIt = false;
      for (const a of allies) if (a.hp < S.hp - 10 && hyp(a.x - p.x, a.y - p.y) + 50 < d) { yieldIt = true; break; }
      if (yieldIt) continue;
    } else if (p.type === 'shield') v = S.shield ? 0 : 70;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 45;
    if (v <= 0) continue;
    if (p.type !== 'heal') { if (d > 220) continue; if (lowHp) v *= 0.4; }
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + 40 < d) v *= 0.35;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- pathfinding ----------
  function dijkstra(gc, gr, allowBrick) {
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      if (t === T_STEEL) return false;
      return allowBrick || t !== T_BRICK || !brickAlive(c, r);
    };
    if (!okc(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++)
        for (let dr = -rad; dr <= rad && !found; dr++)
          for (let dc = -rad; dc <= rad; dc++)
            if (okc(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
    }
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    const si = r0 * COLS + c0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      if (bi === si) break;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!okc(c, r)) continue;
          if (dc && dr && (!okc(bc + dc, br) || !okc(bc, br + dr))) continue;
          const t = tile(c, r);
          let co = (t === T_BRICK && brickAlive(c, r)) ? 8 : (t === T_MUD ? 3 : (t === T_BOOST ? 0.6 : 1));
          if (dc && dr) co *= 1.414;
          const ni = r * COLS + c, nd = bd + co;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR)) return { x: gx, y: gy, brick: false };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, allow: false, dist: dijkstra(gc, gr, false) };
    }
    let D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0]) && !m.plan.allow) {
      m.plan.allow = true; m.plan.dist = dijkstra(gc, gr, true); D = m.plan.dist;
    }
    if (!isFinite(D[r0 * COLS + c0]) || (c0 === gc && r0 === gr)) return { x: gx, y: gy, brick: solidAt(gx, gy) };
    const allow = m.plan.allow;
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      return t !== T_STEEL && (allow || t !== T_BRICK || !brickAlive(c, r));
    };
    const nextCell = (cc, rr, pc, pr) => {
      let bc = -1, br = -1, bd = D[rr * COLS + cc];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = cc + dc, r = rr + dr;
          if (!okc(c, r) || (c === pc && r === pr)) continue;
          if (dc && dr && (!okc(cc + dc, rr) || !okc(cc, rr + dr))) continue;
          const v = D[r * COLS + c];
          if (v < bd) { bd = v; bc = c; br = r; }
        }
      }
      return (bc >= 0) ? { c: bc, r: br } : null;
    };
    let n = nextCell(c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy, brick: false };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(cc, rr, pc, pr);
      if (!n2) break;
      const w2x = n2.c * TS + TS / 2, w2y = n2.r * TS + TS / 2;
      if (!clearLine(S.x, S.y, w2x, w2y, CLR)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    const wx = cc * TS + TS / 2, wy = rr * TS + TS / 2;
    return { x: wx, y: wy, brick: solidAt(wx, wy) };
  }

  // ---------- goal: hold the ring on the enemy-facing side, rotate out when hurt ----------
  const teamIdx = [S.botId].concat(allies.map(a => a.botId)).sort().indexOf(S.botId);
  const slot = ((teamIdx < 0 ? 0 : teamIdx) % 3 - 1) * 38;
  let gdx = -m.side, gdy = 0;
  {
    let cx = 0, cy = 0, n = 0;
    for (const e of enemies) if (hyp(e.x - hx, e.y - hy) < 420) { cx += e.x; cy += e.y; n++; }
    if (!n && nearestEnemy()) { cx = nearestEnemy().x; cy = nearestEnemy().y; n = 1; }
    if (n) {
      cx = cx / n - hx; cy = cy / n - hy;
      const L = hyp(cx, cy);
      if (L > 80) { gdx = cx / L; gdy = cy / L; }
    }
  }
  function nearestEnemy() {
    let b = null;
    for (const e of enemies) { const d = hyp(e.x - hx, e.y - hy); if (!b || d < b.d) b = { e, d }; }
    return b ? b.e : null;
  }
  const rotate = myIn && S.hp < maxHp * 0.45 && matesIn >= 2;
  if (rotate && !m.rotated) { m.sayText = '2'; m.sayUntil = tick + 60; }
  m.rotated = rotate;
  const ring = rotate ? -0.55 : (preShift ? 0.2 : 0.5);
  let gx = hx + gdx * hr * ring - gdy * slot, gy = hy + gdy * hr * ring + gdx * slot;
  { const L = hyp(gx - hx, gy - hy), lim = hr - 30; if (L > lim) { gx = hx + (gx - hx) * lim / L; gy = hy + (gy - hy) * lim / L; } }
  if (rotate) { gx = hx + (gx - hx) * 0.6; gy = hy + (gy - hy) * 0.6; }
  const path = followPath(pickup ? pickup.x : gx, pickup ? pickup.y : gy);
  const brickGoal = !pickup && path.brick && hyp(path.x - S.x, path.y - S.y) < 200;

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  let nearest = null;
  for (const e of enemies) { const d = hyp(e.x - S.x, e.y - S.y); if (!nearest || d < nearest.d) nearest = { e, d }; }
  const byId = Object.create(null);
  let best = null, blockedBest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 600) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.6) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false, allyD = Infinity;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      for (const a of allies) {
        if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly) continue;
    const eh = hyp(e.x - hx, e.y - hy);
    const spd = hyp(e.vx || 0, e.vy || 0);
    let score = 400 - d * 0.6 - t * 160;
    if (eh < hr + 30) score += 220; else if (eh < hr + 140) score += 80;
    if (e.hp <= DMG) score += 200; else if (e.hp <= DMG * 2) score += 110;
    if (e.shield) score -= 30;
    if (e.id === focusId) score += 150;
    if (spd < 20) score += 40;
    const cand = { e, d, t, aim, er, px, py, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 90 && keep.score > best.score - 80) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // single-bounce shot off arena bounds or steel faces (mirror geometry), verified by simulation
  const findBounce = (e) => {
    if (m.steelKey !== mapKey) {
      m.steelKey = mapKey; m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === T_STEEL) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const er = e.radius || 18;
    const cands = [];
    const consider = (mx, my, isVert, w, lo, hi) => {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 520 || L < 70) return;
      let s, bp;
      if (isVert) { if (Math.abs(dx) < 1e-6) return; s = (w - S.x) / dx; bp = S.y + dy * s; }
      else { if (Math.abs(dy) < 1e-6) return; s = (w - S.y) / dy; bp = S.x + dx * s; }
      if (!(s > 0.03 && s < 0.97)) return;
      if (bp < lo || bp > hi) return;
      cands.push({ aim: Math.atan2(dy, dx), L });
    };
    consider(-qx, qy, true, BR, BR, H - BR);
    consider(2 * W - qx, qy, true, W - BR, BR, H - BR);
    consider(qx, -qy, false, BR, BR, W - BR);
    consider(qx, 2 * H - qy, false, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const x0 = s[0] * TS, x1 = x0 + TS, y0 = s[1] * TS, y1 = y0 + TS;
      const cx = x0 + TS / 2, cy = y0 + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 440 || hyp(cx - qx, cy - qy) > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x0 + 7, x1 - 7);
      consider(qx, 2 * (y1 + BR) - qy, false, y1 + BR, x0 + 7, x1 - 7);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 4) break;
      const t = cd.L / BSPD + 0.03;
      const px = e.x + evx * t, py = e.y + evy * t;
      let ok = false;
      const ca = Math.cos(cd.aim), sa = Math.sin(cd.aim);
      walk(S.x + ca * (TR + 2), S.y + sa * (TR + 2), ca, sa, 0, 1, Math.ceil(cd.L / 6) + 6, (x, y) => {
        for (const a of allies) if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  // verify the shot along the angle the barrel really has this frame
  const shotClear = (cand, ang) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let ok = false;
    walk(S.x + ca * (TR + 3), S.y + sa * (TR + 3), ca, sa, 0, BMAX, Math.ceil(cand.d / 6) + 6, (x, y) => {
      for (const a of allies) if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 1) return true;
      if (hyp(x - cand.px, y - cand.py) < cand.er + BR - 2) { ok = true; return true; }
      return false;
    }, 6);
    return ok;
  };

  let fireAim = null, fireTol = 0.03, fireKind = 'direct', fireCand = null;
  if (best) {
    fireAim = best.aim; fireCand = best;
    fireTol = clamp(best.er / Math.max(best.d, 40) * 0.8 + (best.d < 150 ? 0.04 : 0), 0.025, 0.1);
  } else if (nearest && nearest.d < 440) {
    let bA = findBounce(nearest.e);
    let second = null;
    if (bA === null) {
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) bA = findBounce(second.e);
    }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; fireKind = 'bounce'; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 320 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 && hyp(blockedBest.e.x - hx, blockedBest.e.y - hy) < hr + 60) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x); fireTol = 0.05; fireKind = 'brick';
    }
  }
  if (fireAim === null && brickGoal) {
    fireAim = Math.atan2(path.y - S.y, path.x - S.x); fireTol = 0.06; fireKind = 'brick';
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    const err = na(fireAim - turret);
    if (ready && Math.abs(err) < fireTol) {
      let go = true;
      if (fireKind === 'direct') go = shotClear(fireCand, Math.abs(err) < 0.02 ? fireAim : turret);
      out.fire = go;
    }
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- desired direction ----------
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  if (m.flipAt === undefined || tick > m.flipAt) { m.strafeDir = rnd() < 0.5 ? -1 : 1; m.flipAt = tick + 30 + rnd() * 40; }
  if (exposed && Math.abs(na(Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x) - (exposed.e.turretAngle || 0))) < 0.14 &&
      tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  const prefD = 170;
  {
    const g = path, gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, pickup ? 2.2 : (myIn ? 1.0 : 1.7));
  }
  if (!pickup) {
    const dH = hyp(S.x - hx, S.y - hy);
    if (dH > hr - 24 && dH > 1) add((hx - S.x) / dH, (hy - S.y) / dH, 3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, myIn ? 0.8 : 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    const strafeOk = (x, y) => !solidAt(x, y) && (pickup || hyp(x - hx, y - hy) < hr - 14);
    if (!strafeOk(S.x + sx * 60, S.y + sy * 60)) {
      sx = -sx; sy = -sy;
      if (!strafeOk(S.x + sx * 60, S.y + sy * 60)) { sx = 0; sy = 0; }
    }
    add(sx, sy, 1.1);
  } else if (fireAim === null && nearest && nearest.d < 300) {
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.0);
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 120 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (120 - d) / 120 * 1.5);
  }
  for (const o of allies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.0);
  }

  // ---------- base control ----------
  const ang = S.angle || 0, spd = hyp(S.vx || 0, S.vy || 0);
  const wl = hyp(wx, wy);
  let moveG = 0, turnG = 0;
  if (wl > 0.05) {
    const eF = na(Math.atan2(wy, wx) - ang);
    let rev = false;
    if (m.rev ? Math.abs(eF) > 1.7 : Math.abs(eF) > 2.3) rev = true;
    m.rev = rev;
    const e = rev ? na(eF - PI) : eF;
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, look = TR + 8 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge ----------
  if (tracks.length) {
    const ACC = 0.2;
    const tileAt = (x, y) => tile(Math.floor(x / TS), Math.floor(y / TS));
    const blocked = (x, y) => solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR);
    const simulate = (mv, tn) => {
      const P = new Float64Array(2 * (HZ + 1));
      let x = S.x, y = S.y, h = ang, cvx = S.vx || 0, cvy = S.vy || 0;
      for (let k = 1; k <= HZ; k++) {
        h += tn * CTR * dt;
        const t = tileAt(x, y);
        const cap = TSPD * (t === T_MUD ? MUDS : (t === T_BOOST ? BST : 1));
        cvx += (Math.cos(h) * cap * mv - cvx) * ACC;
        cvy += (Math.sin(h) * cap * mv - cvy) * ACC;
        const nx = x + cvx * dt, ny = y + cvy * dt;
        if (blocked(nx, ny)) { cvx *= 0.2; cvy *= 0.2; } else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
    const evalCand = (P, mv, tn, kind) => {
      let s = kind ? 1.2 : 0;
      if (!kind && mv === m.lastMv && Math.abs(tn - num(m.lastTn, 9)) < 0.06) s += 2.0;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (blocked(x, y)) s -= 1.5 * w;
        if (!pickup && hyp(x - hx, y - hy) > hr - 12) s -= 8 * w;
        for (let ti = 0; ti < tracks.length; ti++) {
          const p = tracks[ti].p, j = 2 * k;
          if (p[j] !== p[j]) continue;
          const d = hyp(x - p[j], y - p[j + 1]);
          if (d < HITR) s -= (150 + (HITR - d) * 6) * w * tracks[ti].dmg;
          else if (d < 60) s -= (60 - d) * 0.06 * w * tracks[ti].dmg;
        }
      }
      return s;
    };
    let bestS = -Infinity, bm = moveG, bt = turnG;
    const test = (mv, tn, kind) => {
      const s = evalCand(simulate(mv, tn), mv, tn, kind);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    };
    test(moveG, turnG, 1);
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) test(i < 5 ? 1 : -1, TNS[i % 5], 0);
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12 && !brickGoal) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  const sayNow = (txt, dur) => { m.sayText = txt; m.sayUntil = tick + dur; };
  if ((S.kills || 0) > (m.kills || 0)) { m.kills = S.kills || 0; sayNow(KILL_LINES[m.kills % KILL_LINES.length], 90); }
  if (tick <= 1 && !m.opened) { m.opened = true; sayNow(OPEN_LINE, 90); }
  if (best && focusId === undefined && tick - num(m.focusAt, -999) > 150 && hyp(best.e.x - hx, best.e.y - hy) < hr + 30) {
    m.focusAt = tick; m.focusId = best.e.id; m.focusUntil = tick + 240;
    sayNow('1' + (best.e.botId || ''), 60);
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```